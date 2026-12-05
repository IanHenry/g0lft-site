/* Soft Decision Visualiser, what you throw away when you round.
 *
 * Classic script: loads from file:// and is require()-able from node.
 *
 * A hard decision maps a received sample to 0 or 1 and discards everything
 * else. A soft decision keeps the confidence. The log-likelihood ratio
 *
 *     LLR = log( P(bit = 0 | y) / P(bit = 1 | y) )
 *
 * reduces, for BPSK in AWGN with noise variance sigma^2, to LLR = 2y / sigma^2.
 * Sign gives the decision; magnitude gives the confidence. A sample sitting
 * near the threshold has an LLR near zero, the hard decision calls it a 1
 * with exactly as much authority as a sample far out in the clear.
 *
 * ON THE "2 dB" FIGURE
 *
 * The figure usually quoted is that discarded magnitude "is worth roughly 2 dB
 * on an AWGN channel" and then, correctly, instructs: "Verify this figure and
 * state the conditions it holds under; the commonly quoted value is asymptotic
 * and code-dependent."
 *
 * So this file does not print it. It MEASURES the gain, for a named code, at a
 * named error rate, by decoding the same frames both ways. What comes out is a
 * number with conditions attached rather than a folk figure.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Ch = EC.Channel;

  /* ---- BPSK in AWGN ------------------------------------------------------
   * Transmit +1 for a 0 bit and -1 for a 1 bit, so a positive sample leans
   * toward 0, which is the convention that makes the LLR sign agree with the
   * hard decision without a minus sign hiding somewhere.
   */
  function modulate(bit) { return bit ? -1 : 1; }

  function hardDecision(y) { return y < 0 ? 1 : 0; }

  function llr(y, sigma) { return 2 * y / (sigma * sigma); }

  /* Eb/N0 in dB to noise standard deviation, for a code of the given rate.
   * With unit signal amplitude, Es/N0 = rate * Eb/N0 and N0/2 = sigma^2. */
  function sigmaFor(ebn0dB, rate) {
    var esn0 = (rate === undefined ? 1 : rate) * Ch.dbToLinear(ebn0dB);
    return Math.sqrt(1 / (2 * esn0));
  }

  /* mulberry32 again, so a figure is reproducible from its seed. */
  function rng(seed) {
    var a = seed | 0;
    return function () {
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* Box-Muller, using the same stream so seeds stay meaningful. */
  function gaussian(rand) {
    var u = 0, v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* ---- Hamming(7,4), both ways -------------------------------------------
   * The same code as the Hamming Playground, decoded two ways over the same
   * received samples: syndrome decoding on rounded bits, and maximum
   * likelihood over the 16 codewords using the samples themselves.
   */
  var H_COLUMNS = [
    [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1],
    [1, 0, 0], [0, 1, 0], [0, 0, 1]
  ];

  function encode(data) {
    var d1 = data[0], d2 = data[1], d3 = data[2], d4 = data[3];
    return [d1, d2, d3, d4, d1 ^ d2 ^ d4, d1 ^ d3 ^ d4, d2 ^ d3 ^ d4];
  }

  function codebook() {
    var out = [];
    for (var v = 0; v < 16; v++) {
      out.push(encode([(v >> 3) & 1, (v >> 2) & 1, (v >> 1) & 1, v & 1]));
    }
    return out;
  }
  var CODEBOOK = codebook();

  function hardDecode(bits) {
    var s = [0, 0, 0];
    for (var i = 0; i < 7; i++) {
      if (!bits[i]) continue;
      for (var k = 0; k < 3; k++) s[k] ^= H_COLUMNS[i][k];
    }
    var out = bits.slice();
    if (s[0] || s[1] || s[2]) {
      for (var j = 0; j < 7; j++) {
        if (H_COLUMNS[j][0] === s[0] && H_COLUMNS[j][1] === s[1] &&
            H_COLUMNS[j][2] === s[2]) { out[j] ^= 1; break; }
      }
    }
    return out.slice(0, 4);
  }

  /* Maximum likelihood over the samples: pick the codeword whose transmitted
   * waveform is closest in Euclidean distance. Equivalently, maximise the
   * correlation, which is what a soft decoder is doing when it uses the
   * magnitudes instead of throwing them away. */
  function softDecode(samples) {
    var best = null, bestScore = -Infinity;
    for (var c = 0; c < 16; c++) {
      var word = CODEBOOK[c], score = 0;
      for (var i = 0; i < 7; i++) score += samples[i] * modulate(word[i]);
      if (score > bestScore) { bestScore = score; best = word; }
    }
    return best.slice(0, 4);
  }

  /* One frame through the channel, decoded both ways. */
  function trial(rand, ebn0dB) {
    var rate = 4 / 7;
    var sigma = sigmaFor(ebn0dB, rate);
    var data = [];
    for (var i = 0; i < 4; i++) data.push(rand() < 0.5 ? 0 : 1);
    var word = encode(data);

    var samples = [], bits = [], llrs = [];
    for (var j = 0; j < 7; j++) {
      var y = modulate(word[j]) + sigma * gaussian(rand);
      samples.push(y);
      bits.push(hardDecision(y));
      llrs.push(llr(y, sigma));
    }

    var hard = hardDecode(bits), soft = softDecode(samples);
    var hardErrors = 0, softErrors = 0;
    for (var d = 0; d < 4; d++) {
      if (hard[d] !== data[d]) hardErrors++;
      if (soft[d] !== data[d]) softErrors++;
    }
    return {
      data: data, word: word, samples: samples, bits: bits, llrs: llrs, sigma: sigma,
      hard: hard, soft: soft, hardErrors: hardErrors, softErrors: softErrors
    };
  }

  /* Measured bit error rate for both, over many frames. */
  function measure(ebn0dB, frames, seed) {
    var rand = rng(seed === undefined ? 12345 : seed);
    var hardErr = 0, softErr = 0;
    for (var t = 0; t < frames; t++) {
      var r = trial(rand, ebn0dB);
      hardErr += r.hardErrors;
      softErr += r.softErrors;
    }
    return {
      hard: hardErr / (frames * 4),
      soft: softErr / (frames * 4),
      frames: frames
    };
  }

  /* ---- Hard-decision BER, exactly ----------------------------------------
   *
   * No simulation needed on this side. The code is linear and the channel
   * symmetric, so the all-zero codeword gives the exact average and all 128
   * error patterns can be enumerated. Keeping one side exact means the
   * measured gain carries only the soft side's sampling error.
   */
  function hardBerExact(ebn0dB) {
    var p = Ch.channelBer(ebn0dB, 4 / 7);
    var total = 0;
    for (var pattern = 0; pattern < 128; pattern++) {
      var bits = [], weight = 0;
      for (var b = 0; b < 7; b++) {
        var bit = (pattern >> b) & 1;
        bits.push(bit);
        weight += bit;
      }
      var prob = Math.pow(p, weight) * Math.pow(1 - p, 7 - weight);
      if (prob === 0) continue;
      var out = hardDecode(bits);
      var errs = 0;
      for (var d = 0; d < 4; d++) if (out[d]) errs++;
      total += prob * errs;
    }
    return total / 4;
  }

  /* Soft BER by simulation. Sweeping a fixed grid once and interpolating is
   * far cheaper than bisecting with a fresh simulation at every step, which
   * would run about a million frames to find one number. */
  /* Returns the raw error COUNT alongside the rate, because a rate computed
   * from zero observed errors is not a measurement of anything. A curve drawn
   * through such points dives to the axis floor and appears to show the
   * decoder becoming perfect, which is an artefact of the sample size and not
   * a property of the code. Callers are expected to stop plotting where
   * `errors` gets too small to mean anything. */
  function sweepSoft(points, frames, seed) {
    return points.map(function (ebn0) {
      var rand = rng((seed === undefined ? 12345 : seed) + Math.round(ebn0 * 97));
      var errors = 0;
      for (var t = 0; t < frames; t++) errors += trial(rand, ebn0).softErrors;
      return {
        ebn0: ebn0,
        ber: errors / (frames * 4),
        errors: errors,
        bits: frames * 4
      };
    });
  }

  /* The largest Eb/N0 at which enough errors were seen for the point to be
   * worth drawing. Below about ten observed errors the relative uncertainty is
   * over 30%, and the curve is describing the random number generator rather
   * than the decoder. */
  function resolvedTo(samples, minErrors) {
    minErrors = minErrors || 10;
    var last = null;
    for (var i = 0; i < samples.length; i++) {
      if (samples[i].errors >= minErrors) last = samples[i].ebn0;
    }
    return last;
  }

  /* Where a sampled curve crosses a target, by interpolating on log(BER). */
  function crossing(samples, target) {
    for (var i = 1; i < samples.length; i++) {
      var a = samples[i - 1], b = samples[i];
      if (a.ber > target && b.ber <= target && b.ber > 0) {
        var la = Math.log(a.ber), lb = Math.log(b.ber), lt = Math.log(target);
        var f = (la - lt) / (la - lb);
        return a.ebn0 + f * (b.ebn0 - a.ebn0);
      }
    }
    return null;
  }

  function requiredExact(berFn, target) {
    var lo = 0, hi = 14;
    if (berFn(hi) > target) return null;
    for (var i = 0; i < 100; i++) {
      var mid = (lo + hi) / 2;
      if (berFn(mid) > target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /* ---- The coding gain, measured -----------------------------------------
   *
   * The horizontal distance between the two curves at a stated error rate, for
   * a stated code, on a stated channel. Returned WITH its conditions, so it
   * cannot be quoted bare, which is the whole reason for this
   * figure to be verified rather than repeated.
   */
  function softGain(target, frames, seed) {
    target = target || 1e-3;
    frames = frames || 4000;

    var grid = [];
    for (var e = 2; e <= 11; e += 0.5) grid.push(e);
    var soft = sweepSoft(grid, frames, seed);

    var hardDb = requiredExact(hardBerExact, target);
    var softDb = crossing(soft, target);

    return {
      target: target,
      hardDb: hardDb,
      softDb: softDb,
      gainDb: (hardDb !== null && softDb !== null) ? hardDb - softDb : null,
      code: 'Hamming(7,4)',
      channel: 'BPSK in AWGN, maximum-likelihood soft decoding',
      frames: frames,
      softCurve: soft
    };
  }

  EC.Soft = {
    modulate: modulate,
    hardDecision: hardDecision,
    llr: llr,
    sigmaFor: sigmaFor,
    rng: rng,
    gaussian: gaussian,
    encode: encode,
    CODEBOOK: CODEBOOK,
    hardDecode: hardDecode,
    softDecode: softDecode,
    trial: trial,
    measure: measure,
    hardBerExact: hardBerExact,
    sweepSoft: sweepSoft,
    resolvedTo: resolvedTo,
    crossing: crossing,
    requiredExact: requiredExact,
    softGain: softGain
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
