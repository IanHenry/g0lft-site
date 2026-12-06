/* Reed-Solomon, the two curve views.
 *
 * Panel 1 draws a smooth curve through points on ordinary axes. This is a
 * lie-to-children, and the tool says so: real Reed-Solomon works over a finite
 * field, where the "curve" is a scatter of dots on a grid with no smoothness
 * whatsoever.
 *
 * Panel 2 dismantles the lie deliberately. The same polynomial, the same
 * deletions, the same recovery, and a picture that has fallen apart
 * completely. The algebra survives the loss of the picture, and that transition
 * is the most valuable moment in the tool.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Draw = EC.Draw, Poly = EC.Poly;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  /* ---- Real arithmetic, for the friendly picture only -------------------- */

  function realEval(coeffs, x) {
    var y = 0;
    for (var i = coeffs.length - 1; i >= 0; i--) y = y * x + coeffs[i];
    return y;
  }

  function realInterpolate(xs, ys) {
    /* Lagrange, returned as coefficients low-order first. */
    var n = xs.length, out = new Array(n).fill(0);
    for (var i = 0; i < n; i++) {
      var basis = [1], denom = 1;
      for (var j = 0; j < n; j++) {
        if (j === i) continue;
        /* multiply basis by (x - xs[j]) */
        var next = new Array(basis.length + 1).fill(0);
        for (var d = 0; d < basis.length; d++) {
          next[d + 1] += basis[d];
          next[d] += basis[d] * (-xs[j]);
        }
        basis = next;
        denom *= (xs[i] - xs[j]);
      }
      for (var q = 0; q < basis.length; q++) out[q] += basis[q] * ys[i] / denom;
    }
    return out;
  }

  /* model: { coeffs, n, k, deleted:{i:true}, onToggle } */
  function renderReal(model, width) {
    var w = Math.max(width || 430, 360), h = 320;
    var padL = 44, padR = 18, padT = 64, padB = 46;
    var svg = Draw.svgRoot(w, h);

    var xs = [], ys = [];
    for (var i = 1; i <= model.n; i++) { xs.push(i); ys.push(realEval(model.coeffs, i)); }

    var yMin = Math.min.apply(null, ys), yMax = Math.max.apply(null, ys);
    var pad = Math.max(2, (yMax - yMin) * 0.18);
    yMin -= pad; yMax += pad;

    function X(v) { return padL + ((v - 0.4) / (model.n + 0.2 - 0.4)) * (w - padL - padR); }
    function Y(v) { return padT + (1 - (v - yMin) / (yMax - yMin)) * (h - padT - padB); }

    /* axes */
    Draw.el('line', { x1: padL, y1: h - padB, x2: w - padR, y2: h - padB,
      stroke: C.rule, 'stroke-width': 1 }, svg);
    Draw.el('line', { x1: padL, y1: padT, x2: padL, y2: h - padB,
      stroke: C.rule, 'stroke-width': 1 }, svg);

    for (var t = 1; t <= model.n; t++) {
      Draw.label(svg, String(t), X(t), h - padB + 15, 'middle', 11, C.inkSoft);
    }
    Draw.label(svg, 'sample sent', (padL + w - padR) / 2, h - 8, 'middle', 11, C.ink);

    var survivors = [];
    for (var s = 0; s < model.n; s++) if (!model.deleted[s]) survivors.push(s);
    var enough = survivors.length >= model.k;

    /* Curves are clipped to the plot, so a wrong curve that runs off the
     * scale cannot wander into the key. */
    var clipId = 'curve-clip-' + Math.random().toString(36).slice(2, 8);
    var defs = Draw.el('defs', null, svg);
    var cp = Draw.el('clipPath', { id: clipId }, defs);
    Draw.el('rect', { x: padL, y: padT - 6, width: w - padL - padR, height: h - padT - padB + 6 }, cp);

    function path(coeffs, stroke, dash) {
      var d = '';
      for (var px = 0.4; px <= model.n + 0.2; px += 0.06) {
        d += (d ? ' L' : 'M') + X(px) + ',' + Y(realEval(coeffs, px));
      }
      Draw.el('path', { d: d, fill: 'none', stroke: stroke, 'stroke-width': dash ? 1.2 : 2,
        'stroke-dasharray': dash || null, 'stroke-opacity': dash ? 0.85 : 1,
        'clip-path': 'url(#' + clipId + ')' }, svg);
    }

    if (enough) {
      /* The recovered curve is drawn from the SURVIVORS, not from the original
       * coefficients, otherwise the panel would be asserting recovery rather
       * than performing it. */
      var sx = survivors.slice(0, model.k).map(function (i) { return xs[i]; });
      var sy = survivors.slice(0, model.k).map(function (i) { return ys[i]; });
      /* A curve through only two of the survivors cannot be pinned down: show
       * one such wrong curve, faint and dashed, beside the right one. */
      if (survivors.length >= 3 && survivors.length < model.n && model.k === 3) {
        /* Through the first two survivors, missing the third by a little. */
        var wx = survivors.slice(0, 3).map(function (i) { return xs[i]; });
        var wy = survivors.slice(0, 3).map(function (i) { return ys[i]; });
        wy[2] -= (yMax - yMin) * 0.25;
        path(realInterpolate(wx, wy), C.rule, '5 4');
      }
      path(realInterpolate(sx, sy), C.accent, null);
    } else {
      /* Too few points: show WHY it fails rather than reporting that it did.
       * Every one of these curves passes through every surviving point. */
      var fx = survivors.map(function (i) { return xs[i]; });
      var fy = survivors.map(function (i) { return ys[i]; });
      var freeX = 0;
      while (fx.indexOf(freeX) !== -1) freeX--;
      [-6, -2, 2, 6].forEach(function (delta) {
        path(realInterpolate(fx.concat([freeX]), fy.concat([realEval(model.coeffs, freeX) + delta])),
          C.error, '4 3');
      });
    }

    xs.forEach(function (x, i) {
      var gone = !!model.deleted[i];
      var node = Draw.el('g', null, svg);
      if (gone) {
        Draw.el('line', { x1: X(x) - 5, y1: Y(ys[i]) - 5, x2: X(x) + 5, y2: Y(ys[i]) + 5,
          stroke: C.rule, 'stroke-width': 1.6 }, node);
        Draw.el('line', { x1: X(x) - 5, y1: Y(ys[i]) + 5, x2: X(x) + 5, y2: Y(ys[i]) - 5,
          stroke: C.rule, 'stroke-width': 1.6 }, node);
      } else {
        Draw.el('circle', { cx: X(x), cy: Y(ys[i]), r: 5.5,
          fill: C.paper, stroke: C.ink, 'stroke-width': 1.8 }, node);
      }
      Draw.el('circle', { cx: X(x), cy: Y(ys[i]), r: 13, fill: 'transparent' }, node);
      node.style.cursor = 'pointer';
      (function (idx) { node.addEventListener('click', function () { model.onToggle(idx); }); })(i);
    });

    /* A key, so the panel explains itself when it is printed on its own. */
    var lost = Object.keys(model.deleted).filter(function (k) { return model.deleted[k]; }).length;
    var ky = 16;
    Draw.el('circle', { cx: padL + 8, cy: ky - 4, r: 5.5, fill: C.paper, stroke: C.ink,
      'stroke-width': 1.8 }, svg);
    Draw.label(svg, 'arrived (' + (model.n - lost) + ')', padL + 20, ky, 'start', 11, C.ink);
    var kx = padL + 120;
    Draw.el('line', { x1: kx - 5, y1: ky - 9, x2: kx + 5, y2: ky + 1, stroke: C.rule, 'stroke-width': 1.6 }, svg);
    Draw.el('line', { x1: kx - 5, y1: ky + 1, x2: kx + 5, y2: ky - 9, stroke: C.rule, 'stroke-width': 1.6 }, svg);
    Draw.label(svg, 'lost (' + lost + ')', kx + 12, ky, 'start', 11, C.ink);
    Draw.label(svg, enough ? 'curve redrawn from the samples that arrived'
                           : 'too few samples: many curves fit',
      padL + 2, ky + 20, 'start', 11, enough ? C.accent : C.error);
    if (enough && survivors.length >= 3 && survivors.length < model.n && model.k === 3) {
      Draw.label(svg, 'dashed: one of the many curves through only two of them',
        padL + 2, ky + 34, 'start', 10, C.inkSoft);
    }

    return svg;
  }

  /* ---- The same polynomial over GF(16) ----------------------------------- */

  /* model: { F, coeffs, n, k, deleted, onToggle } */
  function renderField(model, width) {
    var F = model.F;
    var w = Math.max(width || 430, 360), h = 300;
    var padL = 44, padR = 18, padT = 18, padB = 34;
    var svg = Draw.svgRoot(w, h);
    var span = F.size;

    function X(v) { return padL + (v / (span - 1)) * (w - padL - padR); }
    function Y(v) { return padT + (1 - v / (span - 1)) * (h - padT - padB); }

    /* A grid, because there is nothing else to draw: no curve exists here. */
    for (var g = 0; g < span; g += 1) {
      var light = g % 4 !== 0;
      Draw.el('line', { x1: X(g), y1: padT, x2: X(g), y2: h - padB,
        stroke: light ? C.grid : C.rule, 'stroke-width': 1 }, svg);
      Draw.el('line', { x1: padL, y1: Y(g), x2: w - padR, y2: Y(g),
        stroke: light ? C.grid : C.rule, 'stroke-width': 1 }, svg);
    }
    for (var lab = 0; lab < span; lab += 4) {
      Draw.label(svg, String(lab), X(lab), h - padB + 14, 'middle', 8, C.inkSoft);
      Draw.label(svg, String(lab), padL - 8, Y(lab) + 3, 'end', 8, C.inkSoft);
    }
    Draw.label(svg, 'x  (field element)', (padL + w - padR) / 2, h - 6, 'middle', 9, C.inkSoft);
    Draw.text(svg, 'p(x)', {
      transform: 'translate(13,' + ((padT + h - padB) / 2) + ') rotate(-90)',
      'text-anchor': 'middle', 'font-size': 9, fill: C.inkSoft
    });

    for (var i = 0; i < model.n; i++) {
      var x = F.alpha(i);
      var y = Poly.evaluate(F, model.coeffs, x);
      var gone = !!model.deleted[i];
      var node = Draw.el('g', null, svg);

      if (gone) {
        Draw.el('line', { x1: X(x) - 5, y1: Y(y) - 5, x2: X(x) + 5, y2: Y(y) + 5,
          stroke: C.rule, 'stroke-width': 1.6 }, node);
        Draw.el('line', { x1: X(x) - 5, y1: Y(y) + 5, x2: X(x) + 5, y2: Y(y) - 5,
          stroke: C.rule, 'stroke-width': 1.6 }, node);
      } else {
        Draw.el('circle', { cx: X(x), cy: Y(y), r: 5.5,
          fill: C.accent, stroke: C.accent, 'stroke-width': 1.5 }, node);
      }
      Draw.el('circle', { cx: X(x), cy: Y(y), r: 12, fill: 'transparent' }, node);
      node.style.cursor = 'pointer';
      (function (idx) { node.addEventListener('click', function () { model.onToggle(idx); }); })(i);
    }

    return svg;
  }

  EC.Curve = {
    realEval: realEval,
    realInterpolate: realInterpolate,
    renderReal: renderReal,
    renderField: renderField
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
