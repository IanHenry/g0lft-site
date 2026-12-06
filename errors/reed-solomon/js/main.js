/* Reed-Solomon, state, wiring, event handlers. */
(function (root) {
  'use strict';

  var EC = root.EC;
  var Field = EC.Field, Poly = EC.Poly, RS = EC.RS,
      Draw = EC.Draw, Curve = EC.Curve, Blocks = EC.Blocks, X = EC.Export;
  var C = Draw.PALETTE;

  var $ = function (id) { return document.getElementById(id); };
  var svgs = {};

  var GF16 = Field.get(4);

  var state = {
    /* panels 1 and 2 share one polynomial: the same message, two pictures */
    coeffs: [2, 3, 1],
    curveN: 6,
    curveK: 3,
    deleted: {},

    presetId: 'rs15_11',
    erasures: {},
    corrupted: {},
    corruptValues: {},
    tapMode: 'erase',     /* what a click on a symbol in panel 3 does */
    showPowers: false,    /* the alpha-power line, shown once explained */

    chienUpto: -1,
    playing: false,
    timer: null,

    ilMode: 'seq',
    ilLength: 8,
    ilStart: 0,

    circBurst: 12
  };

  function preset() { return RS.PRESETS.filter(function (p) { return p.id === state.presetId; })[0]; }
  function field() { return Field.get(preset().m); }

  /* A fixed message per code, so a figure is reproducible from the preset
   * name alone without needing a seed in the filename. */
  function message() {
    var p = preset(), F = field(), msg = [];
    for (var i = 0; i < p.k; i++) msg.push(F.alpha((i * 7 + 3) % F.order));
    return msg;
  }

  function sent() {
    var p = preset();
    return RS.encodeSystematic(field(), message(), p.n, p.k);
  }

  function received() {
    var code = sent(), F = field(), out = code.slice();
    for (var k in state.corrupted) {
      if (state.corrupted[k]) out[k] = state.corruptValues[k];
    }
    for (var e in state.erasures) {
      if (state.erasures[e]) out[e] = 0;
    }
    return out;
  }

  function erasureList() {
    return Object.keys(state.erasures)
      .filter(function (k) { return state.erasures[k]; })
      .map(Number).sort(function (a, b) { return a - b; });
  }
  function errorCount() {
    return Object.keys(state.corrupted).filter(function (k) {
      return state.corrupted[k] && !state.erasures[k];
    }).length;
  }

  function result() {
    var p = preset();
    return RS.decode(field(), received(), p.n, p.k, erasureList());
  }

  /* =================================================================== */
  /* Panels 1 and 2                                                       */

  function survivorCount() {
    var n = 0;
    for (var i = 0; i < state.curveN; i++) if (!state.deleted[i]) n++;
    return n;
  }

  /* The ordinary-numbers panel uses its own curve, 2 + 8x - x squared,
   * which rises and falls (9, 14, 17, 18, 17, 14) so it is visibly a curve
   * and not mistaken for a straight line. The field panel keeps state.coeffs,
   * whose values must stay inside GF(16). */
  var REAL_COEFFS = [2, 8, -1];

  function renderCurves() {
    var model = {
      coeffs: REAL_COEFFS, n: state.curveN, k: state.curveK,
      deleted: state.deleted,
      onToggle: function (i) {
        state.deleted[i] = !state.deleted[i];
        if (!state.deleted[i]) delete state.deleted[i];
        renderCurves();
      }
    };

    svgs.real = mount('real-figure', Curve.renderReal(model, 440));

    var fieldModel = {
      F: GF16, coeffs: state.coeffs, n: state.curveN, k: state.curveK,
      deleted: state.deleted, onToggle: model.onToggle
    };
    svgs.field = mount('field-figure', Curve.renderField(fieldModel, 440));

    var left = survivorCount();
    var box = $('curve-verdict');
    if (left >= state.curveK) {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>' + left + ' of ' + state.curveN + ' points remaining, ' +
        state.curveK + ' needed, recovered.</strong> <span>The curve through the ' +
        'survivors is the curve that was sent. Losing points cost nothing.</span>';
    } else {
      box.className = 'verdict missed';
      box.innerHTML = '<strong>' + left + ' of ' + state.curveN + ' remaining, ' +
        state.curveK + ' needed, ambiguous.</strong> <span>Every dashed curve ' +
        'above passes through every surviving point. Nothing distinguishes them, ' +
        'so nothing can be recovered. ' + (left === state.curveK - 1 ? 'One point too few gives no answer at all.' : 'Too few points give no answer at all.') + '</span>';
    }
    renderFieldRecovered();
  }

  /* Panel 2's promise, kept: the three numbers of the message read back
   * from the points that survive, or a plain statement that they cannot be. */
  function renderFieldRecovered() {
    var pts = RS.encodeEvaluation(GF16, state.coeffs, state.curveN);
    var got = pts.map(function (y, i) { return state.deleted[i] ? RS.GAP : y; });
    var left = survivorCount();
    var back = RS.decodeEvaluation(GF16, got, state.curveK);
    var box = $('field-recovered');
    if (back) {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>Message recovered: ' + back.join(', ') + '.</strong> ' +
        '<span>The message sent was ' + state.coeffs.join(', ') + '. The ' +
        word(left) + ' points that arrived give it back' +
        (back.join(',') === state.coeffs.join(',') ? ' exactly' : '') + '.</span>';
    } else {
      box.className = 'verdict missed';
      box.innerHTML = '<strong>The message cannot be recovered.</strong> ' +
        '<span>' + (left === 0 ? 'No points arrived' : 'Only ' + word(left) + ' point' + (left === 1 ? '' : 's') + ' arrived') +
        ', and three numbers need three points.</span>';
    }
  }

  var WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
  function word(n) { return n < WORDS.length ? WORDS[n] : String(n); }

  function renderFieldArith() {
    var a = clamp(parseInt($('fa').value, 10), 0, 15);
    var b = clamp(parseInt($('fb').value, 10), 0, 15);
    var sum = GF16.add(a, b);
    var prod = GF16.mul(a, b);
    var pa = GF16.asPower(a), pb = GF16.asPower(b), pp = GF16.asPower(prod);

    var bin = function (v) { return ('000' + v.toString(2)).slice(-4); };
    $('field-arith').innerHTML =
      '<span>In binary ' + a + ' is ' + bin(a) + ' and ' + b + ' is ' + bin(b) +
      '; keeping a 1 wherever exactly one has a 1 gives ' + bin(sum) + ', which is ' +
      sum + '.</span><br>' +
      '<strong>' + a + ' + ' + b + ' = ' + sum + '</strong> ' +
      '<span>in this number system, where adding and subtracting are the same ' +
      'operation, which is why the hardware is cheap</span><br>' +
      '<strong>' + a + ' × ' + b + ' = ' + prod + '</strong> ' +
      '<span>' + (pa === null || pb === null
        ? 'anything times zero is zero'
        : 'α' + Blocks.superscript(pa) + ' × α' + Blocks.superscript(pb) +
          ' = α' + Blocks.superscript((pa + pb) % 15) +
          ', add the exponents, wrap at 15') + '</span>';
  }

  function clamp(v, lo, hi) {
    if (isNaN(v)) return lo;
    return Math.max(lo, Math.min(hi, v));
  }

  /* =================================================================== */
  /* Panel 3                                                              */

  function renderBlocks() {
    var p = preset(), F = field(), res = result();

    svgs.blocks = mount('blocks-figure', Blocks.renderBlocks({
      F: F, n: p.n, k: p.k,
      sent: sent(), received: received(),
      erasures: state.erasures, corrupted: state.corrupted,
      result: res, tapMode: state.tapMode, showPowers: state.showPowers,
      onErase: function (i) {
        state.erasures[i] = !state.erasures[i];
        if (!state.erasures[i]) delete state.erasures[i];
        resetSweep();
        renderAll();
      },
      onCorrupt: function (i) {
        if (state.corrupted[i]) {
          delete state.corrupted[i];
          delete state.corruptValues[i];
        } else {
          state.corrupted[i] = true;
          var v = sent()[i];
          state.corruptValues[i] = v ^ (1 + Math.floor(Math.random() * (F.size - 1)));
        }
        resetSweep();
        renderAll();
      }
    }, 660));

    svgs.budget = mount('budget-figure', Blocks.renderBudget({
      n: p.n, k: p.k, errorCount: errorCount(), erasureCount: erasureList().length
    }, 560));

    var nsym = p.n - p.k;
    $('blocks-catches').innerHTML =
      '<strong>Damage you can point at</strong> costs one spare symbol each, up ' +
      'to ' + nsym + '. You know which symbol is gone, though not what it held, ' +
      'and these are the <strong>erasures</strong>. <strong>Damage you cannot ' +
      'point at</strong> costs two each, so at most ' + Math.floor(nsym / 2) +
      ', because the decoder has to find the wrong symbol before it can put it ' +
      'right. Saying "I don’t know" halves the price. That is why a CD’s first ' +
      'decoder tells the second which bytes it could not repair, and so doubles ' +
      'the second decoder’s reach for nothing.';
  }

  /* =================================================================== */
  /* Panel 4                                                              */

  function renderDecoder() {
    var p = preset(), F = field(), res = result();
    var steps = res.chien || [];

    svgs.chien = mount('chien-figure', Blocks.renderChien({
      steps: steps, n: p.n, k: p.k, upto: state.chienUpto
    }, 660));

    $('chien-count').textContent = steps.length
      ? 'position ' + Math.max(0, state.chienUpto + 1) + ' of ' + steps.length
      : (res.status === 'corrected' && res.erasures && !res.errors
        ? 'nothing to search, the erased positions are already known'
        : 'nothing to search, no errors to locate');

    var S = res.syndromes || [];
    var after = res.corrected ? RS.syndromes(F, res.corrected, p.n - p.k) : null;
    $('syndrome-readout').innerHTML =
      'The block boiled down to a few numbers, ' +
      '<code>' + S.join(' ') + '</code>' +
      (RS.allZero(S) ? ', all zero, which is what “nothing is wrong” looks like.'
        : ', not all zero, so something is wrong, and these numbers are all the ' +
          'decoder has to work from.') +
      (after && !RS.allZero(S)
        ? ' Recomputed on the repaired block they are <code>' + after.join(' ') + '</code>' +
          (RS.allZero(after) ? ', all zero again.' : '.')
        : '');
    $('locator-readout').innerHTML = res.locator && res.locator.length > 1
      ? 'The error locator for the block above is Λ(x) = <code>' + polyText(res.locator) +
        '</code>; the sweep is looking for its roots.'
      : (res.status === 'clean'
        ? 'With nothing wrong there is no error locator to find.'
        : res.erasures
          ? 'The erased positions are already known, so there is nothing left to locate.'
          : 'There is no error locator to show for this block.');

    var box = $('decode-verdict');
    if (res.status === 'clean') {
      box.className = 'verdict ok';
      box.innerHTML = '<strong>Nothing wrong.</strong> <span>Every one of those ' +
        'numbers came out zero. The frame arrived intact.</span>';
    } else if (res.status === 'corrected') {
      var exact = res.corrected.join(',') === sent().join(',');
      box.className = 'verdict ' + (exact ? 'caught' : 'missed');
      box.innerHTML = exact
        ? '<strong>Recovered exactly.</strong> <span>' + res.errors + ' error' +
          (res.errors === 1 ? '' : 's') + ' and ' + res.erasures + ' erasure' +
          (res.erasures === 1 ? '' : 's') + ', within a budget of ' + (p.n - p.k) +
          '. Every symbol is back to what was sent. Those numbers, recomputed on ' +
          'the repaired block, are all zero again, so it is a legal block.</span>'
        : '<strong>Miscorrected, a legal block, but the wrong one.</strong> ' +
          '<span>Beyond its budget the decoder found a block that the code ' +
          'permits, a <em>codeword</em>, sitting closer to what arrived than ' +
          'the one actually sent. It reports success. This is rarer ' +
          'than a clean failure and far more dangerous, and it is why real systems ' +
          'wrap a CRC around the outside.</span>';
    } else {
      box.className = 'verdict partial';
      box.innerHTML = '<strong>Decoding failure declared.</strong> <span>Beyond ' +
        'budget, and the decoder knows it. This is the <em>good</em> outcome. It ' +
        'cannot help, so it says so and hands on nothing it cannot stand ' +
        'behind.</span>';
    }
  }

  function polyText(p) {
    var terms = [];
    for (var i = p.length - 1; i >= 0; i--) {
      if (!p[i]) continue;
      terms.push(p[i] + (i === 0 ? '' : (i === 1 ? 'x' : 'x' + Blocks.superscript(i))));
    }
    return terms.join(' + ') || '1';
  }

  /* =================================================================== */
  /* Panel 5, interleaving                                               */

  /* Fixed at four RS(15,11) blocks whatever panel 3 is showing: the point is
   * the arithmetic B·t, and it reads clearly at this size. The GF(256) presets
   * would make the strip 1020 symbols wide to demonstrate the same thing. */
  var IL_B = 4, IL_N = 15, IL_K = 11;

  function ilMessages() {
    var out = [];
    for (var b = 0; b < IL_B; b++) {
      var m = [];
      for (var i = 0; i < IL_K; i++) m.push(GF16.alpha((i * 5 + b * 3 + 1) % GF16.order));
      out.push(m);
    }
    return out;
  }

  function renderInterleave() {
    var interleaved = state.ilMode === 'int';
    var len = state.ilLength, start = state.ilStart;
    var total = IL_B * IL_N;
    if (start + len > total) start = Math.max(0, total - len);

    var t = EC.Interleave.trial(GF16, ilMessages(), IL_N, IL_K, start, len, interleaved);

    svgs.interleave = mount('interleave-figure', Blocks.renderInterleave({
      B: IL_B, n: IL_N, start: start, length: len,
      interleaved: interleaved, results: t.results
    }, 660));

    var limit = EC.Interleave.survivableBurst(IL_B, IL_N, IL_K, interleaved);
    var tt = Math.floor((IL_N - IL_K) / 2);
    var lost = t.results.filter(function (r) { return !r.exact; }).length;

    /* "An 8-symbol burst", not "A 8-symbol burst". */
    var article = (len === 8 || len === 11 || (len >= 18 && len < 19)) ? 'An' : 'A';

    var box = $('interleave-verdict');
    if (t.recovered) {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>All four blocks recovered.</strong> <span>' + article + ' ' + len +
        '-symbol burst, and the worst-hit block took only ' + t.worstBlockDamage +
        ' error' + (t.worstBlockDamage === 1 ? '' : 's') + ', inside its budget of ' +
        tt + '.</span>';
    } else {
      box.className = 'verdict missed';
      box.innerHTML = '<strong>' + lost + ' block' + (lost === 1 ? '' : 's') +
        ' lost.</strong> <span>' + article + ' ' + len + '-symbol burst concentrated ' +
        t.worstBlockDamage + ' errors into one block, and its budget is ' + tt +
        '. Beyond that the whole block is gone.</span>';
    }

    $('interleave-catches').innerHTML =
      /* Plain words rather than ceiling brackets: ⌈ ⌉ fall back to square
       * brackets in several common faces, which reads as something else. */
      'With ' + IL_B + ' blocks interleaved, a burst of L symbols lands on any ' +
      'one block at most L/' + IL_B + ' times rounded up, so every block stays inside budget exactly ' +
      'when <strong>L ≤ B·t = ' + (IL_B * tt) + ' symbols</strong>. Sent one ' +
      'block after another the limit is just <strong>t = ' + tt + '</strong>. ' +
      'Interleaving buys a factor of ' + IL_B + ' and costs only delay, because ' +
      'the receiver has to wait for the whole group before it can decode any of ' +
      'it. That wait is the entire price, and it is why deep-space links pay it ' +
      'happily and low-latency links often will not. A CD goes further still, ' +
      'cross-interleaving two Reed–Solomon codes so a scratch across the track ' +
      'is spread over many blocks at once.' +
      ' <em>As set now, ' + (interleaved ? 'interleaved' : 'one block after another') +
      ', the limit is ' + limit + ' symbols.</em>';
  }

  /* =================================================================== */
  /* Panel 6, CIRC                                                       */

  /* The burst starts at frame 140, beyond the 108-frame reach of the
   * interleaving, and the stream runs far enough past it for every word the
   * burst touches to be decoded. Until 6 December the burst sat at frame 70
   * in 140 frames, so part of its spread fell before the start of the stream
   * and was never counted. With that fixed, and the decoder no longer
   * forming (and flagging) a last frame it had no odd bytes for, a 15-frame
   * scratch marks 16 frames, touches 124 words and is fully repaired, and a
   * 20-frame scratch leaves 97 words beyond help and 442 bytes lost. */
  var CIRC_FRAMES = 320, CIRC_START = 140;
  var circCache = null;      /* encoding is the slow part and never changes */

  function circStream() {
    if (!circCache) {
      var GF256 = Field.get(8);
      var frames = [];
      for (var i = 0; i < CIRC_FRAMES; i++) {
        var f = [];
        for (var j = 0; j < EC.CIRC.FRAME; j++) f.push((i * 24 + j * 7 + 11) & 0xFF);
        frames.push(f);
      }
      circCache = { F: GF256, frames: frames, stream: EC.CIRC.encode(GF256, frames) };
    }
    return circCache;
  }

  function renderCirc() {
    var c = circStream();
    var len = state.circBurst;
    var hit = len > 0 ? EC.CIRC.burst(c.stream, CIRC_START, len) : c.stream;
    var got = EC.CIRC.decode(c.F, hit, c.frames.length);

    /* A wrong byte is "marked" when it came out of a word the second decoder
     * could not repair, at a position that arrived marked: the player then
     * knows to hide it. Frame byte k comes from word t (k < 12) or word t + 2,
     * at position 4 + k of that word. */
    var lost = 0, wrongButOk = 0, badBytes = 0, unmarkedWrong = 0;
    var NSYM2 = EC.CIRC.C2_N - EC.CIRC.C2_K;
    for (var i = 0; i < c.frames.length; i++) {
      var same = got.frames[i].bytes.join(',') === c.frames[i].join(',');
      got.frames[i].bytes.forEach(function (b, k) {
        if (b === c.frames[i][k]) return;
        badBytes++;
        var wt = k < 12 ? i : i + EC.CIRC.FIRST_DELAY;
        var flagged = got.c2Flags[wt] && got.c2Flags[wt][NSYM2 + k] && !got.words[wt].ok;
        if (!flagged) unmarkedWrong++;
      });
      if (!got.frames[i].ok) lost++;
      else if (!same) wrongButOk++;
    }

    var touched = got.words.filter(function (w) { return w.marked > 0; });
    svgs.circ = mount('circ-figure', Blocks.renderCirc({
      burst: len, stats: got.stats, lost: lost, badBytes: badBytes,
      frameBytes: EC.CIRC.FRAME,
      wordsTouched: touched.length,
      wordsOverFour: touched.filter(function (w) { return w.marked > 4; }).length,
      wordsFailed: got.words.filter(function (w) { return !w.ok; }).length
    }, 690));

    /* One second-decoder word, drawn against the frames it reads: the word
     * that picks up the most marked bytes. Frame f is marked when the first
     * decoder gave up on it. */
    var D = EC.CIRC.D, N2 = EC.CIRC.C2_N;
    var markedFrame = got.c1Flags.map(function (fl) { return fl[0] === 1; });
    /* Of the words with the most marked bytes, the one whose span of frames
     * has the scratch nearest its middle, so the strip shows frames on both
     * sides of it. */
    var bestT = -1, bestHits = -1, mid = CIRC_START + len / 2, half = (N2 - 1) * D / 2;
    got.words.forEach(function (w, t) {
      var better = w.marked > bestHits ||
        (w.marked === bestHits && Math.abs(t + half - mid) < Math.abs(bestT + half - mid));
      if (better) { bestHits = w.marked; bestT = t; }
    });
    svgs.circWord = mount('circ-word-figure', Blocks.renderCircWord({
      word: bestT, D: D, n: N2, marked: markedFrame, hits: bestHits, burst: len
    }, 690));

    var marked = got.stats.c1Flagged;
    var frames = function (n) { return n + ' frame' + (n === 1 ? '' : 's'); };
    var box = $('circ-verdict');
    if (len === 0) {
      box.className = 'verdict ok';
      box.innerHTML = '<strong>Nothing damaged.</strong> <span>Drag the slider to ' +
        'destroy a run of frames outright.</span>';
    } else if (lost === 0) {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>Every frame recovered.</strong> <span>' + frames(len) +
        ' destroyed, ' + (len * EC.CIRC.FRAME) + ' bytes of sound gone entirely, and ' +
        'all of it reconstructed. The first decoder marked ' + frames(marked) +
        ' as suspect rather than guessing at them, and the second decoder filled ' +
        'every marked byte.</span>';
    } else {
      box.className = 'verdict missed';
      box.innerHTML = '<strong>' + badBytes + ' bytes wrong, ' +
        (unmarkedWrong === 0 ? 'all of them marked and hidden by interpolation.'
          : unmarkedWrong + ' of them unmarked.') + '</strong> <span>' + frames(len) +
        ' is more than the interleaving can spread thinly enough, and ' +
        frames(lost) + ' come out with a few wrong bytes each. Every wrong byte ' +
        (unmarkedWrong === 0 ? 'arrives marked' : 'should arrive marked') +
        ', so the player knows which they are' +
        (wrongButOk ? '' : ', and nothing was handed on as good while being wrong') +
        '. It hides them by estimating each from the good samples either ' +
        'side.</span>';
    }

    $('circ-catches').innerHTML =
      '<strong>Why ' + (len ? frames(len) + ' destroyed become ' + frames(marked) + ' marked' :
        'a scratch marks one frame more than it destroys') + '.</strong> Half of the bytes ' +
      'in each frame the first decoder works on are taken from the next frame on ' +
      'the disc (a one-frame delay on alternate bytes), so the frame just before ' +
      'the scratch is damaged too. <strong>Why 15 frames is the limit.</strong> ' +
      'Each word the second decoder works on takes one byte from every fourth ' +
      'frame, so a run of 16 marked frames puts at most four marked bytes into ' +
      'any word, and four is the most the second decoder can fill. A 15-frame ' +
      'scratch marks 16 frames and is repaired in full; a 16-frame scratch marks ' +
      '17, and some words get five. The strip below the boxes shows one word and ' +
      'the frames its 28 bytes are spread across. ' +
      'Structure from <strong>ECMA-130 Annex C</strong>: the second decoder’s code ' +
      'is RS(28,24) and the first’s RS(32,28), the words are spread over 28 frames ' +
      'four apart, and the longest delay is 108 frames. ' +
      'The familiar millimetre figure is not printed anywhere here, because it ' +
      'depends on track velocity and the EFM channel coding, neither of which ' +
      'this code models.';
  }

  function renderMDS() {
    var p = preset();
    var t = Math.floor((p.n - p.k) / 2);
    $('mds-readout').innerHTML =
      '<strong>' + p.name + '</strong> carries ' + p.k + ' symbols of message in ' +
      p.n + ', so it has ' + (p.n - p.k) + ' to spend. It repairs up to ' +
      '<strong>' + t + '</strong> symbols it cannot locate, or <strong>' +
      (p.n - p.k) + '</strong> it can, or any mix at those prices, two for ' +
      'unlocated, one for located, ' + (p.n - p.k) + ' in the purse. ' +
      'A symbol here is ' + p.m + ' bits, so any burst up to ' + ((t - 1) * p.m + 1) +
      ' bits long touches at most ' + t + ' symbols, however it falls.';
    $('mds-formal').innerHTML = 'For ' + p.name + ' over GF(' + (1 << p.m) + '): d = n − k + 1 = ' + (p.n - p.k + 1) +
      ', and 2 × errors + erasures ≤ ' + (p.n - p.k) + '.';
  }

  /* =================================================================== */

  function mount(id, svg) {
    var host = $(id);
    host.innerHTML = '';
    host.appendChild(svg);
    return svg;
  }

  /* Panel 7, the convolutional code. The message is 1 0 1 1 and two 0s to
   * bring the encoder back to state 00; by default the first bit of the third
   * pair is flipped. */
  var TRELLIS_MSG = [1, 0, 1, 1, 0, 0];
  var trellisFlip = { step: 2, bit: 0 };

  function renderTrellis() {
    var built = EC.Trellis.render({
      message: TRELLIS_MSG, flushed: 2, flip: trellisFlip,
      onFlip: function (t, b) {
        trellisFlip = (trellisFlip && trellisFlip.step === t && trellisFlip.bit === b)
          ? null : { step: t, bit: b };
        renderTrellis();
      }
    }, 660);
    svgs.trellis = mount('trellis-figure', built.svg);
    var v = built.result, flips = 0;
    built.received.forEach(function (p, t) {
      flips += (p[0] !== built.sent[t][0]) + (p[1] !== built.sent[t][1]);
    });
    var right = v.decoded.join('') === TRELLIS_MSG.join('');
    var box = $('trellis-verdict');
    box.className = 'verdict ' + (right ? (flips ? 'caught' : 'ok') : 'missed');
    box.innerHTML = '<strong>' + (right ? 'Decoded as ' : 'Decoded wrongly as ') +
      v.decoded.join(' ') + '.</strong> <span>' + flips + ' received bit' +
      (flips === 1 ? '' : 's') + ' flipped, and the path read off disagrees with what ' +
      'was received in ' + v.count + ' place' + (v.count === 1 ? '' : 's') + '. ' +
      (right ? 'It is the message that was sent.'
             : 'Too much damage close together. The path with fewest disagreements ' +
               'is no longer the one that was sent.') + '</span>';
  }

  function renderAll() {
    renderBlocks();
    renderDecoder();
    renderInterleave();
    renderCirc();
    renderTrellis();
    renderMDS();
  }

  function resetSweep() {
    stopSweep();
    state.chienUpto = -1;
  }

  function stopSweep() {
    state.playing = false;
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
    $('chien-play').textContent = '▶ Sweep';
  }

  function stepSweep(to) {
    var steps = (result().chien || []).length;
    state.chienUpto = Math.max(-1, Math.min(steps - 1, to));
    renderDecoder();
  }

  /* =================================================================== */

  function exportTag() {
    var er = erasureList();
    var errs = Object.keys(state.corrupted).filter(function (k) { return state.corrupted[k]; });
    return state.presetId +
      (er.length ? '-eras' + er.join('_') : '') +
      (errs.length ? '-err' + errs.sort(function (a, b) { return a - b; }).join('_') : '') +
      (!er.length && !errs.length ? '-clean' : '');
  }

  function fill(kind) {
    var p = preset(), F = field(), nsym = p.n - p.k;
    state.erasures = {}; state.corrupted = {}; state.corruptValues = {};

    if (kind === 'errors' || kind === 'over') {
      var count = Math.floor(nsym / 2) + (kind === 'over' ? 1 : 0);
      for (var i = 0; i < count; i++) {
        var pos = (i * 3 + 2) % p.n;
        state.corrupted[pos] = true;
        state.corruptValues[pos] = sent()[pos] ^ (1 + ((i * 5 + 1) % (F.size - 1)));
      }
    } else if (kind === 'erasures') {
      for (var j = 0; j < nsym; j++) state.erasures[(j * 2 + 1) % p.n] = true;
    } else if (kind === 'burst') {
      /* Contiguous symbols destroyed, the case Reed-Solomon is built for. */
      var t = Math.floor(nsym / 2), start = Math.floor(p.n / 3);
      for (var b = 0; b < t; b++) {
        var q = (start + b) % p.n;
        state.corrupted[q] = true;
        state.corruptValues[q] = sent()[q] ^ (F.size - 1);
      }
    }
    resetSweep();
    renderAll();
  }

  function bind() {
    var sel = $('preset');
    RS.PRESETS.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      /* The bare name means nothing to a newcomer, so the option says what
       * the two numbers count. */
      o.textContent = p.name + ', blocks of ' + p.n + ' symbols of ' + p.m +
        ' bits, ' + p.k + ' of them message';
      sel.appendChild(o);
    });
    sel.value = state.presetId;
    sel.addEventListener('change', function () {
      state.presetId = this.value;
      state.erasures = {}; state.corrupted = {}; state.corruptValues = {};
      $('preset-use').textContent = preset().use;
      resetSweep();
      renderAll();
    });
    $('preset-use').textContent = preset().use;

    $('curve-reset').addEventListener('click', function () {
      state.deleted = {}; renderCurves();
    });
    $('curve-three').addEventListener('click', function () {
      state.deleted = { 1: true, 3: true, 5: true }; renderCurves();
    });
    $('curve-four').addEventListener('click', function () {
      state.deleted = { 0: true, 1: true, 3: true, 5: true }; renderCurves();
    });

    ['fa', 'fb'].forEach(function (id) {
      $(id).addEventListener('input', renderFieldArith);
    });

    Array.prototype.forEach.call(document.querySelectorAll('input[name="tapmode"]'),
      function (r) {
        r.addEventListener('change', function () {
          if (this.checked) { state.tapMode = this.value; renderBlocks(); }
        });
      });
    $('powers-more').parentNode.addEventListener('toggle', function () {
      state.showPowers = this.open;
      renderBlocks();
    });

    $('blocks-reset').addEventListener('click', function () { fill('none'); });
    $('blocks-errors').addEventListener('click', function () { fill('errors'); });
    $('blocks-erasures').addEventListener('click', function () { fill('erasures'); });
    $('blocks-burst').addEventListener('click', function () { fill('burst'); });
    $('blocks-over').addEventListener('click', function () { fill('over'); });

    $('chien-step').addEventListener('click', function () {
      stopSweep(); stepSweep(state.chienUpto + 1);
    });
    $('chien-end').addEventListener('click', function () {
      stopSweep(); stepSweep((result().chien || []).length - 1);
    });
    $('chien-play').addEventListener('click', function () {
      if (state.playing) { stopSweep(); return; }
      var steps = (result().chien || []).length;
      if (!steps) return;
      if (state.chienUpto >= steps - 1) state.chienUpto = -1;
      state.playing = true;
      this.textContent = '❚❚ Pause';
      state.timer = setInterval(function () {
        var total = (result().chien || []).length;
        if (state.chienUpto >= total - 1) { stopSweep(); return; }
        stepSweep(state.chienUpto + 1);
      }, 130);
    });

    Array.prototype.forEach.call(document.querySelectorAll('input[name="ilmode"]'),
      function (r) {
        r.addEventListener('change', function () {
          if (this.checked) { state.ilMode = this.value; renderInterleave(); }
        });
      });

    $('il-len').addEventListener('input', function () {
      state.ilLength = parseInt(this.value, 10);
      $('il-len-out').textContent = state.ilLength;
      $('il-start').max = Math.max(0, IL_B * IL_N - state.ilLength);
      if (state.ilStart > +$('il-start').max) {
        state.ilStart = +$('il-start').max;
        $('il-start').value = state.ilStart;
        $('il-start-out').textContent = state.ilStart;
      }
      renderInterleave();
    });
    $('il-start').addEventListener('input', function () {
      state.ilStart = parseInt(this.value, 10);
      $('il-start-out').textContent = state.ilStart;
      renderInterleave();
    });

    /* CIRC decoding is ~500 Reed-Solomon decodes, so the slider is debounced
     * rather than run on every intermediate value as it is dragged. */
    var circTimer = null;
    $('circ-burst').addEventListener('input', function () {
      state.circBurst = parseInt(this.value, 10);
      $('circ-burst-out').textContent = state.circBurst;
      clearTimeout(circTimer);
      circTimer = setTimeout(renderCirc, 90);
    });

    $('trellis-clean').addEventListener('click', function () { trellisFlip = null; renderTrellis(); });
    $('trellis-one').addEventListener('click', function () {
      trellisFlip = { step: 2, bit: 0 }; renderTrellis();
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (btn) {
      btn.addEventListener('click', function () {
        var which = this.getAttribute('data-export');
        var svg = svgs[which];
        if (!svg) return;
        if (this.getAttribute('data-fmt') === 'svg') X.downloadSVG(svg, exportTag(), 'rs-' + which);
        else X.downloadPNG(svg, exportTag(), 'rs-' + which, 2);
      });
    });

    Array.prototype.forEach.call(
      document.querySelectorAll('input[type="number"], input[type="range"]'),
      function (input) {
        input.addEventListener('wheel', function (ev) { ev.preventDefault(); },
          { passive: false });
      }
    );
  }

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    renderCurves();
    renderFieldArith();
    /* Open with two errors in the block, so panels 3 and 4 have something to
     * show before a reader touches anything. */
    fill('errors');
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
