/* A convolutional code and its Viterbi decoder, drawn as a trellis.
 *
 * The textbook code: rate 1/2, two bits of memory, four states. For each
 * message bit two bits are sent:
 *
 *   first  = the bit, the one before it and the one before that, added (odd or even)
 *   second = the bit and the one two places back, added (odd or even)
 *
 * (Generators 111 and 101 in the usual notation, which the drawing never
 * uses.) The state is the last two message bits, newest first: 00, 01, 10, 11.
 *
 * The decoder keeps, for every state at every step, the one path into it with
 * the fewest disagreements with what was received, and drops the other. At the
 * end, after two 0s have flushed the encoder back to state 00, the path kept
 * into 00 is the decoded message. Every number the figure shows is computed
 * here, and test/checks.js checks them.
 *
 * This is the hard-decision decoder: a disagreement is a received bit that
 * differs from the bit the path would have sent. Voyager's decoders used soft
 * decisions; the counting is the same idea with finer weights.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  var STATES = 4;
  /* state s = 2 * (last bit) + (bit before that) */
  function stateBits(s) { return [s >> 1, s & 1]; }
  function label(s) { var b = stateBits(s); return '' + b[0] + b[1]; }

  /* From state s with input u: the two bits sent and the next state. */
  function step(s, u) {
    var b = stateBits(s);              /* b[0] = last bit, b[1] = the one before */
    var first = u ^ b[0] ^ b[1];
    var second = u ^ b[1];
    return { out: [first, second], next: (u << 1) | b[0] };
  }

  function encode(bits) {
    var s = 0, out = [];
    bits.forEach(function (u) {
      var r = step(s, u);
      out.push(r.out);
      s = r.next;
    });
    return out;
  }

  function disagree(a, b) { return (a[0] !== b[0] ? 1 : 0) + (a[1] !== b[1] ? 1 : 0); }

  /* Viterbi over the received pairs, recording every decision.
   *
   * steps[t][ns] = { count, from, input, arrivals: [{ from, count, kept }] }
   * for t = 1..n, where count is the disagreements so far on the kept path.
   * A state no path can yet reach has count Infinity and no arrivals. Ties go
   * to the arrival from the lower-numbered state, so the drawing is the same
   * every time. */
  function viterbi(received) {
    var n = received.length;
    var metric = [0, Infinity, Infinity, Infinity];
    var steps = [metric.map(function (m) { return { count: m, arrivals: [] }; })];
    for (var t = 0; t < n; t++) {
      var next = [];
      for (var ns = 0; ns < STATES; ns++) next.push({ count: Infinity, from: -1, input: ns >> 1, arrivals: [] });
      for (var s = 0; s < STATES; s++) {
        if (!isFinite(metric[s])) continue;
        for (var u = 0; u <= 1; u++) {
          var r = step(s, u);
          var c = metric[s] + disagree(r.out, received[t]);
          next[r.next].arrivals.push({ from: s, count: c, out: r.out, kept: false });
        }
      }
      next.forEach(function (node) {
        node.arrivals.sort(function (a, b) { return a.from - b.from; });
        node.arrivals.forEach(function (a) {
          if (a.count < node.count) { node.count = a.count; node.from = a.from; }
        });
        node.arrivals.forEach(function (a) { a.kept = a.from === node.from; });
      });
      steps.push(next);
      metric = next.map(function (node) { return node.count; });
    }

    /* Trace back from state 00, where the two flushing 0s leave the encoder. */
    var path = [0], decoded = [], st = 0;
    for (t = n; t >= 1; t--) {
      decoded.unshift(steps[t][st].input);
      st = steps[t][st].from;
      path.unshift(st);
    }
    return { steps: steps, path: path, decoded: decoded, count: steps[n][0].count };
  }

  /* ---- Drawing --------------------------------------------------------- */

  /* model: { message: [bits], flushed: k (trailing 0s added to flush),
   *          flip: { step, bit } or null, onFlip: fn(step, bit) } */
  function render(model, width) {
    var Draw = EC.Draw, C = Draw.PALETTE, MONO = Draw.MONO;
    var msg = model.message, n = msg.length;
    var sent = encode(msg);
    var received = sent.map(function (p, t) {
      var q = p.slice();
      if (model.flip && model.flip.step === t) q[model.flip.bit] ^= 1;
      return q;
    });
    var v = viterbi(received);

    var left = 96, colW = Math.max(70, Math.min(96, ((width || 660) - left - 40) / n));
    var w = left + n * colW + 40;
    var rowsTop = 34, rowH = 24;           /* message, sent, received rows */
    var top = rowsTop + 3 * rowH + 26;     /* trellis */
    var stateH = 58, r = 14;
    var h = top + 3 * stateH + 132;
    var svg = Draw.svgRoot(w, h);

    function X(t) { return left + t * colW; }
    function Y(s) { return top + s * stateH; }
    function mid(t) { return (X(t) + X(t + 1)) / 2; }

    /* The rows above the trellis, one entry per step between two columns. */
    Draw.label(svg, 'message', left - 14, rowsTop + 4, 'end', 10, C.inkSoft);
    Draw.label(svg, 'sent', left - 14, rowsTop + rowH + 4, 'end', 10, C.inkSoft);
    Draw.label(svg, 'received', left - 14, rowsTop + 2 * rowH + 4, 'end', 10, C.inkSoft);
    for (var t = 0; t < n; t++) {
      var flushBit = t >= n - (model.flushed || 0);
      Draw.text(svg, String(msg[t]), { x: mid(t), y: rowsTop + 4, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 13, 'font-weight': 700,
        fill: flushBit ? C.inkSoft : C.ink });
      Draw.text(svg, sent[t].join(''), { x: mid(t), y: rowsTop + rowH + 4, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 13, fill: C.accent });
      [0, 1].forEach(function (b) {
        var flipped = model.flip && model.flip.step === t && model.flip.bit === b;
        var cx = mid(t) + (b ? 5 : -5);
        var node = Draw.el('g', null, svg);
        if (flipped) {
          Draw.el('rect', { x: cx - 6, y: rowsTop + 2 * rowH - 9, width: 12, height: 17, rx: 2,
            fill: C.errorWash, stroke: C.error, 'stroke-width': 1.2 }, node);
        }
        Draw.text(node, String(received[t][b]), { x: cx, y: rowsTop + 2 * rowH + 4,
          'text-anchor': 'middle', 'font-family': MONO, 'font-size': 13,
          'font-weight': flipped ? 700 : 400, fill: flipped ? C.error : C.ink });
        Draw.el('rect', { x: cx - 6, y: rowsTop + 2 * rowH - 10, width: 12, height: 20,
          fill: 'transparent' }, node);
        node.style.cursor = 'pointer';
        (function (tt, bb) {
          node.addEventListener('click', function () { if (model.onFlip) model.onFlip(tt, bb); });
        })(t, b);
      });
    }
    if (model.flushed) {
      Draw.label(svg, 'two 0s bring the encoder back to its start', (mid(n - 2) + mid(n - 1)) / 2,
        rowsTop - 18, 'middle', 9, C.inkSoft);
    }

    /* State labels. */
    Draw.label(svg, 'state', left - 44, top - 18, 'middle', 10, C.inkSoft);
    for (var s = 0; s < STATES; s++) {
      Draw.label(svg, label(s), left - 30, Y(s) + 4, 'end', 12, C.ink);
    }

    /* Edges: dropped first (faint, underneath), then kept, then the path. */
    var onPath = {};
    for (t = 1; t <= n; t++) onPath[t + ':' + v.path[t - 1] + '>' + v.path[t]] = true;
    [false, true].forEach(function (keptPass) {
      for (var tt = 1; tt <= n; tt++) {
        v.steps[tt].forEach(function (node, ns) {
          node.arrivals.forEach(function (a) {
            if (a.kept !== keptPass) return;
            Draw.el('line', {
              x1: X(tt - 1) + r, y1: Y(a.from), x2: X(tt) - r, y2: Y(ns),
              stroke: keptPass ? C.ink : C.rule,
              'stroke-width': keptPass ? 1.4 : 1.2,
              'stroke-dasharray': keptPass ? null : '4 3'
            }, svg);
          });
        });
      }
    });
    for (t = 1; t <= n; t++) {
      Draw.el('line', { x1: X(t - 1) + r, y1: Y(v.path[t - 1]), x2: X(t) - r, y2: Y(v.path[t]),
        stroke: C.good, 'stroke-width': 4.2, 'stroke-linecap': 'round' }, svg);
    }

    /* Nodes, each with the disagreements so far on the path kept into it. */
    for (t = 0; t <= n; t++) {
      for (s = 0; s < STATES; s++) {
        var c = v.steps[t][s].count;
        var reach = isFinite(c);
        var lit = v.path[t] === s;
        Draw.el('circle', { cx: X(t), cy: Y(s), r: r,
          fill: lit ? C.goodWash : C.paper,
          stroke: !reach ? C.grid : (lit ? C.good : C.inkSoft), 'stroke-width': lit ? 2.2 : 1.2 }, svg);
        if (reach) {
          Draw.text(svg, String(c), { x: X(t), y: Y(s) + 4.5, 'text-anchor': 'middle',
            'font-family': MONO, 'font-size': 13, 'font-weight': 700,
            fill: lit ? C.good : C.ink });
        }
      }
    }

    /* Decoded bits under the trellis. */
    var yDec = Y(3) + 40;
    Draw.label(svg, 'decoded', left - 14, yDec + 4, 'end', 10, C.inkSoft);
    v.decoded.forEach(function (b, tt) {
      var wrong = b !== msg[tt];
      Draw.text(svg, String(b), { x: mid(tt), y: yDec + 4, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 13, 'font-weight': 700, fill: wrong ? C.error : C.good });
    });
    var same = v.decoded.join('') === msg.join('');
    Draw.label(svg, same ? 'the same as the message sent' : 'not the message sent',
      left, yDec + 22, 'start', 10, same ? C.good : C.error);

    /* Key. */
    var ky = yDec + 46, kx = left;
    Draw.el('line', { x1: kx, y1: ky - 4, x2: kx + 26, y2: ky - 4, stroke: C.ink, 'stroke-width': 1.4 }, svg);
    Draw.label(svg, 'kept', kx + 32, ky, 'start', 10, C.inkSoft);
    kx += 80;
    Draw.el('line', { x1: kx, y1: ky - 4, x2: kx + 26, y2: ky - 4, stroke: C.rule,
      'stroke-width': 1.2, 'stroke-dasharray': '4 3' }, svg);
    Draw.label(svg, 'dropped', kx + 32, ky, 'start', 10, C.inkSoft);
    kx += 100;
    Draw.el('line', { x1: kx, y1: ky - 4, x2: kx + 26, y2: ky - 4, stroke: C.good,
      'stroke-width': 4.2, 'stroke-linecap': 'round' }, svg);
    Draw.label(svg, 'path read off as decoded', kx + 32, ky, 'start', 10, C.inkSoft);
    Draw.label(svg, 'number in each circle: disagreements so far on the path kept into it',
      left, ky + 18, 'start', 10, C.inkSoft);

    return { svg: svg, result: v, received: received, sent: sent };
  }

  EC.Trellis = { step: step, encode: encode, viterbi: viterbi, render: render, label: label };
})(typeof globalThis !== 'undefined' ? globalThis : this);
