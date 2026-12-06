/* Reed-Solomon, the codeword block view and the Chien sweep.
 *
 * This is the working view: n cells, k of them data and n-k parity, with the
 * budget shown as something you can spend rather than a rule you are told.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Draw = EC.Draw;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  /* Display order. rs.js returns a codeword check symbols first (indices
   * 0..n-k-1) then the message; the picture shows the message first and the
   * spare (check) symbols after it. Display slot i holds codeword index
   * cwIndex(i). Until 6 December the picture drew the codeword in stored
   * order and labelled its last n-k cells "spare", which put the label over
   * message symbols and the check symbols under "data". */
  function cwIndex(i, n, k) { return i < k ? (n - k) + i : i - k; }

  /* model: { F, n, k, sent, received, erasures:{i:true}, corrupted:{i:true},
   *          result, onErase, onCorrupt } (all keyed by codeword index) */
  function renderBlocks(model, width) {
    var F = model.F;
    var n = model.n;
    /* At the RS(255,223) presets there is no honest way to fit hex and an
     * alpha-power into a cell, so below 20px the blocks become a plain strip.
     * A burst is still perfectly visible in it, arguably more so. */
    var cw = Math.max(7, Math.min(44, (width || 640) / n));
    var terse = cw < 20;
    var left = 58, top = 30, cellH = terse ? 26 : 40;
    var w = left + n * cw + 20;
    var h = top + cellH + 88;
    var svg = Draw.svgRoot(w, h);

    Draw.label(svg, 'data', left + (model.k / 2) * cw, 16, 'middle', 9, C.inkSoft);
    Draw.label(svg, 'spare', left + (model.k + (n - model.k) / 2) * cw, 16, 'middle', 9, C.accent);

    /* The data/parity boundary, so the systematic layout is visible rather
     * than described. */
    Draw.el('line', {
      x1: left + model.k * cw, y1: top - 8, x2: left + model.k * cw, y2: top + cellH + 8,
      stroke: C.rule, 'stroke-width': 1, 'stroke-dasharray': '3 3'
    }, svg);

    for (var i = 0; i < n; i++) {
      var ci = cwIndex(i, n, model.k);
      var isParity = i >= model.k;
      var erased = !!model.erasures[ci];
      var corrupt = !!model.corrupted[ci];
      var found = model.result && model.result.positions &&
                  model.result.positions.indexOf(ci) !== -1;

      var fill = isParity ? C.accentWash : C.paper;
      var stroke = isParity ? C.accent : C.rule;
      var ink = C.ink;
      if (erased) { fill = C.grid; stroke = C.inkSoft; ink = C.inkSoft; }
      if (corrupt) { fill = C.errorWash; stroke = C.error; ink = C.error; }

      var node = Draw.el('g', null, svg);
      Draw.el('rect', {
        x: left + i * cw, y: top, width: cw - 2, height: cellH, rx: 2,
        fill: fill, stroke: stroke, 'stroke-width': (erased || corrupt) ? 1.8 : 1
      }, node);

      var v = model.received[ci];
      if (terse) {
        /* nothing legible fits; the cell's own colour carries the state */
      } else if (erased) {
        Draw.text(node, '?', {
          x: left + i * cw + (cw - 2) / 2, y: top + 25, 'text-anchor': 'middle',
          'font-family': MONO, 'font-size': 16, 'font-weight': 700, fill: C.inkSoft
        });
      } else {
        Draw.text(node, String(v), {
          x: left + i * cw + (cw - 2) / 2, y: top + 18, 'text-anchor': 'middle',
          'font-family': MONO, 'font-size': 13, 'font-weight': 700, fill: ink
        });
        var p = F.asPower(v);
        /* The value as a power of the field's generator, for the screen, and
         * only once the reader has opened "for the curious" under panel 3,
         * where it is explained. A zero has no power, so it gets a dash: the
         * earlier plain "0" here survived the print export's alpha strip and
         * sat under a damaged symbol like a second value. data-power marks
         * the line for removal. */
        if (model.showPowers) {
          Draw.text(node, p === null ? '–' : 'α' + superscript(p), {
            x: left + i * cw + (cw - 2) / 2, y: top + 32, 'text-anchor': 'middle',
            'font-size': 9, fill: C.inkSoft, 'data-power': '1'
          });
        }
      }

      /* The Chien search's verdict, marked on the block it found. */
      if (found) {
        Draw.el('path', {
          d: 'M' + (left + i * cw + 3) + ',' + (top + cellH + 5) +
             ' l' + ((cw - 8) / 2) + ',6 l' + ((cw - 8) / 2) + ',-6 Z',
          fill: C.good
        }, node);
      }

      if (!terse || i % 16 === 0) {
        Draw.label(svg, String(i + 1), left + i * cw + (cw - 2) / 2, top + cellH + 22,
          'middle', 8, C.inkSoft);
      }

      node.style.cursor = 'pointer';
      (function (idx) {
        node.addEventListener('click', function (ev) {
          /* The mode buttons above the block work on a touch screen, where
           * there is no Shift key; Shift still corrupts with a mouse. */
          if (ev.shiftKey || model.tapMode === 'corrupt') model.onCorrupt(idx);
          else model.onErase(idx);
        });
      })(ci);
    }

    if (model.result && model.result.positions && model.result.positions.length) {
      var ly = top + cellH + 62;
      Draw.el('path', { d: 'M' + left + ',' + (ly - 8) + ' l8,6 l8,-6 Z', fill: C.good }, svg);
      Draw.label(svg, 'position the decoder repaired', left + 22, ly, 'start', 9, C.inkSoft);
    }

    var hint = Draw.label(svg, model.tapMode === 'corrupt'
        ? 'click a symbol to corrupt it, click again to put it back'
        : 'click a symbol to erase it, click again to put it back',
      left, top + cellH + 44, 'start', 9, C.inkSoft);
    hint.setAttribute('data-screen', '1');

    return svg;
  }

  var SUPER = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
                '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  function superscript(nn) {
    return String(nn).split('').map(function (d) { return SUPER[d] || d; }).join('');
  }

  /* ---- Budget bar --------------------------------------------------------
   * 2 x errors + erasures <= n - k. Shown as headroom being consumed, because
   * the factor of two is the second big idea and a sentence does not land it:
   * finding a location costs as much as fixing a value, so an unflagged error
   * costs twice what a flagged one does.
   */
  /* Small counts in words, RadCom style (numerals from 10). */
  var WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  function word(n) { return n < 10 ? WORDS[n] : String(n); }

  function renderBudget(model, width) {
    var nsym = model.n - model.k;
    var errors = model.errorCount, erasures = model.erasureCount;
    var spent = 2 * errors + erasures;
    var over = spent > nsym;

    var w = Math.max(width || 520, 420), h = 80;
    var svg = Draw.svgRoot(w, h);
    var left = 8, barW = w - 16, barH = 26, top = 26;
    var unit = barW / Math.max(nsym, spent);

    /* The sum in words, not as an equation. */
    var parts = [];
    if (errors) parts.push(word(errors) + ' error' + (errors === 1 ? '' : 's') + ', two spares each');
    if (erasures) parts.push(word(erasures) + ' erasure' + (erasures === 1 ? '' : 's') + ', one spare each');
    var title = !parts.length ? 'nothing damaged, all ' + word(nsym) + ' spares unused'
      : parts.join(', and ') + (over
        ? ', so ' + word(spent) + ' spares are needed and there are only ' + word(nsym)
        : spent === nsym ? ', so all ' + word(nsym) + ' spares are used'
        : ', so ' + word(spent) + ' of the ' + word(nsym) + ' spares are used');
    Draw.text(svg, title, {
      x: left, y: 16, 'font-size': 11, 'font-weight': 600,
      fill: over ? C.error : C.ink
    });

    Draw.el('rect', { x: left, y: top, width: nsym * unit, height: barH, rx: 3,
      fill: C.paper, stroke: C.rule, 'stroke-width': 1 }, svg);

    /* One segment per item, as wide as what it costs: an error takes two
     * spares, an erasure one. Two errors and four erasures fill the same bar
     * in visibly different ways. */
    var x = left;
    /* A segment carries its words only where they fit inside it. At
     * RS(255,223) a segment is a few pixels wide, and until 6 December the
     * labels overlapped one another and ran off the end of the bar; the
     * title line above says the same thing in full. */
    function segment(cost, label) {
      var bad = x + cost * unit > left + nsym * unit + 0.5;
      Draw.el('rect', { x: x + 1, y: top + 1, width: cost * unit - 2, height: barH - 2, rx: 2,
        fill: bad ? C.errorWash : C.goodWash, stroke: bad ? C.error : C.good,
        'stroke-width': 1.4 }, svg);
      if (labelWidth(label, 10) <= cost * unit - 8) {
        Draw.text(svg, label, { x: x + cost * unit / 2, y: top + barH / 2 + 4,
          'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600,
          fill: bad ? C.error : C.good });
      }
      x += cost * unit;
    }
    for (var e = 0; e < errors; e++) segment(2, 'an error, two spares');
    for (var r = 0; r < erasures; r++) segment(1, 'an erasure, one');

    Draw.text(svg, over
        ? 'more than the code can promise to repair'
        : (spent === nsym ? 'every spare used, and the block is still repaired exactly'
           : spent ? word(nsym - spent) + ' spare' + (nsym - spent === 1 ? '' : 's') + ' left over'
           : ''), {
      x: left, y: top + barH + 16, 'font-size': 10,
      fill: over ? C.error : C.inkSoft
    });

    return svg;
  }

  /* An estimate of the width of a line of the sans face at a given size,
   * about half an em a character; the browser checks confirm no label it
   * passes overruns its segment. */
  function labelWidth(str, size) { return str.length * size * 0.52; }

  /* ---- Chien search ------------------------------------------------------
   * Genuinely visual, and the moment the reader sees the code FIND the errors
   * rather than being told it did. Berlekamp-Massey gets its input and output
   * shown and nothing else, it is iterative with no natural picture, and
   * animating it would produce noise.
   */
  function renderChien(model, width) {
    var steps = model.steps || [];
    var n = model.n, k = model.k === undefined ? n : model.k;
    var cw = Math.max(22, Math.min(44, (width || 640) / n));
    var left = 58, top = 26, plotH = 76;
    var w = left + n * cw + 20, h = top + plotH + 44;
    var svg = Draw.svgRoot(w, h);

    Draw.label(svg, 'test', left - 10, top + plotH / 2, 'end', 9, C.inkSoft);
    Draw.el('line', { x1: left, y1: top + plotH, x2: left + n * cw, y2: top + plotH,
      stroke: C.rule, 'stroke-width': 1 }, svg);

    var maxV = 1;
    steps.forEach(function (s) { if (s.value > maxV) maxV = s.value; });

    /* Swept in display order, the same order and numbering (1 to n) as the
     * blocks in panel 3. */
    for (var i = 0; i < n; i++) {
      var s = steps[cwIndex(i, n, k)];
      if (!s) continue;
      var swept = i <= model.upto;
      var barH = (s.value / maxV) * (plotH - 10);
      var x = left + i * cw;

      if (!swept) {
        Draw.el('rect', { x: x + 3, y: top + plotH - 3, width: cw - 8, height: 3,
          fill: C.grid }, svg);
        continue;
      }

      if (s.isRoot) {
        Draw.el('rect', { x: x + 2, y: top, width: cw - 6, height: plotH,
          fill: C.goodWash, stroke: C.good, 'stroke-width': 1.4, rx: 2 }, svg);
        Draw.text(svg, '0', {
          x: x + (cw - 2) / 2, y: top + plotH - 6, 'text-anchor': 'middle',
          'font-family': MONO, 'font-size': 12, 'font-weight': 700, fill: C.good
        });
        Draw.text(svg, 'here', {
          x: x + (cw - 2) / 2, y: top + 12, 'text-anchor': 'middle',
          'font-size': 8, 'font-weight': 600, fill: C.good
        });
      } else {
        Draw.el('rect', { x: x + 3, y: top + plotH - barH, width: cw - 8, height: barH,
          fill: C.grid, stroke: C.rule, 'stroke-width': 1 }, svg);
      }
      Draw.label(svg, String(i + 1), x + (cw - 2) / 2, top + plotH + 14, 'middle', 8, C.inkSoft);
    }

    /* The sweeping pointer. */
    if (model.upto >= 0 && model.upto < n) {
      var px = left + model.upto * cw + (cw - 2) / 2;
      Draw.el('path', {
        d: 'M' + px + ',' + (top - 6) + ' l-5,-8 l10,0 Z', fill: C.accent
      }, svg);
    }

    Draw.label(svg, 'the decoder tests every position in turn; where the test gives zero, that symbol is wrong',
      left, h - 8, 'start', 9, C.inkSoft);

    return svg;
  }

  /* ---- Interleaving ------------------------------------------------------
   * The transmitted stream with the burst marked, then the blocks it lands in
   * once the receiver has put them back in order. The point is visible in the
   * second half: the same run of damage, gathered into one block or spread
   * thinly across all of them.
   */
  function renderInterleave(model, width) {
    var B = model.B, n = model.n, total = B * n;
    var cw = Math.max(5, Math.min(16, ((width || 660) - 70) / total));
    var left = 66, top = 26, rowH = 15, gap = 26;
    /* Room on the right for "2 damaged, recovered", which was clipped. */
    var w = left + total * cw + 170;
    var h = top + rowH + gap + B * (rowH + 4) + 46;
    var svg = Draw.svgRoot(w, h);

    /* The stream as sent. */
    Draw.label(svg, 'sent', left - 10, top + 11, 'end', 9, C.inkSoft);
    for (var i = 0; i < total; i++) {
      var inBurst = i >= model.start && i < model.start + model.length;
      var blk = model.interleaved ? i % B : Math.floor(i / n);
      Draw.el('rect', {
        x: left + i * cw, y: top, width: Math.max(1, cw - 1), height: rowH,
        fill: inBurst ? C.error : blockTint(blk),
        stroke: 'none'
      }, svg);
      /* The block number in the cell, so the rotation survives greyscale
       * printing, where the four tints are one grey. Only where it fits. */
      if (cw >= 8) {
        Draw.text(svg, String(blk + 1), {
          x: left + i * cw + (cw - 1) / 2, y: top + 11, 'text-anchor': 'middle',
          'font-size': Math.min(10, cw * 0.9), 'font-weight': 600,
          fill: inBurst ? C.paper : C.inkSoft
        });
      }
    }
    Draw.label(svg, model.interleaved
        ? 'symbols sent in rotation: block 1, block 2, block 3, block 4, block 1 …'
        : 'blocks sent one after another',
      left, top + rowH + 13, 'start', 9, C.inkSoft);

    /* The blocks after the receiver reassembles them. */
    var y0 = top + rowH + gap;
    for (var b = 0; b < B; b++) {
      var r = model.results[b];
      var y = y0 + b * (rowH + 4);
      Draw.label(svg, 'block ' + (b + 1), left - 10, y + 11, 'end', 9, C.inkSoft);

      for (var s = 0; s < n; s++) {
        var damaged = r.received[s] !== r.sent[s];
        Draw.el('rect', {
          x: left + s * (cw * B), y: y, width: Math.max(2, cw * B - 2), height: rowH,
          fill: damaged ? C.error : blockTint(b), stroke: 'none'
        }, svg);
      }

      Draw.text(svg, r.exact
          ? (r.damaged ? '✓ ' + r.damaged + ' damaged, recovered' : '✓ undamaged')
          : '✗ ' + r.damaged + ' damaged, lost', {
        x: left + n * cw * B + 8, y: y + 11,
        'font-size': 9, fill: r.exact ? C.good : C.error
      });
    }

    Draw.label(svg, 'received, put back in order',
      left, y0 + B * (rowH + 4) + 14, 'start', 9, C.inkSoft);

    return svg;
  }

  var TINTS = ['#dce7ee', '#e8e0d2', '#e2dcea', '#d8e6df'];
  function blockTint(i) { return TINTS[i % TINTS.length]; }

  /* ---- CIRC --------------------------------------------------------------
   * The two stages side by side, with the flag count between them. The whole
   * point is what passes across that arrow: not data, but knowledge of which
   * data is untrustworthy.
   */
  function renderCirc(model, width) {
    var w = Math.max(width || 690, 560), h = 196;
    var svg = Draw.svgRoot(w, h);
    var boxW = 198, boxH = 50, gap = 134;
    var x1 = 26, x2 = x1 + boxW + gap, top = 40;
    var st = model.stats;

    /* The words a reader is given in the article: the first decoder works on
     * frames, 32 bytes from the disc; the second on words, 28 bytes gathered
     * from 28 different frames. The standard's C1, C2, RS(32,28) and
     * RS(28,24) are in the comments of circ.js. */
    function stage(x, title, sub, lines, tone) {
      Draw.el('rect', { x: x, y: top, width: boxW, height: boxH, rx: 4,
        fill: C.paper, stroke: tone || C.rule, 'stroke-width': 1.6 }, svg);
      Draw.text(svg, title, { x: x + boxW / 2, y: top + 21, 'text-anchor': 'middle',
        'font-size': 13, 'font-weight': 700, fill: tone || C.ink });
      Draw.text(svg, sub, { x: x + boxW / 2, y: top + 37, 'text-anchor': 'middle',
        'font-size': 9, fill: C.inkSoft });
      lines.forEach(function (l, i) {
        Draw.text(svg, l.text, { x: x + boxW / 2, y: top + boxH + 16 + i * 13,
          'text-anchor': 'middle', 'font-size': 10, fill: l.fill || C.inkSoft });
      });
    }

    /* Damage in */
    Draw.text(svg, model.burst + ' frame' + (model.burst === 1 ? '' : 's') + ' destroyed',
      { x: x1 + boxW / 2, y: top - 18, 'text-anchor': 'middle',
        'font-size': 11, 'font-weight': 600, fill: C.error });

    var marked = st.c1Flagged;
    stage(x1, 'first decoder', 'works on frames, 32 bytes from the disc',
      marked ? [
        { text: marked + ' frame' + (marked === 1 ? '' : 's') + ' it cannot repair,', fill: C.accent },
        { text: 'every byte marked suspect', fill: C.accent }
      ] : [{ text: 'nothing to mark' }], C.ink);

    /* The handoff: where the marked bytes go. */
    var midY = top + boxH / 2, mx = (x1 + boxW + x2) / 2;
    Draw.el('line', { x1: x1 + boxW + 6, y1: midY, x2: x2 - 12, y2: midY,
      stroke: C.accent, 'stroke-width': 2 }, svg);
    Draw.el('path', { d: 'M' + (x2 - 12) + ',' + midY + ' l-9,-5 l0,10 Z', fill: C.accent }, svg);
    Draw.text(svg, 'marked bytes', { x: mx, y: midY - 9,
      'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: C.accent });
    if (marked) {
      Draw.text(svg, 'over ' + model.wordsTouched + ' words,', { x: mx, y: midY + 16,
        'text-anchor': 'middle', 'font-size': 9, fill: C.inkSoft });
      Draw.text(svg, model.wordsOverFour ? 'some with more than four'
                                         : 'none with more than four', { x: mx, y: midY + 28,
        'text-anchor': 'middle', 'font-size': 9, 'font-weight': 600,
        fill: model.wordsOverFour ? C.error : C.inkSoft });
    }

    stage(x2, 'second decoder', 'works on words, 28 bytes from 28 frames',
      !marked ? [{ text: 'nothing to fill in' }]
      : model.wordsFailed === 0
        ? [{ text: 'fills in all of them', fill: C.good }]
        : [{ text: st.c2Repaired + ' words filled in', fill: C.good },
           { text: model.wordsFailed + ' words beyond help', fill: C.error }],
      C.accent);

    /* Result */
    var x3 = x2 + boxW + 30;
    if (x3 + 100 < w) {
      Draw.el('line', { x1: x2 + boxW + 6, y1: midY, x2: x3 - 4, y2: midY,
        stroke: C.rule, 'stroke-width': 2 }, svg);
      Draw.el('path', { d: 'M' + (x3 - 4) + ',' + midY + ' l-9,-5 l0,10 Z', fill: C.rule }, svg);
      Draw.text(svg, model.lost === 0 ? '✓' : '✗', {
        x: x3 + 40, y: midY + 6, 'text-anchor': 'middle',
        'font-size': 26, 'font-weight': 700, fill: model.lost === 0 ? C.good : C.error });
      var res = model.lost === 0 ? ['every frame', 'recovered']
        : [(model.badBytes || 0) + ' bytes wrong,', 'a few in each', 'of ' + model.lost + ' frames'];
      res.forEach(function (t, i) {
        Draw.text(svg, t, { x: x3 + 40, y: midY + 24 + i * 12, 'text-anchor': 'middle',
          'font-size': 10, fill: model.lost === 0 ? C.good : C.error });
      });
    }

    if (model.lost) {
      Draw.label(svg, 'a player hides the wrong bytes by interpolation, estimating each from its neighbours',
        26, h - 10, 'start', 9, C.inkSoft);
    }

    return svg;
  }

  /* One second-decoder word against the frames it reads from. A strip of
   * the frames from the word's first byte to its last (27 x D frames on), the
   * frames the first decoder marked shaded red, and a tick over every fourth
   * frame, the ones this word takes a byte from. Where a tick meets a red
   * frame the word has a marked byte; more than four and the second decoder
   * cannot fill them all.
   * model: { word, D, n, marked: [bool per frame], hits, burst } */
  function renderCircWord(model, width) {
    var w = Math.max(width || 660, 560);
    var span = (model.n - 1) * model.D + 1;
    var left = 26, cw = (w - left - 20) / span, top = 30, rowH = 16;
    var h = top + rowH + 52;
    var svg = Draw.svgRoot(w, h);
    var t0 = Math.max(0, model.word);

    Draw.label(svg, 'one word of the second decoder, and the ' + span +
      ' frames its 28 bytes are spread across (one in every fourth)', left, 14, 'start', 10, C.ink);
    for (var j = 0; j < span; j++) {
      var f = t0 + j;
      var isMarked = !!model.marked[f];
      Draw.el('rect', { x: left + j * cw, y: top, width: Math.max(1, cw - 0.6), height: rowH,
        fill: isMarked ? C.errorWash : C.grid, stroke: 'none' }, svg);
      if (j % model.D === 0) {
        Draw.el('rect', { x: left + j * cw, y: top - 7, width: Math.max(1.5, cw - 0.6), height: 6,
          fill: isMarked ? C.error : C.accent }, svg);
        if (isMarked) {
          Draw.el('rect', { x: left + j * cw - 0.5, y: top - 0.5, width: cw + 0.4, height: rowH + 1,
            fill: 'none', stroke: C.error, 'stroke-width': 1.2 }, svg);
        }
      }
    }
    var hits = Math.max(0, model.hits);
    Draw.label(svg, model.burst ? 'red: frames the first decoder marked; tick: a byte this word ' +
      'takes; this word picks up ' + hits + ' marked byte' + (hits === 1 ? '' : 's') +
      (hits > 4 ? ', more than the four it can fill' : hits ? ', no more than the four it can fill' : '')
      : 'nothing marked', left, top + rowH + 18, 'start', 10, hits > 4 ? C.error : C.inkSoft);
    return svg;
  }

  EC.Blocks = {
    renderCircWord: renderCircWord,
    renderBlocks: renderBlocks,
    renderInterleave: renderInterleave,
    renderCirc: renderCirc,
    renderBudget: renderBudget,
    renderChien: renderChien,
    cwIndex: cwIndex,
    superscript: superscript
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
