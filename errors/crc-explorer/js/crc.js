/* CRC Explorer, parameterised CRC engine (Rocksoft model).
 *
 * Classic script: loads from file:// and is require()-able from node.
 *
 * A CRC is not defined by its polynomial alone. Nearly every "my CRC doesn't
 * match theirs" problem in amateur radio and embedded work is a mismatch in
 * init, reflection or xorout rather than in the polynomial, and no amount of
 * staring at the polynomial reveals it. All six parameters are first class
 * here for that reason.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  /* JavaScript bitwise operators work on signed 32-bit integers, so every
   * intermediate result is forced back to unsigned with >>> 0. At width 32 a
   * missing >>> 0 produces a negative number that still compares equal to the
   * right value in some places and not others, the worst kind of bug. */
  function maskOf(width) {
    return width >= 32 ? 0xFFFFFFFF : ((((1 << width) >>> 0) - 1) >>> 0);
  }

  function reflect(value, width) {
    var r = 0;
    for (var i = 0; i < width; i++) {
      r = (((r << 1) >>> 0) | ((value >>> i) & 1)) >>> 0;
    }
    return r >>> 0;
  }

  function reflect8(b) { return reflect(b & 0xFF, 8); }

  function toBytes(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) out.push(text.charCodeAt(i) & 0xFF);
    return out;
  }

  function normalise(p) {
    return {
      width: p.width,
      poly: (p.poly >>> 0) & maskOf(p.width),
      init: (p.init >>> 0) & maskOf(p.width),
      refin: !!p.refin,
      refout: !!p.refout,
      xorout: (p.xorout >>> 0) & maskOf(p.width)
    };
  }

  /* Bit at a time rather than table driven. Slower, and it is the form the
   * long-division and shift-register views actually depict, one shared
   * definition, so the pictures cannot drift from the number. */
  function compute(bytes, params) {
    var p = normalise(params);
    var m = maskOf(p.width);
    var reg = p.init;

    for (var k = 0; k < bytes.length; k++) {
      var b = p.refin ? reflect8(bytes[k]) : (bytes[k] & 0xFF);
      for (var i = 7; i >= 0; i--) {
        var bit = (b >>> i) & 1;
        var msb = (reg >>> (p.width - 1)) & 1;
        reg = (((reg << 1) & m) >>> 0);
        if ((msb ^ bit) === 1) reg = ((reg ^ p.poly) >>> 0);
      }
    }

    if (p.refout) reg = reflect(reg, p.width);
    return (((reg ^ p.xorout) & m) >>> 0);
  }

  function computeText(text, params) { return compute(toBytes(text), params); }

  /* ---- Augmented form ---------------------------------------------------
   *
   * The plain remainder of the buffer divided by the generator, with no
   * implicit x^width multiplication. This is what Boost's augmented_crc does,
   * and the caller is expected to have appended the zero bits itself.
   *
   * It is NOT interchangeable with compute() above. compute(m) is
   * remainder(m . x^width); computeAugmented(m) is remainder(m). They agree
   * only when the caller has appended exactly `width` zero bits, which FT8,
   * as it happens, does not.
   */
  function computeAugmented(bytes, params) {
    var p = normalise(params);
    var m = maskOf(p.width);
    var reg = p.init;

    for (var k = 0; k < bytes.length; k++) {
      var b = bytes[k] & 0xFF;
      for (var i = 7; i >= 0; i--) {
        var bit = (b >>> i) & 1;
        var msb = (reg >>> (p.width - 1)) & 1;
        reg = ((((reg << 1) >>> 0) | bit) & m) >>> 0;
        if (msb === 1) reg = ((reg ^ p.poly) >>> 0);
      }
    }
    return reg >>> 0;
  }

  /* ---- FT8's payload CRC ------------------------------------------------
   *
   * Verified against the WSJT-X source rather than remembered:
   *   lib/crc14.cpp        boost::augmented_crc<14, 0x2757>
   *   lib/ft8/encode174_91.f90   builds the buffer and inserts the result
   *   lib/ft8/chkcrc14a.f90      rebuilds the same buffer and compares
   *
   * The parameters alone are not enough to reimplement this, which is the
   * point worth making in print. The encoder writes the 77 message bits,
   * appends three zero bits to reach 80 (ten bytes), zeroes two further bytes,
   * and runs the AUGMENTED CRC over all twelve, so the value is
   * remainder(M . x^19), not the remainder(M . x^17) that a standard
   * "CRC-14, poly 0x2757, init 0, no reflection" over the ten-byte payload
   * would produce. Those differ by a factor of x^2.
   *
   * The decoder masks byte 10 with 0xF8 to strip the three CRC bits that share
   * it and zeroes bytes 11 and 12, reconstructing the encoder's buffer exactly,
   * then compares. It does not use the crc14_check function that also exists
   * in crc14.cpp.
   */
  var FT8 = {
    width: 14,
    poly: 0x2757,
    init: 0x0000,
    refin: false,
    refout: false,
    xorout: 0x0000,
    messageBits: 77,
    bufferBytes: 12
  };

  /* bits77: array of 77 zeros and ones. Returns the 14-bit check value. */
  function ft8Crc(bits77) {
    var buf = [];
    for (var k = 0; k < FT8.bufferBytes; k++) buf.push(0);
    for (var i = 0; i < FT8.messageBits; i++) {
      if (bits77[i] & 1) buf[i >> 3] |= (1 << (7 - (i & 7)));
    }
    /* Bits 77..95 are already zero: the three that pad to a byte boundary and
     * the two whole bytes after them. */
    return computeAugmented(buf, FT8);
  }

  /* The decoder's reconstruction, from chkcrc14a.f90, kept separate so the
   * round trip can be asserted rather than assumed. */
  function ft8CheckBuffer(bits91) {
    var buf = [];
    for (var k = 0; k < FT8.bufferBytes; k++) buf.push(0);
    for (var i = 0; i < 91; i++) {
      if (bits91[i] & 1) buf[i >> 3] |= (1 << (7 - (i & 7)));
    }
    buf[9] &= 0xF8;        /* keep bits 73-77, drop the CRC bits sharing byte 10 */
    buf[10] = 0;
    buf[11] = 0;
    return computeAugmented(buf, FT8);
  }

  /* ---- Bit access in the processing domain ------------------------------
   *
   * With refin set, each byte is reflected before it enters the register, so
   * "bit 3 of the message" means something different to the engine than it does
   * to the eye. Crafting an error pattern has to happen in the domain the
   * engine actually sees, or it will not cancel.
   */
  function getBit(bytes, pos, refin) {
    var byte = bytes[pos >> 3], i = pos & 7;
    if (byte === undefined) return 0;
    return (byte >>> (refin ? i : 7 - i)) & 1;
  }

  function flipBit(bytes, pos, refin) {
    var k = pos >> 3, i = pos & 7;
    if (bytes[k] === undefined) return;
    bytes[k] ^= (1 << (refin ? i : 7 - i));
  }

  /* ---- The blind spot ---------------------------------------------------
   *
   * A CRC misses exactly those error patterns that are multiples of the
   * generator. XOR the generator into the message at any offset and the check
   * value is unchanged.
   *
   * This holds whatever init and xorout are set to. The CRC is affine:
   * CRC(m) = L(m) XOR c for a constant c depending on init, xorout and length,
   * so CRC(m XOR e) = CRC(m) XOR L(e), and L(e) is zero exactly when e is a
   * multiple of the generator. The length must not change, which is why this
   * flips bits in place rather than inserting any.
   *
   * The point is not that the blind spot exists but that it has *structure*.
   * It is the kernel of a linear map, not bad luck.
   */
  function craftUndetectable(bytes, params, bitOffset) {
    var p = normalise(params);
    var out = bytes.slice();
    var totalBits = out.length * 8;
    if (bitOffset === undefined || bitOffset === null) {
      bitOffset = Math.max(0, Math.floor((totalBits - p.width - 1) / 2));
    }
    if (bitOffset < 0 || bitOffset + p.width >= totalBits) return null;

    /* The generator including its implicit top bit: width + 1 bits wide. */
    for (var j = 0; j <= p.width; j++) {
      var coeff = j === 0 ? 1 : ((p.poly >>> (p.width - j)) & 1);
      if (coeff) flipBit(out, bitOffset + j, p.refin);
    }
    return { bytes: out, offset: bitOffset };
  }

  /* Where a crafted pattern can legally sit. */
  function craftOffsets(byteLength, width) {
    var n = byteLength * 8 - width - 1;
    return n > 0 ? n : 0;
  }

  /* ---- Bursts -----------------------------------------------------------
   *
   * A generator of degree n detects EVERY burst of length <= n, without
   * exception. A burst is an error polynomial E(x) = x^i . B(x) where B has a
   * non-zero constant term and degree < n. For the error to slip through, g(x)
   * must divide E(x); since g has a non-zero constant term it shares no factor
   * of x, so g must divide B, impossible for a non-zero B of lower degree.
   */
  function applyBurst(bytes, params, start, length, pattern) {
    var p = normalise(params);
    var out = bytes.slice();
    for (var i = 0; i < length; i++) {
      /* First and last bit of a burst are always flipped by definition; the
       * ones between are what makes it a burst rather than two errors. */
      var flip = (i === 0 || i === length - 1) ? 1
        : (pattern ? (pattern >>> (i - 1)) & 1 : 1);
      if (flip) flipBit(out, start + i, p.refin);
    }
    return out;
  }

  /* ---- Presets ----------------------------------------------------------
   *
   * `check` is the CRC of the ASCII string "123456789", the standard catalogue
   * vector. Every one is asserted in test/checks.js, if a preset does not
   * match, the implementation is wrong regardless of how plausible its output
   * looks, and the code gets fixed rather than the table.
   *
   * CRC-12, CRC-16 and CRC-32 each have several incompatible definitions in
   * circulation under the same name, which is why each entry below is named
   * for its full parameter set rather than its width.
   */
  var PRESETS = [
    { id: 'crc8', name: 'CRC-8/SMBUS', width: 8, poly: 0x07, init: 0x00,
      refin: false, refout: false, xorout: 0x00, check: 0xF4,
      use: 'An 8-bit check with no extra settings, so it is the easiest to ' +
           'follow in panel 2. The name follows the published catalogue of CRCs, ' +
           'with CRC-8 for the width and SMBUS for the System Management Bus, a ' +
           'link between the chips inside a computer, which uses it.' },

    { id: 'crc16ccitt', name: 'CRC-16/IBM-3740 (“CCITT-FALSE”)', width: 16,
      poly: 0x1021, init: 0xFFFF, refin: false, refout: false, xorout: 0x0000,
      check: 0x29B1,
      use: 'Widely used, and widely confused with CRC-16/KERMIT below.' },

    { id: 'crc16kermit', name: 'CRC-16/KERMIT', width: 16, poly: 0x1021,
      init: 0x0000, refin: true, refout: true, xorout: 0x0000, check: 0x2189,
      use: 'The same generator as CCITT-FALSE, with a different init and ' +
           'reflection. The answer is completely different, and this is the ' +
           'classic trap when two programs have to agree on a CRC.' },

    { id: 'crc16x25', name: 'CRC-16/X-25 (AX.25 packet)', width: 16, poly: 0x1021,
      init: 0xFFFF, refin: true, refout: true, xorout: 0xFFFF, check: 0x906E,
      use: 'The frame check sequence on every AX.25 packet frame, and on HDLC ' +
           'and X.25 links generally. The same polynomial again, with a third ' +
           'set of parameters.' },

    { id: 'crc16arc', name: 'CRC-16/ARC', width: 16, poly: 0x8005, init: 0x0000,
      refin: true, refout: true, xorout: 0x0000, check: 0xBB3D,
      use: 'ARC and LHA archives. Modbus uses the same polynomial with init 0xFFFF.' },

    { id: 'crc32', name: 'CRC-32/ISO-HDLC', width: 32, poly: 0x04C11DB7,
      init: 0xFFFFFFFF, refin: true, refout: true, xorout: 0xFFFFFFFF,
      check: 0xCBF43926,
      use: 'Ethernet, ZIP, PNG, gzip. The one most people mean by “CRC-32”.' },

    { id: 'crc32c', name: 'CRC-32/ISCSI (Castagnoli)', width: 32,
      poly: 0x1EDC6F41, init: 0xFFFFFFFF, refin: true, refout: true,
      xorout: 0xFFFFFFFF, check: 0xE3069283,
      use: 'iSCSI, SCTP, ext4. Better error detection than ISO-HDLC at long ' +
           'frame lengths, and implemented in hardware on modern CPUs.' }

    /* FT8's 14-bit CRC is not offered as a preset. It is not a byte-oriented
     * CRC: FT8 pads its 77-bit message with zeros before dividing, so a preset
     * here would give values that match nothing in WSJT-X. The FT8 Explorer
     * implements it properly and checks it against ft8code. */
  ];

  function preset(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  function hex(value, width) {
    var digits = Math.ceil(width / 4);
    return '0x' + ((value >>> 0).toString(16).toUpperCase().padStart(digits, '0'));
  }

  function bin(value, width) {
    var s = '';
    for (var i = width - 1; i >= 0; i--) s += ((value >>> i) & 1);
    return s;
  }

  EC.CRC = {
    maskOf: maskOf,
    reflect: reflect,
    reflect8: reflect8,
    toBytes: toBytes,
    normalise: normalise,
    compute: compute,
    computeText: computeText,
    computeAugmented: computeAugmented,
    FT8: FT8,
    ft8Crc: ft8Crc,
    ft8CheckBuffer: ft8CheckBuffer,
    getBit: getBit,
    flipBit: flipBit,
    craftUndetectable: craftUndetectable,
    craftOffsets: craftOffsets,
    applyBurst: applyBurst,
    PRESETS: PRESETS,
    preset: preset,
    hex: hex,
    bin: bin
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
