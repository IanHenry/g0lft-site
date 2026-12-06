/* Hamming Playground, distance geometry.
 *
 * Named distance.js rather than cube.js because it carries both
 * views: the 4-D hypercube projection and the bar chart offered as the
 * alternative for readers who find the hypercube unhelpful. They answer the
 * same question and share one data source.
 *
 * 16 codewords, minimum distance 3, radius-1 spheres of 8 words each,
 * 16 x 8 = 128 = the whole 7-bit space. Hamming(7,4) is a perfect code: every
 * received word lies in exactly one sphere, none is ambiguous and none is
 * wasted. That is why this specific code is the one everyone teaches.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Draw = EC.Draw, H = EC.Hamming;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  /* ---- Bar chart: distance from the received word to all 16 codewords ---- */
  function renderBars(model, width) {
    var profile = H.distanceProfile(model.received, model.extended);
    var barW = 26, left = 74, top = 22, maxD = model.extended ? 8 : 7;
    var plotH = 132;
    var w = Math.max(width || 520, left + 16 * barW + 24);
    var h = top + plotH + 52;
    var svg = Draw.svgRoot(w, h);

    var best = profile.reduce(function (m, p) { return p.distance < m.distance ? p : m; });
    var ties = profile.filter(function (p) { return p.distance === best.distance; }).length;

    for (var d = 0; d <= maxD; d++) {
      var y = top + plotH - (d / maxD) * plotH;
      Draw.el('line', {
        x1: left, y1: y, x2: left + 16 * barW, y2: y,
        stroke: d === 0 ? C.rule : C.grid, 'stroke-width': 1
      }, svg);
      Draw.label(svg, String(d), left - 8, y + 3.5, 'end', 9, C.inkSoft);
    }
    Draw.text(svg, 'Hamming distance', {
      transform: 'translate(16,' + (top + plotH / 2) + ') rotate(-90)',
      'text-anchor': 'middle', 'font-size': 10, fill: C.ink
    }, svg);

    profile.forEach(function (p, i) {
      var barH = (p.distance / maxD) * plotH;
      var isBest = p.distance === best.distance;
      var x = left + i * barW;
      Draw.el('rect', {
        x: x + 3, y: top + plotH - barH, width: barW - 6, height: barH,
        fill: isBest ? (ties === 1 ? C.good : C.error) : C.grid,
        stroke: isBest ? (ties === 1 ? C.good : C.error) : C.rule,
        'stroke-width': 1
      }, svg);
      Draw.text(svg, String(p.value), {
        x: x + barW / 2, y: top + plotH + 13, 'text-anchor': 'middle',
        'font-size': 9, fill: isBest ? C.ink : C.inkSoft
      });
      if (isBest) {
        Draw.text(svg, String(p.distance), {
          x: x + barW / 2, y: top + plotH - barH - 4, 'text-anchor': 'middle',
          'font-family': MONO, 'font-size': 10, 'font-weight': 700,
          fill: ties === 1 ? C.good : C.error
        }, svg);
      }
    });

    Draw.label(svg, 'data value of each of the 16 codewords',
      left, top + plotH + 30, 'start', 9, C.inkSoft);

    return svg;
  }

  /* ---- Hypercube: 16 codewords, edges at the minimum distance -------------
   *
   * Projected from 4-D by summing one 2-D vector per data bit. Edges join
   * codewords at distance 3, and every codeword has exactly seven such
   * neighbours, so the graph is dense by nature rather than by accident.
   */
  /* Until 6 December the basis put codewords 2 and 9, and 6 and 13, almost
   * on top of one another (4.5 units apart). This one was found by search:
   * every pair of the 16 nodes is at least 44 units apart, which
   * test/checks.js holds it to. With 56 edges an edge will still pass behind
   * a node here and there; the nodes are drawn opaque, over the edges. */
  var BASIS = [
    { x: 66, y: -97 },
    { x: -42, y: -15 },
    { x: 7, y: 51 },
    { x: -104, y: -13 }
  ];

  function project(value, ox, oy) {
    var p = { x: ox, y: oy };
    for (var b = 0; b < 4; b++) {
      if ((value >> (3 - b)) & 1) { p.x += BASIS[b].x; p.y += BASIS[b].y; }
    }
    return p;
  }

  function renderCube(model, width) {
    var w = Math.max(width || 420, 340);
    var raw = [];
    for (var v = 0; v < 16; v++) raw.push(project(v, 0, 0));
    var minX = Math.min.apply(null, raw.map(function (p) { return p.x; }));
    var maxX = Math.max.apply(null, raw.map(function (p) { return p.x; }));
    var minY = Math.min.apply(null, raw.map(function (p) { return p.y; }));
    var maxY = Math.max.apply(null, raw.map(function (p) { return p.y; }));
    /* Room above and below the lattice for the received-word marker, and a
     * two-line key underneath, clear of every node. */
    var top = 40, keyH = 44;
    var h = top + (maxY - minY) + 34 + keyH;
    var svg = Draw.svgRoot(w, h);
    var ox = w / 2 - (minX + maxX) / 2, oy = top - minY;

    var pts = raw.map(function (p) { return { x: p.x + ox, y: p.y + oy }; });

    var codewords = H.allCodewords(model.extended);
    var minD = model.extended ? 4 : 3;
    var profile = H.distanceProfile(model.received, model.extended);
    var best = profile.reduce(function (m, p) { return p.distance < m.distance ? p : m; });

    /* Edges between codewords at the minimum distance. */
    for (var a = 0; a < 16; a++) {
      for (var b2 = a + 1; b2 < 16; b2++) {
        if (H.distance(codewords[a], codewords[b2]) !== minD) continue;
        Draw.el('line', {
          x1: pts[a].x, y1: pts[a].y, x2: pts[b2].x, y2: pts[b2].y,
          stroke: C.grid, 'stroke-width': 1
        }, svg);
      }
    }

    for (var k = 0; k < 16; k++) {
      var isBest = k === best.value;
      Draw.el('circle', {
        cx: pts[k].x, cy: pts[k].y, r: isBest ? 9 : 6,
        fill: isBest ? C.goodWash : C.paper,
        stroke: isBest ? C.good : C.inkSoft,
        'stroke-width': isBest ? 2 : 1
      }, svg);
      Draw.text(svg, String(k), {
        x: pts[k].x, y: pts[k].y + 3, 'text-anchor': 'middle',
        'font-size': 8, fill: isBest ? C.good : C.inkSoft
      });
    }

    /* The received word, plotted as a distinct marker off the lattice, on
     * whichever side of its nearest codeword is furthest from every other
     * node. Its words go in the key below, where they cannot land on a node;
     * until 6 December they sat beside the marker and ran over two nodes. */
    var keyY = h - keyH + 12;
    if (best.distance > 0) {
      var bp = pts[best.value], mk = null, clear = -1;
      for (var a8 = 0; a8 < 8; a8++) {
        var ang = -Math.PI / 2 + a8 * Math.PI / 4;
        var cx = bp.x + 24 * Math.cos(ang), cy = bp.y + 24 * Math.sin(ang);
        if (cx < 10 || cx > w - 10 || cy < 10 || cy > keyY - 16) continue;
        var near = Infinity;
        pts.forEach(function (p, i) {
          if (i !== best.value) near = Math.min(near, Math.hypot(p.x - cx, p.y - cy));
        });
        if (near > clear + 0.5) { clear = near; mk = { x: cx, y: cy, ang: ang }; }
      }
      drawMarker(svg, mk.x, mk.y);
      Draw.el('line', {
        x1: mk.x - 7 * Math.cos(mk.ang), y1: mk.y - 7 * Math.sin(mk.ang),
        x2: bp.x + 10 * Math.cos(mk.ang), y2: bp.y + 10 * Math.sin(mk.ang),
        stroke: C.error, 'stroke-width': 1.4, 'stroke-dasharray': '2 2', 'data-leader': '1'
      }, svg);
      drawMarker(svg, 18, keyY - 3);
      var tied = profile.filter(function (p) { return p.distance === best.distance; }).length;
      Draw.label(svg, 'the received word, ' + best.distance + ' bit' +
        (best.distance === 1 ? '' : 's') + ' from codeword ' + best.value +
        (tied > 1 ? ' and from ' + (tied - 1) + ' other' + (tied > 2 ? 's' : '') : ''),
        28, keyY, 'start', 9, C.error);
    }

    Draw.label(svg, 'edges join codewords at distance ' + minD + ', the minimum',
      12, h - 10, 'start', 9, C.inkSoft);

    return svg;
  }

  function drawMarker(svg, x, y) {
    Draw.el('rect', {
      x: x - 4, y: y - 4, width: 8, height: 8, fill: C.error,
      transform: 'rotate(45 ' + x + ' ' + y + ')', 'data-marker': '1'
    }, svg);
  }

  EC.Distance = { renderBars: renderBars, renderCube: renderCube,
    project: project, BASIS: BASIS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
