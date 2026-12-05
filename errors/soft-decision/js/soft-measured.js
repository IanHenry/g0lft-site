/* Hamming(7,4), soft maximum-likelihood decoding, measured. GENERATED FILE.
 *
 * Produced by tools/measure-soft.js: BPSK in white Gaussian noise, every frame
 * decoded by correlating the seven received samples against all sixteen
 * codewords and taking the best match.
 *
 *   frames per point: 2000000
 *   seed:             20261205
 *   crosses 1e-3 at:  5.324 dB (hard decision, exact: 6.657 dB)
 *   gain:             1.333 dB
 */
(function (root) {
  'use strict';
  var EC = root.EC = root.EC || {};
  EC.SoftMeasured = {
    frames: 2000000,
    seed: 20261205,
    curve: [
      { ebn0: 1, ber: 5.207538e-2, errors: 416603, bits: 8000000 },
      { ebn0: 1.25, ber: 4.575162e-2, errors: 366013, bits: 8000000 },
      { ebn0: 1.5, ber: 3.973875e-2, errors: 317910, bits: 8000000 },
      { ebn0: 1.75, ber: 3.422388e-2, errors: 273791, bits: 8000000 },
      { ebn0: 2, ber: 2.890125e-2, errors: 231210, bits: 8000000 },
      { ebn0: 2.25, ber: 2.446100e-2, errors: 195688, bits: 8000000 },
      { ebn0: 2.5, ber: 2.032125e-2, errors: 162570, bits: 8000000 },
      { ebn0: 2.75, ber: 1.673288e-2, errors: 133863, bits: 8000000 },
      { ebn0: 3, ber: 1.381725e-2, errors: 110538, bits: 8000000 },
      { ebn0: 3.25, ber: 1.096813e-2, errors: 87745, bits: 8000000 },
      { ebn0: 3.5, ber: 8.793250e-3, errors: 70346, bits: 8000000 },
      { ebn0: 3.75, ber: 6.824000e-3, errors: 54592, bits: 8000000 },
      { ebn0: 4, ber: 5.272375e-3, errors: 42179, bits: 8000000 },
      { ebn0: 4.25, ber: 3.963375e-3, errors: 31707, bits: 8000000 },
      { ebn0: 4.5, ber: 2.960875e-3, errors: 23687, bits: 8000000 },
      { ebn0: 4.75, ber: 2.221750e-3, errors: 17774, bits: 8000000 },
      { ebn0: 5, ber: 1.567250e-3, errors: 12538, bits: 8000000 },
      { ebn0: 5.25, ber: 1.119000e-3, errors: 8952, bits: 8000000 },
      { ebn0: 5.5, ber: 7.641250e-4, errors: 6113, bits: 8000000 },
      { ebn0: 5.75, ber: 5.297500e-4, errors: 4238, bits: 8000000 },
      { ebn0: 6, ber: 3.522500e-4, errors: 2818, bits: 8000000 },
      { ebn0: 6.25, ber: 2.231250e-4, errors: 1785, bits: 8000000 },
      { ebn0: 6.5, ber: 1.376250e-4, errors: 1101, bits: 8000000 },
      { ebn0: 6.75, ber: 8.387500e-5, errors: 671, bits: 8000000 },
      { ebn0: 7, ber: 5.575000e-5, errors: 446, bits: 8000000 },
      { ebn0: 7.25, ber: 2.687500e-5, errors: 215, bits: 8000000 },
      { ebn0: 7.5, ber: 1.587500e-5, errors: 127, bits: 8000000 },
      { ebn0: 7.75, ber: 1.100000e-5, errors: 88, bits: 8000000 },
      { ebn0: 8, ber: 5.125000e-6, errors: 41, bits: 8000000 },
      { ebn0: 8.25, ber: 1.875000e-6, errors: 15, bits: 8000000 },
      { ebn0: 8.5, ber: 6.250000e-7, errors: 5, bits: 8000000 }
    ]
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
