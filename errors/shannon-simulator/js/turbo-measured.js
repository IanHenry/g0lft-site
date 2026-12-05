/* Turbo code, measured performance. GENERATED FILE.
 *
 * Produced by tools/measure-turbo.js and stitched by tools/merge-turbo.js.
 * Two 8-state recursive systematic convolutional encoders
 * (g0 = 1 + D^2 + D^3 feedback, g1 = 1 + D + D^3), a seeded pseudo-random
 * interleaver, rate 1/3, iterative log-MAP decoding.
 *
 *   blocklength:      1024 information bits
 *   iterations:       8
 *   frames per point: 5000
 *
 * This is A turbo code, not THE 3GPP turbo code: the interleaver is a
 * random permutation rather than 3GPP's quadratic permutation polynomial.
 * Performance is comparable at this blocklength, and the point being made
 * is iterative decoding rather than any particular standard.
 *
 * Blocklength is reported because it dominates: a turbo figure quoted
 * without it is close to meaningless.
 */
(function (root) {
  'use strict';
  var EC = root.EC = root.EC || {};
  EC.TurboMeasured = {
    rate: 1 / 3,
    blockLength: 1024,
    iterations: 8,
    frames: 5000,
    curve: [
      { ebn0: 0.6, ber: 1.660000e-3, fer: 5.120000e-2, bitErrors: 8521 },
      { ebn0: 0.7, ber: 7.010000e-4, fer: 2.400000e-2, bitErrors: 3587 },
      { ebn0: 0.8, ber: 2.750000e-4, fer: 1.360000e-2, bitErrors: 1410 },
      { ebn0: 0.9, ber: 3.140000e-5, fer: 3.600000e-3, bitErrors: 161 },
      { ebn0: 1, ber: 3.670000e-5, fer: 3.200000e-3, bitErrors: 188 },
      { ebn0: 1.1, ber: 1.210000e-5, fer: 1.200000e-3, bitErrors: 62 },
      { ebn0: 1.2, ber: 1.500000e-5, fer: 1.800000e-3, bitErrors: 77 },
      { ebn0: 1.3, ber: 3.130000e-6, fer: 1.400000e-3, bitErrors: 16 },
      { ebn0: 1.4, ber: 9.960000e-6, fer: 2.000000e-3, bitErrors: 51 }
    ]
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
