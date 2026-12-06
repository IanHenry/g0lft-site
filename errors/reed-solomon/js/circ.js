/* Cross-Interleaved Reed-Solomon Code, the CD's arrangement.
 *
 * Structure taken from ECMA-130 2nd edition (June 1996), Annex C, which is
 * normative and freely published, rather than from memory:
 *
 *   C.2  input is 24 bytes per F1-frame
 *   C.3  first delay section: two groups, one delayed by 2 frame times
 *   C.4  encoder C2 generates a (28,24) Reed-Solomon code, 4 parity bytes Q
 *   C.5  second delay section: 28 delays from 0 to 27·D frame times, D = 4
 *   C.6  encoder C1 generates a (32,28) Reed-Solomon code, 4 parity bytes P
 *   C.8  third delay section: 1 frame delay on every alternate byte out of C1
 *   C.9  P and Q parity bits are inverted on output; longest delay 108 frames,
 *        shortest 3
 *   C.7  the field is GF(2^8) with P(x) = x^8 + x^4 + x^3 + x^2 + 1
 *
 * That polynomial is 0x11D, the same one js/field.js already uses for the
 * GF(256) presets, so no second field is needed.
 *
 * WHY THIS IS HERE, rather than being the interleaving panel with bigger
 * numbers: CIRC is the canonical demonstration of the erasure/error
 * distinction. C1 sees a 32-byte word and either repairs it or gives up, and
 * when it gives up it does not stay silent, it FLAGS every byte it passed on.
 * C2 receives those flags as erasures, and erasures cost one parity symbol
 * each where unflagged errors cost two. The flags are what double the
 * correction power, and they are free: C1 knew anyway.
 *
 * That handoff is the thing worth watching. The delays are what make it work
 * at scale.
 *
 * NOT IMPLEMENTED, and deliberately: the exact byte ordering within a frame,
 * the EFM channel coding, and the F2/F3 frame and subcode structure. Those
 * govern how bits reach the disc, not how errors are corrected, and none of
 * them changes what this panel demonstrates. The C1 and C2 generator
 * polynomials here use roots alpha^1..alpha^4 rather than ECMA's HP and HQ
 * matrices; both are MDS (28,24) and (32,28) codes with minimum distance 5,
 * which is the only property the demonstration depends on.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var RS = EC.RS;

  var FRAME = 24;          /* user bytes per F1-frame */
  var C2_N = 28, C2_K = 24;
  var C1_N = 32, C1_K = 28;
  var D = 4;               /* second delay section unit, ECMA-130 C.5 */
  var FIRST_DELAY = 2;     /* C.3 */
  var MAX_DELAY = 27 * D;  /* 108 frames, C.9 */

  function zeros(n) { return new Array(n).fill(0); }

  function at(frames, t) {
    return (t >= 0 && t < frames.length) ? frames[t] : zeros(FRAME);
  }

  /* ---- Encoder -----------------------------------------------------------
   * Streaming: output frame t depends on input frames as far back as
   * t - FIRST_DELAY - MAX_DELAY - 1, so the stream runs on past the input to
   * flush the delay lines.
   */
  function encode(F, frames) {
    var total = frames.length + FIRST_DELAY + MAX_DELAY + 2;
    var c2History = [];      /* c2History[t] = 28 bytes produced at time t */
    var c1Out = [];

    for (var t = 0; t < total; t++) {
      /* C.3 first delay section: second group of 12 bytes lags by 2 frames. */
      var now = at(frames, t), old = at(frames, t - FIRST_DELAY);
      var c2in = now.slice(0, 12).concat(old.slice(12, 24));

      /* C.4 */
      c2History[t] = RS.encodeSystematic(F, c2in, C2_N, C2_K);

      /* C.5 second delay section: byte i comes from the C2 word produced
       * i·D frames ago. This is what spreads a burst across many C2 words. */
      var c1in = [];
      for (var i = 0; i < C2_N; i++) {
        var src = c2History[t - i * D];
        c1in.push(src ? src[i] : 0);
      }

      /* C.6 */
      c1Out[t] = RS.encodeSystematic(F, c1in, C1_N, C1_K);
    }

    /* C.8 third delay section: alternate bytes lag by one frame.
     * C.9 parity inversion. Both applied on the way out. */
    var out = [];
    for (var t2 = 0; t2 < total; t2++) {
      var word = [];
      for (var b = 0; b < C1_N; b++) {
        var src2 = (b % 2 === 1) ? c1Out[t2 - 1] : c1Out[t2];
        var v = src2 ? src2[b] : 0;
        if (isParity(b)) v = v ^ 0xFF;
        word.push(v);
      }
      out.push(word);
    }
    return out;
  }

  /* In the systematic layout used here, parity sits at the low indices of each
   * codeword (see RS.encodeSystematic). Both C1's P bytes and the Q bytes
   * carried through from C2 are inverted per C.9. */
  function isParity(b) { return b < (C1_N - C1_K); }

  /* ---- Decoder -----------------------------------------------------------
   *
   * The strategy that makes CIRC work, and the reason it is in this tool:
   *
   *   C1 repairs at most ONE byte. Faced with more it refuses, and flags all
   *      32 bytes as suspect rather than guessing.
   *   C2 treats those flags as ERASURES, location known, value unknown, and
   *      an erasure costs one parity symbol where an unflagged error costs two.
   *      C2 has 4 parity symbols, so it fixes 4 flagged bytes where it could
   *      only have fixed 2 unflagged ones.
   *
   * C1 could correct 2 errors if it tried. It deliberately does not, because a
   * decoder operating at its limit miscorrects, and a miscorrection handed to
   * C2 is worse than an honest flag: C2 would spend two symbols undoing damage
   * instead of one symbol filling a hole.
   */
  function decode(F, stream, frameCount) {
    var total = stream.length;

    /* Undo C.9 inversion and C.8 alternate-byte delay. A first-stage frame
     * takes its odd bytes from the next frame on the disc, so the last frame
     * in the stream cannot be formed: it is left out. (Until 6 December it was
     * formed with zeros for its odd bytes and flagged in every run, even on a
     * clean stream, which added one flagged frame and 28 marked bytes to
     * every count.) */
    var nC1 = total - 1;
    var c1Words = [], t;
    for (t = 0; t < nC1; t++) {
      var word = [];
      for (var b = 0; b < C1_N; b++) {
        var src = (b % 2 === 1) ? stream[t + 1] : stream[t];
        var v = src ? src[b] : 0;
        if (isParity(b)) v = v ^ 0xFF;
        word.push(v);
      }
      c1Words.push(word);
    }

    /* C1 stage. */
    var c1Data = [], c1Flags = [], stats = { c1Repaired: 0, c1Flagged: 0, c1Clean: 0 };
    for (t = 0; t < nC1; t++) {
      var res = RS.decode(F, c1Words[t], C1_N, C1_K, []);
      if (res.status === 'clean') {
        stats.c1Clean++;
        c1Data.push(res.corrected.slice(C1_N - C1_K));
        c1Flags.push(zeros(C1_K));
      } else if (res.status === 'corrected' && res.positions.length <= 1) {
        stats.c1Repaired++;
        c1Data.push(res.corrected.slice(C1_N - C1_K));
        c1Flags.push(zeros(C1_K));
      } else {
        /* Refuse, and say so. Every byte passed on is marked suspect. */
        stats.c1Flagged++;
        c1Data.push(c1Words[t].slice(C1_N - C1_K));
        c1Flags.push(new Array(C1_K).fill(1));
      }
    }

    /* Undo C.5 second delay section. */
    var c2Words = [], c2Flags = [];
    for (t = 0; t < total; t++) {
      var word2 = [], flags2 = [];
      for (var i = 0; i < C2_N; i++) {
        var srcT = t + i * D;
        word2.push(srcT < nC1 ? c1Data[srcT][i] : 0);
        flags2.push(srcT < nC1 ? c1Flags[srcT][i] : 0);
      }
      c2Words.push(word2);
      c2Flags.push(flags2);
    }

    /* C2 stage, using the flags as erasures. */
    var recovered = [], stats2 = { c2Clean: 0, c2Repaired: 0, c2Failed: 0 };
    for (t = 0; t < total; t++) {
      var erasures = [];
      for (var j = 0; j < C2_N; j++) if (c2Flags[t][j]) erasures.push(j);

      var out24, ok;
      if (erasures.length === 0) {
        var r0 = RS.decode(F, c2Words[t], C2_N, C2_K, []);
        ok = r0.status !== 'failed';
        out24 = ok ? r0.corrected.slice(C2_N - C2_K) : c2Words[t].slice(C2_N - C2_K);
        if (r0.status === 'clean') stats2.c2Clean++; else if (ok) stats2.c2Repaired++;
        else stats2.c2Failed++;
      } else if (erasures.length <= C2_N - C2_K) {
        var r1 = RS.decode(F, c2Words[t], C2_N, C2_K, erasures);
        ok = r1.status !== 'failed';
        out24 = ok ? r1.corrected.slice(C2_N - C2_K) : c2Words[t].slice(C2_N - C2_K);
        if (ok) stats2.c2Repaired++; else stats2.c2Failed++;
      } else {
        /* More erasures than parity symbols. Unrecoverable, and known to be, * which on a CD is where concealment takes over: interpolate between
         * neighbouring samples and hope nobody hears it. */
        ok = false;
        stats2.c2Failed++;
        out24 = c2Words[t].slice(C2_N - C2_K);
      }
      recovered.push({ bytes: out24, ok: ok, erasures: erasures.length,
        /* marked bytes in the 24 data positions (the 4 check bytes sit at the
         * low indices and are never handed on) */
        erasedData: erasures.filter(function (j) { return j >= C2_N - C2_K; }).length });
    }

    /* Undo C.3 first delay section to recover the original 24-byte frames. */
    var frames = [];
    for (t = 0; t < frameCount; t++) {
      var a = recovered[t], bpart = recovered[t + FIRST_DELAY];
      if (!a || !bpart) { frames.push({ bytes: zeros(FRAME), ok: false }); continue; }
      frames.push({
        bytes: a.bytes.slice(0, 12).concat(bpart.bytes.slice(12, 24)),
        ok: a.ok && bpart.ok
      });
    }

    return {
      frames: frames,
      stats: Object.assign(stats, stats2),
      c1Flags: c1Flags,
      /* Which bytes of each second-stage word arrived marked, so a lost byte
       * can be traced to the mark that told the player to hide it. */
      c2Flags: c2Flags,
      /* Per second-stage word: how many of its 28 bytes arrived marked, and
       * whether it was repaired. The figure counts from these. */
      words: recovered.map(function (r) {
        return { marked: r.erasures, markedData: r.erasedData, ok: r.ok };
      })
    };
  }

  /* Destroy a run of consecutive F2-frames outright, the shape a scratch
   * takes once it reaches the decoder. */
  function burst(stream, start, frames) {
    var out = stream.map(function (w) { return w.slice(); });
    for (var i = 0; i < frames; i++) {
      var p = start + i;
      if (p < 0 || p >= out.length) continue;
      for (var b = 0; b < out[p].length; b++) out[p][b] ^= 0xFF;
    }
    return out;
  }

  EC.CIRC = {
    FRAME: FRAME, C2_N: C2_N, C2_K: C2_K, C1_N: C1_N, C1_K: C1_K,
    D: D, FIRST_DELAY: FIRST_DELAY, MAX_DELAY: MAX_DELAY,
    encode: encode, decode: decode, burst: burst
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
