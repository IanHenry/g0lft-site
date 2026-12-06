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
    function fy(y) {
      if (cfg.logY) {
        var lo = Math.log10(cfg.yMin), hi = Math.log10(cfg.yMax);
        var v = Math.log10(Math.max(y, cfg.yMin));
        return T + (1 - (v - lo) / (hi - lo)) * plotH;
      }
      return T + (1 - (y - cfg.yMin) / (cfg.yMax - cfg.yMin)) * plotH;
    }

    /* gridlines */
    (cfg.xTicks || []).forEach(function (t) {
      Draw.el('line', { x1: fx(t), y1: T, x2: fx(t), y2: T + plotH,
        stroke: C.grid, 'stroke-width': 1 }, svg);
      Draw.label(svg, formatTick(t), fx(t), T + plotH + 18, 'middle', 12, C.inkSoft);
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
        if (r.label) {
          Draw.text(svg, r.label, { x: fx(r.x) + 6, y: T + 14,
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

    /* series */
    (cfg.series || []).forEach(function (s, i) {
      var colour = s.colour || SERIES[i % SERIES.length];
      var d = '';
      s.points.forEach(function (p) {
        if (p[1] === null || !isFinite(p[1])) return;
        var X = fx(p[0]), Y = fy(p[1]);
        if (Y < T - 2 || Y > T + plotH + 2) { d = d ? d + ' M' : 'M'; }
        else d += (d && d[d.length - 1] !== 'M' ? ' L' : (d ? '' : 'M')) + X + ',' + Y;
      });
      Draw.el('path', { d: d, fill: 'none', stroke: colour,
        'stroke-width': s.width || 2.8, 'stroke-dasharray': s.dash || null }, svg);
    });

    /* markers */
    (cfg.markers || []).forEach(function (m) {
      var colour = m.colour || C.accent;
      Draw.el('circle', { cx: fx(m.x), cy: fy(m.y), r: m.r || 5.5,
        fill: m.fill || C.paper, stroke: colour, 'stroke-width': 2.6 }, svg);
      if (m.label) {
        Draw.text(svg, m.label, {
          x: fx(m.x) + (m.anchor === 'end' ? -11 : 11),
          y: fy(m.y) + (m.dy === undefined ? 4.5 : m.dy),
          'text-anchor': m.anchor || 'start',
          'font-size': 12, 'font-weight': 600, fill: m.labelColour || C.ink
        });
      }
    });

    /* legend */
    if (cfg.legend !== false && (cfg.series || []).some(function (s) { return s.name; })) {
      var ly = T + 6;
      (cfg.series || []).forEach(function (s, i) {
        if (!s.name) return;
        var colour = s.colour || SERIES[i % SERIES.length];
        var lx = L + plotW - (cfg.legendWidth || 190);
        Draw.el('line', { x1: lx, y1: ly, x2: lx + 18, y2: ly,
          stroke: colour, 'stroke-width': 2.8, 'stroke-dasharray': s.dash || null }, svg);
        Draw.text(svg, s.name, { x: lx + 24, y: ly + 4.5, 'font-size': 12, fill: C.ink });
        ly += 17;
      });
    }

    return svg;
  }

  function formatTick(t) {
    if (Math.abs(t) >= 1000 || (t !== 0 && Math.abs(t) < 0.01)) return t.toExponential(0);
    return String(Math.round(t * 1000) / 1000);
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

  EC.Plot = { chart: chart, sample: sample, SERIES: SERIES, sup: sup };
})(typeof globalThis !== 'undefined' ? globalThis : this);
