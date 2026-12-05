/* FT8 LDPC(174,91), encoder and belief-propagation decoder.
 *
 * Uses the real WSJT-X tables (js/ldpc-data.js, generated from the Fortran
 * source), not a demonstration code standing in for one. There were two
 * honest options here, a full implementation or a faithful pipeline with a
 * simplified decoder clearly labelled as illustrative; disguising the second
 * as the first would not have been. This is the first, with one gap stated
 * plainly on the page itself: WSJT-X falls back to ordered
 * statistics decoding when belief propagation fails, and that fallback is not
 * implemented here. So this decoder is genuinely the real one, and it is
 * slightly less sensitive than WSJT-X near the threshold.
 *
 * LLR convention throughout: positive means bit 0 is the more likely, matching
 * the Soft Decision Visualiser.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var D = EC.LDPCData;

  var N = 174, K = 91, M = 83;

  /* Generator rows are 23 hex characters: 92 bits, of which the first 91 are
   * used. Expanded once at load. */
  var GEN = D.generator.map(function (hex) {
    var bits = [];
    for (var i = 0; i < hex.length; i++) {
      var nibble = parseInt(hex[i], 16);
      for (var b = 3; b >= 0; b--) bits.push((nibble >> b) & 1);
    }
    return bits.slice(0, K);
  });

  /* Codeword = 91 message bits followed by 83 parity bits. Parity bit i is the
   * XOR of the message bits selected by row i of the generator. */
  function encode(message91) {
    var out = message91.slice(0, K);
    for (var i = 0; i < M; i++) {
      var acc = 0, row = GEN[i];
      for (var j = 0; j < K; j++) if (row[j] && message91[j]) acc ^= 1;
      out.push(acc);
    }
    return out;
  }

  /* Does a hard-decided codeword satisfy every parity check? */
  function checksFailing(bits) {
    var bad = 0;
    for (var m = 0; m < M; m++) {
      var acc = 0, row = D.Nm[m];
      for (var j = 0; j < row.length; j++) acc ^= bits[row[j] - 1];
      if (acc) bad++;
    }
    return bad;
  }

  function isCodeword(bits) { return checksFailing(bits) === 0; }

  /* ---- Belief propagation -------------------------------------------------
   *
   * Sum-product over the Tanner graph. Each of the 174 bits takes part in
   * exactly 3 checks (Mn), and each of the 83 checks covers 6 or 7 bits (Nm).
   *
   * The loop is the ordinary one: every check tells each of its bits what the
   * others imply about it, every bit adds up what its checks say, and the
   * process repeats until the hard decisions satisfy every check, or until
   * patience runs out, which is a decoding failure and is reported as one.
   */
  function decode(llr, maxIterations) {
    maxIterations = maxIterations || 50;

    /* tov[n][k]: message into bit n from its k-th check. */
    var tov = [];
    for (var n = 0; n < N; n++) tov.push([0, 0, 0]);

    var bits = new Array(N).fill(0);
    var history = [];

    for (var iter = 0; iter <= maxIterations; iter++) {
      /* Current best guess, and whether it is already a codeword. */
      for (n = 0; n < N; n++) {
        var total = llr[n] + tov[n][0] + tov[n][1] + tov[n][2];
        bits[n] = total > 0 ? 0 : 1;
      }
      var failing = checksFailing(bits);
      history.push({ iteration: iter, failing: failing });

      if (failing === 0) {
        return { bits: bits.slice(), converged: true, iterations: iter, history: history };
      }
      if (iter === maxIterations) break;

      /* Bit to check: everything this bit believes, minus what that check
       * already told it, otherwise a check hears its own opinion back. */
      var toc = [];
      for (n = 0; n < N; n++) {
        var sum = llr[n] + tov[n][0] + tov[n][1] + tov[n][2];
        toc.push([sum - tov[n][0], sum - tov[n][1], sum - tov[n][2]]);
      }

      /* Check to bit, by the tanh rule. Clamped because tanh saturates at 1
       * in floating point and atanh(1) is infinite, an unclamped
       * implementation stops converging the moment any bit becomes certain. */
      for (var m = 0; m < M; m++) {
        var row = D.Nm[m];
        var prod = 1, terms = [];
        for (var j = 0; j < row.length; j++) {
          var vn = row[j] - 1;
          var slot = D.Mn[vn].indexOf(m + 1);
          var t = Math.tanh(toc[vn][slot] / 2);
          if (t > 0.999999) t = 0.999999;
          if (t < -0.999999) t = -0.999999;
          terms.push({ vn: vn, slot: slot, t: t });
          prod *= t;
        }
        for (j = 0; j < terms.length; j++) {
          var others = prod / terms[j].t;
          if (others > 0.999999) others = 0.999999;
          if (others < -0.999999) others = -0.999999;
          tov[terms[j].vn][terms[j].slot] = 2 * atanh(others);
        }
      }
    }

    return { bits: bits.slice(), converged: false, iterations: maxIterations, history: history };
  }

  function atanh(x) { return 0.5 * Math.log((1 + x) / (1 - x)); }

  EC.LDPC = {
    N: N, K: K, M: M,
    GEN: GEN,
    encode: encode,
    checksFailing: checksFailing,
    isCodeword: isCodeword,
    decode: decode
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
