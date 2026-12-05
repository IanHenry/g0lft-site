/* Shannon Channel Simulator, state, wiring, event handlers. */
(function (root) {
  'use strict';

  var EC = root.EC;
  var Ch = EC.Channel, Co = EC.Coding, Plot = EC.Plot, Draw = EC.Draw, X = EC.Export;
  var C = Draw.PALETTE;

  var $ = function (id) { return document.getElementById(id); };
  var svgs = {};

  /* Default 1e-5. The measured curves resolve that comfortably, FT8 at
   * 250 000 frames per point bottoms out near 1.4e-6, Voyager similarly. Drag
   * deeper than either supports and that point is withheld rather than
   * extrapolated. */
  var state = { bias: 0.5, cross: 0.10, snr: 10, targetExp: 5 };

  function mount(id, svg) {
    var host = $(id);
    host.innerHTML = '';
    host.appendChild(svg);
    return svg;
  }

  /* =================================================================== */
  /* 1. Entropy                                                           */

  function renderEntropy() {
    var p = state.bias;
    var h = Ch.binaryEntropy(p);

    svgs.entropy = mount('entropy-figure', Plot.chart({
      width: 560, height: 250,
      xMin: 0, xMax: 1, yMin: 0, yMax: 1.05,
      xTicks: [0, 0.25, 0.5, 0.75, 1],
      yTicks: [0, 0.25, 0.5, 0.75, 1],
      xLabel: 'P(heads)', yLabel: 'entropy, bits per toss',
      series: [{ points: Plot.sample(Ch.binaryEntropy, 0.0005, 0.9995, 300),
                 colour: C.accent, name: 'H(p)' }],
      markers: [{ x: p, y: h, label: h.toFixed(3) + ' bits', colour: C.error,
                  anchor: p > 0.6 ? 'end' : 'start' }],
      rules: [{ y: 1, label: 'maximum, one bit, at an even chance', colour: C.rule, dash: '4 3' }]
    }));

    var surprise = p <= 0.5 ? p : 1 - p;
    $('entropy-readout').innerHTML =
      '<strong>' + h.toFixed(3) + ' bits per toss</strong> <span>at P(heads) = ' +
      p.toFixed(3) + '. ' +
      (h > 0.99 ? 'Maximum: nothing about the next toss can be guessed.'
        : h < 0.05 ? 'Almost nothing is being said, you could have guessed it and been right ' +
            ((1 - surprise) * 100).toFixed(1) + '% of the time.'
        : 'You could guess correctly ' + ((1 - surprise) * 100).toFixed(1) +
          '% of the time, so only ' + h.toFixed(2) + ' bits are genuinely new.') +
      '</span>';
  }

  /* =================================================================== */
  /* 2. Capacity                                                          */

  function renderBsc() {
    var p = state.cross;
    var cap = Ch.bscCapacity(p);

    svgs.bsc = mount('bsc-figure', Plot.chart({
      width: 560, height: 250,
      xMin: 0, xMax: 1, yMin: 0, yMax: 1.05,
      xTicks: [0, 0.25, 0.5, 0.75, 1],
      yTicks: [0, 0.25, 0.5, 0.75, 1],
      xLabel: 'crossover probability p', yLabel: 'capacity, bits per use',
      series: [{ points: Plot.sample(Ch.bscCapacity, 0, 1, 400),
                 colour: C.accent, name: 'C = 1 − H(p)' }],
      markers: [{ x: p, y: cap, label: cap.toFixed(3), colour: C.error,
                  anchor: p > 0.6 ? 'end' : 'start' }],
      rules: [{ x: 0.5, label: 'useless', colour: C.error, dash: '4 3' }]
    }));

    $('bsc-readout').innerHTML =
      '<strong>' + cap.toFixed(3) + ' bits per channel use</strong> <span>at p = ' +
      p.toFixed(3) + '. ' +
      (Math.abs(p - 0.5) < 0.02
        ? 'At a coin-flip the channel carries nothing at all: the output is independent of the input.'
        : p > 0.5
          ? 'The channel lies more often than not, so invert everything it says and it is as good as one with p = ' +
            (1 - p).toFixed(3) + '.'
          : 'To send reliably you must slow down to at most this rate. Shannon says a code exists that gets there; he does not say which.') +
      '</span>';
  }

  function renderAwgn() {
    var db = state.snr;
    var cap = Ch.awgnCapacity(Ch.dbToLinear(db));

    svgs.awgn = mount('awgn-figure', Plot.chart({
      width: 560, height: 250,
      xMin: -10, xMax: 30, yMin: 0, yMax: 10.5,
      xTicks: [-10, 0, 10, 20, 30],
      yTicks: [0, 2, 4, 6, 8, 10],
      xLabel: 'signal-to-noise ratio, dB', yLabel: 'capacity, bits per use',
      series: [{ points: Plot.sample(function (x) {
        return Ch.awgnCapacity(Ch.dbToLinear(x));
      }, -10, 30, 300), colour: C.accent, name: 'C = log₂(1 + S/N)' }],
      markers: [{ x: db, y: cap, label: cap.toFixed(2) + ' bits', colour: C.error }]
    }));

    $('awgn-readout').innerHTML =
      '<strong>' + cap.toFixed(2) + ' bits per channel use</strong> <span>at ' +
      db + ' dB. Every extra 3 dB, a doubling of power, buys roughly one more ' +
      'bit once you are well above the noise. Below the noise each 3 dB still ' +
      'doubles what the channel can carry, but from a very small start.</span>';
  }

  /* The floor. Capacity turned round: how little energy per message bit will
   * do, as more and more bits are sent for each one. It is the limit for a
   * code of rate R plotted against 1/R, and it flattens on ln 2. */
  function renderFloor() {
    var floor = Ch.shannonFloorDb();
    var pts = [];
    for (var n = 1; n <= 20.0001; n += 0.1) pts.push([n, Ch.rateLimitDb(1 / n)]);

    svgs.floor = mount('floor-figure', Plot.chart({
      width: 560, height: 250,
      xMin: 1, xMax: 20, yMin: -2.5, yMax: 2.5,
      xTicks: [1, 2, 5, 10, 15, 20],
      yTicks: [-2, -1, 0, 1, 2],
      xLabel: 'bits sent for each bit of message',
      yLabel: 'least energy per bit, Eb/N₀, dB',
      series: [{ points: pts, colour: C.accent, name: 'the least any code can need' }],
      rules: [{ y: floor, label: floor.toFixed(2) + ' dB, the floor', colour: C.error, dash: '5 3' }]
    }));

    $('floor-readout').innerHTML =
      '<strong>' + floor.toFixed(2) + ' dB, and no lower</strong> <span>Send two ' +
      'bits for every bit of message and the least energy per bit that can work ' +
      'is ' + Ch.rateLimitDb(1 / 2).toFixed(2) + ' dB. Send three and it is ' +
      Ch.rateLimitDb(1 / 3).toFixed(2) + ' dB, ten and it is ' +
      Ch.rateLimitDb(1 / 10).toFixed(2) + ' dB. The curve keeps falling and never ' +
      'reaches the dashed line.</span>';
  }

  /* =================================================================== */
  /* 3. Coded versus uncoded                                              */

  function renderCoded() {
    var lo = 0, hi = 12;
    var series = [
      { name: 'uncoded BPSK', points: Plot.sample(Ch.uncodedBer, lo, hi, 240),
        colour: C.ink, dash: '5 3' },
      { name: 'Hamming(7,4)', points: Plot.sample(Co.hammingBer, lo, hi, 240),
        colour: Plot.SERIES[1] },
      { name: 'extended (8,4)', points: Plot.sample(function (x) {
          return Co.extendedHamming(x).ber; }, lo, hi, 240), colour: Plot.SERIES[2] },
      { name: 'RS(255,223)', points: Plot.sample(function (x) {
          return Co.rsBer(x, 255, 223, 8); }, lo, hi, 240), colour: Plot.SERIES[4] }
    ];

    /* Where coding starts to pay. Below it the parity steals energy from the
     * data and the code makes things worse, which is worth marking, because
     * "more coding is better" is the intuition everyone brings. */
    var crossover = null;
    for (var x = lo; x < hi; x += 0.01) {
      if (Co.hammingBer(x) < Ch.uncodedBer(x)) { crossover = x; break; }
    }

    svgs.coded = mount('coded-figure', Plot.chart({
      width: 620, height: 320, left: 64,
      xMin: lo, xMax: hi, yMin: 1e-8, yMax: 0.5, logY: true,
      xTicks: [0, 2, 4, 6, 8, 10, 12],
      yTicks: [1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 1e-1],
      xLabel: 'Eb/N₀, dB', yLabel: 'bit error rate',
      series: series,
      rules: crossover === null ? [] : [
        { x: crossover, label: 'coding starts to pay', colour: C.error, dash: '5 3' }
      ]
    }));

    $('coded-readout').innerHTML = crossover === null
      ? '<strong>No crossover in range</strong>'
      : '<strong>Below ' + crossover.toFixed(2) + ' dB, Hamming(7,4) is worse than ' +
        'no code at all</strong> <span>Parity symbols carry energy that could have ' +
        'gone into the data. Below this point the energy spent on the check bits ' +
        'costs more than the corrections win back. Coding is not free and it is ' +
        'not always worth it.</span>';

    var gain = Co.requiredEbN0(function (x) { return Ch.uncodedBer(x); }, 1e-5) -
               Co.requiredEbN0(Co.hammingBer, 1e-5);
    $('coded-catches').innerHTML =
      'At one error in a hundred thousand, Hamming(7,4) saves <strong>' +
      gain.toFixed(2) + ' dB</strong> over sending with no code, decoding from hard decisions. That is the ' +
      'first error-correcting code in history, and it buys less than half a ' +
      'decibel. ' +
      '<em>One caveat on the extended (8,4) curve:</em> it counts only errors that ' +
      'get <em>through</em>. Frames it declares uncorrectable are dropped, not ' +
      'delivered wrong, so part of its apparent advantage is declining to answer, ' +
      'which is a different virtue from correcting better.';
  }

  /* =================================================================== */
  /* 4. The chase                                                         */

  function renderChase() {
    var target = Math.pow(10, -state.targetExp);
    var pts = Co.chasePoints(target);

    /* The wall: the least Eb/N0 that any code of a given rate can work at. */
    var bound = [];
    for (var rate = 0.02; rate <= 1.0001; rate += 0.01) bound.push([Ch.rateLimitDb(rate), rate]);

    var markers = pts.map(function (p) {
      var place = p.place || {};
      return {
        x: p.ebn0, y: p.rate,
        label: (p.label || p.name) + (p.year ? ' · ' + p.year : ''),
        /* The measured point is marked differently from the computed ones:
         * it carries simulation uncertainty the analytic curves do not. */
        colour: p.measured ? C.good : (p.year ? C.accent : C.inkSoft),
        fill: p.measured ? C.goodWash : C.paper,
        r: p.measured ? 7.5 : 5.5,
        anchor: place.anchor || 'start',
        dy: place.dy
      };
    });

    var floor = Ch.shannonFloorDb();

    svgs.chase = mount('chase-figure', Plot.chart({
      width: 680, height: 400, left: 66,
      xMin: -3, xMax: 14, yMin: 0, yMax: 1.2,
      xTicks: [-3, 0, 3, 6, 9, 12],
      yTicks: [0, 0.25, 0.5, 0.75, 1],
      xLabel: 'energy per bit against noise needed, Eb/N₀, dB',
      yLabel: 'code rate, message bits per bit sent',
      series: [{ name: 'Shannon limit (1948)', points: bound, colour: C.error, width: 3.4 }],
      markers: markers,
      rules: [{ x: floor, label: floor.toFixed(2) + ' dB, the floor', colour: C.error, dash: '2 3' }],
      legend: true
    }));

    var best = pts.reduce(function (m, p) {
      return (p.year && (!m || p.ebn0 < m.ebn0)) ? p : m;
    }, null);
    var stacked = pts.filter(function (p) { return p.name.indexOf('CCSDS') === 0; })[0];
    var turbo = pts.filter(function (p) { return p.name.indexOf('Turbo') === 0; })[0];
    var ft8 = pts.filter(function (p) { return p.name.indexOf('FT8') === 0; })[0];

    $('chase-readout').innerHTML =
      '<strong>Target: one error in ' + Math.pow(10, state.targetExp).toLocaleString('en-GB') +
      '</strong> <span>Of the codes this project has built and verified, ' +
      (best ? '<strong>' + best.name + ' (' + best.year + ')</strong> gets closest, ' +
        'needing ' + best.ebn0.toFixed(2) + ' dB, still ' +
        (best.ebn0 - Ch.rateLimitDb(best.rate)).toFixed(2) +
        ' dB short of the limit for its rate.' : '') +
      (stacked && ft8 && stacked.ebn0 < ft8.ebn0
        ? ' <strong>Note what that means:</strong> a code from ' + stacked.year +
          ' beats one from ' + ft8.year + '. The chase is not a straight line.'
        : '') +
      '</span>';

    /* Where a published figure exists, show it beside the computed one. A
     * computed value that agrees validates the computation; one that disagrees
     * is a finding, not something to quietly adjust. */
    var compared = pts.filter(function (p) { return p.published !== undefined; });
    if (compared.length) {
      $('chase-compare').innerHTML =
        '<strong>Against the literature.</strong> ' +
        compared.map(function (p) {
          return p.name + ': computed <strong>' + p.ebn0.toFixed(2) +
            ' dB</strong>, published ' + p.published + ' dB, ' +
            (Math.abs(p.agreement) < 0.3 ? 'agree to ' : 'differ by ') +
            Math.abs(p.agreement).toFixed(2) + ' dB';
        }).join('. ') + '. ' +
        'Nothing in that comparison is plotted, the figure shows only what this ' +
        'project computed or measured. The published figures are read from ' +
        'CCSDS 130.1-G-3 and from Costello and Forney (2007). The two stacked-code ' +
        'and turbo points are simulated, so treat them as about 2.3 and about ' +
        '1.2 dB. The turbo point has no published twin: the nearest, the UMTS ' +
        'turbo code at a block of 640 bits, needs 1.24 dB (Valenti and Sun, 2001). ' +
        'FT8 has no published Eb/N0 figure for its code alone. Its published ' +
        'sensitivity is for the whole mode, as a signal-to-noise ratio in ' +
        '2500 Hz: −19.6 dB with this kind of decoder and −20.8 dB with the ' +
        'two refinements WSJT-X adds. The FT8 Explorer in this series reaches ' +
        'half its frames at −19.6 dB.';
    } else {
      $('chase-compare').innerHTML =
        '<strong>Against the literature.</strong> The published figures available ' +
        'to this project are quoted at a bit error rate of 10⁻⁵; at other targets ' +
        'there is nothing to compare against, so nothing is claimed.';
    }

    var resolved = Co.ft8MeasuredFloor();

    $('chase-gaps').innerHTML =
      '<strong>Every point here is computed or measured, never cited.</strong> ' +
      'The Hamming figures come from enumerating all 128 error patterns through ' +
      'the same decoder as the Hamming Playground; the Reed–Solomon figures from ' +
      'the standard block-error expression. ' +
      (stacked && ft8
        ? '<strong>The surprise is the shape.</strong> The gap to the limit ' +
          'shrinks steadily from 1950 to 1993, Hamming, then Reed–Solomon, then ' +
          'two codes stacked, then turbo, and then <strong>FT8 (' + ft8.year +
          ') sits well back from the wall</strong>, needing ' + ft8.ebn0.toFixed(2) +
          ' dB where the stacked pair needs ' + stacked.ebn0.toFixed(2) + '. ' +
          'That is not FT8 being worse engineering. The stacked pair works on an ' +
          'interleaved frame of <strong>10 200 bits</strong>, and a probe has all ' +
          'the latency in the world; FT8’s code is <strong>174 bits</strong> and ' +
          'the whole transmission must fit inside 12.64 seconds. Short codes pay a ' +
          'heavy and unavoidable penalty, so FT8 is solving a harder problem with ' +
          'far less to work with. ' +
          '<em>The FT8 point is also conservative:</em> WSJT-X runs ' +
          'ordered-statistics decoding when belief propagation fails, and this ' +
          'decoder does not. '
        : '<strong>A measured point is withheld at this target.</strong> The ' +
          'simulations resolve to about ' + (resolved ? resolved.toExponential(0) : '1e-6') +
          ' and no further, thousands of frames per point is a large ' +
          'number of bits, but below that only a handful of errors remain and the ' +
          'curve would describe the random number generator rather than the code. ' +
          'Extrapolating would be exactly the invented data point this figure must ' +
          'not contain. ') +
      (turbo
        ? '<strong>Blocklength is the hidden axis.</strong> The turbo point is at ' +
          'a block of ' + EC.TurboMeasured.blockLength + ' bits with ' +
          EC.TurboMeasured.iterations + ' decoding iterations; quote a turbo figure ' +
          'without saying which and it means very little. Longer blocks do better, ' +
          'and that is exactly the constraint FT8 cannot buy its way out of.'
        : '');
  }

  /* =================================================================== */

  function renderAll() {
    renderEntropy();
    renderBsc();
    renderAwgn();
    renderFloor();
    renderCoded();
    renderChase();
  }

  function bind() {
    $('bias').addEventListener('input', function () {
      state.bias = parseInt(this.value, 10) / 1000;
      $('bias-out').textContent = state.bias.toFixed(3);
      renderEntropy();
    });

    $('cross').addEventListener('input', function () {
      state.cross = parseInt(this.value, 10) / 1000;
      $('cross-out').textContent = state.cross.toFixed(3);
      renderBsc();
    });

    $('snr').addEventListener('input', function () {
      state.snr = parseInt(this.value, 10);
      $('snr-out').textContent = state.snr + ' dB';
      renderAwgn();
    });

    $('target').addEventListener('input', function () {
      state.targetExp = parseInt(this.value, 10);
      $('target-out').textContent = '1e-' + state.targetExp;
      renderChase();
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (btn) {
      btn.addEventListener('click', function () {
        var which = this.getAttribute('data-export');
        var svg = svgs[which];
        if (!svg) return;
        var tag = which === 'chase' ? 'ber1e' + state.targetExp : 'view';
        if (this.getAttribute('data-fmt') === 'svg') X.downloadSVG(svg, tag, 'shannon-' + which);
        else X.downloadPNG(svg, tag, 'shannon-' + which, 2);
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

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    renderAll();
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
