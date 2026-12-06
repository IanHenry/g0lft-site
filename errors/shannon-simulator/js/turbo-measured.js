/* Turbo code, measured performance. GENERATED FILE.
 *
 * Produced by tools/measure-turbo.js (0.6 to 0.8 dB, 5000 frames a point)
 * and tools/measure-turbo-parallel.js (0.9 dB up, 48000 frames a point,
 * in independently seeded chunks of 6000), written by
 * tools/write-turbo.js. Two 8-state recursive systematic convolutional
 * encoders (g0 = 1 + D^2 + D^3 feedback, g1 = 1 + D + D^3), a seeded
 * pseudo-random interleaver, rate 1/3, iterative log-MAP decoding.
 *
 *   blocklength:      1024 information bits
 *   iterations:       8
 *   frames per point: see each point
 *
 * This is A turbo code, not THE 3GPP turbo code: the interleaver is a
 * random permutation rather than 3GPP's quadratic permutation polynomial.
 * Performance is comparable at this blocklength, and the point being made
 * is iterative decoding rather than any particular standard.
 *
 * Near one error in 100,000 the curve flattens into an error floor: about
 * one frame in a thousand fails from 1.1 dB up, and how many bits each
 * failed frame gets wrong decides the bit error rate. So the crossing moves
 * a long way for a small change in the count, and is good to a few tenths
 * of a decibel at best.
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
    frames: 48000,
    curve: [
      { ebn0: 0.6, ber: 1.664258e-3, fer: 5.120000e-2, bitErrors: 8521, frameErrors: 256, frames: 5000 },
      { ebn0: 0.7, ber: 7.005859e-4, fer: 2.400000e-2, bitErrors: 3587, frameErrors: 120, frames: 5000 },
      { ebn0: 0.8, ber: 2.753906e-4, fer: 1.360000e-2, bitErrors: 1410, frameErrors: 68, frames: 5000 },
      { ebn0: 0.9, ber: 9.844971e-5, fer: 5.583333e-3, bitErrors: 4839, frameErrors: 268, frames: 48000 },
      { ebn0: 1, ber: 2.935791e-5, fer: 3.541667e-3, bitErrors: 1443, frameErrors: 170, frames: 48000 },
      { ebn0: 1.1, ber: 1.711019e-5, fer: 2.020833e-3, bitErrors: 841, frameErrors: 97, frames: 48000 },
      { ebn0: 1.2, ber: 6.144206e-6, fer: 1.645833e-3, bitErrors: 302, frameErrors: 79, frames: 48000 },
      { ebn0: 1.3, ber: 4.536947e-6, fer: 1.333333e-3, bitErrors: 223, frameErrors: 64, frames: 48000 },
      { ebn0: 1.4, ber: 2.888997e-6, fer: 1.000000e-3, bitErrors: 142, frameErrors: 48, frames: 48000 },
      { ebn0: 1.5, ber: 2.400716e-6, fer: 1.000000e-3, bitErrors: 118, frameErrors: 48, frames: 48000 }
    ]
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
