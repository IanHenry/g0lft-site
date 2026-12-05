/* Soft Decision Visualiser, state, rendering, wiring. */
(function (root) {
  'use strict';

  var EC = root.EC;
  var Ch = EC.Channel, S = EC.Soft, Plot = EC.Plot, Draw = EC.Draw, X = EC.Export;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  var $ = function (id) { return document.getElementById(id); };
  var svgs = {};

  var state = { ebn0: 5, seed: 7, gain: null };

  function mount(id, svg) {
    var host = $(id);
    host.innerHTML = '';
    host.appendChild(svg);
    return svg;
  }

  function frame() {
    return S.trial(S.rng(state.seed), state.ebn0);
  }

  /* LLR to the posterior probability that the bit was a 0. */
  function pZero(l) { return 1 / (1 + Math.exp(-l)); }

  /* Information carried about this bit, in bits: the maximum minus what
   * remains uncertain. Identical in form to the Consensus Explorer's metric,
   * with an alphabet of two instead of thirty-eight. */
  function informationBits(l) {
    var p = pZero(l);
    if (p <= 0 || p >= 1) return 1;
    return 1 - (-p * Math.log2(p) - (1 - p) * Math.log2(1 - p));
  }

  /* =================================================================== */
  /* 1. The threshold                                                     */

  function renderThreshold() {
    var f = frame();
    var n = 7, cw = 62, left = 92, w = left + n * cw + 30, h = 300;
    var svg = Draw.svgRoot(w, h);

    var scatterTop = 20, scatterH = 96;
    var maxAbs = Math.max(2.2, Math.max.apply(null, f.samples.map(Math.abs)) * 1.1);
    function sy(v) { return scatterTop + (1 - (v + maxAbs) / (2 * maxAbs)) * scatterH; }

    /* The decision threshold, and the two transmitted levels. */
    Draw.el('line', { x1: left - 10, y1: sy(0), x2: left + n * cw, y2: sy(0),
      stroke: C.error, 'stroke-width': 1.6, 'stroke-dasharray': '5 3' }, svg);
    Draw.label(svg, 'dividing line', left - 14, sy(0) + 3.5, 'end', 9, C.error);
    [1, -1].forEach(function (lvl) {
      Draw.el('line', { x1: left - 10, y1: sy(lvl), x2: left + n * cw, y2: sy(lvl),
        stroke: C.grid, 'stroke-width': 1 }, svg);
      Draw.label(svg, lvl > 0 ? 'sent 0' : 'sent 1', left - 14, sy(lvl) + 3.5,
        'end', 9, C.inkSoft);
    });

    /* The most ambiguous sample, the one the hard decision reports with the
     * same confidence as all the others. */
    var weakest = 0;
    f.llrs.forEach(function (l, i) {
      if (Math.abs(l) < Math.abs(f.llrs[weakest])) weakest = i;
    });

    var llrTop = 150, llrH = 96;
    var maxLlr = Math.max(4, Math.max.apply(null, f.llrs.map(Math.abs)) * 1.1);
    function ly(v) { return llrTop + (1 - (v + maxLlr) / (2 * maxLlr)) * llrH; }

    Draw.el('line', { x1: left - 10, y1: ly(0), x2: left + n * cw, y2: ly(0),
      stroke: C.rule, 'stroke-width': 1 }, svg);
    Draw.label(svg, 'LLR', left - 14, ly(0) + 3.5, 'end', 9, C.inkSoft);

    for (var i = 0; i < n; i++) {
      var x = left + i * cw + cw / 2;
      var weak = i === weakest;

      if (weak) {
        Draw.el('rect', { x: left + i * cw + 3, y: 10, width: cw - 6, height: h - 60,
          fill: C.errorWash, rx: 3 }, svg);
      }

      /* sample */
      Draw.el('line', { x1: x, y1: sy(0), x2: x, y2: sy(f.samples[i]),
        stroke: C.rule, 'stroke-width': 1 }, svg);
      Draw.el('circle', { cx: x, cy: sy(f.samples[i]), r: 5,
        fill: C.paper, stroke: weak ? C.error : C.ink, 'stroke-width': 2 }, svg);

      /* hard decision, deliberately identical in weight for every column */
      Draw.text(svg, String(f.bits[i]), {
        x: x, y: scatterTop + scatterH + 26, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 19, 'font-weight': 700, fill: C.ink });

      /* soft */
      var lv = f.llrs[i];
      Draw.el('rect', {
        x: x - 13, y: Math.min(ly(0), ly(lv)), width: 26,
        height: Math.abs(ly(lv) - ly(0)),
        fill: weak ? C.error : (lv > 0 ? C.accent : C.inkSoft), rx: 2 }, svg);
      Draw.text(svg, lv.toFixed(1), {
        x: x, y: h - 32, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 10, fill: weak ? C.error : C.inkSoft });
    }

    Draw.label(svg, 'hard decision, every bit reported with equal authority',
      left, scatterTop + scatterH + 42, 'start', 9, C.inkSoft);
    Draw.label(svg, 'soft, sign is the bit, height is how much to believe it',
      left, h - 14, 'start', 9, C.inkSoft);

    svgs.threshold = mount('threshold-figure', svg);

    var weakBits = informationBits(f.llrs[weakest]);
    $('threshold-verdict').className = 'verdict ' + (weakBits < 0.3 ? 'missed' : 'ok');
    $('threshold-verdict').innerHTML =
      '<strong>Position ' + (weakest + 1) + ' is the doubtful one</strong> ' +
      '<span>Its bar reads ' + f.llrs[weakest].toFixed(2) + ', worth only ' +
      weakBits.toFixed(2) + ' of a possible 1 bit, the decoder is ' +
      (100 * Math.max(pZero(f.llrs[weakest]), 1 - pZero(f.llrs[weakest]))).toFixed(1) +
      '% sure. The hard decision above reports it as a flat “' + f.bits[weakest] +
      '”, indistinguishable from the samples it is certain about. That ' +
      'distinction is the whole of what gets thrown away.</span>';
  }

  /* =================================================================== */
  /* 2. The Article 1 callback                                            */

  function renderLogo() {
    var f = frame();
    var n = 7, cw = 62, left = 92, plotH = 150, top = 22;
    var w = left + n * cw + 30, h = top + plotH + 56;
    var svg = Draw.svgRoot(w, h);
    var baseline = top + plotH;

    for (var b = 0; b <= 4; b++) {
      var y = baseline - (b / 4) * plotH;
      Draw.el('line', { x1: left, y1: y, x2: left + n * cw, y2: y,
        stroke: b === 0 ? C.rule : C.grid, 'stroke-width': 1 }, svg);
      Draw.label(svg, (b / 4).toFixed(2), left - 8, y + 3.5, 'end', 9, C.inkSoft);
    }
    Draw.text(svg, 'Information (bits)', {
      transform: 'translate(16,' + (top + plotH / 2) + ') rotate(-90)',
      'text-anchor': 'middle', 'font-size': 10, fill: C.ink });

    for (var i = 0; i < n; i++) {
      var l = f.llrs[i];
      var bits = informationBits(l);
      var p0 = pZero(l);
      var stackH = bits * plotH;
      var x = left + i * cw;
      var glyphW = cw * 0.5, x0 = x + (cw - glyphW) / 2;

      /* Most probable on top, exactly as the Consensus Explorer draws it. */
      var order = p0 >= 0.5 ? [['0', p0], ['1', 1 - p0]] : [['1', 1 - p0], ['0', p0]];
      var cursor = baseline - stackH;
      order.forEach(function (item) {
        var hh = item[1] * stackH;
        if (hh < 0.6) return;
        Draw.el('rect', { x: x0, y: cursor, width: glyphW, height: hh,
          fill: item[0] === '0' ? C.accent : C.ink, 'fill-opacity': 0.14 }, svg);
        Draw.text(svg, item[0], {
          x: x0 + glyphW / 2, y: cursor + hh / 2 + 5, 'text-anchor': 'middle',
          'font-family': MONO, 'font-size': Math.min(22, Math.max(9, hh * 0.85)),
          'font-weight': 700, fill: item[0] === '0' ? C.accent : C.ink });
        cursor += hh;
      });

      Draw.label(svg, String(i + 1), x + cw / 2, baseline + 14, 'middle', 9, C.inkSoft);
      Draw.text(svg, bits.toFixed(2), {
        x: x + cw / 2, y: baseline + 28, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 9, fill: C.inkSoft });
    }

    Draw.label(svg, 'per-bit information, from one sample and a channel model',
      left, h - 12, 'start', 9, C.inkSoft);

    svgs.logo = mount('logo-figure', svg);
  }

  /* =================================================================== */
  /* 3. Hard against soft                                                 */

  function renderCompare() {
    var lo = 1, hi = 10;
    var hard = Plot.sample(S.hardBerExact, lo, hi, 180);

    /* Coarser grid for the simulated side, each point is thousands of
     * frames, and the browser should stay responsive. */
    /* The curve drawn is the one measured offline at two million frames a
     * point (tools/measure-soft.js). A sweep small enough to run while the
     * page loads is too noisy to read a crossing from. */
    var raw;
    if (EC.SoftMeasured) {
      raw = EC.SoftMeasured.curve;
    } else {
      var grid = [];
      for (var e = lo; e <= hi; e += 0.5) grid.push(e);
      raw = S.sweepSoft(grid, 6000, state.seed);
    }

    /* Stop the curve where too few errors were observed to measure anything.
     * Plotting those points draws a cliff down to the axis floor that looks
     * like the decoder becoming perfect, when it is only the sample size
     * running out. Better a short honest curve than a long false one. */
    var limit = S.resolvedTo(raw, 10);
    var soft = raw
      .filter(function (p) { return limit !== null && p.ebn0 <= limit; })
      .map(function (p) { return [p.ebn0, p.ber]; });

    svgs.compare = mount('compare-figure', Plot.chart({
      width: 620, height: 320, left: 64,
      xMin: lo, xMax: hi, yMin: 1e-6, yMax: 0.5, logY: true,
      xTicks: [2, 4, 6, 8, 10],
      yTicks: [1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 1e-1],
      xLabel: 'Eb/N₀, dB', yLabel: 'bit error rate',
      series: [
        { name: 'hard decision (exact)', points: hard, colour: C.ink, dash: '5 3' },
        { name: 'soft decision (measured)', points: soft, colour: C.accent }
      ],
      markers: limit === null ? [] : [{
        x: limit, y: raw.filter(function (p) { return p.ebn0 === limit; })[0].ber,
        label: 'measured to here', colour: C.accent, anchor: 'end', dy: -10, r: 4
      }],
      rules: state.gain && state.gain.gainDb ? [
        { y: state.gain.target, label: 'target', colour: C.rule, dash: '3 3' }
      ] : []
    }));

    var g = state.gain;
    if (g && g.gainDb !== null) {
      $('gain-verdict').className = 'verdict caught';
      $('gain-verdict').innerHTML =
        '<strong>' + g.gainDb.toFixed(2) + ' dB</strong> <span>Keeping the ' +
        'magnitudes lets this code reach one error in a thousand at ' +
        g.softDb.toFixed(2) + ' dB instead of ' + g.hardDb.toFixed(2) +
        ' dB. Same code and same channel; the only difference is ' +
        'that the decoder was allowed to see how sure each bit was.</span>';

      $('gain-conditions').innerHTML =
        '<strong>Measured here, not quoted.</strong> ' + g.code + ', ' + g.channel +
        ', at a bit error rate of ' + g.target + ', ' + g.frames +
        ' frames per point. The hard-decision figure is exact, all 128 error ' +
        'patterns enumerated, and only the soft side is simulated. ' +
        '<strong>The figure usually repeated is “about 2 dB”</strong>, and it is ' +
        'a rule of thumb that depends on the code and the error rate, and it ' +
        'does not hold for a block code this short at this error rate. Quoting it here would have been wrong by ' +
        'more than half a decibel, which is why the number above was measured. ' +
        '<em>The soft curve stops where it does on purpose:</em> beyond that ' +
        'point the simulation sees too few errors to measure a rate, and ' +
        'carrying it further would draw a cliff to the axis floor that looks ' +
        'like perfection and is only the sample size running out.';
    }
  }

  /* =================================================================== */

  function renderAll() {
    renderThreshold();
    renderLogo();
    renderCompare();
  }

  function bind() {
    $('ebn0').addEventListener('input', function () {
      state.ebn0 = parseInt(this.value, 10) / 10;
      $('ebn0-out').textContent = state.ebn0.toFixed(1) + ' dB';
      renderThreshold();
      renderLogo();
    });

    $('seed').addEventListener('input', function () {
      var v = parseInt(this.value, 10);
      state.seed = isNaN(v) ? 0 : v;
      renderThreshold();
      renderLogo();
    });

    $('reroll').addEventListener('click', function () {
      state.seed = Math.floor(Math.random() * 100000);
      $('seed').value = state.seed;
      renderThreshold();
      renderLogo();
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (btn) {
      btn.addEventListener('click', function () {
        var which = this.getAttribute('data-export');
        var svg = svgs[which];
        if (!svg) return;
        var tag = 'seed' + state.seed + '-' + state.ebn0.toFixed(1) + 'dB';
        if (this.getAttribute('data-fmt') === 'svg') X.downloadSVG(svg, tag, 'soft-' + which);
        else X.downloadPNG(svg, tag, 'soft-' + which, 2);
      });
    });

    Array.prototype.forEach.call(
      document.querySelectorAll('input[type="range"], input[type="number"]'),
      function (input) {
        input.addEventListener('wheel', function (ev) { ev.preventDefault(); },
          { passive: false });
      }
    );
  }

  /* The gain read from the measured curve, with its conditions attached. */
  function measuredGain(target) {
    var hardDb = S.requiredExact(S.hardBerExact, target);
    var softDb = S.crossing(EC.SoftMeasured.curve, target);
    return {
      target: target, hardDb: hardDb, softDb: softDb,
      gainDb: (hardDb !== null && softDb !== null) ? hardDb - softDb : null,
      code: 'Hamming(7,4)',
      channel: 'BPSK in AWGN, maximum-likelihood soft decoding',
      frames: EC.SoftMeasured.frames.toLocaleString('en-GB')
    };
  }

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    /* Measured once at load: the sweep is thousands of frames and the answer
     * does not depend on any control on the page. */
    state.gain = EC.SoftMeasured ? measuredGain(1e-3) : S.softGain(1e-3, 4000, 5);
    renderAll();
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
