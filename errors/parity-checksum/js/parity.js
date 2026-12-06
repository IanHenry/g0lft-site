/* Parity & Checksum, single and two-dimensional parity.
 *
 * Classic script: loads from file:// and is require()-able from node for the
 * headless checks. Same convention as the Consensus Explorer.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  var DATA_BITS = 7;      /* seven data bits plus one parity bit */
  var GRID = 8;           /* 8 x 8 data grid for the two-dimensional case */

  function xorAll(bits) {
    var p = 0;
    for (var i = 0; i < bits.length; i++) p ^= (bits[i] & 1);
    return p;
  }

  function ones(bits) {
    var n = 0;
    for (var i = 0; i < bits.length; i++) if (bits[i]) n++;
    return n;
  }

  /* ---- Single parity ----------------------------------------------------
   *
   * Even parity: the parity bit is chosen so the total number of 1s across all
   * eight bits is even. The check is simply whether that still holds.
   *
   * This detects any ODD number of errors and is blind to every EVEN number.
   * "Detects single-bit errors" is the common half-truth and it hides the
   * structure. Two flips restore even parity and the check passes on
   * corrupted data.
   */
  function encode7(data) {
    var bits = data.slice(0, DATA_BITS);
    return bits.concat([xorAll(bits)]);
  }

  /* Running XOR after each bit, so the UI can show why rather than just the
   * answer. */
  function accumulate(word) {
    var acc = [], p = 0;
    for (var i = 0; i < word.length; i++) {
      p ^= (word[i] & 1);
      acc.push(p);
    }
    return acc;
  }

  function check8(word) {
    var n = ones(word);
    return {
      ones: n,
      even: (n % 2) === 0,
      detected: (n % 2) !== 0,
      accumulator: accumulate(word)
    };
  }

  /* ---- Two-dimensional parity -------------------------------------------
   *
   * An 8x8 data grid with a parity bit per row and per column, plus a corner
   * bit which is the parity of the row parities (equivalently, of the column
   * parities, the two agree, which is worth showing).
   *
   * 64 data bits protected by 17 parity bits.
   */
  function rowOf(grid, r) { return grid[r].slice(); }

  function colOf(grid, c) {
    var out = [];
    for (var r = 0; r < grid.length; r++) out.push(grid[r][c]);
    return out;
  }

  function encodeGrid(grid) {
    var rows = [], cols = [], r, c;
    for (r = 0; r < GRID; r++) rows.push(xorAll(rowOf(grid, r)));
    for (c = 0; c < GRID; c++) cols.push(xorAll(colOf(grid, c)));
    return { rows: rows, cols: cols, corner: xorAll(rows) };
  }

  /* Received grid and received parity bits, which may themselves be corrupt.
   *
   *   one row and one column failing  -> their intersection names the bit
   *   one row alone                   -> that row's parity bit is the error
   *   one column alone                -> that column's parity bit is the error
   *   several of each                 -> detected, not locatable: every
   *                                      intersection is a candidate
   *   nothing failing                 -> no error detected, which is not the
   *                                      same as no error
   */
  function checkGrid(grid, parity) {
    var failRows = [], failCols = [], r, c;

    for (r = 0; r < GRID; r++) {
      if (xorAll(rowOf(grid, r)) !== (parity.rows[r] & 1)) failRows.push(r);
    }
    for (c = 0; c < GRID; c++) {
      if (xorAll(colOf(grid, c)) !== (parity.cols[c] & 1)) failCols.push(c);
    }

    var cornerOk = xorAll(parity.rows) === (parity.corner & 1);

    var located = null, candidates = [], verdict;
    if (failRows.length === 0 && failCols.length === 0) {
      verdict = cornerOk ? 'clean' : 'corner';
    } else if (failRows.length === 1 && failCols.length === 1) {
      located = { r: failRows[0], c: failCols[0] };
      candidates = [located];
      verdict = 'located';
    } else if (failRows.length === 1 && failCols.length === 0) {
      verdict = 'rowParityBit';
    } else if (failRows.length === 0 && failCols.length === 1) {
      verdict = 'colParityBit';
    } else {
      for (var i = 0; i < failRows.length; i++) {
        for (var j = 0; j < failCols.length; j++) {
          candidates.push({ r: failRows[i], c: failCols[j] });
        }
      }
      verdict = 'ambiguous';
    }

    return {
      failRows: failRows,
      failCols: failCols,
      cornerOk: cornerOk,
      located: located,
      candidates: candidates,
      verdict: verdict,
      detected: failRows.length > 0 || failCols.length > 0 || !cornerOk
    };
  }

  function blankGrid(fill) {
    var g = [];
    for (var r = 0; r < GRID; r++) {
      var row = [];
      for (var c = 0; c < GRID; c++) row.push(fill ? fill(r, c) : 0);
      g.push(row);
    }
    return g;
  }

  function cloneGrid(g) { return g.map(function (row) { return row.slice(); }); }

  /* What panel 2 says when errors are detected but cannot be located. With
   * failures in only one direction there are no crossings to offer, and a
   * sentence built from the counts ("0 rows and 2 columns fail, giving 0
   * candidate intersections") said nothing a reader could use. */
  function number(n) {
    return ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][n] || String(n);
  }
  function describeAmbiguous(rows, cols, candidates) {
    if (rows === 0 && cols > 0) {
      return (cols === 2
        ? 'Two columns fail and every row passes. The simplest explanation is ' +
          'two errors in the same row, and nothing says which row it is.'
        : number(cols).replace(/^./, function (c) { return c.toUpperCase(); }) +
          ' columns fail and every row passes, so each damaged row holds an ' +
          'even number of errors. Nothing says which rows they are.');
    }
    if (cols === 0 && rows > 0) {
      return (rows === 2
        ? 'Two rows fail and every column passes. The simplest explanation is ' +
          'two errors in the same column, and nothing says which column it is.'
        : number(rows).replace(/^./, function (c) { return c.toUpperCase(); }) +
          ' rows fail and every column passes, so each damaged column holds an ' +
          'even number of errors. Nothing says which columns they are.');
    }
    return number(rows).replace(/^./, function (c) { return c.toUpperCase(); }) +
      ' row' + (rows === 1 ? '' : 's') + ' and ' + number(cols) + ' column' +
      (cols === 1 ? '' : 's') + ' fail. The errors are somewhere among the ' +
      number(candidates) + ' crossings marked ?, and nothing says which.';
  }

  /* The grid panel 2 opens on, one byte a row. Chosen so that it looks like
   * data: every row and column holds three to five 1s, and the parity bits
   * come out mixed (rows 1 1 1 0 1 1 0 0, columns 1 1 1 1 0 1 0 0) with the
   * corner bit, which checks the check bits, at 1. The earlier default
   * alternated rows and made all 17 parity bits 0, which hid what they are.
   * The article's Figure 5 uses the One error and Four in a rectangle
   * buttons, whose outcome does not depend on the data. */
  var DEFAULT_ROWS = [0xC2, 0x49, 0xBA, 0xC5, 0x86, 0x7C, 0x71, 0x8B];
  function defaultGrid() {
    return blankGrid(function (r, c) { return (DEFAULT_ROWS[r] >> (GRID - 1 - c)) & 1; });
  }

  EC.Parity = {
    DATA_BITS: DATA_BITS,
    GRID: GRID,
    PARITY_BITS: GRID * 2 + 1,
    xorAll: xorAll,
    ones: ones,
    encode7: encode7,
    check8: check8,
    accumulate: accumulate,
    encodeGrid: encodeGrid,
    checkGrid: checkGrid,
    blankGrid: blankGrid,
    cloneGrid: cloneGrid,
    defaultGrid: defaultGrid,
    describeAmbiguous: describeAmbiguous,
    DEFAULT_ROWS: DEFAULT_ROWS,
    rowOf: rowOf,
    colOf: colOf
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
