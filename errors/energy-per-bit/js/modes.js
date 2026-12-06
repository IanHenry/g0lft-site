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
 * accompanying text in the WSJT-X User Guide, version 2.7.0, with two
 * exceptions, both FT8's. Nothing here is measured by this project.
 *
 *   - The guide gives FT8's threshold as -21 dB; the paper that describes the
 *     protocol (Franke, Somerville and Taylor, QEX, July/August 2020, table
 *     5) gives -20.8 dB, and the article quotes the paper. So FT8's threshold
 *     here is the paper's, with the guide's kept beside it (guideThreshold).
 *   - The guide gives FT8's transmission as 12.6 s. It is 79 symbols at 6.25
 *     a second, 12.64 s, and the article uses that, so the page does too,
 *     with the guide's figure kept as guideSeconds.
 *
 * Seconds are kept as the guide prints them (secondsText), so JT9A's 49.0
 * and Q65-60A's 51.0 do not lose their decimal place.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  var REFERENCE_HZ = 2500;

  /* code and modulation are the names a curious reader can look up; plain
   * and tones say the same in words for the table and the note beside the
   * mode. */
  var MODES = [
    { id: 'ft4', name: 'FT4', code: 'LDPC (174,91)', modulation: '4-GFSK',
      plain: '91 bits sent as 174', tones: 4,
      bandwidth: 83.3, seconds: 5.04, bits: 77, threshold: -17.5 },
    { id: 'ft8', name: 'FT8', code: 'LDPC (174,91)', modulation: '8-GFSK',
      plain: '91 bits sent as 174', tones: 8,
      bandwidth: 50.0, seconds: 12.64, bits: 77, threshold: -20.8,
      guideSeconds: 12.6, symbols: 79, baud: 6.25,
      guideThreshold: -21,
      source: 'Franke, Somerville and Taylor, QEX, July/August 2020, table 5' },
    { id: 'jt65', name: 'JT65A', code: 'Reed-Solomon (63,12)', modulation: '65-FSK',
      plain: '12 symbols sent as 63', tones: 65,
      bandwidth: 177.6, seconds: 46.8, bits: 72, threshold: -25 },
    { id: 'jt9', name: 'JT9A', code: 'convolutional, K=32, rate 1/2', modulation: '9-FSK',
      plain: 'two bits sent for each one', tones: 9,
      bandwidth: 15.6, seconds: 49.0, bits: 72, threshold: -26 },
    { id: 'q65', name: 'Q65-60A', code: 'Q-ary repeat-accumulate (63,13)', modulation: '65-FSK',
      plain: '13 symbols sent as 63', tones: 65,
      bandwidth: 108, seconds: 51.0, bits: 77, threshold: -27.6 },
    { id: 'fst4', name: 'FST4-60', code: 'LDPC (240,101)', modulation: '4-GFSK',
      plain: '101 bits sent as 240', tones: 4,
      bandwidth: 12.4, seconds: 51.8, bits: 77, threshold: -28.1 },
    { id: 'wspr', name: 'WSPR', code: 'convolutional, K=32, rate 1/2', modulation: '4-FSK',
      plain: 'two bits sent for each one', tones: 4,
      bandwidth: 5.9, seconds: 110.6, bits: 50, threshold: -31 },
    { id: 'fst4w', name: 'FST4W-120', code: 'LDPC (240,74)', modulation: '4-GFSK',
      plain: '74 bits sent as 240', tones: 4,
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

  /* Seconds as the guide prints them: at least one decimal place, so 49.0
   * and 51.0, and 12.64 as it is. A whole number of 100 or more, which only
   * a reader's own figures give, prints without one: 1,800, not 1800.0. */
  function secondsText(s) {
    if (s >= 100 && Math.round(s) === s) return s.toLocaleString('en-GB');
    return Math.round(s * 10) === s * 10 ? s.toFixed(1) : String(s);
  }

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
    secondsText: secondsText,
    find: find
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
