/* FT8 payload CRC-14.
 *
 * Parameters read from the WSJT-X source, not from memory:
 *   lib/crc14.cpp              boost::augmented_crc<14, 0x2757>
 *   lib/ft8/encode174_91.f90   builds the buffer and inserts the result
 *   lib/ft8/chkcrc14a.f90      rebuilds the same buffer and compares
 *
 * The parameters alone are not enough to reimplement this, which is the part
 * worth knowing. The encoder writes the 77 message bits, appends three zero
 * bits to reach ten bytes, zeroes two further bytes, and runs the AUGMENTED
 * CRC over all twelve, so the value is remainder(M · x^19), where a standard
 * CRC-14 with these same parameters over the ten-byte payload would give
 * remainder(M · x^17). On "CQ G0LFT IO92" that is 0x239F against 0x1132: both
 * plausible, both well-formed, one wrong.
 *
 * It is not a mismatched parameter, which is the failure everyone warns about.
 * Every parameter is right and the answer is still wrong, because the
 * zero-padding convention is not a parameter and no parameter table can carry
 * it. Verified against five ft8code vectors in test/checks.js.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  var WIDTH = 14, POLY = 0x2757, MASK = (1 << 14) - 1;
  var MESSAGE_BITS = 77, BUFFER_BYTES = 12;

  /* The plain remainder of the buffer divided by the generator, with no
   * implicit x^width multiplication, what Boost's augmented_crc computes,
   * with the caller expected to have appended the zero bits itself. */
  function augmented(bytes) {
    var reg = 0;
    for (var k = 0; k < bytes.length; k++) {
      var b = bytes[k] & 0xFF;
      for (var i = 7; i >= 0; i--) {
        var bit = (b >>> i) & 1;
        var msb = (reg >>> (WIDTH - 1)) & 1;
        reg = (((reg << 1) | bit) & MASK);
        if (msb) reg ^= POLY;
      }
    }
    return reg & MASK;
  }

  /* bits77: array of 77 zeros and ones. Returns the 14-bit check value. */
  function crc14(bits77) {
    var buf = new Array(BUFFER_BYTES).fill(0);
    for (var i = 0; i < MESSAGE_BITS; i++) {
      if (bits77[i] & 1) buf[i >> 3] |= (1 << (7 - (i & 7)));
    }
    /* Bits 77..95 stay zero: the three that pad to a byte boundary, then two
     * whole bytes. */
    return augmented(buf);
  }

  /* The decoder's reconstruction, from chkcrc14a.f90: mask byte 10 with 0xF8
   * to drop the three CRC bits sharing it, zero bytes 11 and 12, recompute. */
  function crc14FromFrame(bits91) {
    var buf = new Array(BUFFER_BYTES).fill(0);
    for (var i = 0; i < 91; i++) {
      if (bits91[i] & 1) buf[i >> 3] |= (1 << (7 - (i & 7)));
    }
    buf[9] &= 0xF8;
    buf[10] = 0;
    buf[11] = 0;
    return augmented(buf);
  }

  /* The 91-bit payload: 77 message bits then the 14 CRC bits. */
  function appendCrc(bits77) {
    var crc = crc14(bits77);
    var out = bits77.slice(0, MESSAGE_BITS);
    for (var j = WIDTH - 1; j >= 0; j--) out.push((crc >>> j) & 1);
    return out;
  }

  function checkFrame(bits91) {
    var received = 0;
    for (var i = MESSAGE_BITS; i < 91; i++) received = (received << 1) | bits91[i];
    var computed = crc14FromFrame(bits91);
    return { ok: received === computed, received: received, computed: computed };
  }

  EC.CRC14 = {
    WIDTH: WIDTH, POLY: POLY,
    augmented: augmented,
    crc14: crc14,
    crc14FromFrame: crc14FromFrame,
    appendCrc: appendCrc,
    checkFrame: checkFrame
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
