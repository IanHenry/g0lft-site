/* Shannon Channel Simulator, how well real codes actually do.
 *
 * The rule this file is built to: "Each point needs a published,
 * citable performance figure. Do not estimate positions. If a reliable value
 * can't be found for a code, omit the point rather than guessing, an invented
 * data point in a figure about theoretical limits would be a poor
 * advertisement for the series."
 *
 * Every point chasePoints() produces is calculated or simulated here, which
 * is stricter than that. The Hamming figures come from enumerating all 128
 * error patterns through the same decoder the Hamming Playground uses; the
 * Reed-Solomon figures come from the standard block-error expression for a
 * t-error-correcting code; the stacked pair, the turbo code and FT8's LDPC
 * code are simulated, and their curves are the generated files
 * js/voyager-measured.js, js/turbo-measured.js and js/ft8-measured.js.
 *
 * The chase chart carries exactly one point that is not ours: Berrou,
 * Glavieux and Thitimajshima's own turbo result of 1993, PUBLISHED_POINTS
 * below. It is drawn as an amber square, labelled as published, and only at
 * the error rate it was published for, so it cannot be mistaken for one of
 * this project's points. The PUBLISHED table further down is different: it
 * holds published figures for codes this project also calculates, kept only
 * as a check on the calculation, and none of it is plotted.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Ch = EC.Channel;

  /* ---- Hamming(7,4), by enumeration --------------------------------------
   *
   * A compact copy of the code from the Hamming Playground, kept here because
   * each app is self-contained. Verified against the same properties: every
   * single error corrected, every double error miscorrected into an innocent
   * third bit.
   */
  var H_COLUMNS = [
    [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1],
    [1, 0, 0], [0, 1, 0], [0, 0, 1]
  ];

  function syndrome(word) {
    var s = [0, 0, 0];
    for (var i = 0; i < 7; i++) {
      if (!word[i]) continue;
      for (var k = 0; k < 3; k++) s[k] ^= H_COLUMNS[i][k];
    }
    return s;
  }

  function locate(s) {
    if (!s[0] && !s[1] && !s[2]) return -1;
    for (var i = 0; i < 7; i++) {
      if (H_COLUMNS[i][0] === s[0] && H_COLUMNS[i][1] === s[1] &&
          H_COLUMNS[i][2] === s[2]) return i;
    }
    return -1;
  }

  /* Exact post-decoding bit error rate.
   *
   * The code is linear and the channel is symmetric, so the all-zero codeword
   * gives the exact average over all 16 messages, the received word IS the
   * error pattern, and every pattern can be enumerated. No approximation and
   * no simulation noise.
   */
  function hammingBer(ebn0dB) {
    var p = Ch.channelBer(ebn0dB, 4 / 7);
    var total = 0;

    for (var pattern = 0; pattern < 128; pattern++) {
      var word = [], weight = 0;
      for (var b = 0; b < 7; b++) {
        var bit = (pattern >> b) & 1;
        word.push(bit);
        weight += bit;
      }
      var prob = Math.pow(p, weight) * Math.pow(1 - p, 7 - weight);
      if (prob === 0) continue;

      var at = locate(syndrome(word));
      var out = word.slice();
      if (at >= 0) out[at] ^= 1;

      var dataErrors = 0;
      for (var d = 0; d < 4; d++) if (out[d]) dataErrors++;
      total += prob * dataErrors;
    }
    return total / 4;
  }

  /* Extended Hamming(8,4), SECDED. Two numbers matter and they are different
   * things: how often a wrong bit gets THROUGH, and how often the decoder
   * declares failure and the frame is simply dropped. The second is not an
   * error, it is the code working. */
  function extendedHamming(ebn0dB) {
    var p = Ch.channelBer(ebn0dB, 4 / 8);
    var undetected = 0, declared = 0;

    for (var pattern = 0; pattern < 256; pattern++) {
      var word = [], weight = 0;
      for (var b = 0; b < 8; b++) {
        var bit = (pattern >> b) & 1;
        word.push(bit);
        weight += bit;
      }
      var prob = Math.pow(p, weight) * Math.pow(1 - p, 8 - weight);
      if (prob === 0) continue;

      var s = syndrome(word.slice(0, 7));
      var at = locate(s);
      var overall = 0;
      for (var i = 0; i < 8; i++) overall ^= word[i];

      var out = word.slice();
      if (at < 0 && overall) out[7] ^= 1;
      else if (at >= 0 && overall) out[at] ^= 1;
      else if (at >= 0 && !overall) { declared += prob; continue; }

      var dataErrors = 0;
      for (var d = 0; d < 4; d++) if (out[d]) dataErrors++;
      undetected += prob * dataErrors;
    }
    return { ber: undetected / 4, declaredFailureRate: declared };
  }

  /* ---- Reed-Solomon -------------------------------------------------------
   * Standard block-error expression for a t-symbol-correcting code. A symbol
   * is wrong if any of its m bits is. When the decoder cannot correct a block
   * it passes the block on as received, so the bit errors delivered are the
   * channel's own: a wrong symbol holds m*pb/ps wrong bits on average, which
   * at these error rates is barely more than one of its eight.
   *
   * An earlier version used 2^(m-1)/(2^m - 1) here, about half the bits of a
   * wrong symbol. That figure belongs to orthogonal signalling such as MFSK,
   * where a wrong symbol is equally likely to be any other. With binary
   * signalling it overstates the bit error rate fourfold and put RS(255,223)
   * at 6.29 dB, 0.13 dB above the 6.16 dB that CCSDS 130.1-G-3 (figure 5-7)
   * gives from both analysis and simulation.
   */
  function rsBer(ebn0dB, n, k, m) {
    var rate = k / n;
    var pb = Ch.channelBer(ebn0dB, rate);
    var ps = 1 - Math.pow(1 - pb, m);
    var t = Math.floor((n - k) / 2);

    var symbolErrors = 0;
    for (var i = t + 1; i <= n; i++) {
      var term = Ch.binomial(n, i) * Math.pow(ps, i) * Math.pow(1 - ps, n - i);
      if (!isFinite(term) || term === 0) continue;
      symbolErrors += i * term;
    }
    var ser = symbolErrors / n;
    return ps > 0 ? ser * (pb / ps) : 0;
  }

  /* ---- Where a curve crosses a target ------------------------------------
   * Bisection on Eb/N0. Used for the chase figure: the x position of a code is
   * the Eb/N0 at which it reaches the target error rate.
   */
  function requiredEbN0(berFn, target, lo, hi) {
    lo = lo === undefined ? -2 : lo;
    hi = hi === undefined ? 20 : hi;
    if (berFn(hi) > target) return null;      /* never reaches it in range */
    for (var i = 0; i < 200; i++) {
      var mid = (lo + hi) / 2;
      if (berFn(mid) > target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /* ---- FT8's LDPC, from measurement --------------------------------------
   *
   * The only point on the chase figure that is neither analytic nor cited: it
   * comes from running the real WSJT-X parity matrix through this project's
   * belief-propagation decoder over AWGN, in the FT8 explorer. See
   * js/ft8-measured.js for the conditions.
   *
   * The measurement runs out below about 1e-5, twenty thousand frames per
   * point is roughly a million bits, so a handful of bit errors is all that is
   * left down there. Beyond that the curve describes the random number
   * generator rather than the code, and the point is withheld rather than
   * extrapolated.
   */
  var MIN_ERRORS = 10;

  /* How many errors a point actually observed. The generators use different
   * field names because they count different things, bits for FT8, bytes for
   * the Voyager outer code, and a point resting on three observed errors is
   * not a measurement whatever it counts. */
  function observed(p) {
    return p.bitErrors !== undefined ? p.bitErrors : p.byteErrors;
  }

  function measuredCrossing(curve, target) {
    if (!curve) return null;
    for (var i = 1; i < curve.length; i++) {
      var a = curve[i - 1], b = curve[i];
      if (a.ber > target && b.ber <= target && b.ber > 0 &&
          observed(a) >= MIN_ERRORS && observed(b) >= MIN_ERRORS) {
        var la = Math.log(a.ber), lb = Math.log(b.ber), lt = Math.log(target);
        var f = (la - lt) / (la - lb);
        return a.ebn0 + f * (b.ebn0 - a.ebn0);
      }
    }
    return null;
  }

  /* The deepest error rate a measurement actually resolves. */
  function measuredFloor(curve) {
    if (!curve) return null;
    var best = null;
    curve.forEach(function (p) {
      if (observed(p) >= MIN_ERRORS && (best === null || p.ber < best)) best = p.ber;
    });
    return best;
  }

  function ft8Crossing(target) {
    return EC.FT8Measured ? measuredCrossing(EC.FT8Measured.curve, target) : null;
  }
  function ft8MeasuredFloor() {
    return EC.FT8Measured ? measuredFloor(EC.FT8Measured.curve) : null;
  }
  function voyagerCrossing(target) {
    return EC.VoyagerMeasured ? measuredCrossing(EC.VoyagerMeasured.curve, target) : null;
  }
  function voyagerFloor() {
    return EC.VoyagerMeasured ? measuredFloor(EC.VoyagerMeasured.curve) : null;
  }
  function turboCrossing(target) {
    return EC.TurboMeasured ? measuredCrossing(EC.TurboMeasured.curve, target) : null;
  }
  function turboFloor() {
    return EC.TurboMeasured ? measuredFloor(EC.TurboMeasured.curve) : null;
  }

  /* ---- Published values, for comparison ----------------------------------
   *
   * Everything plotted on the chase figure is computed or measured here. These
   * are published figures for the same code under the same conditions (BPSK,
   * additive white Gaussian noise, bit error rate 1e-5, Eb/N0 per message
   * bit), kept ONLY so the two can be put side by side. A computed figure that
   * agrees validates the computation, and one that disagrees is a finding.
   * The Reed-Solomon comparison found one: see rsBer above.
   *
   * Nothing in this table is ever plotted. It is a check, not a source.
   *
   * Sources, all read in December 2026:
   *   CCSDS 130.1-G-3, TM Synchronization and Channel Coding: Summary of
   *     Concept and Rationale (June 2020). Figure 5-7 for Reed-Solomon alone,
   *     figures 6-4 and 6-7 for the concatenated code by interleaving depth
   *     (depth 1: 2.81, depth 2: 2.51, depth 4 and 5: 2.34, ideal: 2.32 dB).
   *     Values read from plotted curves, good to about 0.03 dB.
   *   Costello and Forney, Channel Coding: The Road to Channel Capacity
   *     (Proc. IEEE, 2007): uncoded 9.6 dB.
   *   Hamming(7,4), hard decision: exact enumeration gives 9.174 dB, and a
   *     published simulation (Newcastle EEE8099 notes, part 5) ends at 9 dB
   *     with a bit error rate of 1.4e-5, which is the same curve.
   *
   * Points with no like-for-like published figure, and why:
   *   Extended Hamming(8,4)  the value here is hard-decision SECDED counting
   *       only errors that get through, with declared failures dropped. That
   *       is not what the literature plots (soft maximum likelihood, about
   *       7.4 dB), so the two must not be compared.
   *   Turbo, block 1024      no published curve for this exact code. The
   *       nearest is the UMTS turbo code, also 8-state and rate 1/3, at
   *       block 640 with 10 iterations of log-MAP: 1.235 dB (Valenti and
   *       Sun, 2001, table I). Block 5114 with 14 iterations reaches 0.417.
   *       Ours at 1.15 dB is therefore plausible for its block length. Until
   *       6 December it was 1.23 dB from 5000 frames a point, a curve that
   *       was not even monotone near 1e-5 (the crossing rested on 16 bit
   *       errors). Rerun at 48,000 frames a point from 0.9 dB up, resampling
   *       the chunks puts 90% of crossings between 1.10 and 1.17 dB.
   *   FT8 LDPC(174,91)       no published BPSK curve exists for this code.
   *       The published FT8 thresholds are for the complete mode, 8-GFSK
   *       detected noncoherently with sync overhead, as SNR in 2500 Hz:
   *       -19.6 dB for belief propagation alone and -20.8 dB with
   *       ordered-statistics decoding (Franke, Somerville and Taylor, QEX
   *       July/August 2020, table 5). The FT8 Explorer's own waveform-level
   *       decoder, which is belief propagation alone, reaches 50 per cent at
   *       -19.6 dB, which matches. In Eb/N0 the published -20.8 dB is
   *       +5.3 dB per message bit (2500 Hz x 12.64 s / 77 bits = 26.1 dB).
   */
  var PUBLISHED = {
    'Uncoded BPSK': { target: 1e-5, ebn0: 9.6,
      source: 'Costello and Forney 2007; also the closed form' },
    
    'RS(255,223)': { target: 1e-5, ebn0: 6.16,
      source: 'CCSDS 130.1-G-3, figure 5-7' },
    'CCSDS concatenated (RS + Viterbi)': { target: 1e-5, ebn0: 2.34,
      source: 'CCSDS 130.1-G-3, figure 6-7, interleaving depth 5' }
  };

  /* The one published point on the chase chart. Berrou, Glavieux and
   * Thitimajshima, ICC '93: rate 1/2, a 65,536-bit interleaver, one bit
   * error in 100,000 at 0.7 dB. */
  var PUBLISHED_POINTS = [
    { name: 'Turbo, Berrou 1993', label: 'Turbo, Berrou’s 65,536 bits · 1993 (published)',
      year: 1993, rate: 1 / 2, ebn0: 0.7, target: 1e-5, blockLength: 65536,
      source: 'Berrou, Glavieux and Thitimajshima, ICC ’93, vol 2, pp 1064-1070' }
  ];
  function publishedPointsAt(target) {
    return PUBLISHED_POINTS.filter(function (p) {
      return Math.abs(Math.log10(target) - Math.log10(p.target)) < 1e-9;
    });
  }

  function publishedFor(name, target) {
    var p = PUBLISHED[name];
    if (!p) return null;
    /* Only meaningful at the error rate the published figure refers to. */
    return Math.abs(Math.log10(target) - Math.log10(p.target)) < 1e-9 ? p : null;
  }

  /* ---- The chase ----------------------------------------------------------
   * Only codes this project has implemented and verified. Each is plotted at
   * its code rate and compared with the Shannon limit for that rate
   * (Channel.binaryRateLimitDb, the limit for binary symbols). `label` is what the figure prints where the name
   * would mean nothing to a reader of the articles; `place` puts the label
   * where it does not run into a neighbour.
   */
  function chasePoints(target) {
    target = target || 1e-5;
    var pts = [];

    pts.push({
      name: 'Uncoded BPSK', label: 'No code at all', year: null, rate: 1,
      place: { anchor: 'start' },
      ebn0: requiredEbN0(function (x) { return Ch.uncodedBer(x); }, target),
      note: 'the baseline, no code at all'
    });

    pts.push({
      name: 'Hamming(7,4)', label: 'Hamming, seven bits', year: 1950, rate: 4 / 7,
      place: { anchor: 'start', dy: -3 },
      ebn0: requiredEbN0(hammingBer, target),
      note: 'corrects one error, miscorrects every two'
    });

    pts.push({
      /* Off the chart (extra): it counts only the errors that get through and
       * drops the codewords it refuses, a more favourable basis than the rest.
       * Kept in the list for the published-figures comparison. */
      name: 'Extended Hamming(8,4)', label: 'Hamming(8,4)', year: 1950, rate: 4 / 8, extra: true,
      place: { anchor: 'start', dy: 17 },
      ebn0: requiredEbN0(function (x) { return extendedHamming(x).ber; }, target),
      note: 'SECDED, corrects one, detects two'
    });

    pts.push({
      name: 'RS(255,223)', label: 'Reed-Solomon (Voyager’s, 255 bytes)', year: 1960, rate: 223 / 255,
      /* Right of the point: to its left the label would cross the limit line,
       * which now bends right at high rates. */
      place: { anchor: 'start', dy: 5 },
      ebn0: requiredEbN0(function (x) { return rsBer(x, 255, 223, 8); }, target),
      note: 'the Voyager outer code, 16 symbol errors per block'
    });

    pts.push({
      name: 'RS(255,239)', label: 'RS(255,239)', year: 1960, rate: 239 / 255, extra: true,
      place: { anchor: 'end', dy: -3 },
      ebn0: requiredEbN0(function (x) { return rsBer(x, 255, 239, 8); }, target),
      note: 'common in telecoms'
    });

    var voyager = voyagerCrossing(target);
    if (voyager !== null) {
      pts.push({
        /* Named for the arrangement. What is simulated is the standard CCSDS
         * concatenation at interleaving depth 5. The scheme was launched on
         * the Voyagers in 1977 (Costello and Forney date it there), first
         * used in earnest by Voyager 2 at Uranus in 1986, at depth 4, and
         * standardised by CCSDS in 1984. An earlier version of this file
         * dated it 1981 on the strength of a misread history: nothing flew
         * or was standardised that year. */
        name: 'CCSDS concatenated (RS + Viterbi)',
        label: 'Two codes stacked', year: 1977,
        place: { anchor: 'start' },
        rate: EC.VoyagerMeasured.rate, ebn0: voyager, measured: true,
        note: 'RS(255,223) outside, K=7 rate-1/2 Viterbi inside, depth-5 ' +
              'interleaved, the standard arrangement; Voyager 2 used depth 4'
      });
    }

    var turbo = turboCrossing(target);
    if (turbo !== null) {
      pts.push({
        name: 'Turbo, block ' + EC.TurboMeasured.blockLength,
        label: 'Turbo, block of ' + EC.TurboMeasured.blockLength + ' bits', year: 1993,
        rate: EC.TurboMeasured.rate, ebn0: turbo, measured: true,
        note: 'two 8-state RSC encoders, ' + EC.TurboMeasured.iterations +
              ' iterations of log-MAP'
      });
    }

    var ft8 = ft8Crossing(target);
    if (ft8 !== null) {
      pts.push({
        /* 2018, not 2017. FT8 the mode was released 29 June 2017, but that
         * protocol carried a 75-bit message and used LDPC(174,87). The 77-bit
         * message with CRC-14 and LDPC(174,91), which is what this project
         * implements and measures, arrived with WSJT-X 2.0 in December 2018
         * and is not backward compatible with it. Dating this point 2017
         * attaches the wrong parameters to the wrong year. */
        name: 'FT8 LDPC(174,91)', label: 'FT8’s present code', year: 2018, rate: EC.FT8Measured.rate,
        ebn0: ft8, measured: true,
        note: 'WSJT-X 2.0 protocol; measured, not cited, and conservative, ' +
              'since WSJT-X also has OSD'
      });
    }

    return pts.filter(function (p) { return p.ebn0 !== null; })
      .map(function (p) {
        var pub = publishedFor(p.name, target);
        if (pub) {
          p.published = pub.ebn0;
          p.publishedSource = pub.source;
          p.agreement = p.ebn0 - pub.ebn0;
        }
        return p;
      });
  }

  EC.Coding = {
    hammingBer: hammingBer,
    extendedHamming: extendedHamming,
    rsBer: rsBer,
    requiredEbN0: requiredEbN0,
    PUBLISHED: PUBLISHED,
    publishedFor: publishedFor,
    PUBLISHED_POINTS: PUBLISHED_POINTS,
    publishedPointsAt: publishedPointsAt,
    measuredCrossing: measuredCrossing,
    measuredFloor: measuredFloor,
    ft8Crossing: ft8Crossing,
    ft8MeasuredFloor: ft8MeasuredFloor,
    voyagerCrossing: voyagerCrossing,
    voyagerFloor: voyagerFloor,
    turboCrossing: turboCrossing,
    turboFloor: turboFloor,
    chasePoints: chasePoints
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
