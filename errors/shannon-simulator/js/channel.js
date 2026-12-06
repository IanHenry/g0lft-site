/* Shannon Channel Simulator, entropy, capacity, and the limit.
 *
 * Classic script: loads from file:// and is require()-able from node.
 *
 * The Shannon limits are DERIVED in the
 * tool from the capacity formulae rather than hard-coded as constants. Nothing
 * in this file contains a remembered number: -1.59 dB falls out of the
 * arithmetic below, and the acceptance checks confirm it does.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  /* ---- Entropy ----------------------------------------------------------- */

  function entropy(probs) {
    var h = 0;
    for (var i = 0; i < probs.length; i++) {
      var p = probs[i];
      if (p > 0) h -= p * Math.log2(p);
    }
    return h;
  }

  /* The binary entropy function, which is the whole of the BSC story. */
  function binaryEntropy(p) {
    if (p <= 0 || p >= 1) return 0;
    return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
  }

  /* ---- Capacity ----------------------------------------------------------
   *
   * Binary symmetric channel. Note the shape: 1 at p = 0, zero at p = 0.5, and
   * rising again as p approaches 1, a channel that always lies is exactly as
   * useful as one that never does, since you need only invert it. That
   * symmetry is usually hidden by plotting p only to 0.5, and the tool shows
   * the whole curve.
   */
  function bscCapacity(p) {
    return 1 - binaryEntropy(p);
  }

  /* AWGN, in bits per channel use for a given signal-to-noise ratio. */
  function awgnCapacity(snrLinear) {
    return Math.log2(1 + snrLinear);
  }

  function dbToLinear(db) { return Math.pow(10, db / 10); }
  function linearToDb(x) { return 10 * Math.log10(x); }

  /* ---- The Shannon limit -------------------------------------------------
   *
   * For spectral efficiency eta = C/B bits per second per hertz, capacity says
   *
   *     eta = log2(1 + (Eb/N0) * eta)
   *
   * because S/N = (Eb/N0) * eta. Rearranged, the minimum Eb/N0 that can
   * support that efficiency is
   *
   *     Eb/N0 = (2^eta - 1) / eta
   *
   * and as eta tends to zero that tends to ln 2, which is -1.59 dB. That is
   * the number, and it is derived here rather than typed in.
   */
  function minEbN0(eta) {
    if (eta <= 0) return Math.LN2;          /* the limit of the expression */
    return (Math.pow(2, eta) - 1) / eta;
  }

  function minEbN0dB(eta) { return linearToDb(minEbN0(eta)); }

  /* ---- The limit for a code of rate R ------------------------------------
   *
   * A binary code of rate R sends R message bits for every transmitted bit.
   * Each transmitted bit uses one of the channel's two quadratures, so a
   * system built on that code can carry 2R bits per second per hertz, and the
   * least Eb/N0 that supports it is the expression above evaluated at 2R:
   *
   *     Eb/N0 = (2^(2R) - 1) / (2R)
   *
   * This is what the coding literature means by the Shannon limit for a
   * rate-R code: 0 dB at rate 1/2, -0.55 dB at rate 1/3, and ln 2 (-1.59 dB)
   * as R tends to zero. Comparing a code against minEbN0(R) instead charges
   * it for a quadrature it never used, and overstates every gap by 0.5 to
   * 0.9 dB against the figures in the papers.
   */
  function rateLimit(rate) { return minEbN0(2 * rate); }
  function rateLimitDb(rate) { return linearToDb(rateLimit(rate)); }

  /* ---- Why there is a floor ---------------------------------------------
   *
   * A signal of fixed power P in noise of N0 per hertz, received in a band B
   * hertz wide, can carry at most
   *
   *     C = B log2(1 + P / (N0 B))   bits a second.
   *
   * Widening the band gives more room but lets in more noise, so C rises by
   * less each time and levels off at P / (N0 ln 2). The energy each bit then
   * gets, compared with the noise in one hertz, is (P / C) / N0, which falls
   * towards ln 2 (0.693, -1.59 dB) and never goes below it. The panel uses
   * P/N0 = 1000 hertz.
   */
  function bandCapacity(pOverN0, B) { return B * Math.log2(1 + pOverN0 / B); }
  function bandCeiling(pOverN0) { return pOverN0 / Math.LN2; }
  function bandEnergyPerBit(pOverN0, B) { return pOverN0 / bandCapacity(pOverN0, B); }

  /* ---- The limit for a code of rate R sending binary symbols ------------
   *
   * The expression above lets the transmitter use any signal level it likes.
   * Every code on the chase chart sends binary symbols, one of two levels,
   * and a channel restricted to two levels carries less. Its capacity, in
   * bits per symbol at symbol energy Es/N0, is
   *
   *     C = 1 - E[ log2(1 + exp(-L)) ],   L = 2y / sigma^2,  y = 1 + sigma z,
   *
   * with sigma^2 = 1 / (2 Es/N0) and z standard normal. The least Eb/N0 for a
   * code of rate R is the Es/N0 at which C = R, divided by R. Low rates give
   * nearly the same answer as the unconstrained limit (both reach -1.59 dB as
   * R falls); high rates give a good deal more (about 2.8 dB at rate 0.875
   * against 1.3 dB), and at rate 1 there is no finite limit at all. Comparing
   * binary codes with this limit charges them only for what a binary signal
   * could ever have done.
   */
  var GH = (function () {
    var nodes = [], N = 600, span = 9;
    var wsum = 0;
    for (var i = 0; i <= N; i++) {
      var z = -span + 2 * span * i / N, w = Math.exp(-z * z / 2);
      nodes.push([z, w]); wsum += w;
    }
    nodes.forEach(function (n) { n[1] /= wsum; });
    return nodes;
  })();

  function biawgnCapacity(esn0) {
    var sigma = Math.sqrt(1 / (2 * esn0)), loss = 0;
    for (var i = 0; i < GH.length; i++) {
      var llr = 2 * (1 + sigma * GH[i][0]) / (sigma * sigma);
      /* log2(1 + e^-L), written to stay finite for large |L| */
      var t = llr > 0 ? Math.log1p(Math.exp(-llr)) : -llr + Math.log1p(Math.exp(llr));
      loss += GH[i][1] * t / Math.LN2;
    }
    return 1 - loss;
  }

  function binaryRateLimitDb(rate) {
    if (rate >= 1) return Infinity;
    var lo = -30, hi = 30;
    for (var k = 0; k < 60; k++) {
      var mid = (lo + hi) / 2;
      if (biawgnCapacity(dbToLinear(mid)) < rate) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2 - linearToDb(rate);
  }

  /* The absolute floor, obtained by taking the limit numerically rather than
   * asserting it, if the capacity formula above were wrong, this would move. */
  function shannonFloorDb() {
    return linearToDb(minEbN0(1e-9));
  }

  /* ---- Gaussian tail ------------------------------------------------------
   * Chebyshev approximation to erfc (Numerical Recipes), fractional error
   * below 1.2e-7 across the range, which is far finer than a plotted curve.
   */
  var ERFC_COF = [
    -1.3026537197817094, 6.4196979235649026e-1, 1.9476473204185836e-2,
    -9.561514786808631e-3, -9.46595344482036e-4, 3.66839497852761e-4,
    4.2523324806907e-5, -2.0278578112534e-5, -1.624290004647e-6,
    1.303655835580e-6, 1.5626441722e-8, -8.5238095915e-8,
    6.529054439e-9, 5.059343495e-9, -9.91364156e-10,
    -2.27365122e-10, 9.6467911e-11, 2.394038e-12,
    -6.886027e-12, 8.94487e-13, 3.13092e-13,
    -1.12708e-13, 3.81e-16, 7.106e-15
  ];

  function erfc(x) {
    var z = Math.abs(x);
    var t = 2 / (2 + z);
    var ty = 4 * t - 2;
    var d = 0, dd = 0;
    for (var j = ERFC_COF.length - 1; j > 0; j--) {
      var tmp = d;
      d = ty * d - dd + ERFC_COF[j];
      dd = tmp;
    }
    var ans = t * Math.exp(-z * z + 0.5 * (ERFC_COF[0] + ty * d) - dd);
    return x >= 0 ? ans : 2 - ans;
  }

  function qfunc(x) { return 0.5 * erfc(x / Math.SQRT2); }

  /* Uncoded BPSK in AWGN: the baseline every coded curve is measured against. */
  function uncodedBer(ebn0dB) {
    return qfunc(Math.sqrt(2 * dbToLinear(ebn0dB)));
  }

  /* The raw channel bit error rate seen by a rate-R code, whose coded symbols
   * carry only R times the energy per bit of the message. Spending energy on
   * parity is what a code costs, and at low SNR that cost is not repaid, * which is why the coded and uncoded curves cross. */
  function channelBer(ebn0dB, rate) {
    return qfunc(Math.sqrt(2 * rate * dbToLinear(ebn0dB)));
  }

  function binomial(n, k) {
    if (k < 0 || k > n) return 0;
    var r = 1;
    for (var i = 0; i < k; i++) r = r * (n - i) / (i + 1);
    return r;
  }

  EC.Channel = {
    entropy: entropy,
    binaryEntropy: binaryEntropy,
    bscCapacity: bscCapacity,
    awgnCapacity: awgnCapacity,
    dbToLinear: dbToLinear,
    linearToDb: linearToDb,
    minEbN0: minEbN0,
    minEbN0dB: minEbN0dB,
    rateLimit: rateLimit,
    rateLimitDb: rateLimitDb,
    biawgnCapacity: biawgnCapacity,
    bandCapacity: bandCapacity,
    bandCeiling: bandCeiling,
    bandEnergyPerBit: bandEnergyPerBit,
    binaryRateLimitDb: binaryRateLimitDb,
    shannonFloorDb: shannonFloorDb,
    erfc: erfc,
    qfunc: qfunc,
    uncodedBer: uncodedBer,
    channelBer: channelBer,
    binomial: binomial
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
