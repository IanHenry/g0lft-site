/* Hamming Playground, the Venn diagram.
 *
 * Three overlapping circles, seven regions, seven bits. Corruption is
 * something the reader does with a mouse, not a slider.
 *
 * Region hit-testing is done with a disc at each region's centroid rather than
 * by constructing exact intersection paths. The geometry below is chosen so
 * every centroid is genuinely inside the circles it should be and outside the
 * ones it should not, verified by construction in the comments, since a
 * centroid that strays into a fourth region would mislabel a bit.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Draw = EC.Draw;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  /* Circle colours. These are the bridge to the matrix rows and must match
   * js/matrix.js exactly. Position (top, lower-left, lower-right) and the A/B/C
   * labels carry the identification as well, so nothing rests on colour alone. */
  var CIRCLE = ['#1c5d7a', '#a06010', '#4a2d6b'];
  var CIRCLE_WASH = ['#e3edf2', '#f6ecdd', '#ebe4f2'];

  var R = 78;      /* circle radius */
  /* Circles A, B, C are shown as 1, 2 and 4, Hamming's values: the failing
   * circles add up to the bad bit's position in his ordering. */
  var NAMES = ['1', '2', '4'];
  var D = 46;      /* centre offset from the middle */
  var DISC = 17;   /* radius of the disc that shows a bit */

  function geometry(cx, cy) {
    var s = Math.sqrt(3) / 2;
    var centres = [
      { x: cx, y: cy - D },              /* A, top          */
      { x: cx - s * D, y: cy + D / 2 },  /* B, lower left   */
      { x: cx + s * D, y: cy + D / 2 }   /* C, lower right  */
    ];

    function out(i, f) {
      return { x: cx + (centres[i].x - cx) * f, y: cy + (centres[i].y - cy) * f };
    }
    function opposite(i, f) {
      return { x: cx - (centres[i].x - cx) * f, y: cy - (centres[i].y - cy) * f };
    }

    /* Singletons sit outward along their own axis; pairs sit opposite the
     * circle they exclude; the triple sits at the centre. With discs of radius
     * DISC, factors 1.55 and 1.4 keep each WHOLE disc inside exactly the
     * right circles: a pair disc sits about 4 units inside the other two, and
     * the decoder's square frame around it (32 units with its stroke, towards the excluded
     * circle) clears that circle's rim. At 1.12 the square crossed the rim, so
     * d2 in Figure 1 looked as if it might be in circle 2. */
    return {
      centres: centres,
      regions: {
        A: out(0, 1.55), B: out(1, 1.55), C: out(2, 1.55),
        BC: opposite(0, 1.4), AC: opposite(1, 1.4), AB: opposite(2, 1.4),
        ABC: { x: cx, y: cy }
      }
    };
  }

  /* model: { word, ordering, labels, failing: [bool,bool,bool], flipped: {i:true},
   *          located: index|null, decoderFlip: index|-1, onFlip: fn(i) }
   * flipped marks the bits that differ from what was sent. */
  function render(model, width) {
    var w = width || 420;
    var h = 392;               /* room for the key under the circles */
    var cy0 = 352 / 2 - 8;
    var svg = Draw.svgRoot(w, h);
    var g = geometry(w / 2, cy0);

    /* Washes first, so overlaps read as deeper tint. */
    g.centres.forEach(function (c, i) {
      Draw.el('circle', {
        cx: c.x, cy: c.y, r: R, fill: CIRCLE_WASH[i], 'fill-opacity': 0.75
      }, svg);
    });

    /* Outlines. A failing circle gets a heavy stroke AND a word, because a
     * verdict that depends on being red is lost in a mono print run. */
    g.centres.forEach(function (c, i) {
      var fails = model.failing[i];
      Draw.el('circle', {
        cx: c.x, cy: c.y, r: R, fill: 'none',
        stroke: fails ? C.error : CIRCLE[i],
        'stroke-width': fails ? 3.2 : 1.4,
        'stroke-dasharray': fails ? '7 4' : null
      }, svg);

      /* Label just outside the rim, along the axis from the middle through
       * this circle's centre. Offsetting from the circle's own position keeps
       * all three labels on the canvas, an earlier version pushed A off the
       * top edge entirely. */
      var ux = (c.x - w / 2) / D, uy = (c.y - cy0) / D;
      var lx = c.x + ux * (R + 26);
      var ly = c.y + uy * (R + 26);

      Draw.text(svg, 'circle ' + NAMES[i], {
        x: lx, y: ly + 5, 'text-anchor': 'middle',
        'font-size': 13, 'font-weight': 700, fill: fails ? C.error : CIRCLE[i]
      });
      /* Every circle says what it counted, even or odd, so the passing ones
       * are stated too and not left to be inferred. */
      Draw.text(svg, fails ? 'odd' : 'even', {
        x: lx, y: ly + 18, 'text-anchor': 'middle',
        'font-size': 9, 'font-weight': 600, fill: fails ? C.error : C.inkSoft
      });
    });

    /* One disc per region, showing its bit. */
    var order = EC.Hamming.VENN.regions;
    order.forEach(function (key, i) {
      var p = g.regions[key];
      var flipped = !!model.flipped[i];
      var located = model.located === i;
      var value = model.word[i];

      /* Red means damaged, always. The bit the decoder names gets a heavy
       * black square frame, a different shape and weight from anything else
       * on the diagram, so it never depends on telling red from green and
       * never reads as "fine" when the decoder has named an undamaged bit. */
      var fill = C.paper, stroke = C.rule, ink = C.ink;
      if (flipped) { fill = C.errorWash; stroke = C.error; ink = C.error; }

      var node = Draw.el('g', null, svg);
      /* After the correction is applied, the bit the decoder changed gets a
       * dashed ring, so its flip is never mistaken for damage on the way. */
      if (model.decoderFlip === i) {
        Draw.el('circle', {
          cx: p.x, cy: p.y, r: DISC + 5, fill: 'none', stroke: C.ink,
          'stroke-width': 2, 'stroke-dasharray': '4 3'
        }, node);
      }
      if (located) {
        Draw.el('rect', {
          x: p.x - DISC - 5, y: p.y - DISC - 5, width: 2 * DISC + 10, height: 2 * DISC + 10,
          rx: 2, fill: 'none', stroke: C.ink, 'stroke-width': 3
        }, node);
      }
      Draw.el('circle', {
        cx: p.x, cy: p.y, r: DISC, fill: fill, stroke: stroke,
        'stroke-width': flipped ? 2 : 1.2
      }, node);
      Draw.text(node, String(value), {
        x: p.x, y: p.y + 2, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 15, 'font-weight': 700, fill: ink
      });
      Draw.text(node, model.labels[i], {
        x: p.x, y: p.y + 13, 'text-anchor': 'middle',
        'font-size': 8, fill: C.inkSoft
      });

      node.style.cursor = 'pointer';
      node.addEventListener('click', function () { model.onFlip(i); });
    });

    /* The overall parity bit of the extended code belongs to no circle, so it
     * sits in the one region a three-circle diagram has left: outside all of
     * them. That is not a compromise in the drawing, it is what the bit is.
     * It checks everything, including itself. */
    if (model.extended) {
      var ex = 40, ey = 352 - 44;
      var flipped = !!model.flipped[7];
      var located = model.located === 7;
      var fill = C.paper, stroke = C.rule, ink = C.ink;
      if (flipped) { fill = C.errorWash; stroke = C.error; ink = C.error; }

      var node8 = Draw.el('g', null, svg);
      if (model.decoderFlip === 7) {
        Draw.el('circle', { cx: ex, cy: ey, r: 24, fill: 'none', stroke: C.ink,
          'stroke-width': 2, 'stroke-dasharray': '4 3' }, node8);
      }
      if (located) {
        Draw.el('rect', { x: ex - 24, y: ey - 24, width: 48, height: 48, rx: 2,
          fill: 'none', stroke: C.ink, 'stroke-width': 3 }, node8);
      }
      Draw.el('circle', {
        cx: ex, cy: ey, r: 19, fill: fill, stroke: stroke,
        'stroke-width': (flipped || located) ? 2 : 1.2,
        'stroke-dasharray': (flipped || located) ? null : '3 2'
      }, node8);
      Draw.text(node8, String(model.extra), {
        x: ex, y: ey + 2, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 16, 'font-weight': 700, fill: ink
      });
      Draw.text(node8, 'p0', {
        x: ex, y: ey + 15, 'text-anchor': 'middle', 'font-size': 8, fill: C.inkSoft
      });
      Draw.text(node8, 'outside every circle, ', {
        x: ex + 26, y: ey - 4, 'font-size': 9, fill: C.inkSoft
      });
      Draw.text(node8, 'parity of the whole word', {
        x: ex + 26, y: ey + 8, 'font-size': 9, fill: C.inkSoft
      });

      node8.style.cursor = 'pointer';
      node8.addEventListener('click', function () { model.onFlip(7); });

      if (model.overallFails) {
        Draw.text(node8, 'odd', {
          x: ex, y: ey - 24, 'text-anchor': 'middle',
          'font-size': 9, 'font-weight': 600, fill: C.error
        });
      }
    }

    /* Key for the two marks, so a printed panel explains itself. */
    var anyFlip = Object.keys(model.flipped).some(function (k) { return model.flipped[k]; });
    var named = model.located !== null && model.located !== undefined && model.located >= 0;
    var changed = model.decoderFlip !== undefined && model.decoderFlip !== null && model.decoderFlip >= 0;
    if (anyFlip || named || changed) {
      /* Under the circles, side by side, so the panel does not get wider. */
      var kx = w / 2 - 130, ky = 372;
      if (anyFlip) {
        Draw.el('circle', { cx: kx, cy: ky, r: 7, fill: C.errorWash, stroke: C.error,
          'stroke-width': 2 }, svg);
        Draw.text(svg, changed ? 'differs from what was sent' : 'flipped on the way',
          { x: kx + 14, y: ky + 4, 'font-size': 10, fill: C.inkSoft });
        kx += changed ? 160 : 140;
      }
      if (changed) {
        Draw.el('circle', { cx: kx, cy: ky, r: 8, fill: 'none', stroke: C.ink,
          'stroke-width': 2, 'stroke-dasharray': '4 3' }, svg);
        Draw.text(svg, 'changed by the decoder', { x: kx + 14, y: ky + 4, 'font-size': 10, fill: C.inkSoft });
        kx += 150;
      }
      if (named) {
        Draw.el('rect', { x: kx - 8, y: ky - 8, width: 16, height: 16, rx: 2,
          fill: 'none', stroke: C.ink, 'stroke-width': 2.4 }, svg);
        Draw.text(svg, 'named by the decoder', { x: kx + 14, y: ky + 4, 'font-size': 10, fill: C.inkSoft });
      }
    }

    return svg;
  }

  EC.Venn = { render: render, CIRCLE: CIRCLE, CIRCLE_WASH: CIRCLE_WASH, NAMES: NAMES };
})(typeof globalThis !== 'undefined' ? globalThis : this);
