/* Hamming Playground, encode, syndrome, correct, in both bit orderings.
 *
 * Classic script: loads from file:// and is require()-able from node.
 *
 * The Venn diagram, the parity-check matrix and the syndrome-as-binary-address
 * are three views of one structure. Everything here exists to let a reader who
 * follows the circles but finds H·rᵀ opaque watch the matrix light up in step
 * with them and see that they are the same statement.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  /* ---- Venn (systematic) ordering ---------------------------------------
   *
   * Codeword layout [d1 d2 d3 d4 p1 p2 p4], so G = [I4 | P].
   *
   *   Circle A (shown as circle 1) holds p1, d1, d2, d4      p1 = d1 ⊕ d2 ⊕ d4
   *   Circle B (shown as circle 2) holds p2, d1, d3, d4      p2 = d1 ⊕ d3 ⊕ d4
   *   Circle C (shown as circle 4) holds p4, d2, d3, d4      p4 = d2 ⊕ d3 ⊕ d4
   *
   * The circles are shown as 1, 2 and 4, Hamming's own values, so the failing
   * circles add up to the bad bit's position in his ordering (d2: 1 + 4 = 5),
   * and the third check bit is p4 in both layouts. Internally they stay A, B, C.
   *
   * Each bit sits in a DISTINCT combination of circles, and that is the whole
   * mechanism: the set of failing circles uniquely names the failing bit.
   * Seven non-empty regions, seven bits, no collisions.
   */
  var VENN = {
    labels: ['d1', 'd2', 'd3', 'd4', 'p1', 'p2', 'p4'],

    /* Which circles each bit belongs to. Also the columns of H. */
    circles: [
      [1, 1, 0],   /* d1: A and B      */
      [1, 0, 1],   /* d2: A and C      */
      [0, 1, 1],   /* d3: B and C      */
      [1, 1, 1],   /* d4: all three    */
      [1, 0, 0],   /* p1: A only       */
      [0, 1, 0],   /* p2: B only       */
      [0, 0, 1]    /* p4: C only       */
    ],

    /* Region key per bit index, for the diagram. */
    regions: ['AB', 'AC', 'BC', 'ABC', 'A', 'B', 'C']
  };

  /* ---- Positional (Hamming's original) ordering --------------------------
   *
   * Bits at positions 1..7, parity at the powers of two. Column j of H is
   * simply j written in binary, which is why the syndrome read as a number IS
   * the position of the corrupted bit.
   */
  var POSITIONAL = {
    labels: ['p1', 'p2', 'd1', 'p4', 'd2', 'd3', 'd4'],
    circles: [
      [1, 0, 0],   /* position 1 = 001 */
      [0, 1, 0],   /* position 2 = 010 */
      [1, 1, 0],   /* position 3 = 011 */
      [0, 0, 1],   /* position 4 = 100 */
      [1, 0, 1],   /* position 5 = 101 */
      [0, 1, 1],   /* position 6 = 110 */
      [1, 1, 1]    /* position 7 = 111 */
    ]
  };

  /* The two orderings are the same code up to a column permutation. Stated in
   * the UI as well, because a reader meeting both elsewhere would otherwise
   * conclude one of the sources is wrong.
   *
   * venn index -> positional index
   */
  var VENN_TO_POSITIONAL = [2, 4, 5, 6, 0, 1, 3];

  function permute(word, map) {
    var out = new Array(word.length);
    for (var i = 0; i < word.length; i++) out[map[i]] = word[i];
    return out;
  }

  function toPositional(vennWord) { return permute(vennWord, VENN_TO_POSITIONAL); }

  function toVenn(positionalWord) {
    var out = new Array(7);
    for (var i = 0; i < 7; i++) out[i] = positionalWord[VENN_TO_POSITIONAL[i]];
    return out;
  }

  /* ---- Encoding ---------------------------------------------------------- */

  function encode(data) {
    var d1 = data[0] & 1, d2 = data[1] & 1, d3 = data[2] & 1, d4 = data[3] & 1;
    return [
      d1, d2, d3, d4,
      d1 ^ d2 ^ d4,      /* p1 */
      d1 ^ d3 ^ d4,      /* p2 */
      d2 ^ d3 ^ d4       /* p4 */
    ];
  }

  function dataFromValue(v) {
    return [(v >> 3) & 1, (v >> 2) & 1, (v >> 1) & 1, v & 1];
  }

  function valueFromData(d) {
    return (d[0] << 3) | (d[1] << 2) | (d[2] << 1) | d[3];
  }

  /* ---- Syndrome ----------------------------------------------------------
   *
   * s_k = parity of circle k over the received word, which is exactly row k of
   * H dotted with rᵀ over GF(2).
   */
  function syndrome(word, ordering) {
    var table = (ordering === 'positional' ? POSITIONAL : VENN).circles;
    var s = [0, 0, 0];
    for (var i = 0; i < 7; i++) {
      if (!word[i]) continue;
      for (var k = 0; k < 3; k++) s[k] ^= table[i][k];
    }
    return s;
  }

  /* Which bit does a syndrome name? Non-zero syndromes match exactly one
   * column of H, because all seven columns are distinct and non-zero. */
  function locate(s, ordering) {
    if (!s[0] && !s[1] && !s[2]) return -1;
    var table = (ordering === 'positional' ? POSITIONAL : VENN).circles;
    for (var i = 0; i < 7; i++) {
      if (table[i][0] === s[0] && table[i][1] === s[1] && table[i][2] === s[2]) return i;
    }
    return -1;
  }

  /* In positional ordering the syndrome read as a binary number is the
   * 1-indexed position of the corrupted bit. This is the result the article
   * lands on, and it should feel inevitable rather than magical. */
  function syndromeAsNumber(s) {
    return (s[2] << 2) | (s[1] << 1) | s[0];
  }

  /* ---- Correction --------------------------------------------------------
   *
   * Unconditional: a non-zero syndrome always causes a flip. With two errors
   * the decoder flips a THIRD, innocent bit and emits a valid codeword that is
   * not the one transmitted, confidently, with no indication anything is
   * wrong. That is the most important thing this tool shows, and the reason
   * the series goes on to Reed-Solomon and to a CRC wrapped around the FEC.
   */
  function decode(received, ordering) {
    var s = syndrome(received, ordering);
    var at = locate(s, ordering);
    var corrected = received.slice();
    if (at >= 0) corrected[at] ^= 1;
    return {
      syndrome: s,
      errorAt: at,
      corrected: corrected,
      flipped: at >= 0
    };
  }

  /* ---- Extended Hamming(8,4), SECDED ------------------------------------
   *
   * One more bit: the parity of the whole codeword. It costs an eighth of the
   * frame and buys the thing Hamming(7,4) cannot do, knowing when to give up.
   *
   * The overall parity bit is appended at index 7, after whichever ordering is
   * in use. In positional terms it is position 0, which is exactly right: a
   * syndrome of zero with the overall check failing means the error is at
   * "position 0", and position 0 is the overall parity bit itself.
   *
   * Decoding, with s the inner syndrome and c the overall parity check:
   *
   *   s = 0, c = 0   nothing detected
   *   s = 0, c = 1   the overall parity bit is the one in error
   *   s ≠ 0, c = 1   one error, at the position s names, correct it
   *   s ≠ 0, c = 0   TWO errors. Detected, not correctable. Declare failure.
   *
   * That last line is the whole point. Hamming(7,4) cannot reach it: with two
   * errors it sees a non-zero syndrome, assumes one error and flips an
   * innocent bit. Here the two conditions disagree, a single error must break
   * the overall parity, and this has not, so the decoder knows its assumption
   * is false and says so instead of guessing.
   *
   * Minimum distance rises from 3 to 4, which is what makes the extra state
   * distinguishable at all.
   */
  function encodeExtended(data) {
    var inner = encode(data);
    return inner.concat([inner.reduce(function (a, b) { return a ^ b; }, 0)]);
  }

  function decodeExtended(received, ordering) {
    var inner = received.slice(0, 7);
    var s = syndrome(inner, ordering);
    var at = locate(s, ordering);
    var nonZero = at >= 0;

    var overall = 0;
    for (var i = 0; i < 8; i++) overall ^= (received[i] & 1);

    var corrected = received.slice();
    var verdict, errorAt = -1;

    if (!nonZero && !overall) {
      verdict = 'clean';
    } else if (!nonZero && overall) {
      verdict = 'parityBit';
      errorAt = 7;
      corrected[7] ^= 1;
    } else if (nonZero && overall) {
      verdict = 'corrected';
      errorAt = at;
      corrected[at] ^= 1;
    } else {
      /* Detected and refused. The good outcome: the decoder knows it cannot
       * help, so nothing downstream is handed a confident wrong answer. */
      verdict = 'doubleError';
    }

    return {
      syndrome: s,
      overall: overall,
      verdict: verdict,
      errorAt: errorAt,
      corrected: corrected,
      flipped: errorAt >= 0
    };
  }

  /* ---- Codeword space ---------------------------------------------------- */

  function allCodewords(extended) {
    var out = [];
    for (var v = 0; v < 16; v++) {
      out.push(extended ? encodeExtended(dataFromValue(v)) : encode(dataFromValue(v)));
    }
    return out;
  }

  function distance(a, b) {
    var d = 0;
    for (var i = 0; i < a.length; i++) if ((a[i] & 1) !== (b[i] & 1)) d++;
    return d;
  }

  function isCodeword(word) {
    var s = syndrome(word, 'venn');
    return !s[0] && !s[1] && !s[2];
  }

  function weight(word) {
    var w = 0;
    for (var i = 0; i < word.length; i++) if (word[i]) w++;
    return w;
  }

  /* Distances from a received word to all 16 codewords, for the bar chart. */
  function distanceProfile(received, extended) {
    return allCodewords(extended).map(function (c, v) {
      return { value: v, codeword: c, distance: distance(received, c) };
    });
  }

  /* ---- Matrices ---------------------------------------------------------- */

  /* H, as rows. Row k is circle k's membership across the seven bits. */
  function parityCheckMatrix(ordering) {
    var table = (ordering === 'positional' ? POSITIONAL : VENN).circles;
    var H = [[], [], []];
    for (var i = 0; i < 7; i++) for (var k = 0; k < 3; k++) H[k].push(table[i][k]);
    return H;
  }

  /* H for the extended code: the three circle rows padded with a zero in the
   * overall-parity column, plus a fourth row that is all ones, the check that
   * covers everything, including itself. */
  function parityCheckMatrixExtended(ordering) {
    var H = parityCheckMatrix(ordering).map(function (row) { return row.concat([0]); });
    H.push([1, 1, 1, 1, 1, 1, 1, 1]);
    return H;
  }

  /* G = [I4 | P] for the Venn ordering. */
  function generatorMatrix() {
    var G = [];
    for (var r = 0; r < 4; r++) {
      var row = [0, 0, 0, 0];
      row[r] = 1;
      var d = [0, 0, 0, 0];
      d[r] = 1;
      var code = encode(d);
      G.push(row.concat([code[4], code[5], code[6]]));
    }
    return G;
  }

  EC.Hamming = {
    VENN: VENN,
    POSITIONAL: POSITIONAL,
    VENN_TO_POSITIONAL: VENN_TO_POSITIONAL,
    toPositional: toPositional,
    toVenn: toVenn,
    encode: encode,
    encodeExtended: encodeExtended,
    decodeExtended: decodeExtended,
    dataFromValue: dataFromValue,
    valueFromData: valueFromData,
    syndrome: syndrome,
    locate: locate,
    syndromeAsNumber: syndromeAsNumber,
    decode: decode,
    allCodewords: allCodewords,
    distance: distance,
    isCodeword: isCodeword,
    weight: weight,
    distanceProfile: distanceProfile,
    parityCheckMatrix: parityCheckMatrix,
    parityCheckMatrixExtended: parityCheckMatrixExtended,
    generatorMatrix: generatorMatrix
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
