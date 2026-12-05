/* Energy per Bit, state, drawing and wiring. */
(function (root) {
  'use strict';

  var EC = root.EC;
  var M = EC.Modes, Draw = EC.Draw, X = EC.Export;
  var C = Draw.PALETTE;

  var $ = function (id) { return document.getElementById(id); };
  var svgs = {};

  var state = { id: 'ft8', threshold: -21, bandwidth: 50, seconds: 12.64, bits: 77 };

  function mount(id, svg) {
    var host = $(id);
    host.innerHTML = '';
    host.appendChild(svg);
    return svg;
  }

  /* Decibels with a real minus sign and an explicit plus, as the page prints
   * them everywhere. */
  function dB(v, places) {
    var s = Math.abs(v).toFixed(places === undefined ? 1 : places);
    return (v < 0 ? '−' : '+') + s + ' dB';
  }
  function plain(v, places) {
    var s = Math.abs(v).toFixed(places === undefined ? 1 : places);
    return (v < 0 ? '−' : '') + s;
  }

  function arrowHead(svg, x, y, dir, colour) {
    Draw.el('path', {
      d: 'M' + x + ',' + y + ' l' + (-9 * dir) + ',-5 l0,10 Z', fill: colour
    }, svg);
  }

  /* =================================================================== */
  /* 1. The conversion, as two steps along one scale                      */

  function renderLadder() {
    var thr = state.threshold;
    var bw = M.bandwidthPartDb(state.bandwidth);
    var tm = M.timePartDb(state.bandwidth, state.seconds, state.bits);
    var eb = M.ebn0(thr, state.seconds, state.bits);
    var floor = M.floorDb();

    var w = 680, h = 330, left = 34, right = 22;
    var lo = Math.min(-36, Math.floor((thr - 3) / 6) * 6);
    var hi = Math.max(12, Math.ceil((eb + 3) / 6) * 6);
    var svg = Draw.svgRoot(w, h);
    function fx(v) { return left + (v - lo) / (hi - lo) * (w - left - right); }

    var yTop = 78, yMid = 150, yBot = 236;

    /* the scale, shared by both rows */
    for (var t = Math.ceil(lo / 6) * 6; t <= hi; t += 6) {
      Draw.el('line', { x1: fx(t), y1: yTop - 22, x2: fx(t), y2: yBot + 30,
        stroke: C.grid, 'stroke-width': 1 }, svg);
      Draw.label(svg, plain(t, 0), fx(t), yBot + 46, 'middle', 12, C.inkSoft);
    }

    /* row one: the number as WSJT-X gives it */
    Draw.el('line', { x1: left, y1: yTop, x2: w - right, y2: yTop,
      stroke: C.rule, 'stroke-width': 1.5 }, svg);
    Draw.text(svg, 'as WSJT-X reports it: signal against the noise in 2500 Hz', {
      x: left, y: yTop - 30, 'font-size': 13, 'font-weight': 600, fill: C.ink });
    Draw.el('circle', { cx: fx(thr), cy: yTop, r: 8, fill: C.paper, stroke: C.ink,
      'stroke-width': 3 }, svg);
    Draw.text(svg, dB(thr), { x: fx(thr), y: yTop - 14, 'text-anchor': 'middle',
      'font-size': 15, 'font-weight': 700, fill: C.ink });

    /* the two steps */
    var x0 = fx(thr), x1 = fx(thr + bw), x2 = fx(eb);
    Draw.el('line', { x1: x0, y1: yTop + 8, x2: x0, y2: yMid, stroke: C.inkSoft,
      'stroke-width': 1.5, 'stroke-dasharray': '3 3' }, svg);
    Draw.el('line', { x1: x0, y1: yMid, x2: x1 - 6, y2: yMid, stroke: C.accent,
      'stroke-width': 5 }, svg);
    arrowHead(svg, x1, yMid, 1, C.accent);
    Draw.el('line', { x1: x1, y1: yMid, x2: x2 - 6, y2: yMid, stroke: C.good,
      'stroke-width': 5 }, svg);
    arrowHead(svg, x2, yMid, 1, C.good);
    Draw.el('line', { x1: x2, y1: yMid, x2: x2, y2: yBot - 8, stroke: C.inkSoft,
      'stroke-width': 1.5, 'stroke-dasharray': '3 3' }, svg);

    Draw.text(svg, dB(bw) + ': 2500 Hz against the signal’s width', { x: x0 + 10, y: yMid - 12,
      'text-anchor': 'start', 'font-size': 13, 'font-weight': 700, fill: C.accent });
    Draw.text(svg, dB(tm) + ': hertz × seconds per bit', { x: (x1 + x2) / 2, y: yMid + 24,
      'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: C.good });

    /* row two: energy per bit, with the part nothing can reach */
    Draw.el('rect', { x: left, y: yBot - 28, width: fx(floor) - left, height: 56,
      fill: C.errorWash }, svg);
    Draw.el('line', { x1: fx(floor), y1: yBot - 34, x2: fx(floor), y2: yBot + 30,
      stroke: C.error, 'stroke-width': 3 }, svg);
    Draw.text(svg, 'no code can work here', { x: (left + fx(floor)) / 2, y: yBot - 9,
      'text-anchor': 'middle', 'font-size': 13, 'font-weight': 600, fill: C.error });
    Draw.text(svg, 'the floor, ' + dB(floor, 2), { x: (left + fx(floor)) / 2, y: yBot + 20,
      'text-anchor': 'middle', 'font-size': 12, 'font-weight': 600, fill: C.error });
    Draw.el('line', { x1: left, y1: yBot, x2: w - right, y2: yBot,
      stroke: C.rule, 'stroke-width': 1.5 }, svg);
    Draw.text(svg, 'energy in each bit of message against the noise in 1 Hz (Eb/N₀)', {
      x: left, y: h - 12, 'font-size': 13, 'font-weight': 600, fill: C.ink });
    Draw.el('circle', { cx: x2, cy: yBot, r: 8, fill: eb > floor ? C.goodWash : C.errorWash,
      stroke: eb > floor ? C.good : C.error, 'stroke-width': 3 }, svg);
    Draw.text(svg, dB(eb), { x: x2 + 14, y: yBot - 12, 'font-size': 15,
      'font-weight': 700, fill: eb > floor ? C.good : C.error });

    svgs.ladder = mount('ladder-figure', svg);

    var name = state.id === 'custom' ? 'This signal' : M.find(state.id).name;
    var box = $('ladder-verdict');
    if (eb > floor) {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>' + name + ': ' + dB(thr) + ' on the WSJT-X scale is ' +
        dB(eb) + ' of energy per bit</strong> <span>The reference bandwidth of 2500 Hz is ' +
        (M.REFERENCE_HZ / state.bandwidth).toFixed(M.REFERENCE_HZ / state.bandwidth < 20 ? 1 : 0) +
        ' times the ' + state.bandwidth + ' Hz the signal occupies, which accounts for ' +
        plain(bw) + ' dB. Spending ' + state.seconds + ' seconds on ' + state.bits +
        ' bits, in ' + state.bandwidth + ' Hz, gives each bit ' +
        (state.bandwidth * state.seconds / state.bits).toFixed(1) +
        ' hertz-seconds, which accounts for the other ' + plain(tm) + ' dB. The result is ' +
        plain(eb - floor) + ' dB above Shannon’s floor.</span>';
    } else {
      box.className = 'verdict missed';
      box.innerHTML = '<strong>' + dB(eb) + ' of energy per bit is below the floor</strong> ' +
        '<span>For decoding nearly every time, no code can work below ' + dB(floor, 2) +
        '. A threshold where half the transmissions decode is an easier test, so a ' +
        'figure a little below the floor is not impossible, but every real mode in ' +
        'the table is at least 5 dB above it.</span>';
    }
  }

  /* =================================================================== */
  /* 2. Every mode on both scales                                         */

  /* Labels in a column must not sit on top of each other. Sort by position
   * and push each one down until it clears the one above. */
  function spread(items, gap) {
    items.sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < items.length; i++) {
      if (items[i].y - items[i - 1].y < gap) items[i].y = items[i - 1].y + gap;
    }
    return items;
  }

  function renderSlope() {
    var w = 680, h = 400, top = 46, bottom = 26;
    var lo = -36, hi = 12;
    var xl = 250, xr = 500;
    var svg = Draw.svgRoot(w, h);
    function fy(v) { return top + (hi - v) / (hi - lo) * (h - top - bottom); }
    var floor = M.floorDb();

    for (var t = lo; t <= hi; t += 6) {
      Draw.el('line', { x1: xl - 14, y1: fy(t), x2: w - 44, y2: fy(t),
        stroke: C.grid, 'stroke-width': 1 }, svg);
      Draw.label(svg, plain(t, 0) + (t === hi ? ' dB' : ''), w - 8, fy(t) + 4, 'end', 12, C.inkSoft);
    }

    Draw.text(svg, 'threshold as published', { x: xl, y: 18, 'text-anchor': 'middle',
      'font-size': 13, 'font-weight': 700, fill: C.ink });
    Draw.text(svg, 'noise measured in 2500 Hz', { x: xl, y: 34, 'text-anchor': 'middle',
      'font-size': 12, fill: C.inkSoft });
    Draw.text(svg, 'energy per bit', { x: xr, y: 18, 'text-anchor': 'middle',
      'font-size': 13, 'font-weight': 700, fill: C.ink });
    Draw.text(svg, 'the same thresholds, as Eb/N₀', { x: xr, y: 34, 'text-anchor': 'middle',
      'font-size': 12, fill: C.inkSoft });

    /* the floor belongs to the right-hand scale only */
    Draw.el('rect', { x: xr - 60, y: fy(floor), width: 120, height: fy(lo) - fy(floor),
      fill: C.errorWash }, svg);
    Draw.el('line', { x1: xr - 60, y1: fy(floor), x2: xr + 60, y2: fy(floor),
      stroke: C.error, 'stroke-width': 3 }, svg);
    Draw.text(svg, 'the floor, ' + dB(floor, 2), { x: xr, y: fy(-15),
      'text-anchor': 'middle', 'font-size': 12, 'font-weight': 600, fill: C.error });
    Draw.text(svg, 'no code can work here', { x: xr, y: fy(-15) + 18,
      'text-anchor': 'middle', 'font-size': 12, fill: C.error });

    Draw.el('line', { x1: xl, y1: top - 4, x2: xl, y2: h - bottom + 4, stroke: C.rule,
      'stroke-width': 1.5 }, svg);
    Draw.el('line', { x1: xr, y1: top - 4, x2: xr, y2: h - bottom + 4, stroke: C.rule,
      'stroke-width': 1.5 }, svg);

    var labels = [];
    var ebs = [];
    M.MODES.forEach(function (m) {
      var eb = M.ebn0(m.threshold, m.seconds, m.bits);
      ebs.push(eb);
      var picked = m.id === state.id;
      Draw.el('line', { x1: xl, y1: fy(m.threshold), x2: xr, y2: fy(eb),
        stroke: picked ? C.accent : C.inkSoft, 'stroke-width': picked ? 3.5 : 1.6,
        'stroke-opacity': picked ? 1 : 0.6 }, svg);
      Draw.el('circle', { cx: xl, cy: fy(m.threshold), r: picked ? 6.5 : 5, fill: C.paper,
        stroke: picked ? C.accent : C.ink, 'stroke-width': 2.4 }, svg);
      Draw.el('circle', { cx: xr, cy: fy(eb), r: picked ? 6.5 : 5, fill: C.goodWash,
        stroke: C.good, 'stroke-width': 2.4 }, svg);
      labels.push({ y: fy(m.threshold), at: fy(m.threshold), picked: picked,
        text: m.name + '  ' + plain(m.threshold) });
    });

    spread(labels, 17).forEach(function (l) {
      Draw.el('line', { x1: xl - 9, y1: l.at, x2: xl - 22, y2: l.y, stroke: C.rule,
        'stroke-width': 1 }, svg);
      Draw.text(svg, l.text, { x: xl - 26, y: l.y + 4.5, 'text-anchor': 'end',
        'font-size': 13, 'font-weight': l.picked ? 700 : 600,
        fill: l.picked ? C.accent : C.ink });
    });

    var eLo = Math.min.apply(null, ebs), eHi = Math.max.apply(null, ebs);
    Draw.el('path', { d: 'M' + (xr + 12) + ',' + (fy(eHi) - 3) + ' h8 V' + (fy(eLo) + 3) + ' h-8',
      fill: 'none', stroke: C.good, 'stroke-width': 2 }, svg);
    Draw.text(svg, 'all eight:', { x: xr + 30, y: (fy(eHi) + fy(eLo)) / 2 - 16,
      'font-size': 13, 'font-weight': 700, fill: C.good });
    Draw.text(svg, dB(eLo) + ' to', { x: xr + 30, y: (fy(eHi) + fy(eLo)) / 2 + 1,
      'font-size': 13, 'font-weight': 700, fill: C.good });
    Draw.text(svg, dB(eHi), { x: xr + 30, y: (fy(eHi) + fy(eLo)) / 2 + 18,
      'font-size': 13, 'font-weight': 700, fill: C.good });

    svgs.slope = mount('slope-figure', svg);

    var thr = M.MODES.map(function (m) { return m.threshold; });
    var tSpread = Math.max.apply(null, thr) - Math.min.apply(null, thr);
    $('slope-verdict').innerHTML = '<strong>' + tSpread.toFixed(1) + ' dB apart as published, ' +
      (eHi - eLo).toFixed(1) + ' dB apart as energy per bit</strong> <span>Every one of these ' +
      'modes needs between ' + plain(eLo) + ' and ' + plain(eHi) + ' dB for each bit of ' +
      'message, which puts them all between ' + plain(eLo - floor) + ' and ' +
      plain(eHi - floor) + ' dB above the floor. Most of what separates their published ' +
      'figures is how long each spends on a bit.</span>';

    renderTable();
  }

  function renderTable() {
    var rows = M.MODES.map(function (m) {
      var eb = M.ebn0(m.threshold, m.seconds, m.bits);
      return '<tr' + (m.id === state.id ? ' class="picked"' : '') + '><td>' + m.name +
        '</td><td>' + m.code + '</td><td>' + m.bits + '</td><td>' + m.seconds +
        '</td><td>' + plain(m.threshold) + '</td><td>' + dB(eb) + '</td></tr>';
    }).join('');
    $('mode-table').innerHTML = '<table class="modes"><thead><tr><th>Mode</th><th>Code</th>' +
      '<th>Message bits</th><th>Seconds</th><th>Threshold, dB</th><th>Energy per bit</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>';
  }

  /* =================================================================== */
  /* 3. Time per bit against threshold                                    */

  function renderTime() {
    var w = 680, h = 360, left = 62, right = 26, top = 22, bottom = 54;
    var svg = Draw.svgRoot(w, h);
    var xLo = Math.log10(0.04), xHi = Math.log10(4);
    var yLo = -36, yHi = -14;
    function fx(s) { return left + (Math.log10(s) - xLo) / (xHi - xLo) * (w - left - right); }
    function fy(v) { return top + (yHi - v) / (yHi - yLo) * (h - top - bottom); }

    [0.05, 0.1, 0.2, 0.5, 1, 2].forEach(function (s) {
      Draw.el('line', { x1: fx(s), y1: top, x2: fx(s), y2: h - bottom, stroke: C.grid,
        'stroke-width': 1 }, svg);
      Draw.label(svg, String(s), fx(s), h - bottom + 18, 'middle', 12, C.inkSoft);
    });
    for (var t = -34; t <= -16; t += 4) {
      Draw.el('line', { x1: left, y1: fy(t), x2: w - right, y2: fy(t), stroke: C.grid,
        'stroke-width': 1 }, svg);
      Draw.label(svg, plain(t, 0), left - 8, fy(t) + 4, 'end', 12, C.inkSoft);
    }
    Draw.el('line', { x1: left, y1: h - bottom, x2: w - right, y2: h - bottom,
      stroke: C.rule, 'stroke-width': 1.5 }, svg);
    Draw.el('line', { x1: left, y1: top, x2: left, y2: h - bottom, stroke: C.rule,
      'stroke-width': 1.5 }, svg);
    Draw.label(svg, 'seconds on the air for each bit of message', (left + w - right) / 2,
      h - 12, 'middle', 13, C.ink);
    Draw.text(svg, 'published threshold, dB in 2500 Hz', {
      transform: 'translate(16,' + (top + (h - top - bottom) / 2) + ') rotate(-90)',
      'text-anchor': 'middle', 'font-size': 13, fill: C.ink });

    /* what time alone buys, from FT8 */
    var ft8 = M.find('ft8'), s8 = M.secondsPerBit(ft8);
    function line(s) { return ft8.threshold - 10 * Math.log10(s / s8); }
    Draw.el('line', { x1: fx(0.045), y1: fy(line(0.045)), x2: fx(3.6), y2: fy(line(3.6)),
      stroke: C.error, 'stroke-width': 2.4, 'stroke-dasharray': '7 5' }, svg);
    Draw.el('line', { x1: fx(0.046), y1: fy(-33.4), x2: fx(0.066), y2: fy(-33.4),
      stroke: C.error, 'stroke-width': 2.4, 'stroke-dasharray': '7 5' }, svg);
    Draw.text(svg, 'what time alone buys, starting from FT8', { x: fx(0.071), y: fy(-33.4) + 4,
      'font-size': 12, 'font-weight': 600, fill: C.error });

    var place = { ft4: ['start', -12], ft8: ['start', -12], jt65: ['start', -12],
      jt9: ['start', 5], q65: ['end', 5], fst4: ['end', 21], wspr: ['start', -12],
      fst4w: ['end', 19] };
    M.MODES.forEach(function (m) {
      var s = M.secondsPerBit(m), picked = m.id === state.id;
      var p = place[m.id] || ['start', -12];
      Draw.el('circle', { cx: fx(s), cy: fy(m.threshold), r: picked ? 8 : 6,
        fill: picked ? C.accentWash : C.paper, stroke: picked ? C.accent : C.ink,
        'stroke-width': 2.6 }, svg);
      Draw.text(svg, m.name, { x: fx(s) + (p[0] === 'end' ? -11 : 11),
        y: fy(m.threshold) + p[1], 'text-anchor': p[0], 'font-size': 13,
        'font-weight': 700, fill: picked ? C.accent : C.ink });
    });

    svgs.time = mount('time-figure', svg);

    var wspr = M.find('wspr');
    var ratio = M.secondsPerBit(wspr) / s8;
    $('time-verdict').innerHTML = '<strong>WSPR spends ' + ratio.toFixed(1) +
      ' times as long on each bit as FT8</strong> <span>That alone is worth ' +
      (10 * Math.log10(ratio)).toFixed(1) + ' dB, and WSPR’s published threshold is ' +
      (ft8.threshold - wspr.threshold).toFixed(0) + ' dB lower. FT8 gives a bit ' +
      s8.toFixed(2) + ' seconds and WSPR gives it ' + M.secondsPerBit(wspr).toFixed(2) +
      ' seconds.</span>';
  }

  /* =================================================================== */

  function renderAll() {
    renderLadder();
    renderSlope();
    renderTime();
  }

  function fill(mode) {
    $('threshold').value = mode.threshold;
    $('bandwidth').value = mode.bandwidth;
    $('seconds').value = mode.seconds;
    $('bits').value = mode.bits;
    $('mode-note').textContent = mode.code + ', ' + mode.modulation;
  }

  function bind() {
    var sel = $('mode');
    M.MODES.forEach(function (m) {
      var o = document.createElement('option');
      o.value = m.id; o.textContent = m.name;
      sel.appendChild(o);
    });
    var custom = document.createElement('option');
    custom.value = 'custom'; custom.textContent = 'Your own figures';
    sel.appendChild(custom);
    sel.value = state.id;
    fill(M.find(state.id));

    sel.addEventListener('change', function () {
      state.id = this.value;
      var m = M.find(state.id);
      if (m) {
        fill(m);
        state.threshold = m.threshold; state.bandwidth = m.bandwidth;
        state.seconds = m.seconds; state.bits = m.bits;
      } else {
        $('mode-note').textContent = 'change any of the four numbers below';
      }
      renderAll();
    });

    ['threshold', 'bandwidth', 'seconds', 'bits'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        var v = parseFloat(this.value);
        if (!isFinite(v) || (id !== 'threshold' && v <= 0)) return;
        state[id] = v;
        var m = M.find(state.id);
        if (m && (m.threshold !== state.threshold || m.bandwidth !== state.bandwidth ||
                  m.seconds !== state.seconds || m.bits !== state.bits)) {
          state.id = 'custom';
          sel.value = 'custom';
          $('mode-note').textContent = 'your own figures';
        }
        renderAll();
      });
      $(id).addEventListener('wheel', function (ev) { ev.preventDefault(); },
        { passive: false });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (btn) {
      btn.addEventListener('click', function () {
        var which = this.getAttribute('data-export');
        var svg = svgs[which];
        if (!svg) return;
        if (this.getAttribute('data-fmt') === 'svg') X.downloadSVG(svg, state.id, 'energy-' + which);
        else X.downloadPNG(svg, state.id, 'energy-' + which, 2);
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    renderAll();
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
