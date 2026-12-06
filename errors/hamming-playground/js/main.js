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
    flipped: {},        /* venn index -> true: damage done ON THE WAY only */
    /* "Apply the correction" puts the decoder's output into panels 2 and 3.
     * It is held apart from the flips above, because until 6 December the
     * button added the decoder's flip to them, and panel 4 then counted it as
     * a third bit "flipped on the way". */
    applied: false,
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

  function decodeWord(vennWord) {
    var d = toDisplay(vennWord);
    return isExt() ? H.decodeExtended(d, state.ordering) : H.decode(d, state.ordering);
  }
  function decodeNow() { return decodeWord(receivedVenn()); }

  /* What panels 2 and 3 show: the word as received, or once the correction
   * has been applied, the decoder's output for it. */
  function shownVenn() {
    return state.applied ? toVennWord(decodeNow().corrected) : receivedVenn();
  }
  /* The Venn index of the bit the decoder flips, or -1. */
  function decoderFlipVenn() {
    var res = decodeNow();
    return res.flipped && res.errorAt >= 0 ? vennIndexOf(res.errorAt) : -1;
  }

  /* "1", "1 and 4", "1, 2 and 4". */
  function andList(items) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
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
    var positional = state.ordering === 'positional';
    /* In Hamming's layout each bit carries its position, 1 to 7, above it, so
     * "d2 is at position 5" can be checked by eye. The eighth bit has none. */
    var parts = sent.map(function (v, i) {
      var isParity = lab[i][0] === 'p';
      var bit = '<span class="' + (isParity ? 'pbit' : 'dbit') + '">' + v + '</span>';
      return positional
        ? '<span class="bitcol"><small>' + (i < 7 ? i + 1 : '&nbsp;') + '</small>' + bit + '</span>'
        : bit;
    }).join('');
    $('codeword-readout').innerHTML =
      '<strong>Codeword</strong> <span class="bitstring">' + parts + '</span> ' +
      '<span>(' + lab.join(' ') + (positional
        ? '; the small numbers above the bits are their positions, 1 to 7'
        : '') + ') A <em>codeword</em> is simply one of the ' +
      'bit patterns the code is allowed to send. Only 16 of the ' +
      (isExt() ? '256 eight-bit' : '128 seven-bit') + ' patterns qualify; the ' +
      'rest are what damage looks like.</span>';
  }

  /* ---- panels 2 and 3 --------------------------------------------------- */

  function renderVenn() {
    var recvVenn = shownVenn();
    var recv = toDisplay(recvVenn);
    var res = decodeWord(recvVenn);
    var sentV = sentVenn();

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

    /* Red marks a bit that differs from what was sent. Before the correction
     * is applied those are exactly the flips made on the way; after it, the
     * decoder's own flip is drawn apart with a dashed ring. */
    var flippedDisplay = {};
    recvVenn.forEach(function (v, k) { if (v !== sentV[k]) flippedDisplay[k] = true; });

    var svg = Venn.render({
      word: recvVenn,
      labels: H.VENN.labels,
      failing: [!!vs[0], !!vs[1], !!vs[2]],
      flipped: flippedDisplay,
      decoderFlip: state.applied ? decoderFlipVenn() : -1,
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
      syndrome: s,
      located: isExt() ? (res.verdict === 'corrected' ? res.errorAt : -1) : res.errorAt,
      ordering: state.ordering,
      extended: isExt(),
      highlightRow: -1
    }, 640);
    svgs.matrix = mount('matrix-figure', mSvg);

    /* G in the same column order as H, for the curious. In the extended code
     * each row gains the eighth bit, the parity of the row, so G is 4 by 8
     * beside a 4 by 8 H; until 6 December it stayed 4 by 7. */
    var G = H.generatorMatrix().map(function (row) {
      var r = state.ordering === 'positional' ? H.toPositional(row) : row.slice();
      return isExt() ? r.concat([r.reduce(function (a, b) { return a ^ b; }, 0)]) : r;
    });
    svgs.gen = mount('gen-figure', Matrix.renderG({
      G: G, labels: labels(), ordering: state.ordering, extended: isExt()
    }, 420));

    $('mode-note').textContent = isExt()
      ? 'One more bit, the parity of the whole word, costs an eighth of the ' +
        'frame and buys the one thing Hamming(7,4) cannot do, which is knowing ' +
        'when to give up. It still corrects one error, and now it spots two and ' +
        'declines to fix them. This is called single error correct, double error ' +
        'detect, or SECDED for short. The error-correcting memory in servers, ' +
        'sold as ECC memory, uses the same scheme on 64 bits at a time.'
      : 'Three check bits for four data bits. Corrects any single error, and ' +
        'miscorrects every double one.';
  }

  /* A flip made by hand is new damage on the way, so any correction applied
   * to the old word no longer stands: the diagram goes back to showing what
   * was received, with that bit flipped as well. */
  function toggle(vennIdx) {
    state.flipped[vennIdx] = !state.flipped[vennIdx];
    if (!state.flipped[vennIdx]) delete state.flipped[vennIdx];
    state.applied = false;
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

    var positional = state.ordering === 'positional';
    var size = 34, left = 128, top = positional ? 36 : 24, rowH = 40;
    /* Right margin clears the longest annotation. A value column ("= 11")
     * sits between the cells and the annotation. */
    var valX = left + n * size + 10, noteX = valX + 52;
    var w = noteX + 300;
    var h = top + 3 * rowH + 40;
    var svg = Draw.svgRoot(w, h);

    lab.forEach(function (name, i) {
      Draw.label(svg, name, left + i * size + (size - 3) / 2, top - 8, 'middle', 9, C.inkSoft);
      if (positional && i < 7) {
        Draw.label(svg, String(i + 1), left + i * size + (size - 3) / 2, top - 21, 'middle', 9, C.ink);
      }
    });
    if (positional) Draw.label(svg, 'position', left - 12, top - 21, 'end', 9, C.inkSoft);

    /* The number a row's four data bits stand for, read in the order d1 d2 d3
     * d4 whatever the column order, so "11" and "14" can be printed. */
    function valueOf(bits) {
      var d = ['d1', 'd2', 'd3', 'd4'].map(function (nm) { return bits[lab.indexOf(nm)]; });
      return H.valueFromData(d);
    }

    function row(y, bits, caption, compareTo, tone, showValue) {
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
      if (showValue) {
        Draw.text(svg, '= ' + valueOf(bits), {
          x: valX, y: y + size * 0.64, 'font-size': 12, 'font-weight': 700, fill: C.ink
        });
      }
      if (tone) {
        Draw.text(svg, tone.text, {
          x: noteX, y: y + size * 0.64, 'font-size': 10, fill: tone.fill
        });
      }
    }

    row(top, sentD, 'transmitted', null, null, true);
    row(top + rowH, recvD, 'received', sentD, {
      text: flipCount() === 0 ? 'unchanged'
        : flipCount() + ' bit' + (flipCount() > 1 ? 's' : '') + ' flipped on the way',
      fill: flipCount() ? C.error : C.inkSoft
    }, false);

    var wrong = !sameWord(outVenn, sent);
    var y3 = top + rowH * 2;
    if (refused) {
      /* Nothing is decoded, so the row shows the reasoning in place of bits. */
      var vsR = H.syndrome(recvVenn.slice(0, 7), 'venn');
      var odd = Venn.NAMES.filter(function (_, i) { return vsR[i]; });
      var ones = recvVenn.reduce(function (a, b) { return a + b; }, 0);
      Draw.label(svg, 'decoder', left - 12, y3 + size * 0.64, 'end', 10, C.inkSoft);
      Draw.text(svg, (odd.length === 1 ? 'circle ' + odd[0]
          : odd.length ? 'circles ' + andList(odd) : 'no circle') + ' odd, ' +
        'but ' + ones + ' ones in all, an even count, so at least two errors, and it gives up', {
        x: left, y: y3 + size * 0.64, 'font-size': 11, 'font-weight': 600, fill: C.accent
      });
    } else {
      row(y3, outD, 'decoder output', sentD,
        { text: wrong ? 'a valid codeword, but the wrong one' : 'matches what was sent',
          fill: wrong ? C.error : C.good }, true);
      /* The decoder's own flip, marked apart from the damage done on the way:
       * a heavier dashed outline and a word beneath. */
      outD.forEach(function (v, i) {
        if (v === recvD[i]) return;
        var x = left + i * size;
        Draw.el('rect', {
          x: x - 3, y: y3 - 3, width: size + 3, height: size + 3, rx: 3,
          fill: 'none', stroke: C.error, 'stroke-width': 2, 'stroke-dasharray': '4 3'
        }, svg);
        Draw.label(svg, 'flipped by the decoder', x + (size - 3) / 2, y3 + size + 14,
          'middle', 10, C.error);
      });
    }

    svgs.compare = mount('compare-figure', svg);
    updateDecodeVerdict(res, outVenn, sent);
  }

  function sameWord(a, b) { return a.join('') === b.join(''); }

  function updateDecodeVerdict(res, outVenn, sent) {
    var n = flipCount();
    var box = $('decode-verdict');
    var wrong = !sameWord(outVenn, sent);

    var btn = $('correct');
    btn.disabled = !res.flipped;
    btn.textContent = state.applied ? 'Undo the correction' : 'Apply the correction';
    var named = res.errorAt >= 0 ? labels()[res.errorAt] : '';
    var words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
    /* The bit the decoder flips was never damaged on the way. */
    var innocent = res.errorAt >= 0 &&
      receivedVenn()[vennIndexOf(res.errorAt)] === sent[vennIndexOf(res.errorAt)];

    if (state.applied && res.flipped) {
      /* Panels 2 and 3 now hold the decoder's output. The damage on the way is
       * still n bits; the decoder's flip is counted apart from it. */
      var wrongBits = 0;
      outVenn.forEach(function (v, i) { if (v !== sent[i]) wrongBits++; });
      if (!wrong) {
        box.className = 'verdict caught';
        box.innerHTML = '<strong>Corrected, and every check passes.</strong> ' +
          '<span>The decoder flipped ' + named + ' back. Panels 2 and 3 now show ' +
          'its output, which is exactly what was sent.</span>';
      } else {
        box.className = 'verdict missed';
        box.innerHTML = '<strong>Every check passes, and ' + wrongBits + ' bits are wrong.</strong> ' +
          '<span>' + words[n] + ' bit' + (n === 1 ? ' was' : 's were') + ' flipped on ' +
          'the way, and the decoder flipped ' + named +
          (innocent ? ', which was never damaged' : '') + '. Panels 2 and 3 now ' +
          'show its output, a valid codeword, just not the one that was sent, so ' +
          'every circle passes. Nothing downstream can tell.</span>';
      }
    } else if (res.verdict === 'doubleError') {
      /* The good outcome. Detected, refused, and honest about it. */
      box.className = 'verdict partial';
      box.innerHTML = '<strong>Two errors, detected, and not correctable.</strong> ' +
        '<span>The syndrome names a bit, but the overall parity check passes. ' +
        'A single error would have broken both, so the two disagree and the ' +
        'decoder knows its assumption is false. It declines to guess and the ' +
        'frame is discarded. Hamming(7,4) has no way to reach this state. ' +
        'Switch back to it in panel 1 and watch it flip an innocent bit instead.</span>';
    } else if (res.verdict === 'parityBit' && n === 1) {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>The overall parity bit itself was corrupted.</strong> ' +
        '<span>The three circle checks all pass, so the data is intact. Only the ' +
        'eighth bit is wrong, and it is the one bit whose loss costs nothing.</span>';
    } else if (res.verdict === 'parityBit') {
      /* Three or more flips can leave the seven inner bits a valid codeword
       * that was not sent: the circles all pass, only the overall check
       * fails, and the decoder blames the eighth bit. Not "intact". */
      box.className = 'verdict missed';
      box.innerHTML = '<strong>Only the overall check fails, and ' + n + ' bits are wrong.</strong> ' +
        '<span>The seven bits inside the circles happen to form a valid codeword, ' +
        'though not the one that was sent, so every circle passes. The decoder ' +
        'blames the eighth bit and hands on the wrong data.</span>';
    } else if (n === 0) {
      box.className = 'verdict ok';
      box.innerHTML = '<strong>Syndrome 000, no error detected.</strong> ' +
        '<span>And there is no error. Nothing is flipped.</span>';
    } else if (n === 1 && !wrong) {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>Single error corrected.</strong> <span>The syndrome ' +
        'named ' + named + ', the decoder flipped it back, and the ' +
        'result is exactly what was transmitted. No retransmission needed, which ' +
        'is the whole point.</span>';
    } else if (wrong && !res.flipped) {
      /* Three flips can land on another codeword: every check passes and
       * the decoder has nothing to do. */
      box.className = 'verdict missed';
      box.innerHTML = '<strong>Every check passes, and ' + n + ' bits are wrong.</strong> ' +
        '<span>The word that arrived is a valid codeword, just not the one that ' +
        'was sent, so the decoder has nothing to do. Nothing downstream can tell.</span>';
    } else if (wrong) {
      box.className = 'verdict missed';
      box.innerHTML = '<strong>“Corrected” to the wrong codeword.</strong> ' +
        '<span>' + (n === 2 ? 'Two errors look' : n + ' errors look') + ' to the ' +
        'decoder exactly like one error somewhere else. It will flip ' +
        named + (innocent ? ', a bit that was never damaged, ' : ' ') +
        'and produce a valid codeword that is not the one sent. It reports success. ' +
        'Nothing downstream can tell.</span>';
    } else {
      box.className = 'verdict partial';
      box.innerHTML = '<strong>Corrected.</strong> <span>Back to a valid codeword.</span>';
    }

    $('decode-catches').innerHTML = isExt()
      ? '<strong>Corrects</strong> any single error and <strong>detects</strong> ' +
        'every double one, refusing to act on it, all 448 of them, verified ' +
        'exhaustively. Any two legal words now differ in at least 4 places ' +
        'where before it was 3, which is what the extra bit bought. That figure ' +
        'is the code’s <em>minimum distance</em>, and it is the number everything ' +
        'else follows from. ' +
        '<strong>Still fooled by</strong> three errors. Every one of the 896 ' +
        'three-error patterns gives a wrong result, either “corrected” to the ' +
        'wrong codeword or reported as damage to the overall parity bit alone. ' +
        'It is single-correct, double-detect, and claims no more than that.'
      : '<strong>Corrects</strong> any single error, using three check bits for four ' +
        'data bits. <strong>Miscorrects</strong> every double error, silently, ' +
        'confidently, into a codeword that passes its own check. ' +
        'The decoder cannot decline. A non-zero syndrome always causes a flip, ' +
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
      ? '16 codewords, each with 8 neighbours one flip away, so each codeword ' +
        'and its neighbours make 9 words, and 16 × 9 = 144 of the 256 possible ' +
        'words. That leaves 112 words more than one flip from every codeword. ' +
        'A code that leaves no word over is called a <strong>perfect code</strong>, ' +
        'and the extended code is deliberately not one. The 112 words left over ' +
        'are the slack, and they are exactly where “I cannot fix this” lives. ' +
        'Any two codewords differ in at least 4 places. '
      : '16 codewords, each with 7 neighbours one flip away, so each codeword ' +
        'and its neighbours make 8 words, and 16 × 8 = 128, the whole 7-bit ' +
        'space. Every word that can arrive lies within one flip of exactly one ' +
        'codeword, so none is ambiguous and none is left over. A code that uses ' +
        'up every possible word like this is called a <strong>perfect code</strong>, ' +
        'and Hamming(7,4) is one. That is precisely why it has nowhere to put a ' +
        'refusal. ') +
      (flipCount() === 0
        ? 'The received word <em>is</em> a codeword, at distance 0.'
        : 'The received word differs from codeword ' + best.value + ' in ' +
          best.distance + ' place' + (best.distance === 1 ? '' : 's') +
          (ties > 1 ? ', and from ' + (ties - 1) + ' other' +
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

  /* ---- the two-errors figure (Part 2, Figure 2) ------------------------
   *
   * Four rows, lettered A to D as the caption letters them: the codeword as
   * sent, two bits flipped on the way (d2 and p2), what the seven-bit decoder
   * does with them, and what the eighth bit lets the extended decoder say.
   * Always in the data-first layout, with the eighth bit drawn apart. */
  function renderMerged() {
    var size = 34, left = 210, top = 44, rowH = 46;
    var lab = H.VENN.labels.concat(['p0']);
    var sent7 = H.encode(H.dataFromValue(state.value));
    var p0 = sent7.reduce(function (a, b) { return a ^ b; }, 0);
    var sent8 = sent7.concat([p0]);
    var flips = [1, 5];                              /* d2 and p2 */
    var recv8 = sent8.slice();
    flips.forEach(function (i) { recv8[i] ^= 1; });
    var dec = H.decode(recv8.slice(0, 7), 'venn');
    var out7 = dec.corrected;
    var x8 = left + 7 * size + 18;                   /* the eighth bit, drawn apart */
    var valX = x8 + size + 16, noteX = valX + 56;
    var w = noteX + 270, h = top + 4 * rowH + 20;
    var svg = Draw.svgRoot(w, h);

    lab.forEach(function (name, i) {
      Draw.label(svg, name, (i < 7 ? left + i * size : x8) + (size - 3) / 2, top - 8,
        'middle', 9, C.inkSoft);
    });
    Draw.label(svg, 'the eighth bit', x8 + (size - 3) / 2, top - 26, 'middle', 9, C.inkSoft);

    function letter(L, y) {
      Draw.text(svg, L, { x: 8, y: y + size * 0.7, 'font-size': 18, 'font-weight': 700, fill: C.ink });
    }
    function cells(y, bits, compareTo, withEighth) {
      bits.forEach(function (v, i) {
        if (i === 7 && !withEighth) return;
        var x = i < 7 ? left + i * size : x8;
        var differs = compareTo && v !== compareTo[i];
        var kind = differs ? 'flipped' : (!compareTo && lab[i][0] === 'p') ? 'parity' : 'plain';
        Draw.bitCell(svg, x, y, size - 3, v, kind, null);
      });
    }
    function value(y, bits) {
      Draw.text(svg, '= ' + H.valueFromData(bits.slice(0, 4)), {
        x: valX, y: y + size * 0.64, 'font-size': 12, 'font-weight': 700, fill: C.ink });
    }
    function note(y, text, fill) {
      Draw.text(svg, text, { x: noteX, y: y + size * 0.64, 'font-size': 10, fill: fill });
    }

    var yA = top, yB = top + rowH, yC = top + 2 * rowH, yD = top + 3 * rowH;
    letter('A', yA);
    Draw.label(svg, 'sent', left - 12, yA + size * 0.64, 'end', 10, C.inkSoft);
    cells(yA, sent8, null, true); value(yA, sent8);
    note(yA, 'the codeword for ' + state.value, C.inkSoft);

    letter('B', yB);
    Draw.label(svg, 'received', left - 12, yB + size * 0.64, 'end', 10, C.inkSoft);
    cells(yB, recv8, sent8, true);
    note(yB, 'two bits flipped on the way', C.error);

    letter('C', yC);
    Draw.label(svg, 'seven-bit decoder', left - 12, yC + size * 0.64, 'end', 10, C.inkSoft);
    cells(yC, out7.concat([recv8[7]]), sent8, false); value(yC, out7);
    out7.forEach(function (v, i) {
      if (v === recv8[i]) return;
      var x = left + i * size;
      Draw.el('rect', { x: x - 3, y: yC - 3, width: size + 3, height: size + 3, rx: 3,
        fill: 'none', stroke: C.error, 'stroke-width': 2, 'stroke-dasharray': '4 3' }, svg);
    });
    note(yC, 'flips ' + lab[dec.errorAt] + ', never damaged, giving the wrong codeword', C.error);

    letter('D', yD);
    Draw.label(svg, 'with the eighth bit', left - 12, yD + size * 0.64, 'end', 10, C.inkSoft);
    var vs = H.syndrome(recv8.slice(0, 7), 'venn');
    var odd = Venn.NAMES.filter(function (_, i) { return vs[i]; });
    var ones = recv8.reduce(function (a, b) { return a + b; }, 0);
    Draw.text(svg, (odd.length === 3 ? 'circles 1, 2 and 4 odd' : 'circles ' + odd.join(', ') + ' odd') +
      ', but ' + ones + ' ones in all eight, an even count, so it gives up', {
      x: left, y: yD + size * 0.64, 'font-size': 11, 'font-weight': 600, fill: C.accent });

    svgs.merged = mount('merged-figure', svg);
  }

  function renderAll() {
    renderData();
    renderVenn();
    renderCompare();
    renderMerged();
    renderDistance();
  }

  function exportTag() {
    var flips = Object.keys(state.flipped).filter(function (k) { return state.flipped[k]; });
    return 'd' + state.value + '-' + state.ordering +
      (flips.length ? '-flip' + flips.sort().join('_') : '-clean') +
      (state.applied ? '-corrected' : '');
  }

  function bind() {
    $('value').addEventListener('input', function () {
      var v = parseInt(this.value, 10);
      if (v >= 0 && v <= 15) { state.value = v; state.applied = false; renderAll(); }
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
          state.applied = false;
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
      state.flipped = {}; state.applied = false;
      renderAll();
    });
    $('one-error').addEventListener('click', function () {
      state.flipped = { 1: true }; state.applied = false;
      renderAll();
    });
    $('two-errors').addEventListener('click', function () {
      state.flipped = { 1: true, 5: true }; state.applied = false;
      renderAll();
    });
    /* Puts the decoder's output into panels 2 and 3, or takes it out again.
     * The flips made on the way are left alone. */
    $('correct').addEventListener('click', function () {
      if (!state.applied && !decodeNow().flipped) return;
      state.applied = !state.applied;
      renderAll();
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
