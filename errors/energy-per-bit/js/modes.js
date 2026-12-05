/* Energy per Bit, the modes and the arithmetic.
 *
 * WSJT-X quotes sensitivity as a signal-to-noise ratio with the noise measured
 * in a 2500 Hz bandwidth. Shannon's limit is stated as the energy in each bit
 * of message against the noise power in one hertz, Eb/N0. Going from one to
 * the other needs only how long the transmission lasts and how many bits of
 * message it carries:
 *
 *     Eb/N0 = SNR(2500 Hz) + 10 log10( 2500 x seconds / message bits )
 *
 * The signal's own bandwidth cancels out of that. It appears on this page only
 * to split the conversion into two parts a reader can picture: how much wider
 * the reference bandwidth is than the signal, and how long the signal spends
 * on each bit.
 *
 * Every figure in MODES is from the "Parameters of slow modes" table and the
 * accompanying text in the WSJT-X User Guide, version 2.7.0. Nothing here is
 * measured by this project. The guide rounds FT8's threshold to -21 dB; the
 * FT4 and FT8 paper (QEX, July/August 2020, table 5) gives -20.8 dB.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  var REFERENCE_HZ = 2500;

  var MODES = [
    { id: 'ft4', name: 'FT4', code: 'LDPC (174,91)', modulation: '4-GFSK',
      bandwidth: 83.3, seconds: 5.04, bits: 77, threshold: -17.5 },
    { id: 'ft8', name: 'FT8', code: 'LDPC (174,91)', modulation: '8-GFSK',
      bandwidth: 50.0, seconds: 12.64, bits: 77, threshold: -21 },
    { id: 'jt65', name: 'JT65A', code: 'Reed-Solomon (63,12)', modulation: '65-FSK',
      bandwidth: 177.6, seconds: 46.8, bits: 72, threshold: -25 },
    { id: 'jt9', name: 'JT9A', code: 'convolutional, K=32, rate 1/2', modulation: '9-FSK',
      bandwidth: 15.6, seconds: 49.0, bits: 72, threshold: -26 },
    { id: 'q65', name: 'Q65-60A', code: 'Q-ary repeat-accumulate (63,13)', modulation: '65-FSK',
      bandwidth: 108, seconds: 51.0, bits: 77, threshold: -27.6 },
    { id: 'fst4', name: 'FST4-60', code: 'LDPC (240,101)', modulation: '4-GFSK',
      bandwidth: 12.4, seconds: 51.8, bits: 77, threshold: -28.1 },
    { id: 'wspr', name: 'WSPR', code: 'convolutional, K=32, rate 1/2', modulation: '4-FSK',
      bandwidth: 5.9, seconds: 110.6, bits: 50, threshold: -31 },
    { id: 'fst4w', name: 'FST4W-120', code: 'LDPC (240,74)', modulation: '4-GFSK',
      bandwidth: 5.9, seconds: 109.3, bits: 50, threshold: -32.8 }
  ];

  function db(x) { return 10 * Math.log10(x); }

  /* The whole conversion, in dB. */
  function conversionDb(seconds, bits) {
    return db(REFERENCE_HZ * seconds / bits);
  }

  /* Its two parts. They always sum to conversionDb, whatever the bandwidth. */
  function bandwidthPartDb(bandwidth) { return db(REFERENCE_HZ / bandwidth); }
  function timePartDb(bandwidth, seconds, bits) { return db(bandwidth * seconds / bits); }

  function ebn0(threshold, seconds, bits) {
    return threshold + conversionDb(seconds, bits);
  }

  /* Shannon's floor: Eb/N0 can never be below ln 2. */
  function floorDb() { return db(Math.LN2); }

  function secondsPerBit(mode) { return mode.seconds / mode.bits; }

  function find(id) {
    for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i];
    return null;
  }

  EC.Modes = {
    REFERENCE_HZ: REFERENCE_HZ,
    MODES: MODES,
    db: db,
    conversionDb: conversionDb,
    bandwidthPartDb: bandwidthPartDb,
    timePartDb: timePartDb,
    ebn0: ebn0,
    floorDb: floorDb,
    secondsPerBit: secondsPerBit,
    find: find
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
