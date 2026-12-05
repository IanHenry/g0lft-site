/* FT8 LDPC(174,91) measured performance, GENERATED FILE.
 *
 * Produced by apps/ft8-explorer/tools/measure-ldpc.js, which runs the real
 * WSJT-X parity matrix through this project's belief-propagation decoder over
 * AWGN. Not cited from anywhere: measured, and reproducible from the script
 * and its seed.
 *
 *   frames per point: 250000
 *   seed:             20260730
 *   decoder:          sum-product, 50 iterations maximum, no OSD fallback
 *   rate:             91/174 = 0.5230
 *
 * The absence of ordered-statistics decoding matters here: WSJT-X falls back
 * to OSD when belief propagation fails, so the real FT8 decoder performs
 * somewhat BETTER than this curve near the threshold. The point plotted from
 * it is therefore conservative, which is the safe direction to be wrong in a
 * figure about theoretical limits.
 */
(function (root) {
  'use strict';
  var EC = root.EC = root.EC || {};
  EC.FT8Measured = {
    rate: 91 / 174,
    frames: 250000,
    seed: 20260730,
    curve: [
      { ebn0: 3, ber: 1.391473e-3, fer: 1.702800e-2, bitErrors: 31656 },
      { ebn0: 3.25, ber: 6.092747e-4, fer: 7.744000e-3, bitErrors: 13861 },
      { ebn0: 3.5, ber: 2.367033e-4, fer: 3.056000e-3, bitErrors: 5385 },
      { ebn0: 3.75, ber: 9.582418e-5, fer: 1.320000e-3, bitErrors: 2180 },
      { ebn0: 4, ber: 3.362637e-5, fer: 5.040000e-4, bitErrors: 765 },
      { ebn0: 4.25, ber: 1.010989e-5, fer: 1.440000e-4, bitErrors: 230 },
      { ebn0: 4.5, ber: 4.703297e-6, fer: 6.800000e-5, bitErrors: 107 },
      { ebn0: 4.75, ber: 1.406593e-6, fer: 1.200000e-5, bitErrors: 32 },
      { ebn0: 5, ber: 3.956044e-7, fer: 4.000000e-6, bitErrors: 9 },
      { ebn0: 5.25, ber: 1.318681e-7, fer: 4.000000e-6, bitErrors: 3 },
      { ebn0: 5.5, ber: 0.000000e+0, fer: 0.000000e+0, bitErrors: 0 }
    ]
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
