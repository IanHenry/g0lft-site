/* Reed-Solomon, polynomials over GF(2^m).
 *
 * Coefficient arrays are LOW-ORDER FIRST: p[0] is the constant term. Every
 * off-by-one in this file would produce a plausible-looking wrong answer, so
 * the convention is stated once here and never varied.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  function trim(p) {
    var i = p.length - 1;
    while (i > 0 && p[i] === 0) i--;
    return p.slice(0, i + 1);
  }

  function add(F, a, b) {
    var n = Math.max(a.length, b.length), out = new Array(n);
    for (var i = 0; i < n; i++) out[i] = (a[i] || 0) ^ (b[i] || 0);
    return trim(out);
  }

  function scale(F, p, s) {
    return p.map(function (c) { return F.mul(c, s); });
  }

  function mul(F, a, b) {
    if (!a.length || !b.length) return [0];
    var out = new Array(a.length + b.length - 1).fill(0);
    for (var i = 0; i < a.length; i++) {
      if (a[i] === 0) continue;
      for (var j = 0; j < b.length; j++) {
        if (b[j] === 0) continue;
        out[i + j] ^= F.mul(a[i], b[j]);
      }
    }
    return trim(out);
  }

  /* Horner, low-order-first coefficients. */
  function evaluate(F, p, x) {
    var y = 0;
    for (var i = p.length - 1; i >= 0; i--) y = F.add(F.mul(y, x), p[i]);
    return y;
  }

  /* Long division, returning { quotient, remainder }. */
  function divmod(F, a, b) {
    a = a.slice();
    var bDeg = b.length - 1;
    if (bDeg < 0 || (bDeg === 0 && b[0] === 0)) throw new Error('divide by zero polynomial');
    var lead = b[bDeg];
    var q = new Array(Math.max(1, a.length - bDeg)).fill(0);

    for (var i = a.length - 1; i >= bDeg; i--) {
      if (a[i] === 0) continue;
      var factor = F.div(a[i], lead);
      q[i - bDeg] = factor;
      for (var j = 0; j <= bDeg; j++) {
        a[i - bDeg + j] ^= F.mul(factor, b[j]);
      }
    }
    return { quotient: trim(q), remainder: trim(a.slice(0, Math.max(1, bDeg))) };
  }

  /* Formal derivative over a field of characteristic 2: every even-indexed
   * term vanishes, because multiplying by an even integer is multiplying by
   * zero. Kept for completeness; the decoder solves for magnitudes directly
   * rather than using Forney, so nothing depends on this being right. */
  function derivative(F, p) {
    var out = new Array(Math.max(1, p.length - 1)).fill(0);
    for (var i = 1; i < p.length; i++) out[i - 1] = (i & 1) ? p[i] : 0;
    return trim(out);
  }

  /* Lagrange interpolation through (x_i, y_i). This is the whole of erasure
   * decoding in the evaluation view: k surviving points determine the
   * polynomial, and therefore the message. */
  function interpolate(F, xs, ys) {
    var result = [0];
    for (var i = 0; i < xs.length; i++) {
      /* basis_i(x) = prod_{j != i} (x - x_j) / (x_i - x_j) */
      var basis = [1], denom = 1;
      for (var j = 0; j < xs.length; j++) {
        if (j === i) continue;
        basis = mul(F, basis, [xs[j], 1]);          /* (x + x_j), since -1 = +1 */
        denom = F.mul(denom, F.add(xs[i], xs[j]));
      }
      result = add(F, result, scale(F, basis, F.div(ys[i], denom)));
    }
    return trim(result);
  }

  /* Solve a linear system over the field by Gaussian elimination.
   * A is rows x cols, b is rows. Returns the solution or null if singular. */
  function solve(F, A, b) {
    var rows = A.length, cols = A[0].length;
    var M = A.map(function (row, i) { return row.concat([b[i]]); });
    var where = new Array(cols).fill(-1);
    var r = 0;

    for (var c = 0; c < cols && r < rows; c++) {
      var pivot = -1;
      for (var i = r; i < rows; i++) if (M[i][c] !== 0) { pivot = i; break; }
      if (pivot === -1) continue;

      var t = M[pivot]; M[pivot] = M[r]; M[r] = t;
      where[c] = r;

      var invPivot = F.inv(M[r][c]);
      for (var j = c; j <= cols; j++) M[r][j] = F.mul(M[r][j], invPivot);

      for (var i2 = 0; i2 < rows; i2++) {
        if (i2 === r || M[i2][c] === 0) continue;
        var f = M[i2][c];
        for (var j2 = c; j2 <= cols; j2++) M[i2][j2] ^= F.mul(f, M[r][j2]);
      }
      r++;
    }

    var x = new Array(cols).fill(0);
    for (var c2 = 0; c2 < cols; c2++) if (where[c2] !== -1) x[c2] = M[where[c2]][cols];

    /* Reject inconsistent systems rather than returning a plausible vector. */
    for (var i3 = 0; i3 < rows; i3++) {
      var acc = 0;
      for (var j3 = 0; j3 < cols; j3++) acc ^= F.mul(A[i3][j3], x[j3]);
      if (acc !== b[i3]) return null;
    }
    return x;
  }

  EC.Poly = {
    trim: trim, add: add, scale: scale, mul: mul,
    evaluate: evaluate, divmod: divmod, derivative: derivative,
    interpolate: interpolate, solve: solve
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
