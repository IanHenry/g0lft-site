/* Reed-Solomon, interleaving.
 *
 * Folded in here rather than built as a separate Burst Error Simulator,
 * because interleaving only means anything once the reader knows what a
 * block's budget is, and panel 3 has just spent its time establishing that.
 *
 * The idea: a Reed-Solomon block can absorb t symbol errors and no more. A
 * burst longer than t destroys a block outright. Send the blocks' symbols
 * round-robin instead of one block at a time, and the same burst is sliced
 * across every block, so no single block sees more than its share.
 *
 * The survivable burst length follows directly and is worth stating as
 * arithmetic rather than as a remembered figure: with B blocks interleaved
 * symbol-wise, a contiguous burst of L symbols lands on any one block at most
 * ceil(L / B) times, so every block stays inside its budget exactly when
 *
 *     ceil(L / B) <= t      i.e.      L <= B * t
 *
 * Interleaving buys a factor of B, and costs nothing but latency, the
 * receiver must wait for the whole interleaved group before it can decode any
 * of it. That latency is the entire price, and it is why deep-space links pay
 * it happily and low-latency links often will not.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var RS = EC.RS;

  /* Symbol-wise round robin: block 0 symbol 0, block 1 symbol 0... */
  function interleave(blocks) {
    var B = blocks.length, n = blocks[0].length, out = [];
    for (var i = 0; i < n; i++) {
      for (var b = 0; b < B; b++) out.push(blocks[b][i]);
    }
    return out;
  }

  function deinterleave(stream, B, n) {
    var blocks = [];
    for (var b = 0; b < B; b++) blocks.push(new Array(n).fill(0));
    for (var i = 0; i < n; i++) {
      for (var b2 = 0; b2 < B; b2++) blocks[b2][i] = stream[i * B + b2];
    }
    return blocks;
  }

  /* Sequential: block 0 entire, then block 1 entire. The unprotected case. */
  function concatenate(blocks) {
    var out = [];
    blocks.forEach(function (b) { out = out.concat(b); });
    return out;
  }

  function split(stream, B, n) {
    var blocks = [];
    for (var b = 0; b < B; b++) blocks.push(stream.slice(b * n, (b + 1) * n));
    return blocks;
  }

  /* A contiguous run of symbols destroyed outright, the shape of physical
   * damage, whether that is a scratch, a lightning crash or a fade. */
  function burst(stream, start, length, F) {
    var out = stream.slice();
    for (var i = 0; i < length; i++) {
      var p = start + i;
      if (p >= out.length) break;
      out[p] = out[p] ^ (F.size - 1);
    }
    return out;
  }

  /* Run the same burst through both transmission orders and report what each
   * block made of it. */
  function trial(F, messages, n, k, start, length, interleaved) {
    var blocks = messages.map(function (m) { return RS.encodeSystematic(F, m, n, k); });
    var B = blocks.length;

    var stream = interleaved ? interleave(blocks) : concatenate(blocks);
    var hit = burst(stream, start, length, F);
    var back = interleaved ? deinterleave(hit, B, n) : split(hit, B, n);

    var results = back.map(function (received, idx) {
      var res = RS.decode(F, received, n, k, []);
      var damaged = 0;
      for (var i = 0; i < n; i++) if (received[i] !== blocks[idx][i]) damaged++;
      return {
        block: idx,
        damaged: damaged,
        status: res.status,
        exact: res.status !== 'failed' && res.corrected &&
               res.corrected.join(',') === blocks[idx].join(','),
        received: received,
        sent: blocks[idx]
      };
    });

    return {
      blocks: blocks,
      stream: stream,
      hit: hit,
      results: results,
      recovered: results.every(function (r) { return r.exact; }),
      worstBlockDamage: results.reduce(function (m, r) { return Math.max(m, r.damaged); }, 0)
    };
  }

  /* L <= B * t, derived above. Returned rather than hard-coded so the figure
   * in the article is computed from the parameters on screen. */
  function survivableBurst(B, n, k, interleaved) {
    var t = Math.floor((n - k) / 2);
    return interleaved ? B * t : t;
  }

  EC.Interleave = {
    interleave: interleave,
    deinterleave: deinterleave,
    concatenate: concatenate,
    split: split,
    burst: burst,
    trial: trial,
    survivableBurst: survivableBurst
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
