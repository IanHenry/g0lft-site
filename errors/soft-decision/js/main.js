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

  /* Amber marks the doubtful sample: it is not wrong, only uncertain, and red
   * means wrong everywhere else in the series. */
  var AMBER = '#a8650a', AMBER_WASH = '#fbecd2';

  function renderThreshold() {
    var f = frame();
    var n = 7, cw = 62, left = 92, w = left + n * cw + 30, h = 252;
    var svg = Draw.svgRoot(w, h);

    var scatterTop = 16, scatterH = 80;
    var maxAbs = Math.max(2.2, Math.max.apply(null, f.samples.map(Math.abs)) * 1.1);
    function sy(v) { return scatterTop + (1 - (v + maxAbs) / (2 * maxAbs)) * scatterH; }

    /* The decision threshold, and the two transmitted levels. */
    Draw.el('line', { x1: left - 10, y1: sy(0), x2: left + n * cw, y2: sy(0),
      stroke: C.ink, 'stroke-width': 1.4, 'stroke-dasharray': '5 3' }, svg);
    Draw.label(svg, 'dividing line', left - 14, sy(0) + 3.5, 'end', 9, C.ink);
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

    var bitsY = scatterTop + scatterH + 24;
    var llrTop = bitsY + 26, llrH = 76;
    var maxLlr = Math.max(4, Math.max.apply(null, f.llrs.map(Math.abs)) * 1.1);
    function ly(v) { return llrTop + (1 - (v + maxLlr) / (2 * maxLlr)) * llrH; }

    Draw.el('line', { x1: left - 10, y1: ly(0), x2: left + n * cw, y2: ly(0),
      stroke: C.rule, 'stroke-width': 1 }, svg);
    Draw.label(svg, 'how sure', left - 14, ly(0) + 3.5, 'end', 9, C.inkSoft);
    Draw.label(svg, 'bits', left - 14, bitsY - 4, 'end', 9, C.inkSoft);

    for (var i = 0; i < n; i++) {
      var x = left + i * cw + cw / 2;
      var weak = i === weakest;

      if (weak) {
        Draw.el('rect', { x: left + i * cw + 3, y: 6, width: cw - 6, height: llrTop + llrH - 2,
          fill: AMBER_WASH, rx: 3 }, svg);
      }

      /* sample */
      Draw.el('line', { x1: x, y1: sy(0), x2: x, y2: sy(f.samples[i]),
        stroke: C.rule, 'stroke-width': 1 }, svg);
      Draw.el('circle', { cx: x, cy: sy(f.samples[i]), r: 5,
        fill: C.paper, stroke: weak ? AMBER : C.ink, 'stroke-width': 2 }, svg);

      /* hard decision, deliberately identical in weight for every column */
      Draw.text(svg, String(f.bits[i]), {
        x: x, y: bitsY, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 19, 'font-weight': 700, fill: C.ink });

      /* soft: the bar, its height how far the sample was from the line. The
       * numbers behind it are in the verdict below, not on the drawing. */
      var lv = f.llrs[i];
      Draw.el('rect', {
        x: x - 13, y: Math.min(ly(0), ly(lv)), width: 26,
        height: Math.abs(ly(lv) - ly(0)),
        fill: weak ? AMBER : (lv > 0 ? C.accent : C.inkSoft), rx: 2 }, svg);
    }

    Draw.label(svg, 'bars: up for a 0, down for a 1, taller means surer; ' +
      'the shaded column is the doubtful one',
      left, h - 8, 'start', 9, C.inkSoft);

    svgs.threshold = mount('threshold-figure', svg);

    $('threshold-verdict').className = 'verdict ' + verdictClass(f, weakest);
    $('threshold-verdict').innerHTML = verdictHtml(f, weakest);
  }

  /* Red means wrong, here as everywhere else in the series. A doubtful bit
   * that the receiver still decided correctly is amber, the colour of its
   * shaded column; only a bit decided wrongly turns the box red. */
  function verdictClass(f, weakest) {
    return f.bits[weakest] !== f.word[weakest] ? 'missed' : 'doubtful';
  }

  /* One plain number for the reader, how sure the decoder is, with the bar's
   * value and its information in bits kept for the curious. */
  function verdictHtml(f, weakest) {
    var l = f.llrs[weakest];
    var sure = 100 * Math.max(pZero(l), 1 - pZero(l));
    var wrong = f.bits[weakest] !== f.word[weakest];
    /* "Only" belongs to a bit the decoder has real doubts about. At 8 dB and
     * above even the least certain sample can round to 100%. */
    var pct = Math.round(sure);
    return '<strong>Position ' + (weakest + 1) + ' is the ' +
      (pct >= 99 ? 'least certain' : 'doubtful') + ' one.</strong> ' +
      '<span>The decoder is ' + (pct >= 99 ? '' : 'only ') + pct + '% sure of it. ' +
      (wrong
        ? 'This time the noise pushed it over the line, so the bit above is wrong. A ' +
          f.word[weakest] + ' was sent and a ' + f.bits[weakest] + ' is reported. '
        : 'The bit above happens to be right. ') +
      'The hard decision reports it as a flat “' + f.bits[weakest] +
      '”, which looks the same as the samples the receiver is certain about. ' +
      'That difference is the whole of what gets thrown away.</span>' +
      '<details class="sum"><summary>for the curious</summary>' +
      '<p>The bar is a log-likelihood ratio of ' + l.toFixed(2).replace(/^-/, '−') +
      '. Positive leans to 0, negative to 1, and the size says how strongly. ' +
      'It carries ' + informationBits(l).toFixed(2) + ' of a possible 1 bit ' +
      'of information about what was sent, the height of its column in panel 2. ' +
      'The decoder is ' + sure.toFixed(1) + '% sure. ' +
      (informationBits(l) < 0.995
        ? 'A sample ' + pct + '% sure still leaves real doubt, so it tells the decoder ' +
          informationBits(l).toFixed(2) + ' of the 1 bit that a certain sample would.'
        : 'A sample this sure leaves almost no doubt, so it tells the decoder very ' +
          'nearly the whole bit.') + '</p></details>';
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
      /* A letter is drawn inside its band only where the band is tall
       * enough to hold it. At 0 to 3 dB the stacks are a few pixels high, and
       * letters kept at a readable size spilled out of them and onto the
       * position numbers. A short stack gets its likelier letter just above
       * it instead, and the less likely one is left out. */
      var cursor = baseline - stackH, stackTop = cursor;
      order.forEach(function (item, k) {
        var hh = item[1] * stackH;
        if (hh < 0.6) return;
        Draw.el('rect', { x: x0, y: cursor, width: glyphW, height: hh,
          fill: item[0] === '0' ? C.accent : C.ink, 'fill-opacity': 0.14 }, svg);
        var size = Math.min(22, hh * 0.85);
        if (size >= 9) {
          Draw.text(svg, item[0], {
            x: x0 + glyphW / 2, y: cursor + hh / 2 + size * 0.35, 'text-anchor': 'middle',
            'font-family': MONO, 'font-size': size,
            'font-weight': 700, fill: item[0] === '0' ? C.accent : C.ink });
        } else if (k === 0) {
          Draw.text(svg, item[0], {
            x: x0 + glyphW / 2, y: stackTop - 3, 'text-anchor': 'middle',
            'font-family': MONO, 'font-size': 10,
            'font-weight': 700, fill: item[0] === '0' ? C.accent : C.ink });
        }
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
      width: 620, height: 250, left: 118,
      xMin: lo, xMax: hi, yMin: 1e-6, yMax: 0.5, logY: true,
      xTicks: [2, 4, 6, 8, 10],
      yTicks: [1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 1e-1],
      xLabel: 'energy per bit against noise, dB', yLabel: 'bits wrong',
      series: [
        { name: 'decoded from the bits', points: hard, colour: C.ink, dash: '5 3' },
        { name: 'decoded from the bars', points: soft, colour: C.accent }
      ],
      markers: limit === null ? [] : [{
        x: limit, y: raw.filter(function (p) { return p.ebn0 === limit; })[0].ber,
        label: 'simulated to here', colour: C.accent, anchor: 'end', dy: 4, r: 4
      }],
      rules: state.gain && state.gain.gainDb ? [
        { y: state.gain.target, label: 'target', colour: C.rule, dash: '3 3' }
      ] : []
    }));

    var g = state.gain;
    if (g && g.gainDb !== null) {
      $('gain-verdict').className = 'verdict caught';
      $('gain-verdict').innerHTML =
        '<strong>' + g.gainDb.toFixed(2) + ' dB saved.</strong> <span>Keeping how ' +
        'sure each sample was lets this code reach one error in a thousand at ' +
        g.softDb.toFixed(2) + ' dB instead of ' + g.hardDb.toFixed(2) +
        ' dB. The code and the channel are the same. The only difference is ' +
        'that the decoder was allowed to see how sure each bit was.</span>';

      $('gain-conditions').innerHTML =
        '<strong>Simulated for this page.</strong> ' + g.code + ', ' + g.channel +
        ', at a bit error rate of ' + g.target + ', ' + g.frames +
        ' frames per point. The hard-decision figure is exact, all 128 error ' +
        'patterns enumerated, and only the soft side is simulated. ' +
        '<strong>The figure usually repeated is “about 2 dB”.</strong> It is a ' +
        'rule of thumb that depends on the code and the error rate. It does not ' +
        'hold for a block code this short at this error rate. Quoting it here would have been wrong by ' +
        'more than half a decibel, which is why the number above was worked out for this page. ' +
        '<em>The soft curve stops where it does on purpose.</em> Beyond that ' +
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
      channel: 'each bit sent as one of two opposite waves through steady hiss, and ' +
        'the soft decoder picking the codeword nearest the samples',
      frames: EC.SoftMeasured.frames.toLocaleString('en-GB')
    };
  }

  EC.SoftPage = { verdictClass: verdictClass, verdictHtml: verdictHtml };

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    /* Measured once at load: the sweep is thousands of frames and the answer
     * does not depend on any control on the page. */
    state.gain = EC.SoftMeasured ? measuredGain(1e-3) : S.softGain(1e-3, 4000, 5);
    renderAll();
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
