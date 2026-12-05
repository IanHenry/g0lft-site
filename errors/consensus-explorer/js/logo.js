/* Consensus Explorer, SVG rendering.
 *
 * Covers the sequence logo and, because a composite export is needed
 * and for everything to be SVG rather than canvas, the copies and consensus
 * panels too. All three share one geometry so their columns line up vertically
 * when stacked, which is what makes the composite figure readable.
 *
 * Everything is drawn with presentation attributes rather than CSS classes.
 * External stylesheets are not applied when an SVG is rasterised through an
 * Image for PNG export, so a class-styled figure exports as unstyled black.
 * This is the palette source of truth for the whole app suite.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Noise = EC.Noise;
  var NS = 'http://www.w3.org/2000/svg';

  /* Restrained and print-safe. The three logo character colours separate in
   * greyscale by lightness (roughly 11%, 34%, 58%) as well as by hue, and in
   * any case the glyph itself already says whether it is a letter or a digit, * the colour is reinforcement, never the only carrier of meaning. */
  var C = {
    ink: '#1a1f24',
    inkSoft: '#5a6672',
    rule: '#ccd4da',
    grid: '#e8edf1',
    paper: '#ffffff',
    accent: '#1c5d7a',
    error: '#a32b2b',
    errorWash: '#f6e4e4',
    letter: '#1a1f24',
    digit: '#1c5d7a',
    other: '#8a949e'
  };

  /* Concrete family names first: generic and ui-* families do not always
   * resolve when the SVG is rasterised for PNG export. */
  var MONO = 'Consolas, "DejaVu Sans Mono", "Liberation Mono", "Courier New", monospace';
  var SANS = '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif';

  function el(name, attrs, parent) {
    var node = document.createElementNS(NS, name);
    if (attrs) for (var k in attrs) if (attrs[k] !== null && attrs[k] !== undefined) {
      node.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function text(parent, str, attrs) {
    var node = el('text', attrs, parent);
    node.textContent = str;
    return node;
  }

  function charColour(ch) {
    if (ch >= 'A' && ch <= 'Z') return C.letter;
    if (ch >= '0' && ch <= '9') return C.digit;
    return C.other;
  }

  /* ---- Glyph metrics ----------------------------------------------------
   *
   * True ink extents, via canvas actualBoundingBox*. NOT SVGTextElement
   * getBBox(), which returns the font's layout box, ascent-to-descent by
   * advance width, identical for every character in a monospace face. Scaling
   * that box onto a stack band leaves the ~38% of it that is leading and
   * descender space empty, so every letter draws around 62% of the height its
   * axis claims, and Q alone reaches lower than the rest because it is the one
   * character using the descender region.
   *
   * On a figure whose entire job is reading heights off an axis, that
   * understates every value in the article. Measured ink is what makes the
   * axis honest.
   *
   * Cached; at most 37 measurements (space is drawn as a token, not a glyph).
   */
  var metricCache = {};
  var measureCtx = null;
  var REF_SIZE = 100;

  function glyphBox(ch) {
    if (metricCache[ch]) return metricCache[ch];

    if (!measureCtx) {
      measureCtx = document.createElement('canvas').getContext('2d');
    }
    measureCtx.font = '700 ' + REF_SIZE + 'px ' + MONO;
    var m = measureCtx.measureText(ch);

    var box;
    if (m && typeof m.actualBoundingBoxAscent === 'number' &&
        typeof m.actualBoundingBoxRight === 'number') {
      /* Ascent and Left are measured positive away from the origin, so both
       * are negated to give a top-left corner in SVG's y-down coordinates. */
      var left = -m.actualBoundingBoxLeft;
      var right = m.actualBoundingBoxRight;
      var top = -m.actualBoundingBoxAscent;
      var bottom = m.actualBoundingBoxDescent;
      box = { x: left, y: top, width: right - left, height: bottom - top };
    } else {
      /* Pre-2017 fallback. Cap height and advance as fractions of em, which is
       * what the old code was effectively assuming anyway. */
      box = { x: 0, y: -0.72 * REF_SIZE, width: 0.6 * REF_SIZE, height: 0.72 * REF_SIZE };
    }

    if (!(box.width > 0) || !(box.height > 0)) box = null;
    metricCache[ch] = box;
    return box;
  }

  /* ---- Geometry ---------------------------------------------------------
   * One column width shared by all three panels.
   */
  function geometry(nCols, availWidth) {
    var left = 58, right = 16;
    var usable = Math.max(140, (availWidth || 900) - left - right);
    var colW = nCols > 0 ? usable / nCols : usable;

    /* Capped at 22 rather than wider. The logo wants roomy columns for the
     * stretched glyphs, the copies and consensus rows want tight ones so they
     * read as text, and all three must share a column width to stay in
     * register when stacked. 22 is the compromise. */
    colW = Math.max(10, Math.min(22, colW));
    return {
      left: left,
      right: right,
      colW: colW,
      nCols: nCols,
      width: left + right + colW * nCols,
      fontSize: Math.min(17, Math.max(8, colW * 1.25))
    };
  }

  function svgRoot(width, height) {
    var svg = el('svg', {
      xmlns: NS,
      width: width,
      height: height,
      viewBox: '0 0 ' + width + ' ' + height,
      'font-family': SANS
    });
    el('rect', { x: 0, y: 0, width: width, height: height, fill: C.paper }, svg);
    return svg;
  }

  /* ---- Sequence logo ----------------------------------------------------
   *
   * The y axis is fixed at 0 to log2(38) and never scales to the data. Figure 2
   * compares two panels at different copy counts, and an auto-scaled axis would
   * destroy that comparison while leaving each panel looking perfectly fine.
   */
  function drawLogo(parent, model, geo, y0, opts) {
    opts = opts || {};
    var plotH = opts.plotH || 210;
    var padTop = 10, padBottom = 28;
    var g = el('g', { transform: 'translate(0,' + y0 + ')' }, parent);
    var maxBits = model.maxBits;
    var perBit = plotH / maxBits;
    var baseline = padTop + plotH;

    /* Gridlines and axis, one per bit. */
    for (var b = 0; b <= Math.floor(maxBits); b++) {
      var y = baseline - b * perBit;
      el('line', {
        x1: geo.left, y1: y, x2: geo.left + geo.colW * geo.nCols, y2: y,
        stroke: b === 0 ? C.rule : C.grid, 'stroke-width': 1
      }, g);
      text(g, String(b), {
        x: geo.left - 8, y: y + 4, 'text-anchor': 'end',
        'font-size': 10, fill: C.inkSoft
      });
    }

    /* The ceiling is 5.25, not 5, label it explicitly so the axis cannot be
     * misread as running to a round number. */
    var yMax = baseline - maxBits * perBit;
    el('line', {
      x1: geo.left, y1: yMax, x2: geo.left + geo.colW * geo.nCols, y2: yMax,
      stroke: C.rule, 'stroke-width': 1, 'stroke-dasharray': '3 3'
    }, g);
    text(g, maxBits.toFixed(2), {
      x: geo.left - 8, y: yMax + 4, 'text-anchor': 'end',
      'font-size': 10, fill: C.inkSoft, 'font-weight': 600
    });

    el('line', {
      x1: geo.left, y1: padTop, x2: geo.left, y2: baseline,
      stroke: C.rule, 'stroke-width': 1
    }, g);

    text(g, 'Information (bits)', {
      transform: 'translate(14,' + (padTop + plotH / 2) + ') rotate(-90)',
      'text-anchor': 'middle', 'font-size': 11, fill: C.ink
    });

    /* Stacks, most frequent character at the top. */
    model.columns.forEach(function (col, i) {
      var x = geo.left + i * geo.colW;
      var yTop = baseline - col.bits * perBit;
      var cursor = yTop;

      col.stack.forEach(function (item) {
        var h = item.height * perBit;
        if (h < 0.4) return;                       /* below a printable hairline */
        var w = geo.colW * 0.86;
        var x0 = x + (geo.colW - w) / 2;

        if (item.ch === ' ') {
          /* A space has no glyph to stretch, so it gets a token instead. Kept
           * deliberately quiet: a confidently-known space is the least
           * interesting thing in the figure, and an outlined full-height box
           * both dominates the picture and reads as absence rather than as a
           * character. A pale fill recedes while still occupying its height. */
          el('rect', {
            x: x0, y: cursor + 1, width: w, height: Math.max(1, h - 2),
            fill: C.grid, stroke: C.rule, 'stroke-width': 0.5
          }, g);
        } else {
          var box = glyphBox(item.ch);
          if (box) {
            var sx = w / box.width;
            var sy = h / box.height;
            var t = 'translate(' + x0 + ',' + cursor + ') scale(' + sx + ',' + sy + ') ' +
              'translate(' + (-box.x) + ',' + (-box.y) + ')';
            text(g, item.ch, {
              x: 0, y: 0, transform: t,
              'font-family': MONO, 'font-size': 100, 'font-weight': 700,
              fill: charColour(item.ch)
            });
          }
        }
        cursor += h;
      });

      /* Position ticks every fifth column, plus the first. Anything denser
       * collides at narrow column widths, and a "1, 2, 4, 6" sequence reads
       * as a mistake. */
      if (i === 0 || (i + 1) % 5 === 0) {
        text(g, String(i + 1), {
          x: x + geo.colW / 2, y: baseline + 13,
          'text-anchor': 'middle', 'font-size': 9, fill: C.inkSoft
        });
      }
    });

    return padTop + plotH + padBottom;
  }

  /* ---- Copies panel -----------------------------------------------------
   * Original above, received below, always together, never the received rows
   * alone. Characters differing from the consensus are marked by colour AND a
   * wash box, so the marking survives a mono print run.
   */
  function drawCopies(parent, state, model, geo, y0) {
    var g = el('g', { transform: 'translate(0,' + y0 + ')' }, parent);
    var rowH = Math.max(15, geo.fontSize + 4);
    var y = 12;

    function row(label, chars, opts) {
      var cy = y + rowH * 0.72;
      text(g, label, {
        x: geo.left - 10, y: cy, 'text-anchor': 'end',
        'font-size': 9, fill: C.inkSoft
      });
      chars.forEach(function (ch, i) {
        var x = geo.left + i * geo.colW;
        var differs = opts.mark && opts.mark(ch, i);
        if (differs) {
          el('rect', {
            x: x, y: y, width: geo.colW, height: rowH, fill: C.errorWash
          }, g);
        }
        var isGap = ch === Noise.GAP;
        text(g, isGap ? '·' : ch, {
          x: x + geo.colW / 2, y: cy, 'text-anchor': 'middle',
          'font-family': MONO, 'font-size': geo.fontSize,
          'font-weight': opts.bold ? 600 : 400,
          fill: isGap ? C.other : (differs ? C.error : (opts.fill || C.ink))
        });
        if (differs) {
          el('line', {
            x1: x + 1, y1: y + rowH - 1.5, x2: x + geo.colW - 1, y2: y + rowH - 1.5,
            stroke: C.error, 'stroke-width': 1.2
          }, g);
        }
      });
      y += rowH;
    }

    if (state.originalRow) {
      row('SENT', state.originalRow, { fill: C.accent, bold: true, mark: null });
      el('line', {
        x1: geo.left, y1: y + 2, x2: geo.left + geo.colW * geo.nCols, y2: y + 2,
        stroke: C.rule, 'stroke-width': 1
      }, g);
      y += 6;
    }

    state.rows.forEach(function (chars, r) {
      row(String(r + 1), chars, {
        mark: function (ch, i) {
          var cons = model.columns[i] ? model.columns[i].consensus : null;
          return cons !== null && ch !== cons;
        }
      });
    });

    return y + 8;
  }

  /* ---- Consensus panel --------------------------------------------------
   * Each character shaded by its column's information content: pale where the
   * reconstruction is weak, solid where it is strong.
   */
  function drawConsensus(parent, model, geo, y0) {
    var g = el('g', { transform: 'translate(0,' + y0 + ')' }, parent);
    var rowH = Math.max(22, geo.fontSize + 12);
    var y = 10;

    text(g, 'CONSENSUS', {
      x: geo.left - 10, y: y + rowH * 0.7, 'text-anchor': 'end',
      'font-size': 9, fill: C.inkSoft
    });

    model.columns.forEach(function (col, i) {
      var x = geo.left + i * geo.colW;
      var ch = col.consensus;
      if (ch === null) {
        el('line', {
          x1: x + geo.colW * 0.25, y1: y + rowH * 0.5,
          x2: x + geo.colW * 0.75, y2: y + rowH * 0.5,
          stroke: C.other, 'stroke-width': 1
        }, g);
        return;
      }
      var strength = model.maxBits > 0 ? col.bits / model.maxBits : 0;
      text(g, ch, {
        x: x + geo.colW / 2, y: y + rowH * 0.7, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': Math.min(22, geo.colW * 1.05),
        'font-weight': 700, fill: C.ink,
        'fill-opacity': (0.22 + 0.78 * strength).toFixed(3)
      });
    });

    return y + rowH + 6;
  }

  /* ---- Composition ------------------------------------------------------ */

  function caption(parent, str, geo, y0) {
    var g = el('g', { transform: 'translate(0,' + y0 + ')' }, parent);
    text(g, str, { x: geo.left, y: 10, 'font-size': 10, fill: C.inkSoft });
    return 20;
  }

  /* which: 'logo' | 'composite' */
  function render(which, state, model, availWidth) {
    var geo = geometry(model.columns.length, availWidth);
    var parts = [];
    var height = 0;

    var probe = svgRoot(geo.width, 10);   /* replaced once height is known */

    if (which === 'composite') {
      height += drawCopies(probe, state, model, geo, height);
    }
    height += drawLogo(probe, model, geo, height, {});
    if (which === 'composite') {
      height += drawConsensus(probe, model, geo, height);
    }
    height += caption(probe, state.captionText || '', geo, height);

    probe.setAttribute('height', height);
    probe.setAttribute('viewBox', '0 0 ' + geo.width + ' ' + height);
    probe.querySelector('rect').setAttribute('height', height);
    return { svg: probe, geo: geo, height: height };
  }

  EC.Logo = {
    PALETTE: C,
    MONO: MONO,
    SANS: SANS,
    geometry: geometry,
    svgRoot: svgRoot,
    drawLogo: drawLogo,
    drawCopies: drawCopies,
    drawConsensus: drawConsensus,
    render: render,
    charColour: charColour
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
