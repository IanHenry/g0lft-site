/* Parity & Checksum, SVG rendering.
 *
 * Predates the decision to render every
 * panel as SVG rather than HTML. Same reasoning as the Consensus Explorer:
 * SVG throughout, so figures export cleanly for print, and
 * every panel here is a candidate article figure.
 *
 * Palette and type are deliberately identical to the Consensus Explorer's
 * js/logo.js. The two tools appear side by side in print and must share a
 * visual language. Styling is applied as presentation attributes, never CSS
 * classes, because external stylesheets are not applied when an SVG is
 * rasterised through an Image for PNG export.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var NS = 'http://www.w3.org/2000/svg';

  var C = {
    ink: '#1a1f24',
    inkSoft: '#5a6672',
    rule: '#ccd4da',
    grid: '#e8edf1',
    paper: '#ffffff',
    accent: '#1c5d7a',
    accentWash: '#e3edf2',
    error: '#a32b2b',
    errorWash: '#f6e4e4',
    good: '#2c6b4f',
    goodWash: '#e4efe9'
  };

  var MONO = 'Consolas, "DejaVu Sans Mono", "Liberation Mono", "Courier New", monospace';
  var SANS = '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif';

  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    if (attrs) for (var k in attrs) if (attrs[k] !== null && attrs[k] !== undefined) {
      n.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(n);
    return n;
  }

  function text(parent, str, attrs) {
    var n = el('text', attrs, parent);
    n.textContent = str;
    return n;
  }

  function svgRoot(w, h) {
    var svg = el('svg', {
      xmlns: NS, width: w, height: h, viewBox: '0 0 ' + w + ' ' + h,
      'font-family': SANS
    });
    el('rect', { x: 0, y: 0, width: w, height: h, fill: C.paper }, svg);
    return svg;
  }

  function resize(svg, w, h) {
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.querySelector('rect').setAttribute('width', w);
    svg.querySelector('rect').setAttribute('height', h);
    return svg;
  }

  /* A bit cell. `state` drives both fill and an added mark, so nothing depends
   * on colour alone, RadCom may print mono. */
  function bitCell(parent, x, y, size, value, state, onClick) {
    var fill = C.paper, stroke = C.rule, ink = C.ink, weight = 600;
    if (state === 'parity') { fill = C.accentWash; stroke = C.accent; ink = C.accent; }
    if (state === 'flipped') { fill = C.errorWash; stroke = C.error; ink = C.error; }
    if (state === 'located') { fill = C.goodWash; stroke = C.good; ink = C.good; }

    var g = el('g', null, parent);
    el('rect', {
      x: x, y: y, width: size, height: size, rx: 2,
      fill: fill, stroke: stroke, 'stroke-width': state === 'plain' ? 1 : 1.4
    }, g);
    text(g, String(value), {
      x: x + size / 2, y: y + size * 0.68, 'text-anchor': 'middle',
      'font-family': MONO, 'font-size': size * 0.5, 'font-weight': weight, fill: ink
    });

    /* Corner tick marks a flipped bit without relying on the red. Enlarged
     * after a mono proof: at the old 4.5px on a 34px cell it was legible on
     * screen and marginal at RadCom's column width, which is the only size
     * that matters. */
    if (state === 'flipped') {
      el('path', {
        d: 'M' + (x + size - 10) + ',' + (y + 1.5) + ' L' + (x + size - 1.5) + ',' + (y + 1.5) +
           ' L' + (x + size - 1.5) + ',' + (y + 10),
        fill: C.error
      }, g);
    }
    if (onClick) {
      g.style.cursor = 'pointer';
      g.addEventListener('click', onClick);
    }
    return g;
  }

  function label(parent, str, x, y, anchor, size, fill) {
    return text(parent, str, {
      x: x, y: y, 'text-anchor': anchor || 'start',
      'font-size': size || 10, fill: fill || C.inkSoft
    });
  }

  EC.Draw = {
    PALETTE: C, MONO: MONO, SANS: SANS,
    el: el, text: text, svgRoot: svgRoot, resize: resize,
    bitCell: bitCell, label: label
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
