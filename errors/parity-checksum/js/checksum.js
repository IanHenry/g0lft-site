/* Parity & Checksum, modular sum, one's complement, position weighting.
 *
 * The point of this section is the failure: a plain sum sees WHAT was sent,
 * never IN WHAT ORDER. Swapping two characters, one of the commonest slips
 * after a single wrong character, is completely invisible to it.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  function toBytes(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) out.push(text.charCodeAt(i) & 0xFF);
    return out;
  }

  /* Plain modular sum. Order-blind by construction: addition commutes. */
  function simple(bytes) {
    var s = 0;
    for (var i = 0; i < bytes.length; i++) s = (s + bytes[i]) & 0xFF;
    return s;
  }

  function simpleSteps(bytes) {
    var s = 0, steps = [];
    for (var i = 0; i < bytes.length; i++) {
      s = (s + bytes[i]) & 0xFF;
      steps.push(s);
    }
    return steps;
  }

  /* One's complement sum with end-around carry, as used by IP/TCP/UDP but at
   * byte width here so it lines up with the byte display. It is still
   * order-blind. What it buys is sane handling of carries and of the
   * all-zero message, and no sensitivity to order.
   */
  function onesComplement(bytes) {
    var s = 0;
    for (var i = 0; i < bytes.length; i++) {
      s += bytes[i];
      if (s > 0xFF) s = (s & 0xFF) + 1;      /* carry wraps around */
    }
    return (~s) & 0xFF;
  }

  /* Position weighting: multiply each byte by its 1-based index before
   * summing. Now moving a byte changes its contribution, so transposition is
   * caught.
   *
   * The index is 1-based deliberately. Weighting by a 0-based index would
   * multiply the first byte by zero and drop it from the checksum entirely.
   */
  function weighted(bytes) {
    var s = 0;
    for (var i = 0; i < bytes.length; i++) s = (s + (i + 1) * bytes[i]) & 0xFF;
    return s;
  }

  function weightedSteps(bytes) {
    var s = 0, steps = [];
    for (var i = 0; i < bytes.length; i++) {
      s = (s + (i + 1) * bytes[i]) & 0xFF;
      steps.push(s);
    }
    return steps;
  }

  /* The same two sums without the wrap to 8 bits, for the printed figure: a
   * reader adding up the codes shown gets exactly these numbers. */
  function simpleWhole(bytes) {
    var s = 0;
    for (var i = 0; i < bytes.length; i++) s += bytes[i];
    return s;
  }
  function weightedWhole(bytes) {
    var s = 0;
    for (var i = 0; i < bytes.length; i++) s += (i + 1) * bytes[i];
    return s;
  }

  function transpose(bytes, i, j) {
    var out = bytes.slice();
    var t = out[i]; out[i] = out[j]; out[j] = t;
    return out;
  }

  /* Every scheme, over one message, so the UI can show which ones noticed. */
  function all(bytes) {
    return {
      simple: simple(bytes),
      onesComplement: onesComplement(bytes),
      weighted: weighted(bytes)
    };
  }

  EC.Checksum = {
    toBytes: toBytes,
    simple: simple,
    simpleWhole: simpleWhole,
    weightedWhole: weightedWhole,
    simpleSteps: simpleSteps,
    onesComplement: onesComplement,
    weighted: weighted,
    weightedSteps: weightedSteps,
    transpose: transpose,
    all: all
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
