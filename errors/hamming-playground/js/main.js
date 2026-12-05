/* Hamming Playground, state, wiring, event handlers.
 *
 * Single source of truth: one state object. Flipped bits are held in VENN index
 * space regardless of the layout on screen, so toggling the ordering permutes
 * the display without disturbing the logical situation. Asserted in
 * test/checks.js ("toggling ordering preserves the logical outcome").
 */
(function (root) {
  'use strict';

  var EC = root.EC;
  var H = EC.Hamming, Draw = EC.Draw, Venn = EC.Venn, Matrix = EC.Matrix,
      Distance = EC.Distance, X = EC.Export;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  var $ = function (id) { return document.getElementById(id); };
  var svgs = {};

  var state = {
    value: 11,
    ordering: 'venn',
    mode: 'plain',      /* 'plain' = Hamming(7,4), 'extended' = SECDED */
    flipped: {},        /* venn index -> true */
    dview: 'bars'
  };

  function isExt() { return state.mode === 'extended'; }

  function sentVenn() {
    var d = H.dataFromValue(state.value);
    return isExt() ? H.encodeExtended(d) : H.encode(d);
  }

  function receivedVenn() {
    var w = sentVenn();
    for (var k in state.flipped) if (state.flipped[k] && k < w.length) w[k] ^= 1;
    return w;
  }

  /* Everything below works in the displayed ordering, converting at the edge.
   * The overall parity bit is not part of the permutation, it sits outside
   * the seven either way, so it rides along at index 7 untouched. */
  function toDisplay(vennWord) {
    if (state.ordering !== 'positional') return vennWord.slice();
    var inner = H.toPositional(vennWord.slice(0, 7));
    return vennWord.length > 7 ? inner.concat([vennWord[7]]) : inner;
  }
  function toVennWord(displayWord) {
    if (state.ordering !== 'positional') return displayWord.slice();
    var inner = H.toVenn(displayWord.slice(0, 7));
    return displayWord.length > 7 ? inner.concat([displayWord[7]]) : inner;
  }
  function vennIndexOf(displayIdx) {
    if (state.ordering !== 'positional' || displayIdx === 7) return displayIdx;
    for (var i = 0; i < 7; i++) if (H.VENN_TO_POSITIONAL[i] === displayIdx) return i;
    return displayIdx;
  }
  function labels() {
    var base = state.ordering === 'positional' ? H.POSITIONAL.labels : H.VENN.labels;
    return isExt() ? base.concat(['p0']) : base.slice();
  }

  function decodeNow() {
    var d = toDisplay(receivedVenn());
    return isExt() ? H.decodeExtended(d, state.ordering) : H.decode(d, state.ordering);
  }

  function flipCount() {
    var n = 0;
    for (var k in state.flipped) if (state.flipped[k]) n++;
    return n;
  }

  /* ---- panel 1 ---------------------------------------------------------- */

  function renderData() {
    var row = $('data-toggles');
    row.innerHTML = '';
    var d = H.dataFromValue(state.value);
    ['d1', 'd2', 'd3', 'd4'].forEach(function (name, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'bit-toggle' + (d[i] ? ' on' : '');
      b.textContent = name + ' = ' + d[i];
      b.addEventListener('click', function () {
        var nd = H.dataFromValue(state.value);
        nd[i] ^= 1;
        state.value = H.valueFromData(nd);
        $('value').value = state.value;
        renderAll();
      });
      row.appendChild(b);
    });

    var sent = toDisplay(sentVenn());
    var lab = labels();
    var parts = sent.map(function (v, i) {
      var isParity = lab[i][0] === 'p';
      return '<span class="' + (isParity ? 'pbit' : 'dbit') + '">' + v + '</span>';
    }).join('');
    $('codeword-readout').innerHTML =
      '<strong>Codeword</strong> <span class="bitstring">' + parts + '</span> ' +
      '<span>' + lab.join(' ') + ', a <em>codeword</em> is simply one of the ' +
      'bit patterns the code is allowed to send. Only 16 of the ' +
      (isExt() ? '256 eight-bit' : '128 seven-bit') + ' patterns qualify; the ' +
      'rest are what damage looks like.</span>';
  }

  /* ---- panels 2 and 3 --------------------------------------------------- */

  function renderVenn() {
    var recvVenn = receivedVenn();
    var recv = toDisplay(recvVenn);
    var res = decodeNow();

    /* The diagram is always drawn from the Venn view of the same state: in
     * positional mode the circles are the same three checks over permuted
     * columns, so the picture does not change, only the labels would. */
    var vs = H.syndrome(recvVenn.slice(0, 7), 'venn');
    var vAt = H.locate(vs, 'venn');
    var overall = 0;
    if (isExt()) for (var q = 0; q < 8; q++) overall ^= recvVenn[q];

    /* In SECDED, a bit is only "located" when the decoder will actually act. */
    var located = isExt()
      ? (res.verdict === 'corrected' ? vAt : (res.verdict === 'parityBit' ? 7 : -1))
      : vAt;

    var flippedDisplay = {};
    for (var k in state.flipped) if (state.flipped[k]) flippedDisplay[k] = true;

    var svg = Venn.render({
      word: recvVenn,
      labels: H.VENN.labels,
      failing: [!!vs[0], !!vs[1], !!vs[2]],
      flipped: flippedDisplay,
      located: located,
      extended: isExt(),
      extra: isExt() ? recvVenn[7] : 0,
      overallFails: !!overall,
      onFlip: function (vennIdx) { toggle(vennIdx); }
    }, 460);

    svgs.venn = mount('venn-figure', svg);

    var s = res.syndrome.slice();
    if (isExt()) s.push(res.overall);

    var mSvg = Matrix.render({
      word: recv,
      labels: labels(),
      H: isExt() ? H.parityCheckMatrixExtended(state.ordering)
                 : H.parityCheckMatrix(state.ordering),
      G: H.generatorMatrix(),
      syndrome: s,
      located: isExt() ? (res.verdict === 'corrected' ? res.errorAt : -1) : res.errorAt,
      ordering: state.ordering,
      extended: isExt(),
      highlightRow: -1
    }, 640);
    svgs.matrix = mount('matrix-figure', mSvg);

    $('mode-note').textContent = isExt()
      ? 'One more bit, the parity of the whole word, costs an eighth of the ' +
        'frame and buys the thing Hamming(7,4) cannot do: knowing when to give up. ' +
        'It still corrects one error and now spots two without pretending it can ' +
        'fix them, which is what SECDED stands for, single error correct, double ' +
        'error detect. This is what ECC memory uses.'
      : 'Three check bits for four data bits. Corrects any single error, and ' +
        'miscorrects every double one.';
  }

  function toggle(vennIdx) {
    state.flipped[vennIdx] = !state.flipped[vennIdx];
    if (!state.flipped[vennIdx]) delete state.flipped[vennIdx];
    renderAll();
  }

  /* ---- panel 4 ---------------------------------------------------------- */

  function renderCompare() {
    var sent = sentVenn();
    var recvVenn = receivedVenn();
    var res = decodeNow();
    var outVenn = toVennWord(res.corrected);
    var refused = res.verdict === 'doubleError';

    var sentD = toDisplay(sent), recvD = toDisplay(recvVenn), outD = toDisplay(outVenn);
    var lab = labels();
    var n = lab.length;

    var size = 34, left = 128, top = 24, rowH = 40;
    /* Right margin clears the longest annotation, "a valid codeword, and the
     * WRONG one", which is the one that matters most. */
    var w = left + n * size + 232;
    var h = top + 3 * rowH + 34;
    var svg = Draw.svgRoot(w, h);

    lab.forEach(function (name, i) {
      Draw.label(svg, name, left + i * size + (size - 3) / 2, top - 8, 'middle', 9, C.inkSoft);
    });

    function row(y, bits, caption, compareTo, tone) {
      Draw.label(svg, caption, left - 12, y + size * 0.64, 'end', 10, C.inkSoft);
      bits.forEach(function (v, i) {
        var differs = compareTo && v !== compareTo[i];
        /* Only the TRANSMITTED row tints the check bits. On the comparison
         * rows the question is which bits changed, and washing the check bits
         * as well put seven tinted cells on the page when three had changed.
         * That reads as noise in colour and is fatal in mono, where the parity
         * tint and the error tint are four grey levels apart -- found by
         * actually proofing the figure, not by inspecting the palette. */
        var kind = differs ? 'flipped'
          : (!compareTo && lab[i][0] === 'p') ? 'parity' : 'plain';
        Draw.bitCell(svg, left + i * size, y, size - 3, v, kind, null);
      });
      if (tone) {
        Draw.text(svg, tone.text, {
          x: left + n * size + 12, y: y + size * 0.64,
          'font-size': 10, fill: tone.fill
        });
      }
    }

    row(top, sentD, 'transmitted', null, null);
    row(top + rowH, recvD, 'received', sentD, {
      text: flipCount() === 0 ? 'unchanged'
        : flipCount() + ' bit' + (flipCount() > 1 ? 's' : '') + ' flipped',
      fill: flipCount() ? C.error : C.inkSoft
    });

    var wrong = !sameWord(outVenn, sent);
    row(top + rowH * 2, outD, refused ? 'not decoded' : 'decoder output', sentD,
      refused ? { text: 'refused, the frame is discarded, not repaired', fill: C.accent }
        : { text: wrong ? 'a valid codeword, and the WRONG one' : 'matches what was sent',
            fill: wrong ? C.error : C.good });

    svgs.compare = mount('compare-figure', svg);
    updateDecodeVerdict(res, outVenn, sent);
  }

  function sameWord(a, b) { return a.join('') === b.join(''); }

  function updateDecodeVerdict(res, outVenn, sent) {
    var n = flipCount();
    var box = $('decode-verdict');
    var wrong = !sameWord(outVenn, sent);

    $('correct').disabled = !res.flipped;

    if (res.verdict === 'doubleError') {
      /* The good outcome. Detected, refused, and honest about it. */
      box.className = 'verdict partial';
      box.innerHTML = '<strong>Two errors, detected, and not correctable</strong> ' +
        '<span>The syndrome names a bit, but the overall parity check passes. ' +
        'A single error would have broken both, so the two disagree and the ' +
        'decoder knows its assumption is false. It declines to guess and the ' +
        'frame is discarded. Hamming(7,4) has no way to reach this state, ' +
        'switch back and watch it flip an innocent bit instead.</span>';
    } else if (res.verdict === 'parityBit') {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>The overall parity bit itself was corrupted</strong> ' +
        '<span>The three circle checks all pass, so the data is intact. Only the ' +
        'eighth bit is wrong, and it is the one bit whose loss costs nothing.</span>';
    } else if (n === 0) {
      box.className = 'verdict ok';
      box.innerHTML = '<strong>Syndrome 000, no error detected</strong> ' +
        '<span>and there is no error. Nothing is flipped.</span>';
    } else if (n === 1 && !wrong) {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>Single error corrected</strong> <span>The syndrome ' +
        'named ' + labels()[res.errorAt] + ', the decoder flipped it back, and the ' +
        'result is exactly what was transmitted. No retransmission needed, which ' +
        'is the whole point.</span>';
        } else if (wrong && !res.flipped) {
      /* Reached after Apply the correction: the received word is now a valid
       * codeword with three bits wrong, so every check passes. */
      box.className = 'verdict missed';
      box.innerHTML = '<strong>Every check passes, and ' + n + ' bits are wrong</strong> ' +
        '<span>The word is now a valid codeword, just not the one that was sent, so ' +
        'the decoder has nothing to do. Nothing downstream can tell.</span>';
    } else if (wrong) {
      box.className = 'verdict missed';
      box.innerHTML = '<strong>“Corrected” to the wrong codeword</strong> ' +
        '<span>' + (n === 2 ? 'Two errors look' : n + ' errors look') + ' to the ' +
        'decoder exactly like one error somewhere else. It will flip ' +
        labels()[res.errorAt] + (n === 2 ? ', a bit that was never damaged, ' : ' ') +
        'and produce a valid codeword that is not the one sent. It reports success. ' +
        'Nothing downstream can tell.</span>';
    } else {
      box.className = 'verdict partial';
      box.innerHTML = '<strong>Corrected</strong> <span>Back to a valid codeword.</span>';
    }

    $('decode-catches').innerHTML = isExt()
      ? '<strong>Corrects</strong> any single error and <strong>detects</strong> ' +
        'every double one, refusing to act on it, all 448 of them, verified ' +
        'exhaustively. Any two legal words now differ in at least 4 places ' +
        'rather than 3, which is what the extra bit bought; that figure is the ' +
        'code’s <em>minimum distance</em>, and it is the number everything else ' +
        'follows from. ' +
        '<strong>Still fooled by</strong> three errors: every one of the 896 ' +
        'three-error patterns gives a wrong result, either “corrected” to the ' +
        'wrong codeword or reported as damage to the overall parity bit alone. ' +
        'It is single-correct, double-detect, and claims no more than that.'
      : '<strong>Corrects</strong> any single error, using three check bits for four ' +
        'data bits. <strong>Miscorrects</strong> every double error, silently, ' +
        'confidently, into a codeword that passes its own check. ' +
        'The decoder cannot decline: a non-zero syndrome always causes a flip, ' +
        'because correcting is what it is for.';
  }

  /* ---- panel 5 ---------------------------------------------------------- */

  function renderDistance() {
    var recv = receivedVenn();
    var svg = state.dview === 'cube'
      ? Distance.renderCube({ received: recv, extended: isExt() }, 460)
      : Distance.renderBars({ received: recv, extended: isExt() }, 560);
    svgs.distance = mount('distance-figure', svg);

    var profile = H.distanceProfile(recv, isExt());
    var best = profile.reduce(function (m, p) { return p.distance < m.distance ? p : m; });
    var ties = profile.filter(function (p) { return p.distance === best.distance; }).length;

    $('distance-catches').innerHTML = (isExt()
      ? '16 codewords, each with 8 neighbours one flip away: 16 × 9 = 144 of the ' +
        '256 possible words. <strong>The extended code is deliberately not ' +
        'perfect</strong>, the 112 words left over are the slack, and they are ' +
        'exactly where “I cannot fix this” lives. Minimum distance 4. '
      : '16 codewords, each with 7 neighbours one flip away: 16 × 8 = 128 = the ' +
        'whole 7-bit space. <strong>Hamming(7,4) is a perfect code</strong>, every ' +
        'received word lies in exactly one sphere, none is ambiguous and none is ' +
        'wasted, and that is precisely why it has nowhere to put a refusal. ') +
      (flipCount() === 0
        ? 'The received word <em>is</em> a codeword, at distance 0.'
        : 'The received word is ' + best.distance + ' away from codeword ' +
          best.value + (ties > 1 ? ', and from ' + (ties - 1) + ' other' +
          (ties > 2 ? 's' : '') + ' at the same distance, which is why two ' +
          'errors cannot be resolved.' : ', so that is what the decoder returns.'));
  }

  /* ---- shared ----------------------------------------------------------- */

  function mount(id, svg) {
    var host = $(id);
    host.innerHTML = '';
    host.appendChild(svg);
    return svg;
  }

  function renderAll() {
    renderData();
    renderVenn();
    renderCompare();
    renderDistance();
  }

  function exportTag() {
    var flips = Object.keys(state.flipped).filter(function (k) { return state.flipped[k]; });
    return 'd' + state.value + '-' + state.ordering +
      (flips.length ? '-flip' + flips.sort().join('_') : '-clean');
  }

  function bind() {
    $('value').addEventListener('input', function () {
      var v = parseInt(this.value, 10);
      if (v >= 0 && v <= 15) { state.value = v; renderAll(); }
    });

    Array.prototype.forEach.call(document.querySelectorAll('input[name="ordering"]'),
      function (r) {
        r.addEventListener('change', function () {
          if (this.checked) { state.ordering = this.value; renderAll(); }
        });
      });

    Array.prototype.forEach.call(document.querySelectorAll('input[name="mode"]'),
      function (r) {
        r.addEventListener('change', function () {
          if (!this.checked) return;
          state.mode = this.value;
          /* Dropping back to the short code would strand a flip on bit 7. */
          if (state.mode === 'plain') delete state.flipped[7];
          renderAll();
        });
      });

    Array.prototype.forEach.call(document.querySelectorAll('input[name="dview"]'),
      function (r) {
        r.addEventListener('change', function () {
          if (this.checked) { state.dview = this.value; renderDistance(); }
        });
      });

    $('reset').addEventListener('click', function () {
      state.flipped = {};
      renderAll();
    });
    $('one-error').addEventListener('click', function () {
      state.flipped = { 1: true };
      renderAll();
    });
    $('two-errors').addEventListener('click', function () {
      state.flipped = { 1: true, 5: true };
      renderAll();
    });
    $('correct').addEventListener('click', function () {
      var res = decodeNow();
      if (res.errorAt < 0) return;
      toggle(vennIndexOf(res.errorAt));
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (btn) {
      btn.addEventListener('click', function () {
        var which = this.getAttribute('data-export');
        var svg = svgs[which];
        if (!svg) return;
        if (this.getAttribute('data-fmt') === 'svg') X.downloadSVG(svg, exportTag(), 'hamming-' + which);
        else X.downloadPNG(svg, exportTag(), 'hamming-' + which, 2);
      });
    });

    Array.prototype.forEach.call(
      document.querySelectorAll('input[type="range"], input[type="number"]'),
      function (input) {
        input.addEventListener('wheel', function (ev) { ev.preventDefault(); },
          { passive: false });
      }
    );
  }

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    renderAll();
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
