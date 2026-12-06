/* Consensus Explorer, alignment, frequency counting, information content.
 *
 * Classic script (see noise.js for why).
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Noise = EC.Noise;

  var GAP = Noise.GAP;
  var MAX_BITS = Noise.MAX_BITS;
  var TIE = '?';   /* not in Noise's alphabet, so it never matches */

  /* Flat scoring: every match worth the same regardless of which character
   * matched. The bioinformatics objection is that this over-values matching a
   * common character, space is 23% of a typical callsign message, so two
   * spaces lining up is weak evidence of correct registration while scoring as
   * strongly as two Zs. Measured in test/probe-alignment.js and
   * probe-alignment-stress.js: it makes no difference here, because at -2 the
   * gap penalty dominates. Sliding a copy by one position costs a mismatch at
   * nearly every later column, far more than any match bonus could recoup.
   * Information-weighted and space-discounted schemes were equal or marginally
   * worse on every message except a 72%-space string at 30% indels.
   */
  var SCORES = { match: 1, mismatch: -1, gap: -2 };

  /* ---- Needleman-Wunsch -------------------------------------------------
   * Returns the alignment path as [aChar|null, bChar|null] pairs.
   * Ties prefer the diagonal, which keeps the result stable and readable.
   *
   * sc.score, if supplied, overrides match/mismatch with a per-character
   * function so alternative schemes can be tested against the real code path.
   */
  function nw(a, b, sc) {
    var n = a.length, m = b.length, W = m + 1;
    var S = new Float64Array((n + 1) * W);
    var P = new Uint8Array((n + 1) * W);   /* 0 diagonal, 1 gap in b, 2 gap in a */
    var i, j;
    var pair = sc.score || function (x, y) { return x === y ? sc.match : sc.mismatch; };

    for (i = 1; i <= n; i++) { S[i * W] = sc.gap * i; P[i * W] = 1; }
    for (j = 1; j <= m; j++) { S[j] = sc.gap * j; P[j] = 2; }

    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        var best = S[(i - 1) * W + (j - 1)] + pair(a[i - 1], b[j - 1]);
        var p = 0;
        var up = S[(i - 1) * W + j] + sc.gap;
        if (up > best) { best = up; p = 1; }
        var left = S[i * W + (j - 1)] + sc.gap;
        if (left > best) { best = left; p = 2; }
        S[i * W + j] = best;
        P[i * W + j] = p;
      }
    }

    var pairs = [];
    i = n; j = m;
    while (i > 0 || j > 0) {
      var step = (i === 0) ? 2 : (j === 0) ? 1 : P[i * W + j];
      if (step === 0) { pairs.push([a[i - 1], b[j - 1]]); i--; j--; }
      else if (step === 1) { pairs.push([a[i - 1], null]); i--; }
      else { pairs.push([null, b[j - 1]]); j--; }
    }
    pairs.reverse();
    return pairs;
  }

  /* ---- Alignment --------------------------------------------------------
   * Star alignment anchored on one sequence (by default the first copy, the
   * tool must not use the original as the anchor, or it would be reconstructing
   * a message it had secretly kept).
   *
   * Every other sequence is aligned pairwise to the anchor, then the pairwise
   * results are merged into one column grid: one column per anchor character,
   * plus a block of columns wherever any sequence inserted characters. Block
   * width is the widest insertion seen at that point; shorter ones are left
   * aligned and padded with gaps.
   *
   * The original message can be passed in as an extra row so it lands on the
   * same grid for display. It is never included in the statistics.
   */
  function align(seqs, opts) {
    opts = opts || {};
    var mode = opts.mode || 'nw';
    var refIdx = opts.ref || 0;
    var scores = opts.scores || SCORES;
    var rows = seqs.length;
    var r, j, c, columns = [];

    if (rows === 0) return { columns: [], length: 0, rows: 0 };

    if (mode === 'index') {
      var len = 0;
      for (r = 0; r < rows; r++) len = Math.max(len, seqs[r].length);
      for (j = 0; j < len; j++) {
        var byIndex = [];
        for (r = 0; r < rows; r++) byIndex.push(j < seqs[r].length ? seqs[r][j] : GAP);
        columns.push(byIndex);
      }
      return { columns: columns, length: columns.length, rows: rows };
    }

    var ref = seqs[refIdx];
    var n = ref.length;
    var atRef = [], ins = [];

    for (r = 0; r < rows; r++) {
      var slots = new Array(n + 1);
      for (j = 0; j <= n; j++) slots[j] = '';

      if (r === refIdx) {
        atRef[r] = ref.split('');
        ins[r] = slots;
        continue;
      }

      var pairs = nw(ref, seqs[r], scores);
      var row = new Array(n);
      var refPos = 0;
      for (var k = 0; k < pairs.length; k++) {
        var pair = pairs[k];
        if (pair[0] !== null && pair[1] !== null) { row[refPos++] = pair[1]; }
        else if (pair[0] !== null) { row[refPos++] = GAP; }
        else { slots[refPos] += pair[1]; }
      }
      atRef[r] = row;
      ins[r] = slots;
    }

    var width = new Array(n + 1);
    for (j = 0; j <= n; j++) {
      var w = 0;
      for (r = 0; r < rows; r++) w = Math.max(w, ins[r][j].length);
      width[j] = w;
    }

    for (j = 0; j <= n; j++) {
      for (c = 0; c < width[j]; c++) {
        var insCol = [];
        for (r = 0; r < rows; r++) {
          var s = ins[r][j];
          insCol.push(c < s.length ? s[c] : GAP);
        }
        columns.push(insCol);
      }
      if (j < n) {
        var refCol = [];
        for (r = 0; r < rows; r++) refCol.push(atRef[r][j]);
        columns.push(refCol);
      }
    }

    return { columns: columns, length: columns.length, rows: rows };
  }

  /* ---- Information content ---------------------------------------------
   *
   *   p_i = count_i / n_observed
   *   H   = -sum p_i log2 p_i
   *   K   = distinct non-gap characters observed in this column
   *   e   = (K - 1) / (2 ln2 . n_observed)      Miller-Madow bias correction
   *   R   = log2(N) - (H + e)
   *
   * The correction uses K, not the alphabet size. The plug-in estimator of H is
   * biased low on small samples, so without a correction a 5-copy logo looks as
   * confident as a 500-copy one. But the bias scales with the number of
   * occupied bins, and N = 38 with 5 copies gives e = 5.34 bits, more than the
   * 5.25-bit maximum, every column would clamp to zero at exactly the copy
   * counts this tool exists to demonstrate.
   *
   * K under-counts the true support when a rare character happens not to
   * appear, so this is a mild under-correction. It errs toward overstating
   * confidence rather than blanking the display, which is the right way to fail.
   */
  function analyseColumn(col) {
    var counts = {}, order = [], nObs = 0, nGap = 0, i, ch;

    for (i = 0; i < col.length; i++) {
      ch = col[i];
      if (ch === GAP || ch === undefined) { nGap++; continue; }
      if (counts[ch] === undefined) { counts[ch] = 0; order.push(ch); }
      counts[ch]++;
      nObs++;
    }

    var H = 0;
    for (i = 0; i < order.length; i++) {
      var p = counts[order[i]] / nObs;
      H -= p * Math.log2(p);
    }

    var K = order.length;
    var e = nObs > 0 ? (K - 1) / (2 * Math.LN2 * nObs) : 0;
    var R = nObs > 0 ? MAX_BITS - (H + e) : 0;
    if (R < 0) R = 0;
    if (R > MAX_BITS) R = MAX_BITS;

    /* Stack height is scaled by occupancy so a mostly-gap column reads as low
     * confidence. Without this, a column where 18 of 20 copies have a gap and
     * the surviving 2 agree would draw at full height, two observations
     * presented as certainty. Only bites when indels are switched on.
     */
    var total = col.length;
    var occupancy = total > 0 ? nObs / total : 0;
    var bits = R * occupancy;

    /* Consensus: modal symbol, gaps competing. When two or more characters
     * share the top count there is nothing to vote on, and the honest answer
     * is TIE ('?'), which never matches the original: the tool does not guess.
     * A tie against the gap goes to the character, on the grounds that
     * emitting something beats emitting nothing.
     */
    var best = null, bestCount = 0, tied = false;
    for (i = 0; i < order.length; i++) {
      if (counts[order[i]] > bestCount) { best = order[i]; bestCount = counts[order[i]]; tied = false; }
      else if (counts[order[i]] === bestCount) tied = true;
    }
    var consensus = (best !== null && bestCount >= nGap) ? (tied ? TIE : best) : null;

    var stack = order.slice().sort(function (x, y) {
      var d = counts[y] - counts[x];
      return d !== 0 ? d : order.indexOf(x) - order.indexOf(y);
    }).map(function (c) {
      var pc = counts[c] / nObs;
      return { ch: c, count: counts[c], p: pc, height: pc * bits };
    });

    return {
      counts: counts, order: order,
      n: nObs, nGap: nGap, total: total,
      H: H, K: K, e: e, R: R,
      occupancy: occupancy, bits: bits,
      consensus: consensus, tied: consensus === TIE, stack: stack
    };
  }

  /* ---- The other information content ------------------------------------
   *
   * Both metrics have the same form, log2(N) minus the entropy of a
   * distribution, in bits, on the same axis. They differ in which distribution.
   *
   *   'observed'  entropy of the character frequencies in the column.
   *               Schneider's R_sequence, the sequence-logo standard.
   *               Answers: how well could I predict the next copy?
   *
   *   'posterior' entropy of the inferred distribution over the ORIGINAL
   *               character, given the column and a channel model.
   *               Answers: how well do I now know what was sent?
   *
   * R_sequence treats the observed frequencies as the state of knowledge about
   * the position. For a motif that is sound, if the family really is 60% A,
   * then 60% is what you know. For corrupted copies of a single original it
   * quietly fails: the frequencies converge on the channel's distribution while
   * knowledge of the original converges on certainty. The two move in opposite
   * directions as copies accumulate.
   *
   * Uniform prior over the alphabet; a memoryless substitution channel that
   * leaves a character alone with probability 1-p and otherwise replaces it
   * with one of the other N-1, uniformly. The likelihood then depends on a
   * candidate only through how many copies voted for it.
   */
  function posteriorColumn(col, p) {
    var counts = {}, n = 0, i, ch;
    for (i = 0; i < col.length; i++) {
      ch = col[i];
      if (ch === GAP || ch === undefined) continue;
      counts[ch] = (counts[ch] || 0) + 1;
      n++;
    }
    /* A column that is all gaps: no copy put a character here. It happens
     * when the alignment opens a gap in every copy at once, which deletion
     * and insertion together make likely. Return the same shape as a real
     * column, with nothing in the stack, so the drawing has nothing to draw. */
    if (n === 0) return { bits: 0, R: 0, H: 0, top: null, pTop: 0, post: {}, stack: [], n: 0 };

    /* Keep p away from the degenerate ends: p = 0 asserts the channel is
     * perfect and makes a single observation infinitely authoritative. */
    var EPS = 1e-4;
    if (!(p > EPS)) p = EPS;
    if (p > (Noise.N - 1) / Noise.N) p = (Noise.N - 1) / Noise.N;

    var lpHit = Math.log(1 - p), lpMiss = Math.log(p / (Noise.N - 1));
    var lls = [], max = -Infinity;
    for (i = 0; i < Noise.N; i++) {
      var c = counts[Noise.ALPHABET[i]] || 0;
      var ll = c * lpHit + (n - c) * lpMiss;
      lls.push(ll);
      if (ll > max) max = ll;
    }

    var w = [], sum = 0;
    for (i = 0; i < Noise.N; i++) {
      var e = Math.exp(lls[i] - max);
      w.push(e);
      sum += e;
    }

    var H = 0, top = null, pTop = 0, post = {}, all = [];
    for (i = 0; i < Noise.N; i++) {
      var pr = w[i] / sum;
      var chr = Noise.ALPHABET[i];
      post[chr] = pr;
      if (pr > pTop) { pTop = pr; top = chr; }
      if (pr > 0) H -= pr * Math.log2(pr);
      all.push({ ch: chr, p: pr });
    }
    all.sort(function (a, b) { return b.p - a.p; });

    /* Draw the candidates carrying the first 99.5% of the posterior. Taking a
     * cumulative share rather than a fixed threshold bounds how much of the
     * stack goes undrawn, so a column never renders visibly short of the
     * height its axis claims. */
    var stack = [], cum = 0;
    for (i = 0; i < all.length; i++) {
      stack.push(all[i]);
      cum += all[i].p;
      if (cum >= 0.995) break;
    }

    var R = MAX_BITS - H;
    if (R < 0) R = 0;
    if (R > MAX_BITS) R = MAX_BITS;
    return { bits: R, R: R, H: H, top: top, pTop: pTop, post: post, stack: stack, n: n };
  }

  /* Channel error rate estimated from the data, pooled across all columns.
   * A real receiver does not get told the noise rate, and per-column estimates
   * are far too noisy at these copy counts, a unanimous column would report a
   * perfect channel. Counts observations differing from their column's modal
   * character, which under-reads when the mode is itself wrong.
   */
  function estimateRate(columns) {
    var differing = 0, total = 0;
    for (var i = 0; i < columns.length; i++) {
      var col = columns[i], counts = {}, best = 0, n = 0;
      for (var j = 0; j < col.length; j++) {
        var ch = col[j];
        if (ch === GAP || ch === undefined) continue;
        counts[ch] = (counts[ch] || 0) + 1;
        if (counts[ch] > best) best = counts[ch];
        n++;
      }
      differing += n - best;
      total += n;
    }
    return total > 0 ? differing / total : 0;
  }

  /* metric: 'posterior' (default) or 'observed'.
   * rate: channel estimate for the posterior; omitted means estimate from data.
   */
  function analyse(columns, opts) {
    opts = opts || {};
    var metric = opts.metric || 'posterior';
    var rate = opts.rate;
    if (rate === undefined || rate === null) rate = estimateRate(columns);

    var stats = [], i, sum = 0;
    var text = '';
    for (i = 0; i < columns.length; i++) {
      var s = analyseColumn(columns[i]);
      s.posterior = posteriorColumn(columns[i], rate);

      /* Stack height follows the chosen metric; occupancy scaling applies to
       * both, so a mostly-gap column never draws at full height.
       *
       * The subdivision has to follow the same distribution as the height, or
       * the picture contradicts itself: a column drawn at full height because
       * the posterior is certain, but split 80/20 by observed frequency, is
       * simultaneously claiming certainty and a one-in-five doubt. Under the
       * posterior metric the slices are posterior probabilities; under the
       * observed metric they are observed frequencies, as in a standard logo.
       */
      if (metric === 'posterior') {
        s.bits = s.posterior.R * s.occupancy;
        s.stack = s.posterior.stack.map(function (item) {
          return {
            ch: item.ch,
            p: item.p,
            count: s.counts[item.ch] || 0,
            height: item.p * s.bits
          };
        });
      }

      stats.push(s);
      sum += s.bits;
      if (s.consensus !== null) text += s.consensus;
    }

    return {
      columns: stats,
      consensus: text,
      metric: metric,
      rate: rate,
      meanBits: columns.length ? sum / columns.length : 0,
      maxBits: MAX_BITS
    };
  }

  /* Recovery score. Equal lengths compare directly; otherwise align first, so
   * a single dropped character does not report every later position as wrong.
   */
  function compare(consensus, original) {
    var matched = 0, i;
    if (consensus.length === original.length) {
      for (i = 0; i < original.length; i++) if (consensus[i] === original[i]) matched++;
    } else {
      var pairs = nw(original, consensus, SCORES);
      for (i = 0; i < pairs.length; i++) {
        if (pairs[i][0] !== null && pairs[i][0] === pairs[i][1]) matched++;
      }
    }
    var total = original.length;
    return { matched: matched, total: total, pct: total ? (100 * matched / total) : 0 };
  }

  EC.Consensus = {
    TIE: TIE,
    SCORES: SCORES,
    nw: nw,
    align: align,
    analyseColumn: analyseColumn,
    posteriorColumn: posteriorColumn,
    estimateRate: estimateRate,
    analyse: analyse,
    compare: compare
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
