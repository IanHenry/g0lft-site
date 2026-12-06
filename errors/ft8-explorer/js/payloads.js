/* Source-encoded FT8 payloads.
 *
 * Packing a message into 77 bits means callsign hashing, grid encoding and a
 * dozen message types. It is a substantial job in its own right and it is not
 * about error correction, so it is NOT implemented here, this tool starts one
 * stage downstream, from payloads produced by WSJT-X's own ft8code.
 *
 * That is a real limitation and the page says so rather than hiding it behind
 * a text box that appears to accept anything. Add a message with:
 *
 *   ft8code "<message>"
 *
 * and paste the 77 bits it prints under "Source-encoded message".
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  EC.Payloads = [
    { text: 'CQ G0LFT IO92',
      bits: '00000000000000000000000000100000010001111101011011010101000011111000010100001',
      note: 'a call for anyone, with a locator' },
    { text: 'CQ DX G0LFT IO92',
      bits: '00000000000000000100011011110000010001111101011011010101000011111000010100001',
      note: 'the same, restricted to distant stations' },
    { text: 'G0LFT M0ABC -12',
      bits: '00001000111110101101101010100000010100001100100110000111000111111010100111001',
      note: 'a signal report, 12 dB below the noise' },
    { text: 'M0ABC G0LFT RRR',
      bits: '00001010000110010011000011100000010001111101011011010101000111111010010010001',
      note: 'received, received, received' },
    { text: 'TNX 73 GL',
      bits: '00000000000000000000001000011010110010000111101011111000101011110000000000000',
      note: 'free text, thanks, best wishes, good luck' }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
