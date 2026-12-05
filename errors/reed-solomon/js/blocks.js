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

  /* model: { F, n, k, sent, received, erasures:{i:true}, corrupted:{i:true},
   *          result, onErase, onCorrupt } */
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
    var h = top + cellH + 74;
    var svg = Draw.svgRoot(w, h);

    Draw.label(svg, 'data', left + (model.k / 2) * cw, 16, 'middle', 9, C.inkSoft);
    Draw.label(svg, 'parity', left + (model.k + (n - model.k) / 2) * cw, 16, 'middle', 9, C.accent);

    /* The data/parity boundary, so the systematic layout is visible rather
     * than described. */
    Draw.el('line', {
      x1: left + model.k * cw, y1: top - 8, x2: left + model.k * cw, y2: top + cellH + 8,
      stroke: C.rule, 'stroke-width': 1, 'stroke-dasharray': '3 3'
    }, svg);

    for (var i = 0; i < n; i++) {
      var isParity = i >= model.k;
      var erased = !!model.erasures[i];
      var corrupt = !!model.corrupted[i];
      var found = model.result && model.result.positions &&
                  model.result.positions.indexOf(i) !== -1;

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

      var v = model.received[i];
      if (terse) {
        /* nothing legible fits; the cell's own colour carries the state */
      } else if (erased) {
        Draw.text(node, '?', {
          x: left + i * cw + (cw - 2) / 2, y: top + 25, 'text-anchor': 'middle',
          'font-family': MONO, 'font-size': 16, 'font-weight': 700, fill: C.inkSoft
        });
      } else {
        Draw.text(node, v.toString(16).toUpperCase(), {
          x: left + i * cw + (cw - 2) / 2, y: top + 18, 'text-anchor': 'middle',
          'font-family': MONO, 'font-size': 13, 'font-weight': 700, fill: ink
        });
        var p = F.asPower(v);
        Draw.text(node, p === null ? '0' : 'α' + superscript(p), {
          x: left + i * cw + (cw - 2) / 2, y: top + 32, 'text-anchor': 'middle',
          'font-size': 9, fill: C.inkSoft
        });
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
        Draw.label(svg, String(i), left + i * cw + (cw - 2) / 2, top + cellH + 22,
          'middle', 8, C.inkSoft);
      }

      node.style.cursor = 'pointer';
      (function (idx) {
        node.addEventListener('click', function (ev) {
          if (ev.shiftKey) model.onCorrupt(idx); else model.onErase(idx);
        });
      })(i);
    }

    Draw.label(svg, 'click to erase · shift-click to corrupt',
      left, top + cellH + 44, 'start', 9, C.inkSoft);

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
  function renderBudget(model, width) {
    var nsym = model.n - model.k;
    var errors = model.errorCount, erasures = model.erasureCount;
    var spent = 2 * errors + erasures;
    var over = spent > nsym;

    var w = Math.max(width || 520, 420), h = 76;
    var svg = Draw.svgRoot(w, h);
    var left = 8, barW = w - 16, barH = 24, top = 26;
    var unit = barW / nsym;

    Draw.text(svg, '2 × ' + errors + ' error' + (errors === 1 ? '' : 's') +
      '  +  ' + erasures + ' erasure' + (erasures === 1 ? '' : 's') +
      '  =  ' + spent + '   of ' + nsym + ' parity symbols', {
      x: left, y: 16, 'font-size': 11, 'font-weight': 600,
      fill: over ? C.error : C.ink
    });

    Draw.el('rect', { x: left, y: top, width: barW, height: barH, rx: 3,
      fill: C.paper, stroke: C.rule, 'stroke-width': 1 }, svg);

    var used = Math.min(spent, nsym);
    if (used > 0) {
      Draw.el('rect', { x: left, y: top, width: used * unit, height: barH, rx: 3,
        fill: over ? C.errorWash : C.goodWash,
        stroke: over ? C.error : C.good, 'stroke-width': 1.4 }, svg);
    }
    for (var t = 1; t < nsym; t++) {
      Draw.el('line', { x1: left + t * unit, y1: top, x2: left + t * unit, y2: top + barH,
        stroke: C.rule, 'stroke-width': 1 }, svg);
    }

    Draw.text(svg, over
        ? 'over budget, beyond what the code can promise'
        : (spent === nsym ? 'exactly at the limit, still exact'
                          : (nsym - spent) + ' symbol' + (nsym - spent === 1 ? '' : 's') + ' of headroom'), {
      x: left, y: top + barH + 16, 'font-size': 10,
      fill: over ? C.error : C.inkSoft
    });

    return svg;
  }

  /* ---- Chien search ------------------------------------------------------
   * Genuinely visual, and the moment the reader sees the code FIND the errors
   * rather than being told it did. Berlekamp-Massey gets its input and output
   * shown and nothing else, it is iterative with no natural picture, and
   * animating it would produce noise.
   */
  function renderChien(model, width) {
    var steps = model.steps || [];
    var n = model.n;
    var cw = Math.max(22, Math.min(44, (width || 640) / n));
    var left = 58, top = 26, plotH = 76;
    var w = left + n * cw + 20, h = top + plotH + 44;
    var svg = Draw.svgRoot(w, h);

    Draw.label(svg, 'Λ(α⁻ⁱ)', left - 10, top + plotH / 2, 'end', 9, C.inkSoft);
    Draw.el('line', { x1: left, y1: top + plotH, x2: left + n * cw, y2: top + plotH,
      stroke: C.rule, 'stroke-width': 1 }, svg);

    var maxV = 1;
    steps.forEach(function (s) { if (s.value > maxV) maxV = s.value; });

    for (var i = 0; i < n; i++) {
      var s = steps[i];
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
      Draw.label(svg, String(i), x + (cw - 2) / 2, top + plotH + 14, 'middle', 8, C.inkSoft);
    }

    /* The sweeping pointer. */
    if (model.upto >= 0 && model.upto < n) {
      var px = left + model.upto * cw + (cw - 2) / 2;
      Draw.el('path', {
        d: 'M' + px + ',' + (top - 6) + ' l-5,-8 l10,0 Z', fill: C.accent
      }, svg);
    }

    Draw.label(svg, 'evaluate the error locator at every position, where it vanishes, that symbol is wrong',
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
    var w = left + total * cw + 20;
    var h = top + rowH + gap + B * (rowH + 4) + 46;
    var svg = Draw.svgRoot(w, h);

    /* The stream as sent. */
    Draw.label(svg, 'sent', left - 10, top + 11, 'end', 9, C.inkSoft);
    for (var i = 0; i < total; i++) {
      var inBurst = i >= model.start && i < model.start + model.length;
      Draw.el('rect', {
        x: left + i * cw, y: top, width: Math.max(1, cw - 1), height: rowH,
        fill: inBurst ? C.error : (model.interleaved ? blockTint(i % B) : blockTint(Math.floor(i / n))),
        stroke: 'none'
      }, svg);
    }
    Draw.label(svg, model.interleaved
        ? 'symbols sent round-robin: block 0, block 1, block 2, block 3, block 0 …'
        : 'blocks sent one after another',
      left, top + rowH + 13, 'start', 9, C.inkSoft);

    /* The blocks after the receiver reassembles them. */
    var y0 = top + rowH + gap;
    for (var b = 0; b < B; b++) {
      var r = model.results[b];
      var y = y0 + b * (rowH + 4);
      Draw.label(svg, 'block ' + b, left - 10, y + 11, 'end', 9, C.inkSoft);

      for (var s = 0; s < n; s++) {
        var damaged = r.received[s] !== r.sent[s];
        Draw.el('rect', {
          x: left + s * (cw * B), y: y, width: Math.max(2, cw * B - 2), height: rowH,
          fill: damaged ? C.error : blockTint(b), stroke: 'none'
        }, svg);
      }

      Draw.text(svg, r.exact
          ? '✓ ' + r.damaged + ' damaged, recovered'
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
    var w = Math.max(width || 660, 560), h = 208;
    var svg = Draw.svgRoot(w, h);
    var boxW = 150, boxH = 56, gap = 96;
    var x1 = 26, x2 = x1 + boxW + gap, top = 52;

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
      { x: x1 + boxW / 2, y: top - 22, 'text-anchor': 'middle',
        'font-size': 11, 'font-weight': 600, fill: C.error });
    Draw.el('path', { d: 'M' + (x1 + boxW / 2) + ',' + (top - 16) + ' l-5,-8 l10,0 Z',
      fill: C.error, transform: 'rotate(180 ' + (x1 + boxW / 2) + ',' + (top - 12) + ')' }, svg);

    stage(x1, 'C1', 'RS(32,28), repairs one, or refuses', [
      { text: model.stats.c1Clean + ' clean' },
      { text: model.stats.c1Repaired + ' repaired', fill: C.good },
      { text: model.stats.c1Flagged + ' flagged',
        fill: model.stats.c1Flagged ? C.accent : C.inkSoft }
    ], C.ink);

    /* The handoff. */
    var midY = top + boxH / 2;
    Draw.el('line', { x1: x1 + boxW + 6, y1: midY, x2: x2 - 12, y2: midY,
      stroke: C.accent, 'stroke-width': 2 }, svg);
    Draw.el('path', { d: 'M' + (x2 - 12) + ',' + midY + ' l-9,-5 l0,10 Z', fill: C.accent }, svg);
    Draw.text(svg, 'erasure flags', { x: (x1 + boxW + x2) / 2, y: midY - 9,
      'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: C.accent });
    Draw.text(svg, 'location known,', { x: (x1 + boxW + x2) / 2, y: midY + 15,
      'text-anchor': 'middle', 'font-size': 9, fill: C.inkSoft });
    Draw.text(svg, 'value unknown', { x: (x1 + boxW + x2) / 2, y: midY + 26,
      'text-anchor': 'middle', 'font-size': 9, fill: C.inkSoft });

    stage(x2, 'C2', 'RS(28,24), fills 4 flagged bytes', [
      { text: model.stats.c2Clean + ' clean' },
      { text: model.stats.c2Repaired + ' repaired', fill: C.good },
      { text: model.stats.c2Failed + ' beyond help',
        fill: model.stats.c2Failed ? C.error : C.inkSoft }
    ], C.accent);

    /* Result */
    var x3 = x2 + boxW + gap;
    if (x3 + 120 < w) {
      Draw.el('line', { x1: x2 + boxW + 6, y1: midY, x2: x3 - 12, y2: midY,
        stroke: C.rule, 'stroke-width': 2 }, svg);
      Draw.el('path', { d: 'M' + (x3 - 12) + ',' + midY + ' l-9,-5 l0,10 Z', fill: C.rule }, svg);
      Draw.text(svg, model.lost === 0 ? '✓' : '✗', {
        x: x3 + 30, y: midY + 6, 'text-anchor': 'middle',
        'font-size': 26, 'font-weight': 700, fill: model.lost === 0 ? C.good : C.error });
      Draw.text(svg, model.lost === 0 ? 'every frame' : model.lost + ' frames lost', {
        x: x3 + 30, y: midY + 24, 'text-anchor': 'middle',
        'font-size': 10, fill: model.lost === 0 ? C.good : C.error });
      if (model.lost === 0) {
        Draw.text(svg, 'recovered', { x: x3 + 30, y: midY + 36, 'text-anchor': 'middle',
          'font-size': 10, fill: C.good });
      }
    }

    Draw.label(svg, 'delays between the stages spread a burst across many C2 words: ' +
      '28 lines, 4 frames apart, up to 108 frames', 26, h - 10, 'start', 9, C.inkSoft);

    return svg;
  }

  EC.Blocks = {
    renderBlocks: renderBlocks,
    renderInterleave: renderInterleave,
    renderCirc: renderCirc,
    renderBudget: renderBudget,
    renderChien: renderChien,
    superscript: superscript
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
