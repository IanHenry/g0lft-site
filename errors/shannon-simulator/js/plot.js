/* Shannon Channel Simulator, a small plotting helper.
 *
 * Linear and logarithmic axes, several series, point markers and annotations.
 * Deliberately minimal: everything is drawn with presentation attributes so it
 * survives rasterisation for PNG export, and the palette is the one shared
 * across the whole app suite.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Draw = EC.Draw;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  var SERIES = ['#1a1f24', '#1c5d7a', '#a06010', '#4a2d6b', '#2c6b4f', '#a32b2b'];

  /* cfg: { width, height, xLabel, yLabel, xMin, xMax, yMin, yMax, logY,
   *        series: [{ name, points:[[x,y]], colour, dash, width }],
   *        markers: [{ x, y, label, colour }],
   *        rules:   [{ x|y, label, colour, dash }],
   *        xTicks, yTicks }
   */
  function chart(cfg) {
    var w = cfg.width || 560, h = cfg.height || 300;
    var L = cfg.left || 62, R = 18, T = 18, B = 52;
    var svg = Draw.svgRoot(w, h);

    var plotW = w - L - R, plotH = h - T - B;

    function fx(x) { return L + ((x - cfg.xMin) / (cfg.xMax - cfg.xMin)) * plotW; }
    /* No clamping. A value below the bottom of a log axis lands below the
     * plot, and the series drawing below stops the line at the axis. Clamping
     * it to the bottom drew a flat run along the axis that looked like an
     * error floor the codes do not have. */
    function fy(y) {
      if (cfg.logY) {
        var lo = Math.log10(cfg.yMin), hi = Math.log10(cfg.yMax);
        var v = y > 0 ? Math.log10(y) : -Infinity;
        return T + (1 - (v - lo) / (hi - lo)) * plotH;
      }
      return T + (1 - (y - cfg.yMin) / (cfg.yMax - cfg.yMin)) * plotH;
    }

    /* A marker: an open or filled circle, or a square for a figure taken
     * from the literature rather than computed or measured here. */
    function shape(m, x, y) {
      var colour = m.colour || C.accent, rr = m.r || 5.5;
      if (m.shape === 'square') {
        Draw.el('rect', { x: x - rr, y: y - rr, width: 2 * rr, height: 2 * rr,
          fill: m.fill || C.paper, stroke: colour, 'stroke-width': 2.6 }, svg);
      } else {
        Draw.el('circle', { cx: x, cy: y, r: rr,
          fill: m.fill || C.paper, stroke: colour, 'stroke-width': 2.6 }, svg);
      }
    }

    /* gridlines */
    (cfg.xTicks || []).forEach(function (t) {
      Draw.el('line', { x1: fx(t), y1: T, x2: fx(t), y2: T + plotH,
        stroke: C.grid, 'stroke-width': 1 }, svg);
      Draw.label(svg, cfg.xTickFormat ? cfg.xTickFormat(t) : formatTick(t),
        fx(t), T + plotH + 18, 'middle', 12, C.inkSoft);
    });
    (cfg.yTicks || []).forEach(function (t) {
      Draw.el('line', { x1: L, y1: fy(t), x2: L + plotW, y2: fy(t),
        stroke: C.grid, 'stroke-width': 1 }, svg);
      Draw.label(svg, cfg.logY ? expTick(t) : formatTick(t),
        L - 8, fy(t) + 4.5, 'end', 12, C.inkSoft);
    });

    /* axes */
    Draw.el('line', { x1: L, y1: T + plotH, x2: L + plotW, y2: T + plotH,
      stroke: C.rule, 'stroke-width': 1 }, svg);
    Draw.el('line', { x1: L, y1: T, x2: L, y2: T + plotH,
      stroke: C.rule, 'stroke-width': 1 }, svg);

    if (cfg.xLabel) {
      Draw.label(svg, cfg.xLabel, L + plotW / 2, h - 9, 'middle', 13, C.ink);
    }
    if (cfg.yLabel) {
      Draw.text(svg, cfg.yLabel, {
        transform: 'translate(15,' + (T + plotH / 2) + ') rotate(-90)',
        'text-anchor': 'middle', 'font-size': 13, fill: C.ink
      });
    }

    /* reference rules, drawn under the data */
    (cfg.rules || []).forEach(function (r) {
      if (r.x !== undefined) {
        Draw.el('line', { x1: fx(r.x), y1: T, x2: fx(r.x), y2: T + plotH,
          stroke: r.colour || C.error, 'stroke-width': 1.6,
          'stroke-dasharray': r.dash || '5 3' }, svg);
        /* r.labelY (data units) and r.labelAnchor 'end' move the label down
         * the line or to its left, where the top right is taken. */
        if (r.label) {
          var left = r.labelAnchor === 'end';
          Draw.text(svg, r.label, { x: fx(r.x) + (left ? -6 : 6),
            y: r.labelY === undefined ? T + 14 : fy(r.labelY),
            'text-anchor': left ? 'end' : 'start',
            'font-size': 12, 'font-weight': 600, fill: r.colour || C.error });
        }
      } else {
        Draw.el('line', { x1: L, y1: fy(r.y), x2: L + plotW, y2: fy(r.y),
          stroke: r.colour || C.error, 'stroke-width': 1.6,
          'stroke-dasharray': r.dash || '5 3' }, svg);
        if (r.label) {
          Draw.text(svg, r.label, { x: L + 8, y: fy(r.y) - 6,
            'font-size': 12, 'font-weight': 600, fill: r.colour || C.error });
        }
      }
    });

    /* series: each run of points inside the plot is one piece of path. Where
     * the curve leaves through the top or bottom, the piece is carried to the
     * edge (interpolated on screen, which is how the line between the two
     * samples is drawn anyway) and stops there. */
    (cfg.series || []).forEach(function (s, i) {
      var colour = s.colour || SERIES[i % SERIES.length];
      var top = T, bottom = T + plotH;
      var d = '', prev = null;
      function inside(q) { return isFinite(q[1]) && q[1] >= top - 0.5 && q[1] <= bottom + 0.5; }
      function edge(a, b) {
        var yE = (b[1] < top || a[1] < top) ? top : bottom;
        if (!isFinite(a[1]) || !isFinite(b[1])) return null;
        var f = (yE - a[1]) / (b[1] - a[1]);
        return [a[0] + f * (b[0] - a[0]), yE];
      }
      s.points.forEach(function (p) {
        if (p[1] === null || (!cfg.logY && !isFinite(p[1]))) { prev = null; return; }
        var q = [fx(p[0]), fy(p[1])];
        if (inside(q)) {
          if (prev && !inside(prev)) {
            var e1 = edge(prev, q);
            d += (d ? ' ' : '') + 'M' + (e1 ? e1[0] + ',' + e1[1] + ' L' : '') + q[0] + ',' + q[1];
          } else if (prev) {
            d += ' L' + q[0] + ',' + q[1];
          } else {
            d += (d ? ' ' : '') + 'M' + q[0] + ',' + q[1];
          }
        } else if (prev && inside(prev)) {
          var e2 = edge(prev, q);
          if (e2) d += ' L' + e2[0] + ',' + e2[1];
        }
        prev = q;
      });
      Draw.el('path', { d: d, fill: 'none', stroke: colour,
        'stroke-width': s.width || 2.8, 'stroke-dasharray': s.dash || null }, svg);
    });

    /* notes: text on the chart with no mark, at data coordinates */
    (cfg.notes || []).forEach(function (n) {
      Draw.text(svg, n.text, { x: fx(n.x), y: fy(n.y), 'text-anchor': n.anchor || 'start',
        'font-size': 12, 'font-style': 'italic', fill: n.colour || C.inkSoft });
    });

    /* markers */
    (cfg.markers || []).forEach(function (m) {
      var colour = m.colour || C.accent;
      shape(m, fx(m.x), fy(m.y));
      /* A label set away from its point, joined to it by a thin line, where
       * the space beside the point is taken. */
      if (m.label && m.labelAt) {
        var lx2 = fx(m.labelAt.x), ly2 = fy(m.labelAt.y);
        Draw.el('line', { x1: fx(m.x), y1: fy(m.y), x2: lx2 - 3, y2: ly2 - 4,
          stroke: colour, 'stroke-width': 1 }, svg);
        Draw.text(svg, m.label, { x: lx2, y: ly2, 'text-anchor': 'start',
          'font-size': 12, 'font-weight': 600, fill: m.labelColour || C.ink });
      } else if (m.label) {
        /* m.dx moves the label sideways, in pixels, where it has to be
         * pulled clear of something. */
        Draw.text(svg, m.label, {
          x: fx(m.x) + (m.anchor === 'end' ? -11 : 11) + (m.dx || 0),
          y: fy(m.y) + (m.dy === undefined ? 4.5 : m.dy),
          'text-anchor': m.anchor || 'start',
          'font-size': 12, 'font-weight': 600, fill: m.labelColour || C.ink
        });
      }
    });

    /* legend: the named series, then any marker kinds the chart explains
     * (cfg.legendMarkers). cfg.legendAt 'bottom-right' moves it into the
     * corner of the plot where there is room. */
    var named = (cfg.series || []).filter(function (s) { return s.name; });
    var kinds = cfg.legendMarkers || [];
    if (cfg.legend !== false && (named.length || kinds.length)) {
      var rows = named.length + kinds.length;
      var ly = cfg.legendAt === 'bottom-right' ? T + plotH - rows * 17 - 4 : T + 6;
      var lx = L + plotW - (cfg.legendWidth || 190);
      (cfg.series || []).forEach(function (s, i) {
        if (!s.name) return;
        var colour = s.colour || SERIES[i % SERIES.length];
        Draw.el('line', { x1: lx, y1: ly, x2: lx + 18, y2: ly,
          stroke: colour, 'stroke-width': 2.8, 'stroke-dasharray': s.dash || null }, svg);
        Draw.text(svg, s.name, { x: lx + 24, y: ly + 4.5, 'font-size': 12, fill: C.ink });
        ly += 17;
      });
      kinds.forEach(function (k) {
        shape(k, lx + 9, ly);
        Draw.text(svg, k.label, { x: lx + 24, y: ly + 4.5, 'font-size': 12, fill: C.ink });
        ly += 17;
      });
    }

    return svg;
  }

  /* A true minus sign, U+2212, in place of the hyphen that JavaScript puts in
   * front of a negative number. In print the hyphen is short and easy to miss. */
  function minus(s) { return String(s).replace(/^-/, '−'); }

  function formatTick(t) {
    if (Math.abs(t) >= 1e6 || (t !== 0 && Math.abs(t) < 0.01)) return minus(t.toExponential(0));
    return minus(String(Math.round(t * 1000) / 1000));
  }

  /* Error rates in words: "1 in 1000", not 10 to the minus three. A reader
   * who has never met a negative power still reads this axis. */
  var IN_WORDS = { 0: '1 in 1', 1: '1 in 10', 2: '1 in 100', 3: '1 in 1000',
    4: '1 in 10,000', 5: '1 in 100,000', 6: '1 in a million',
    7: '1 in 10 million', 8: '1 in 100 million', 9: '1 in a billion' };
  function expTick(t) {
    var e = -Math.round(Math.log10(t));
    return IN_WORDS[e] || ('10' + sup(-e));
  }

  var SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
              '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  function sup(n) {
    return String(n).split('').map(function (c) { return SUP[c] || c; }).join('');
  }

  function sample(fn, xMin, xMax, steps) {
    var pts = [];
    for (var i = 0; i <= steps; i++) {
      var x = xMin + (xMax - xMin) * (i / steps);
      pts.push([x, fn(x)]);
    }
    return pts;
  }

  /* A number to d places with a true minus sign. */
  function fixed(x, d) {
    var s = x.toFixed(d);
    if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);   /* no "minus nothing" */
    return minus(s);
  }

  EC.Plot = { chart: chart, sample: sample, SERIES: SERIES, sup: sup, minus: minus, fixed: fixed };
})(typeof globalThis !== 'undefined' ? globalThis : this);
