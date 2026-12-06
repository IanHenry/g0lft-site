/* Hamming Playground, G and H, and the syndrome computation.
 *
 * This panel is the bridge. Row k of H is drawn in circle k's colour, and the
 * bits it touches are the bits inside that circle. A reader who follows the
 * diagram but finds H·rᵀ opaque should be able to see the two are one
 * statement rather than be told so.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Draw = EC.Draw, Venn = EC.Venn;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  function cell(svg, x, y, size, value, opts) {
    opts = opts || {};
    Draw.el('rect', {
      x: x, y: y, width: size, height: size, rx: 2,
      fill: opts.fill || C.paper,
      stroke: opts.stroke || C.grid,
      'stroke-width': opts.strong ? 1.6 : 1
    }, svg);
    Draw.text(svg, String(value), {
      x: x + size / 2, y: y + size * 0.68, 'text-anchor': 'middle',
      'font-family': MONO, 'font-size': size * 0.46,
      'font-weight': opts.strong ? 700 : 500,
      fill: opts.ink || (value ? C.ink : C.rule)
    });
  }

  /* The generator, on its own, for the "for the curious" section. Its columns
   * are in the same order as H's, so G times H-transposed really is zero as
   * displayed (until 6 December G was always drawn data-first, beside an H
   * in Hamming's order). In the extended code each row carries the eighth
   * bit too, so G is 4 by 8 beside H's 4 by 8. model: { G, labels, ordering } */
  function renderG(model, width) {
    var size = 26, left = 128, top = model.ordering === 'positional' ? 44 : 34;
    var gRows = model.G.length, nCols = model.labels.length;
    var w = Math.max(width || 400, left + nCols * size + 40);
    var h = top + gRows * size + 30;
    var svg = Draw.svgRoot(w, h);
    Draw.label(svg, model.ordering === 'venn' ? 'G = [ I₄ | P ]' : 'G', left - 10,
      top + gRows * size / 2, 'end', 11, C.inkSoft);
    model.labels.forEach(function (lab, i) {
      Draw.text(svg, lab, { x: left + i * size + (size - 2) / 2, y: top - 8,
        'text-anchor': 'middle', 'font-size': 9, fill: C.inkSoft });
    });
    positions(svg, model, left, size, top - 20);
    model.G.forEach(function (row, r) {
      row.forEach(function (v, i) {
        cell(svg, left + i * size, top + r * size, size - 2, v, {
          fill: model.labels[i][0] === 'p' ? C.accentWash : C.paper
        });
      });
    });
    return svg;
  }

  /* model: { word, labels, H, syndrome, ordering, highlightRow } */
  function render(model, width) {
    var size = 26, left = 128;
    var nCols = model.word.length, nRows = model.H.length;
    /* Right margin clears the longest verdict line in extended mode. */
    var w = Math.max(width || 560, left + nCols * size + 330);
    var top = model.ordering === 'positional' ? 38 : 26;
    var h = top + 4 + (nRows * (size + 12)) + 66;
    var svg = Draw.svgRoot(w, h);

    /* ---- H, one row per circle, in that circle's colour ---- */
    var hTop = top + 4;
    Draw.label(svg, 'H   parity-check', left - 10, hTop - 8, 'end', 10, C.inkSoft);

    /* Column headings: which bit each column is. */
    model.labels.forEach(function (lab, i) {
      Draw.text(svg, lab, {
        x: left + i * size + (size - 2) / 2, y: hTop - 8, 'text-anchor': 'middle',
        'font-size': 9, fill: C.inkSoft
      });
    });
    positions(svg, model, left, size, hTop - 20);

    var rowH = size + 12;
    var cols = model.word.length;
    var rows = model.H.length;
    for (var k = 0; k < rows; k++) {
      var y = hTop + k * rowH;
      /* The extended code's fourth row is the overall check, which belongs to
       * no circle, so it gets the neutral ink rather than a circle colour. */
      var isOverall = k === 3;
      var colour = isOverall ? C.ink : Venn.CIRCLE[k];
      var lit = model.highlightRow === k;

      Draw.text(svg, isOverall ? 'all' : 'circle ' + Venn.NAMES[k], {
        x: left - 14, y: y + size * 0.68, 'text-anchor': 'end',
        'font-size': isOverall ? 10 : 12, 'font-weight': 700, fill: colour
      });

      for (var i = 0; i < cols; i++) {
        var inCircle = model.H[k][i] === 1;
        cell(svg, left + i * size, y, size - 2, model.H[k][i], {
          fill: inCircle ? (isOverall ? C.grid : Venn.CIRCLE_WASH[k]) : C.paper,
          stroke: inCircle ? colour : C.grid,
          strong: inCircle && lit,
          ink: inCircle ? colour : C.rule
        });

        /* The received bit beneath, so the dot product is readable as a
         * column-by-column pairing rather than an abstraction. */
        if (inCircle) {
          Draw.text(svg, String(model.word[i]), {
            x: left + i * size + (size - 2) / 2, y: y + size + 9,
            'text-anchor': 'middle', 'font-family': MONO, 'font-size': 10,
            fill: C.ink
          });
        }
      }

      /* The running XOR, written out. */
      var terms = [];
      for (var t = 0; t < cols; t++) if (model.H[k][t]) terms.push(model.word[t]);
      Draw.text(svg, terms.join(' ⊕ ') + ' = ' + model.syndrome[k], {
        x: left + cols * size + 14, y: y + size * 0.68,
        'font-family': MONO, 'font-size': 11,
        'font-weight': model.syndrome[k] ? 700 : 400,
        fill: model.syndrome[k] ? C.error : C.inkSoft
      });
    }

    /* ---- Syndrome readout ---- */
    var sy = hTop + nRows * rowH + 24;
    var s = model.syndrome;
    Draw.text(svg, 'syndrome', {
      x: left - 10, y: sy + 4, 'text-anchor': 'end', 'font-size': 10, fill: C.inkSoft
    });
    /* Printed circle 4, circle 2, circle 1 from left to right, the way a
     * binary number is written, so "read as binary" is true as displayed. */
    for (var q = 0; q < 3; q++) {
      var src = 2 - q;
      Draw.text(svg, String(s[src]), {
        x: left + q * 18, y: sy + 4, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 15, 'font-weight': 700,
        fill: s[src] ? C.error : C.inkSoft
      });
      Draw.text(svg, Venn.NAMES[src], {
        x: left + q * 18, y: sy + 18, 'text-anchor': 'middle',
        'font-size': 8, fill: C.inkSoft
      });
    }

    /* In the extended code the two checks together are the verdict: a single
     * error must break the overall parity, so a non-zero syndrome with the
     * overall check passing is the signature of two errors. */
    if (model.extended) {
      Draw.text(svg, 'overall ' + s[3], {
        x: left + 62, y: sy + 4, 'font-family': MONO, 'font-size': 12,
        'font-weight': 700, fill: s[3] ? C.error : C.inkSoft
      });
      var inner = s[0] || s[1] || s[2];
      Draw.text(svg,
        !inner && !s[3] ? 'both clean, no error detected'
        : !inner && s[3] ? 'only the overall check fails, the error is p0 itself'
        : inner && s[3] ? 'both fail, one error, at the bit named'
        : 'syndrome names a bit, overall check passes, so two errors', {
        x: left + 150, y: sy + 4, 'font-size': 11,
        fill: (inner && !s[3]) ? C.error : C.inkSoft
      });
    } else if (model.ordering === 'positional') {
      var n = EC.Hamming.syndromeAsNumber(s);
      Draw.text(svg, n === 0
          ? '= 0, no error detected'
          : 'read as a binary number (4, 2, 1) = ' + n + ', the position the decoder will flip', {
        x: left + 62, y: sy + 4, 'font-size': 11,
        fill: n ? C.error : C.inkSoft
      });
    } else {
      Draw.text(svg, model.located >= 0
          ? 'names the bit in ' + describeRegion(model.located) + ' → ' + model.labels[model.located]
          : 'all zero, no error detected', {
        x: left + 62, y: sy + 4, 'font-size': 11,
        fill: model.located >= 0 ? C.error : C.inkSoft
      });
    }

    return svg;
  }

  /* In Hamming's layout, the position of each of the seven bits, 1 to 7,
   * above its column, so "d2 is at position 5" can be checked by eye. */
  function positions(svg, model, left, size, y) {
    if (model.ordering !== 'positional') return;
    Draw.text(svg, 'position', { x: left - 10, y: y, 'text-anchor': 'end',
      'font-size': 9, fill: C.inkSoft });
    for (var i = 0; i < Math.min(7, model.labels.length); i++) {
      Draw.text(svg, String(i + 1), { x: left + i * size + (size - 2) / 2, y: y,
        'text-anchor': 'middle', 'font-size': 9, 'font-weight': 700, fill: C.ink });
    }
  }

  function describeRegion(i) {
    var key = EC.Hamming.VENN.regions[i];
    var name = function (c) { return Venn.NAMES['ABC'.indexOf(c)]; };
    if (key.length === 1) return 'circle ' + name(key) + ' alone';
    if (key.length === 3) return 'all three circles';
    return 'circles ' + name(key[0]) + ' and ' + name(key[1]) + ' only';
  }

  EC.Matrix = { render: render, renderG: renderG, describeRegion: describeRegion };
})(typeof globalThis !== 'undefined' ? globalThis : this);
