/* Consensus Explorer, copy generation and corruption.
 *
 * Classic script, no module syntax: this must load from file:// and also be
 * require()-able from node for the headless acceptance checks.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  var LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var DIGITS = '0123456789';

  /* A-Z, 0-9, space, '/' so callsigns like G0LFT/P survive normalisation. */
  var ALPHABET = (LETTERS + DIGITS + ' /').split('');
  var N = ALPHABET.length;                 /* 38 */
  var MAX_BITS = Math.log2(N);             /* 5.2479... */

  /* Gap symbol used by the aligner. Never a member of the alphabet, so it can
   * never be produced by corruption and never counts toward information. */
  var GAP = '-';

  var INDEX = {};
  for (var i = 0; i < N; i++) INDEX[ALPHABET[i]] = i;

  /* mulberry32. Chosen for the series because it is ten lines, has no state
   * beyond one integer, and will behave identically in any future browser. */
  function mulberry32(seed) {
    var a = seed | 0;
    return function () {
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* Accepts a number or a string so the seed field can take either. */
  function toSeed(value) {
    if (typeof value === 'number' && isFinite(value)) return value | 0;
    var s = String(value === undefined || value === null ? '' : value);
    var h = 0x811C9DC5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h | 0;
  }

  /* Uppercase, then discard anything outside the alphabet. */
  function normalise(text) {
    var out = '';
    var up = String(text === undefined || text === null ? '' : text).toUpperCase();
    for (var i = 0; i < up.length; i++) {
      if (INDEX[up[i]] !== undefined) out += up[i];
    }
    return out;
  }

  function randomChar(rnd) {
    return ALPHABET[Math.floor(rnd() * N) % N];
  }

  /* Substitution draws from the other 37 characters, never the original.
   * Drawing uniformly from all 38 would make a "10% substitution rate" corrupt
   * only 9.7% of characters, and the slider has to mean what it says. */
  function randomCharExcept(rnd, c) {
    var skip = INDEX[c];
    var k = Math.floor(rnd() * (N - 1)) % (N - 1);
    return ALPHABET[k >= skip ? k + 1 : k];
  }

  /* One corrupted copy.
   *
   * Per source character, in this order:
   *   insertion, emit a random character before this one
   *   deletion, drop this one (no substitution roll; it is gone)
   *   otherwise, emit it, substituted with probability pSub
   */
  function corrupt(source, rnd, opts) {
    var pSub = opts.pSub || 0;
    var pDel = opts.pDel || 0;
    var pIns = opts.pIns || 0;
    var out = '';
    for (var i = 0; i < source.length; i++) {
      if (pIns > 0 && rnd() < pIns) out += randomChar(rnd);
      if (pDel > 0 && rnd() < pDel) continue;
      out += (pSub > 0 && rnd() < pSub) ? randomCharExcept(rnd, source[i]) : source[i];
    }
    return out;
  }

  /* Each copy gets its own stream, derived from the master seed and its index.
   *
   * This is deliberate: it means copy k depends only on (seed, k, rates), so
   * raising the copy count extends the set rather than reshuffling it, and the
   * 3-copy and 20-copy panels of article figure 2 share their first three
   * copies exactly.
   */
  function makeCopies(original, opts) {
    var count = opts.count;
    var seed = toSeed(opts.seed);
    var copies = [];
    for (var k = 0; k < count; k++) {
      var rnd = mulberry32((seed + Math.imul(k, 0x9E3779B9)) | 0);
      copies.push(corrupt(original, rnd, opts));
    }
    return copies;
  }

  EC.Noise = {
    ALPHABET: ALPHABET,
    N: N,
    MAX_BITS: MAX_BITS,
    GAP: GAP,
    mulberry32: mulberry32,
    toSeed: toSeed,
    normalise: normalise,
    corrupt: corrupt,
    makeCopies: makeCopies
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
