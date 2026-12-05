/* FT8 symbol mapping and Costas synchronisation.
 *
 * 174 coded bits become 58 channel symbols of 3 bits each, and 21 Costas sync
 * symbols are interleaved with them in three groups of seven: 79 symbols in
 * all. Every constant here is confirmed against ft8code's own output rather
 * than remembered.
 *
 * The Gray map matters and is easy to get wrong: tones adjacent in frequency
 * differ by ONE bit, so a one-tone slip costs one bit rather than three. That
 * is error avoidance in the sense part one of the series describes, designing
 * the encoding so that confusable things stop being confusable, sitting
 * alongside the CRC, which is error detection. FT8 does both.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  /* WSJT-X: data graymap/0,1,3,2,5,6,4,7/
   * Verified: applying it to the LDPC codeword reproduces ft8code's 58 data
   * symbols exactly. The identity map does not. */
  var GRAY = [0, 1, 3, 2, 5, 6, 4, 7];

  var UNGRAY = [];
  GRAY.forEach(function (tone, value) { UNGRAY[tone] = value; });

  /* The 7x7 Costas array. Confirmed from ft8code's own printout, where it
   * appears three times as "3140652". */
  var COSTAS = [3, 1, 4, 0, 6, 5, 2];

  var TOTAL_SYMBOLS = 79;
  var DATA_SYMBOLS = 58;
  var SYMBOL_SECONDS = 0.16;
  var TONE_SPACING_HZ = 6.25;

  /* 174 bits, most significant first in each group of three. */
  function bitsToSymbols(bits174) {
    var out = [];
    for (var i = 0; i < DATA_SYMBOLS; i++) {
      var v = (bits174[3 * i] << 2) | (bits174[3 * i + 1] << 1) | bits174[3 * i + 2];
      out.push(GRAY[v]);
    }
    return out;
  }

  function symbolsToBits(tones58) {
    var out = [];
    for (var i = 0; i < tones58.length; i++) {
      var v = UNGRAY[tones58[i]];
      out.push((v >> 2) & 1, (v >> 1) & 1, v & 1);
    }
    return out;
  }

  /* Costas, 29 data, Costas, 29 data, Costas. The sync groups sit at the start,
   * the middle and the end so a receiver can find the signal in time and
   * frequency and confirm it has not drifted across the transmission. */
  function assemble(dataTones) {
    return COSTAS
      .concat(dataTones.slice(0, 29))
      .concat(COSTAS)
      .concat(dataTones.slice(29, 58))
      .concat(COSTAS);
  }

  function extractData(tones79) {
    return tones79.slice(7, 36).concat(tones79.slice(43, 72));
  }

  /* Where the three sync groups start within the 79. */
  var COSTAS_POSITIONS = [0, 36, 72];

  /* Correlate the Costas pattern against a tone sequence at a given offset.
   * Used by the sync search: the peak is where the signal actually starts. */
  function costasScore(tones, offset) {
    var score = 0;
    for (var g = 0; g < COSTAS_POSITIONS.length; g++) {
      for (var i = 0; i < COSTAS.length; i++) {
        var idx = offset + COSTAS_POSITIONS[g] + i;
        if (idx < 0 || idx >= tones.length) continue;
        if (tones[idx] === COSTAS[i]) score++;
      }
    }
    return score;
  }

  /* Sweep a range of offsets and return the best. With no offset applied the
   * answer should be zero, which is a check rather than an assumption. */
  function findSync(tones, maxOffset) {
    maxOffset = maxOffset || 20;
    var best = { offset: 0, score: -1, profile: [] };
    for (var o = -maxOffset; o <= maxOffset; o++) {
      var s = costasScore(tones, o);
      best.profile.push({ offset: o, score: s });
      if (s > best.score) { best.score = s; best.offset = o; }
    }
    return best;
  }

  var DURATION = TOTAL_SYMBOLS * SYMBOL_SECONDS;
  var BANDWIDTH = 8 * TONE_SPACING_HZ;

  EC.Symbols = {
    GRAY: GRAY, UNGRAY: UNGRAY, COSTAS: COSTAS,
    TOTAL_SYMBOLS: TOTAL_SYMBOLS, DATA_SYMBOLS: DATA_SYMBOLS,
    SYMBOL_SECONDS: SYMBOL_SECONDS, TONE_SPACING_HZ: TONE_SPACING_HZ,
    COSTAS_POSITIONS: COSTAS_POSITIONS,
    DURATION: DURATION, BANDWIDTH: BANDWIDTH,
    bitsToSymbols: bitsToSymbols,
    symbolsToBits: symbolsToBits,
    assemble: assemble,
    extractData: extractData,
    costasScore: costasScore,
    findSync: findSync
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
