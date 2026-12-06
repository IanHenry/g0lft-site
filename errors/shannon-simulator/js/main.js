/* Shannon Channel Simulator, state, wiring, event handlers. */
(function (root) {
  'use strict';

  var EC = root.EC;
  var Ch = EC.Channel, Co = EC.Coding, Plot = EC.Plot, Draw = EC.Draw, X = EC.Export;
  var C = Draw.PALETTE;
  /* Numbers for the page, with a true minus sign on negative values. */
  var num = Plot.fixed;

  var $ = function (id) { return document.getElementById(id); };
  var svgs = {};

  /* Default 1e-5. The measured curves resolve that comfortably, FT8 at
   * 250 000 frames per point bottoms out near 1.4e-6, Voyager similarly. Drag
   * deeper than either supports and that point is withheld rather than
   * extrapolated. */
  var state = { bias: 0.5, cross: 0.10, snr: 10, targetExp: 5, band: 40 };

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
      xLabel: 'chance of heads', yLabel: 'entropy, bits per toss',
      /* One curve, named by the axis, so no legend: the legend sat on the
       * maximum line and the readout ran into it. */
      legend: false,
      series: [{ points: Plot.sample(Ch.binaryEntropy, 0.0005, 0.9995, 300),
                 colour: C.accent, name: 'entropy' }],
      /* Near the top the label goes under the point, clear of the dashed
       * maximum line. */
      markers: [{ x: p, y: h, label: h.toFixed(3) + ' bits', colour: C.error,
                  anchor: p > 0.6 ? 'end' : 'start', dy: h > 0.8 ? 22 : undefined }],
      rules: [{ y: 1, label: 'most possible, one bit, at an even chance', colour: C.inkSoft, dash: '4 3' }]
    }));

    var surprise = p <= 0.5 ? p : 1 - p;
    var right = ((1 - surprise) * 100).toFixed(1);
    /* Only an even chance is the maximum. Between about 0.44 and 0.56 the
     * entropy is above 0.99 bits and still short of it. */
    $('entropy-readout').innerHTML =
      '<strong>' + h.toFixed(3) + ' bits per toss.</strong> <span>' +
      (p === 0.5 ? 'This is the most possible.'
        : h > 0.99 ? 'This is very nearly the most possible.'
        : 'A guess is right ' + right + '% of the time.') +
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
      xLabel: 'chance each bit is flipped, p', yLabel: 'capacity, bits for each bit sent',
      legend: false,
      series: [{ points: Plot.sample(Ch.bscCapacity, 0, 1, 400),
                 colour: C.accent, name: 'C = 1 − H(p)' }],
      markers: [{ x: p, y: cap, label: cap.toFixed(3), colour: C.error,
                  anchor: p > 0.6 ? 'end' : 'start' }],
      rules: [{ x: 0.5, label: 'useless', colour: C.error, dash: '4 3' }]
    }));

    $('bsc-readout').innerHTML =
      '<strong>' + cap.toFixed(3) + ' bits of message for each bit sent.</strong> <span>' +
      (Math.abs(p - 0.5) < 0.02
        ? 'What comes out has nothing to do with what went in.'
        : p > 0.5
          ? 'Turn over everything it says and it is as good as p = ' + (1 - p).toFixed(3) + '.'
          : 'No code can send reliably any faster.') +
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
      xLabel: 'signal-to-noise ratio, dB', yLabel: 'capacity, bits per value sent',
      legend: false,
      series: [{ points: Plot.sample(function (x) {
        return Ch.awgnCapacity(Ch.dbToLinear(x));
      }, -10, 30, 300), colour: C.accent, name: 'C = log₂(1 + S/N)' }],
      markers: [{ x: db, y: cap, label: cap.toFixed(2) + ' bits', colour: C.error,
                  anchor: db > 22 ? 'end' : 'start' }]
    }));

    $('awgn-readout').innerHTML =
      '<strong>' + cap.toFixed(2) + ' bits for each value sent.</strong>';
  }

  /* The limit for codes that send binary symbols. It rises without limit
   * towards rate 1, and drawn all the way to the chart's edge it runs flat
   * along the top and seems to pass through the uncoded point at 9.6 dB,
   * which is not on it (there is no finite limit at rate 1). So the line stops
   * at rate 0.997, about 7 dB, and a note says where it goes.
   *
   * On the chase chart it can stop sooner. At one error in 1,000 sending with
   * no code needs only 6.79 dB, left of 7.07 dB, and a line running on past
   * that point looked as if no code at all beat the limit. The line is the
   * limit for decoding with vanishingly few errors, which a code allowed one
   * error in 1,000 is not held to. So on the chase chart it ends at maxDb,
   * clear to the left of the uncoded point, at every target. */
  var PUBLISHED_COLOUR = '#a8650a', PUBLISHED_WASH = '#fbecd2';
  var BOUND_TOP = 0.997;
  var BOUND_NOTE = { x: 3, y: 1.08, text: 'needs ever more energy as the share nears 1', colour: C.error };
  function binaryBound(maxDb) {
    var top = BOUND_TOP;
    if (maxDb !== undefined && Ch.binaryRateLimitDb(top) > maxDb) {
      /* The rate at which the limit reaches maxDb, by halving. */
      var lo = 0.5, hi = top;
      for (var k = 0; k < 60; k++) {
        var mid = (lo + hi) / 2;
        if (Ch.binaryRateLimitDb(mid) > maxDb) hi = mid; else lo = mid;
      }
      top = lo;
    }
    var pts = [];
    for (var rate = 0.01; rate < top; rate += 0.01) pts.push([Ch.binaryRateLimitDb(rate), rate]);
    [0.995, top].forEach(function (r) { if (r <= top) pts.push([Ch.binaryRateLimitDb(r), r]); });
    return pts;
  }
  /* The chase chart's frame, shared by the chart and by the label placing
   * that has to know where things land in pixels. */
  var CHASE = { width: 680, height: 400, left: 66, right: 18, top: 18, bottom: 52,
                xMin: -3, xMax: 14, yMin: 0, yMax: 1.2 };
  function chasePx(db) {
    return CHASE.left + (db - CHASE.xMin) / (CHASE.xMax - CHASE.xMin) *
      (CHASE.width - CHASE.left - CHASE.right);
  }
  /* How far left of the uncoded point the line stops (0.4 dB is 14 pixels,
   * clear of the circle), and the width of a label character. */
  var BOUND_CLEAR_DB = 0.4, LABEL_CHAR_PX = 6.6;
  var ENERGY_AXIS ='energy needed per bit of message, compared with the noise in 1 Hz, dB';

  /* The floor. The same axes and the same line as the chase chart below, so
   * the two read together: energy per message bit across, the share of the
   * bits sent that are message up the side. Sending more bits for each bit of
   * message means moving down the chart, and the least energy per message bit
   * moves left, towards -1.59 dB and never past it. */
  function renderFloor() {
    var floor = Ch.shannonFloorDb();

    svgs.floor = mount('floor-figure', Plot.chart({
      width: 680, height: 400, left: 66,
      xMin: -3, xMax: 14, yMin: 0, yMax: 1.2,
      xTicks: [-3, 0, 3, 6, 9, 12],
      yTicks: [0, 0.25, 0.5, 0.75, 1],
      xLabel: ENERGY_AXIS,
      yLabel: 'share of the bits sent that are message',
      legend: false,
      series: [{ name: 'Shannon limit, plain 1s and 0s', points: binaryBound(),
                 colour: C.error, width: 3.4 }],
      rules: [{ x: floor, label: num(floor, 2) + ' dB, the floor', colour: C.error, dash: '2 3' }],
      notes: [BOUND_NOTE]
    }));

    $('floor-readout').innerHTML =
      '<strong>' + num(floor, 2) + ' dB, and no lower.</strong> <span>With half the bits ' +
      'sent as message the limit is ' + num(Ch.binaryRateLimitDb(1 / 2), 2) + ' dB, with a third ' +
      num(Ch.binaryRateLimitDb(1 / 3), 2) + ' dB and with a tenth ' +
      num(Ch.binaryRateLimitDb(1 / 10), 2) + ' dB.</span>';
  }

  /* =================================================================== */
  /* 3. Coded versus uncoded                                              */

  function renderCoded() {
    var lo = 0, hi = 12;
    var series = [
      { name: 'no code', points: Plot.sample(Ch.uncodedBer, lo, hi, 240),
        colour: C.ink, dash: '5 3' },
      { name: 'Hamming(7,4)', points: Plot.sample(Co.hammingBer, lo, hi, 240),
        colour: Plot.SERIES[1] },
      { name: 'extended (8,4)', points: Plot.sample(function (x) {
          return Co.extendedHamming(x).ber; }, lo, hi, 240), colour: Plot.SERIES[2] },
      { name: 'RS(255,223)', points: Plot.sample(function (x) {
          return Co.rsBer(x, 255, 223, 8); }, lo, hi, 240), colour: Plot.SERIES[4] }
    ];

    /* Where Hamming(7,4) starts to pay. Below it the parity steals energy from
     * the data and the code makes things worse, which is worth marking,
     * because "more coding is better" is the intuition everyone brings. The
     * crossover is Hamming's alone: the other codes cross elsewhere. */
    var crossover = null;
    for (var x = lo; x < hi; x += 0.01) {
      if (Co.hammingBer(x) < Ch.uncodedBer(x)) { crossover = x; break; }
    }

    svgs.coded = mount('coded-figure', Plot.chart({
      width: 620, height: 320, left: 118,
      xMin: lo, xMax: hi, yMin: 1e-8, yMax: 0.5, logY: true,
      xTicks: [0, 2, 4, 6, 8, 10, 12],
      yTicks: [1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 1e-1],
      xLabel: 'energy per bit of message, compared with the noise in 1 Hz, dB',
      yLabel: 'bit error rate',
      series: series,
      /* The label sits low and to the left of its line. At the top right it
       * ran into the legend's first entry. */
      rules: crossover === null ? [] : [
        { x: crossover, label: 'Hamming starts to pay', colour: C.error, dash: '5 3',
          labelAnchor: 'end', labelY: 3e-8 }
      ]
    }));

    $('coded-readout').innerHTML = crossover === null
      ? '<strong>No crossover in range.</strong>'
      : '<strong>Below ' + num(crossover, 2) + ' dB, Hamming(7,4) is worse than ' +
        'no code at all.</strong> <span>There its check bits cost more energy than ' +
        'their corrections win back.</span>';

    var gain = Co.requiredEbN0(function (x) { return Ch.uncodedBer(x); }, 1e-5) -
               Co.requiredEbN0(Co.hammingBer, 1e-5);
    $('coded-catches').innerHTML =
      'At one error in 100,000, Hamming(7,4) saves ' + gain.toFixed(2) + ' dB over ' +
      'sending with no code, decoding from bits already rounded to 0 or 1. The ' +
      'extended (8,4) curve counts only errors that get through. Frames it declares ' +
      'uncorrectable are dropped, so part of its advantage comes from declining to answer.';
  }

  /* =================================================================== */
  /* 4. The chase                                                         */

  function renderChase() {
    var target = Math.pow(10, -state.targetExp);
    var all = Co.chasePoints(target);
    /* The chart shows the six codes the article's table names; the extras
     * stay in the published-figures comparison below. */
    var pts = all.filter(function (p) { return !p.extra; });

    /* The wall: the least Eb/N0 at which any code of a given rate, sending
     * binary symbols as every code on this chart does, can work. It is the
     * binary-input limit, not the general one of the floor chart above: a
     * binary signal cannot do what an unconstrained one can, and charging
     * these codes for that would overstate their gaps at high rates. It runs
     * off to the right as the rate approaches 1, where sending uncoded bits
     * reliably would take unlimited energy. */
    var uncoded = pts.filter(function (p) { return !p.year; })[0];
    var bound = binaryBound(uncoded ? uncoded.ebn0 - BOUND_CLEAR_DB : undefined);
    /* A label may run to 4 pixels short of the chart's edge; one moved under
     * its point ends at the plot's right edge, where the estimate of its
     * width has room to be short. */
    var rightEdge = CHASE.width - 4, plotRight = CHASE.width - CHASE.right;

    var markers = pts.map(function (p) {
      var place = p.place || {};
      /* At deeper targets the points move right, and a label that would run
       * off the chart (about 6.6 pixels a character) goes on the left. If on
       * the left it would cross the limit line, as Reed-Solomon's does at one
       * error in 10 million and beyond, it goes under the point instead, its
       * end at the chart's right edge. */
      var text = (p.label || p.name) + (p.year ? ' · ' + p.year : '');
      var xPx = chasePx(p.ebn0), wPx = text.length * LABEL_CHAR_PX;
      if (xPx + 11 + wPx > rightEdge) {
        var linePx = p.rate < 1 ? chasePx(Ch.binaryRateLimitDb(Math.min(p.rate + 0.08, BOUND_TOP))) : -Infinity;
        place = xPx - 11 - wPx > linePx + 8
          ? { anchor: 'end', dy: place.dy }
          : { anchor: 'end', dy: 21, dx: plotRight - (xPx - 11) };
      }
      return {
        x: p.ebn0, y: p.rate,
        label: text,
        /* The measured point is marked differently from the computed ones:
         * it carries simulation uncertainty the analytic curves do not. */
        colour: p.measured ? C.good : (p.year ? C.accent : C.inkSoft),
        fill: p.measured ? C.goodWash : C.paper,
        r: p.measured ? 7.5 : 5.5,
        anchor: place.anchor || 'start',
        dy: place.dy,
        dx: place.dx
      };
    });

    /* Berrou, Glavieux and Thitimajshima's own turbo code (ICC '93), the one
     * published point (Coding.PUBLISHED_POINTS). Drawn as a square, and only
     * at the error rate it was published for. */
    var published = Co.publishedPointsAt(target);
    published.forEach(function (p) {
      markers.push({
        x: p.ebn0, y: p.rate, shape: 'square', r: 6,
        colour: PUBLISHED_COLOUR, fill: PUBLISHED_WASH,
        label: p.label, labelAt: { x: 1.8, y: 0.62 }
      });
    });

    var floor = Ch.shannonFloorDb();

    svgs.chase = mount('chase-figure', Plot.chart({
      width: CHASE.width, height: CHASE.height, left: CHASE.left,
      xMin: CHASE.xMin, xMax: CHASE.xMax, yMin: CHASE.yMin, yMax: CHASE.yMax,
      xTicks: [-3, 0, 3, 6, 9, 12],
      yTicks: [0, 0.25, 0.5, 0.75, 1],
      xLabel: ENERGY_AXIS,
      yLabel: 'share of the bits sent that are message',
      series: [{ name: 'Shannon limit, plain 1s and 0s', points: bound, colour: C.error, width: 3.4 }],
      markers: markers,
      rules: [{ x: floor, label: num(floor, 2) + ' dB, the floor', colour: C.error, dash: '2 3' }],
      notes: [BOUND_NOTE],
      legend: true, legendAt: 'bottom-right', legendWidth: 240,
      legendMarkers: [
        { colour: C.good, fill: C.goodWash, r: 7.5, label: 'simulated' },
        { colour: C.accent, fill: C.paper, r: 5.5, label: 'calculated' },
        { colour: C.inkSoft, fill: C.paper, r: 5.5, label: 'no code' },
        { colour: PUBLISHED_COLOUR, fill: PUBLISHED_WASH, r: 6, shape: 'square',
          label: 'published figure' }
      ]
    }));

    var best = pts.reduce(function (m, p) {
      return (p.year && (!m || p.ebn0 < m.ebn0)) ? p : m;
    }, null);
    var stacked = pts.filter(function (p) { return p.name.indexOf('CCSDS') === 0; })[0];
    var turbo = pts.filter(function (p) { return p.name.indexOf('Turbo') === 0; })[0];
    var ft8 = pts.filter(function (p) { return p.name.indexOf('FT8') === 0; })[0];

    /* The measured codes this target leaves out, and how deep each
     * simulation actually resolves. */
    var MEASURED = [
      { name: 'FT8', key: 'FT8', floor: Co.ft8MeasuredFloor() },
      { name: 'the stacked pair', key: 'CCSDS', floor: Co.voyagerFloor() },
      { name: 'the turbo code', key: 'Turbo', floor: Co.turboFloor() }
    ];
    var withheld = MEASURED.filter(function (m) {
      return !pts.some(function (p) { return p.name.indexOf(m.key) === 0; });
    });

    $('chase-readout').innerHTML =
      (best
        ? '<strong>' + (best.label || best.name) + ' (' + best.year + ') gets closest.</strong> <span>' +
          'Of the codes calculated or simulated for this page it is nearest the line, ' +
          num(best.ebn0 - Ch.binaryRateLimitDb(best.rate), 2) + ' dB short at ' +
          num(best.ebn0, 2) + ' dB.'
        : '<strong>At one error in ' + Math.pow(10, state.targetExp).toLocaleString('en-GB') +
          '.</strong> <span>') +
      (published.length
        ? ' Berrou’s published turbo code, the amber square, is nearer the line, ' +
          num(published[0].ebn0 - Ch.binaryRateLimitDb(published[0].rate), 2) + ' dB short.'
        : '') +
      (withheld.length
        ? ' The simulations cannot reach this target for ' + listNames(withheld) +
          ', so ' + (withheld.length === 1 ? 'it is' : 'they are') + ' left off.'
        : '') +
      '</span>';

    /* Where a published figure exists, show it beside the computed one. A
     * computed value that agrees validates the computation; one that disagrees
     * is a finding, not something to quietly adjust. */
    var compared = all.filter(function (p) { return p.published !== undefined; });
    var berrou = Co.PUBLISHED_POINTS[0];
    $('chase-gaps').innerHTML =
      'The green points are simulated by running each real decoder over a noisy ' +
      'channel, and the others are calculated. The amber square is Berrou’s ' +
      'published result, shown only at one error in 100,000, the rate it was ' +
      'published for. ' +
      (withheld.length
        ? 'The simulations resolve error rates down to about ' + andList(MEASURED.map(function (m) {
            return inWords(m.floor) + ' for ' + m.name;
          })) + '. Below that only a handful of errors remain, so ' + listNames(withheld) +
          ' cannot be placed at one error in ' +
          Math.pow(10, state.targetExp).toLocaleString('en-GB') + '. '
        : '') +
      (stacked && ft8
        ? 'FT8 (' + ft8.year + ') needs ' + num(ft8.ebn0, 2) + ' dB where two codes stacked (' +
          stacked.year + ') need ' + num(stacked.ebn0, 2) + ', because its code is ' +
          '174 bits long against the stacked pair’s 10,200, and short codes pay an ' +
          'unavoidable penalty. The decoder simulated here also has no second, slower ' +
          'try, which WSJT-X has. '
        : '') +
      (turbo
        ? 'The turbo point is for a block of ' + EC.TurboMeasured.blockLength + ' bits with ' +
          EC.TurboMeasured.iterations + ' decoding passes, and longer blocks do better. ' +
          turboCaution(state.targetExp)
        : '');

    if (compared.length) {
      $('chase-compare').innerHTML =
        'Published figures check the calculations and are not plotted. ' +
        compared.map(function (p) {
          return (p.label || p.name) + ' needs ' + num(p.ebn0, 2) + ' dB here and ' +
            p.published + ' dB as published, ' +
            (Math.abs(p.agreement) < 0.3 ? 'agreeing to ' : 'differing by ') +
            Math.abs(p.agreement).toFixed(2) + ' dB.';
        }).join(' ') + ' ' +
        'These are read from CCSDS 130.1-G-3 and Costello and Forney (2007). The ' +
        'turbo point has no published twin, and the nearest, the UMTS turbo code at ' +
        '640 bits, needs 1.24 dB (Valenti and Sun, 2001). Berrou, Glavieux and ' +
        'Thitimajshima’s turbo code of 1993, the amber square, is rate 1/2 with a ' +
        '65,536-bit interleaver, at ' + berrou.ebn0 + ' dB (ICC ’93), ' +
        num(berrou.ebn0 - Ch.binaryRateLimitDb(berrou.rate), 2) + ' dB short of the ' +
        'line. FT8 has no published figure for its code alone. Its published ' +
        'sensitivity is for the whole mode, −19.6 dB in 2500 Hz with this kind of ' +
        'decoder and −20.8 dB with the two refinements WSJT-X adds.';
    } else {
      $('chase-compare').innerHTML =
        'The published figures these points are checked against are quoted at one ' +
        'error in 100,000, so at this target there is nothing to compare.';
    }
  }

  /* An error rate in words, "one in 700,000", to two significant figures. */
  function inWords(rate) {
    if (!rate) return 'nothing measured';
    var n = 1 / rate, mag = Math.pow(10, Math.floor(Math.log10(n)) - 1);
    return 'one in ' + (Math.round(n / mag) * mag).toLocaleString('en-GB');
  }
  function andList(items) {
    return items.length > 1 ? items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1]
      : items[0];
  }
  function listNames(list) { return andList(list.map(function (m) { return m.name; })); }

  /* How far the turbo point can be trusted, at the target the article uses.
   * Resampling the eight independently seeded chunks behind each point puts
   * 90% of the crossings between 1.10 and 1.17 dB. The curve is shallow
   * there because it is near the code's error floor: from 1.2 dB up about one
   * block in a thousand fails whatever the signal, and how many bits each
   * failed block gets wrong decides the rate (one chunk of 6000 blocks at
   * 1.1 dB held 283 bit errors where the others held 21 to 182). */
  function turboCaution(targetExp) {
    if (targetExp !== 5) return '';
    return 'Here it is simulated over ' +
      EC.TurboMeasured.frames.toLocaleString('en-GB') + ' blocks a point and is good ' +
      'to about a twentieth of a decibel either way.';
  }

  /* =================================================================== */

  /* Panel 3, why there is a floor. Fixed signal power and noise per hertz,
   * P/N0 = 1000 Hz; the slider sets the band from 10 Hz to 1 MHz on a log
   * scale (0..100 -> 10^1..10^6). Both charts are drawn against the power of
   * ten so the wide range fits, and the ticks say 10 Hz, 100 Hz and so on. */
  var WHY_P_N0 = 1000;
  function bandFromSlider(v) { return Math.pow(10, 1 + 5 * v / 100); }
  function hz(B) {
    return B >= 1e6 ? (B / 1e6).toFixed(B >= 1e7 ? 0 : 1).replace(/\.0$/, '') + ' MHz'
      : B >= 1e3 ? (B / 1e3).toFixed(B >= 1e4 ? 0 : 1).replace(/\.0$/, '') + ' kHz'
      : Math.round(B) + ' Hz';
  }
  function tickHz(t) { return ['10 Hz', '100 Hz', '1 kHz', '10 kHz', '100 kHz', '1 MHz'][Math.round(t) - 1] || ''; }

  /* A ratio in words, to two significant figures: "100", "3.2", "0.45". */
  function times(r) {
    var mag = Math.pow(10, Math.floor(Math.log10(r)) - 1);
    var v = Math.round(r / mag) * mag;
    return v >= 100 ? Math.round(v).toLocaleString('en-GB') : String(+v.toPrecision(2));
  }

  function renderWhyFloor() {
    var B = bandFromSlider(state.band);
    var lg = Math.log10(B);
    var ceiling = Ch.bandCeiling(WHY_P_N0);
    /* Named bits, not C: C is the palette, and shadowing it here once left
     * every colour on these two charts undefined. */
    var bits = Ch.bandCapacity(WHY_P_N0, B);
    var E = Ch.bandEnergyPerBit(WHY_P_N0, B), Edb = 10 * Math.log10(E);
    var floor = Ch.shannonFloorDb();
    /* Near 1 MHz the energy per bit is within a hundredth of a decibel of
     * the floor (-1.5896 against -1.5917 dB), and to two places the two print
     * the same. A third place on the energy per bit, and on how far above the
     * floor it is, shows it still above. The floor itself stays -1.59 dB, as
     * everywhere else in the series. */
    var dp = Edb - floor < 0.01 ? 3 : 2;
    /* The signal against all the noise in the band, P/(N0 B). */
    var snr = WHY_P_N0 / B, snrDb = 10 * Math.log10(snr);
    var cap = [], ene = [];
    for (var x = 1; x <= 6.0001; x += 0.02) {
      var b = Math.pow(10, x);
      cap.push([x, Ch.bandCapacity(WHY_P_N0, b)]);
      ene.push([x, 10 * Math.log10(Ch.bandEnergyPerBit(WHY_P_N0, b))]);
    }
    $('band-out').textContent = hz(B);

    svgs.whyCapacity = mount('why-capacity-figure', Plot.chart({
      width: 560, height: 230, left: 66,
      xMin: 1, xMax: 6, yMin: 0, yMax: 1600,
      xTicks: [1, 2, 3, 4, 5, 6], xTickFormat: tickHz,
      yTicks: [0, 400, 800, 1200, 1600],
      xLabel: 'wider band, and more noise let in →',
      yLabel: 'most bits a second',
      legend: false,
      series: [{ points: cap, colour: C.accent, name: 'most bits a second' }],
      rules: [{ y: ceiling, label: 'never more than ' + Math.round(ceiling) + ' bits a second',
                colour: C.inkSoft, dash: '5 3' }],
      /* Below the point, except near the bottom, where it sat on the tick
       * labels; there it goes above the point and the curve. */
      markers: [{ x: lg, y: bits, label: Math.round(bits) + ' bits a second',
                  colour: C.accent, anchor: lg > 4.5 ? 'end' : 'start',
                  dy: bits < 400 ? -14 : 18 }]
    }));

    svgs.whyEnergy = mount('why-energy-figure', Plot.chart({
      width: 560, height: 230, left: 66,
      xMin: 1, xMax: 6, yMin: -3, yMax: 12,
      xTicks: [1, 2, 3, 4, 5, 6], xTickFormat: tickHz,
      yTicks: [-3, 0, 3, 6, 9, 12],
      xLabel: 'wider band, and more noise let in →',
      yLabel: 'energy per bit, dB',
      legend: false,
      notes: [{ x: 3.2, y: 10.6, text: 'energy per bit compared with noise in one hertz', colour: C.ink }],
      series: [{ points: ene, colour: C.good, name: 'energy per bit' }],
      rules: [{ y: floor, label: 'the floor, ' + num(floor, 2) + ' dB', colour: C.error, dash: '5 3' }],
      /* Above the point, except near the top, where it touched the chart's
       * edge; there it goes beside the point, right of the falling curve. */
      markers: [{ x: lg, y: Edb, label: num(Edb, dp) + ' dB',
                  colour: C.good, anchor: lg > 4.5 ? 'end' : 'start', dy: Edb > 9 ? 4.5 : -10 }]
    }));

    var versus = snr > 1.05 ? 'the signal is ' + times(snr) + ' times the noise'
      : snr < 0.95 ? 'the noise is ' + times(1 / snr) + ' times the signal'
      : 'the signal and the noise are about equal';

    $('why-readout').innerHTML =
      '<strong>A band ' + hz(B) + ' wide carries at most ' + Math.round(bits) +
      ' bits a second, at ' + num(Edb, dp) + ' dB of energy per bit.</strong> <span>That is ' +
      num(Edb - floor, dp) + ' dB above the floor of ' + num(floor, 2) + ' dB. Across the ' +
      'band the signal-to-noise ratio is ' + num(snrDb, 1) + ' dB, so ' + versus + '.</span>';
  }

  function renderAll() {
    renderEntropy();
    renderBsc();
    renderAwgn();
    renderFloor();
    renderWhyFloor();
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

    $('band').addEventListener('input', function () {
      state.band = parseInt(this.value, 10);
      renderWhyFloor();
    });
    $('snr').addEventListener('input', function () {
      state.snr = parseInt(this.value, 10);
      $('snr-out').textContent = Plot.minus(state.snr) + ' dB';
      renderAwgn();
    });

    $('target').addEventListener('input', function () {
      state.targetExp = parseInt(this.value, 10);
      $('target-out').textContent = 'one error in ' + Math.pow(10, state.targetExp).toLocaleString('en-GB');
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
