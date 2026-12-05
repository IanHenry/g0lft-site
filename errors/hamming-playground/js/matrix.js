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

  /* model: { word, labels, H, G, syndrome, ordering, highlightRow } */
  function render(model, width) {
    var size = 26, left = 128;
    var nCols = model.word.length, nRows = model.H.length;
    /* Right margin clears the longest verdict line in extended mode. */
    var w = Math.max(width || 560, left + nCols * size + 330);
    var top = 26;
    var gRows = model.G.length;
    var h = top + (gRows + 1) * size + 44 + (nRows * (size + 12)) + 66;
    var svg = Draw.svgRoot(w, h);

    /* ---- G ---- */
    Draw.label(svg, 'G  =  [ I₄ | P ]   generator', left - 10, top - 8, 'end', 10, C.inkSoft);
    model.G.forEach(function (row, r) {
      row.forEach(function (v, i) {
        cell(svg, left + i * size, top + r * size, size - 2, v, {
          fill: i < 4 ? C.paper : C.accentWash
        });
      });
    });
    Draw.label(svg, 'data', left + 2 * size, top + gRows * size + 13, 'middle', 9, C.inkSoft);
    Draw.label(svg, 'parity', left + 5.5 * size, top + gRows * size + 13, 'middle', 9, C.accent);

    /* ---- H, one row per circle, in that circle's colour ---- */
    var hTop = top + gRows * size + 40;
    Draw.label(svg, 'H   parity-check', left - 10, hTop - 8, 'end', 10, C.inkSoft);

    /* Column headings: which bit each column is. */
    model.labels.forEach(function (lab, i) {
      Draw.text(svg, lab, {
        x: left + i * size + (size - 2) / 2, y: hTop - 8, 'text-anchor': 'middle',
        'font-size': 9, fill: C.inkSoft
      });
    });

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

      Draw.text(svg, isOverall ? 'all' : 'ABC'[k], {
        x: left - 14, y: y + size * 0.68, 'text-anchor': 'end',
        'font-size': isOverall ? 10 : 13, 'font-weight': 700, fill: colour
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
    for (var q = 0; q < 3; q++) {
      Draw.text(svg, String(s[q]), {
        x: left + q * 18, y: sy + 4, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 15, 'font-weight': 700,
        fill: s[q] ? C.error : C.inkSoft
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
        : 'syndrome names a bit, overall check passes, TWO errors', {
        x: left + 150, y: sy + 4, 'font-size': 11,
        fill: (inner && !s[3]) ? C.error : C.inkSoft
      });
    } else if (model.ordering === 'positional') {
      var n = EC.Hamming.syndromeAsNumber(s);
      Draw.text(svg, n === 0
          ? '= 0, no error detected'
          : 'read as binary = ' + n + ', the position of the corrupted bit', {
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

  function describeRegion(i) {
    var key = EC.Hamming.VENN.regions[i];
    if (key.length === 1) return 'circle ' + key + ' alone';
    if (key.length === 3) return 'all three circles';
    return 'circles ' + key[0] + ' and ' + key[1] + ' only';
  }

  EC.Matrix = { render: render, describeRegion: describeRegion };
})(typeof globalThis !== 'undefined' ? globalThis : this);
