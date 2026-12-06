/* Reed-Solomon, encoding and decoding.
 *
 * Two constructions, both called Reed-Solomon and both MDS, and NOT the same
 * code:
 *
 *   evaluation form, the sampling idea of the 1960 paper. Message symbols are
 *                      the coefficients of a polynomial; the codeword is that
 *                      polynomial sampled at n distinct points. Reed and Solomon
 *                      sampled at every field element, zero included (length
 *                      2^m); sampled at the 15 non-zero elements, as here, it
 *                      gives exactly the codewords of the cyclic form. This is
 *                      the one the tool teaches with, because the idea is visible
 *                      in it: three numbers set a curve, send six, lose any three.
 *
 *   generator form, the cyclic/BCH-style construction used in practice.
 *                      Systematic: the data appears unchanged with parity
 *                      appended.
 *
 * The UI says which is on screen. The two give the same codewords and differ
 * in which codeword a message is given.
 *
 * Decoding note: errors are LOCATED with syndromes, Berlekamp-Massey and a
 * Chien search, then CORRECTED by solving the syndrome equations directly for
 * the magnitudes rather than by Forney's algorithm. Once the positions are
 * known the problem is a small linear system, and solving it uses the same code
 * path as erasure decoding, one correction routine to get right instead of
 * two. Nothing the tool displays depends on Forney.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Poly = EC.Poly;

  var GAP = null;   /* an erased symbol: location known, value unknown */

  /* ---- Evaluation form --------------------------------------------------- */

  function encodeEvaluation(F, message, n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(Poly.evaluate(F, message, F.alpha(i)));
    return out;
  }

  /* Any k surviving points reconstruct the polynomial, and therefore the
   * message. This is erasure decoding in its entirety. */
  function decodeEvaluation(F, received, k) {
    var xs = [], ys = [];
    for (var i = 0; i < received.length && xs.length < k; i++) {
      if (received[i] === GAP || received[i] === undefined) continue;
      xs.push(F.alpha(i));
      ys.push(received[i]);
    }
    if (xs.length < k) return null;          /* not enough points left */
    var p = Poly.interpolate(F, xs, ys);
    while (p.length < k) p.push(0);
    return p.slice(0, k);
  }

  /* ---- Generator form ---------------------------------------------------- */

  /* g(x) = prod (x - alpha^i) for i = 1 .. n-k */
  function generatorPoly(F, nsym) {
    var g = [1];
    for (var i = 1; i <= nsym; i++) g = Poly.mul(F, g, [F.alpha(i), 1]);
    return g;
  }

  function encodeSystematic(F, message, n, k) {
    var nsym = n - k;
    var g = generatorPoly(F, nsym);

    /* message shifted up by nsym, then reduced mod g */
    var shifted = new Array(nsym).fill(0).concat(message.slice());
    var rem = Poly.divmod(F, shifted, g).remainder;
    while (rem.length < nsym) rem.push(0);

    /* Codeword coefficients low-order first: parity then data. Rendered
     * left-to-right as data-then-parity in the UI, which is the conventional
     * picture. */
    return rem.slice(0, nsym).concat(message.slice());
  }

  function systematicMessage(codeword, n, k) {
    return codeword.slice(n - k);
  }

  /* ---- Syndromes --------------------------------------------------------- */

  function syndromes(F, received, nsym) {
    var S = [];
    for (var j = 1; j <= nsym; j++) S.push(Poly.evaluate(F, received, F.alpha(j)));
    return S;
  }

  function allZero(S) {
    for (var i = 0; i < S.length; i++) if (S[i] !== 0) return false;
    return true;
  }

  /* ---- Berlekamp-Massey --------------------------------------------------
   * Input: syndromes. Output: the error locator polynomial. It is right
   * that its internals have no natural picture, the tool shows what goes in
   * and what comes out, and animates the Chien search instead.
   */
  function berlekampMassey(F, S) {
    var C = [1], B = [1], L = 0, mShift = 1, b = 1;

    for (var n = 0; n < S.length; n++) {
      var d = S[n];
      for (var i = 1; i <= L; i++) {
        if (C[i]) d ^= F.mul(C[i], S[n - i]);
      }

      if (d === 0) {
        mShift++;
        continue;
      }

      var T = C.slice();
      var coef = F.div(d, b);
      var shifted = new Array(mShift).fill(0).concat(B.map(function (v) {
        return F.mul(coef, v);
      }));
      C = Poly.add(F, C, shifted);

      if (2 * L <= n) {
        L = n + 1 - L;
        B = T;
        b = d;
        mShift = 1;
      } else {
        mShift++;
      }
    }
    return { locator: Poly.trim(C), degree: L };
  }

  /* ---- Chien search -------------------------------------------------------
   * Evaluate the locator at every field position in turn. Where it vanishes,
   * that symbol is corrupt. This is the moment the reader sees the code FIND
   * the errors rather than being told it did, so the per-position values are
   * returned for the animation, not just the roots.
   */
  function chienSearch(F, locator, n) {
    var steps = [], positions = [];
    for (var i = 0; i < n; i++) {
      var value = Poly.evaluate(F, locator, F.alpha(-i));
      var isRoot = value === 0;
      steps.push({ position: i, value: value, isRoot: isRoot });
      if (isRoot) positions.push(i);
    }
    return { steps: steps, positions: positions };
  }

  /* ---- Magnitudes --------------------------------------------------------
   * With the positions known, S_j = sum_i e_i * (alpha^i)^j for j = 1..nsym.
   * A small Vandermonde system; solve it. Returns null if inconsistent, which
   * is how a decoding failure announces itself rather than guessing.
   */
  function magnitudes(F, S, positions) {
    if (!positions.length) return [];
    var A = [], b = [];
    for (var j = 1; j <= S.length; j++) {
      var row = positions.map(function (p) { return F.pow(F.alpha(p), j); });
      A.push(row);
      b.push(S[j - 1]);
    }
    return Poly.solve(F, A, b);
  }

  /* ---- Full decode --------------------------------------------------------
   *
   * erasures: array of positions known to be missing. Their values in
   * `received` are ignored (treated as zero for syndrome purposes, which is
   * what makes the erasure appear in the syndromes at all).
   *
   * Budget: 2 * errors + erasures <= n - k. Within it, recovery is exact.
   * Beyond it the decoder either fails cleanly, the good outcome, it knows it
   * cannot help, or lands on a valid but wrong codeword, which is rarer and
   * far more dangerous.
   */
  function decode(F, received, n, k, erasures) {
    erasures = erasures || [];
    var nsym = n - k;

    var work = received.slice();
    for (var e = 0; e < erasures.length; e++) work[erasures[e]] = 0;
    for (var i = 0; i < work.length; i++) if (work[i] === GAP || work[i] === undefined) work[i] = 0;

    var S = syndromes(F, work, nsym);

    /* All-zero syndromes with erasures declared does NOT mean nothing was
     * wrong: it means the erased symbols happened to hold the value the
     * decoder fills them with. The frame was still damaged and still repaired,
     * so calling it clean would overstate the channel and understate the code.
     */
    if (allZero(S)) {
      return {
        status: erasures.length ? 'corrected' : 'clean',
        corrected: work.slice(),
        positions: erasures.slice().sort(function (a, b) { return a - b; }),
        syndromes: S, locator: [1], chien: null,
        errors: 0, erasures: erasures.length
      };
    }

    /* Erasure locations are already known, so only the unknown ones need
     * finding, and the known ones have to be taken OUT of the syndromes
     * first, or Berlekamp-Massey tries to locate everything at once and runs
     * out of syndromes to do it with.
     *
     * The erasure locator has roots at the known positions. Multiplying the
     * syndrome polynomial by it produces the modified (Forney) syndromes,
     * which describe only the errors whose positions are still unknown. That
     * is where the factor of two in the budget comes from: finding a location
     * costs one parity symbol, fixing a known one costs one, so an error costs
     * two and an erasure costs one.
     */
    var erasureLocator = [1];
    for (var q = 0; q < erasures.length; q++) {
      erasureLocator = Poly.mul(F, erasureLocator, [1, F.alpha(erasures[q])]);
    }

    /* Coefficient m of S(x)·Λ_e(x) is sum_l λ_l · S_(m+1-l), which only makes
     * sense once m ≥ ν: below that it reaches for S_0, S_-1 and so on, which do
     * not exist. Taking the product from index ν gives the nsym − ν genuine
     * modified syndromes. Starting from index 0 instead feeds Berlekamp-Massey
     * ν pieces of nonsense, and it answers with a locator of the wrong degree
     * that has no roots at all, a failure that looks like an uncorrectable
     * frame rather than like a bug.
     */
    var product = Poly.mul(F, S, erasureLocator);
    var modified = [];
    for (var mi = erasures.length; mi < nsym; mi++) modified.push(product[mi] || 0);

    var located = { positions: [], steps: null, locator: [1], degree: 0 };
    var errorsAllowed = Math.floor((nsym - erasures.length) / 2);

    if (errorsAllowed > 0) {
      var bm = berlekampMassey(F, modified);
      var chien = chienSearch(F, bm.locator, n);
      located = { positions: chien.positions, steps: chien.steps,
                  locator: bm.locator, degree: bm.degree };
    }

    /* For the animation, sweep the combined locator so the reader watches the
     * search light up every damaged symbol, erased and errored alike. */
    var combined = Poly.mul(F, erasureLocator, located.locator);
    var sweep = chienSearch(F, combined, n);

    /* Union of erasure positions and located error positions. */
    var seen = {}, all = [];
    erasures.concat(located.positions).forEach(function (p) {
      if (!seen[p]) { seen[p] = true; all.push(p); }
    });
    all.sort(function (a, b) { return a - b; });

    var budget = 2 * located.positions.filter(function (p) {
      return erasures.indexOf(p) === -1;
    }).length + erasures.length;

    var mags = all.length ? magnitudes(F, S, all) : null;

    if (!mags || budget > nsym) {
      return {
        status: 'failed', corrected: null, positions: all,
        syndromes: S, locator: combined, chien: sweep.steps,
        errors: located.positions.length, erasures: erasures.length
      };
    }

    var corrected = work.slice();
    all.forEach(function (p, idx) { corrected[p] ^= mags[idx]; });

    /* A decoder that has done its job leaves no syndrome behind. If any
     * remains, the answer is wrong and saying so is the only honest option. */
    var residual = syndromes(F, corrected, nsym);
    if (!allZero(residual)) {
      return {
        status: 'failed', corrected: null, positions: all,
        syndromes: S, locator: combined, chien: sweep.steps,
        errors: located.positions.length, erasures: erasures.length
      };
    }

    return {
      status: 'corrected', corrected: corrected, positions: all,
      syndromes: S, locator: located.locator, chien: located.steps,
      errors: all.length - erasures.length, erasures: erasures.length
    };
  }

  /* ---- Presets ------------------------------------------------------------
   * Each with a plain-language line on what it survives.
   */
  var PRESETS = [
    { id: 'rs15_11', name: 'RS(15,11)', m: 4, n: 15, k: 11,
      use: 'Small enough to inspect. Corrects 2 symbol errors, ' +
           'or 4 erasures, per block.' },
    { id: 'rs15_9', name: 'RS(15,9)', m: 4, n: 15, k: 9,
      use: 'More parity, more headroom: 3 errors or 6 erasures.' },
    { id: 'rs255_223', name: 'RS(255,223)', m: 8, n: 255, k: 223,
      use: 'The NASA/Voyager standard. Corrects 16 symbol errors per block, ' +
           'and a symbol is 8 bits, so a burst wrecking a whole byte costs one.' },
    { id: 'rs255_239', name: 'RS(255,239)', m: 8, n: 255, k: 239,
      use: 'Common in telecoms. 8 symbol errors per block.' }
  ];

  EC.RS = {
    GAP: GAP,
    encodeEvaluation: encodeEvaluation,
    decodeEvaluation: decodeEvaluation,
    generatorPoly: generatorPoly,
    encodeSystematic: encodeSystematic,
    systematicMessage: systematicMessage,
    syndromes: syndromes,
    allZero: allZero,
    berlekampMassey: berlekampMassey,
    chienSearch: chienSearch,
    magnitudes: magnitudes,
    decode: decode,
    PRESETS: PRESETS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
