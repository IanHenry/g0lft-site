/* CRC Explorer, the step model behind both the long division and the shift
 * register views.
 *
 * Long division and the shift register live in one file rather than two. They are one
 * here because the design requires them to "animate in lockstep, so both
 * advance on the same click and the equivalence is visible rather than
 * asserted". Two independent models would be two things to keep in step, and
 * the entire pedagogical point is that they are the same computation. One
 * generator, two renderings.
 *
 * This depicts the raw polynomial division: message followed by `width` zero
 * bits, divided by the generator. That equals the CRC when init = 0, neither
 * reflection is set and xorout = 0. The init, reflection and xorout parameters
 * are transformations wrapped around this core, and the UI says so rather than
 * showing a division whose answer disagrees with the check value on screen.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var CRC = EC.CRC;

  /* Message bits, MSB first, followed by `width` zeros, the augmentation that
   * makes the schoolbook division come out as the check value. */
  function dividend(bytes, width) {
    var bits = [];
    for (var k = 0; k < bytes.length; k++) {
      for (var i = 7; i >= 0; i--) bits.push((bytes[k] >>> i) & 1);
    }
    for (var z = 0; z < width; z++) bits.push(0);
    return bits;
  }

  /* Generator including its implicit top bit: width + 1 coefficients. */
  function generatorBits(poly, width) {
    var g = [1];
    for (var j = width - 1; j >= 0; j--) g.push((poly >>> j) & 1);
    return g;
  }

  /* One pass, producing every intermediate state.
   *
   * Step i of the division and step i of the shift register are the same
   * event: the outgoing top bit decides whether the generator is XORed in.
   * `msb` below is simultaneously the leading bit of the division's working
   * remainder and the bit leaving the register.
   */
  function build(bytes, params) {
    var p = CRC.normalise(params);
    var width = p.width;
    var original = dividend(bytes, width);   /* pristine: feeds the register */
    var work = original.slice();             /* mutated: the division working */
    var g = generatorBits(p.poly, width);
    var msgBits = bytes.length * 8;
    var mask = CRC.maskOf(width);

    var steps = [];
    var reg = 0;

    /* One step per message bit, NOT per augmented bit.
     *
     * There are two shift-register formulations and only one of them is in
     * step with the division. The augmented register (feed the message, then
     * flush `width` zeros) lags the division by exactly `width` steps: its
     * outgoing top bit at step pos+width is the division's leading bit at pos.
     * Animating those two together would advance both on the same click while
     * depicting different moments of the computation, worse than not
     * animating together at all, because it would look convincing.
     *
     * The non-augmented form below is in exact step. Its decision bit is the
     * register's top bit XORed with the incoming message bit, and that is the
     * leading bit of the division's working remainder at the same index.
     * Asserted in test/checks.js over every preset.
     */
    for (var pos = 0; pos < msgBits; pos++) {
      var msb = (reg >>> (width - 1)) & 1;

      /* Fed from the pristine dividend. Reading work[pos] here instead is the
       * subtle version of this bug: previous steps have already XORed the
       * generator into that position, so the register would be fed the
       * partially-reduced remainder rather than the message. */
      var fed = original[pos];
      var decision = msb ^ fed;

      /* Long division: XOR the generator in wherever the leading bit is 1.
       * Only positions 0..msgBits-1 are legal, past that, what remains is
       * shorter than the divisor and IS the remainder. Continuing would reduce
       * the remainder to zero, which is a very convincing-looking wrong
       * answer. */
      var xored = work[pos] === 1;
      if (xored) {
        for (var j = 0; j <= width; j++) work[pos + j] ^= g[j];
      }

      /* Shift register: same decision, different picture. */
      reg = (((reg << 1) & mask) >>> 0);
      if (decision === 1) reg = ((reg ^ p.poly) >>> 0);

      steps.push({
        index: pos,
        fed: fed,
        msb: msb,
        decision: decision,   /* equals the division's leading bit */
        xored: xored,
        register: reg
      });
    }

    /* The remainder is what the augmented zeros have been reduced to. */
    var remainder = 0;
    for (var r = work.length - width; r < work.length; r++) {
      remainder = (((remainder << 1) >>> 0) | work[r]) >>> 0;
    }

    return {
      width: width,
      generator: g,
      dividend: original,
      work: work,
      steps: steps,
      msgBits: msgBits,
      remainder: remainder >>> 0,
      register: reg >>> 0
    };
  }

  /* The two views must agree, and both must agree with the engine. Checked in
   * test/checks.js across random messages and every preset polynomial. */
  function rawCRC(bytes, params) {
    return CRC.compute(bytes, {
      width: params.width, poly: params.poly,
      init: 0, refin: false, refout: false, xorout: 0
    });
  }

  /* The register as panel 3 draws it after `step` clicks. Before the first
   * click it holds zero, because this is the raw division: the preset's init
   * value is one of the settings wrapped around it, not part of it. Drawing
   * init here made the register read 0xFFFF at step 0 under a caption saying
   * it starts at zero, then jump to 0x0000 at step 1. */
  function registerAt(model, step) {
    var idx = Math.min(step, model.steps.length) - 1;
    return idx >= 0 ? model.steps[idx].register : 0;
  }

  /* True when the division drawn in panel 2 is the check value itself. */
  function isRaw(params) {
    return !params.init && !params.xorout && !params.refin && !params.refout;
  }

  EC.Steps = {
    dividend: dividend,
    generatorBits: generatorBits,
    build: build,
    rawCRC: rawCRC,
    registerAt: registerAt,
    isRaw: isRaw
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
