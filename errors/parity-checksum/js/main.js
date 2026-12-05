/* Parity & Checksum, state, rendering, wiring.
 *
 * Every section shows what it catches AND what it misses, filled from live
 * state rather than written as static text. The misses are the point: this
 * tool exists to show that each scheme's blind spot has structure to it.
 */
(function (root) {
  'use strict';

  var EC = root.EC;
  var P = EC.Parity, S = EC.Checksum, D = EC.CheckDigit, Draw = EC.Draw, X = EC.Export;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  var $ = function (id) { return document.getElementById(id); };
  var svgs = {};

  function mount(hostId, svg) {
    var host = $(hostId);
    host.innerHTML = '';
    host.appendChild(svg);
    return svg;
  }

  function verdict(id, kind, headline, detail) {
    var box = $(id);
    box.className = 'verdict ' + kind;
    box.innerHTML = '<strong>' + headline + '</strong>' +
      (detail ? ' <span>' + detail + '</span>' : '');
  }

  /* =================================================================== */
  /* 1. Single parity                                                     */

  var single = {
    data: [1, 0, 1, 1, 0, 0, 1],
    flips: []
  };

  function singleWord() { return P.encode7(single.data); }

  function singleReceived() {
    var w = singleWord();
    single.flips.forEach(function (i) { w[i] ^= 1; });
    return w;
  }

  function renderSingle() {
    var sent = singleWord(), recv = singleReceived();
    var size = 42, gapY = 16, left = 74, top = 14;
    var w = left + size * 8 + 20;
    var h = top + size * 2 + gapY + 54;
    var svg = Draw.svgRoot(w, h);

    function row(y, bits, labelText, interactive) {
      Draw.label(svg, labelText, left - 12, y + size * 0.62, 'end', 10, C.inkSoft);
      bits.forEach(function (b, i) {
        var isParity = i === 7;
        var flipped = interactive && single.flips.indexOf(i) !== -1;
        var state = flipped ? 'flipped' : (isParity ? 'parity' : 'plain');
        Draw.bitCell(svg, left + i * size, y, size - 4, b, state,
          interactive ? function () { toggleSingle(i); } : null);
      });
    }

    row(top, sent, 'SENT', false);
    row(top + size + gapY, recv, 'RECEIVED', true);

    /* Which bit is the parity bit, said once rather than relying on colour. */
    Draw.label(svg, 'data bits 1–7', left, top + size * 2 + gapY + 16, 'start', 9, C.inkSoft);
    Draw.label(svg, 'parity', left + 7 * size + (size - 4) / 2,
      top + size * 2 + gapY + 16, 'middle', 9, C.accent);

    var res = P.check8(recv);
    Draw.label(svg, 'ones: ' + res.ones + ', ' + (res.even ? 'even' : 'odd'),
      left, top + size * 2 + gapY + 34, 'start', 11, res.even ? C.good : C.error);

    svgs.single = mount('single-figure', svg);
    updateSingleVerdict(res);
  }

  function updateSingleVerdict(res) {
    var n = single.flips.length;
    if (n === 0) {
      verdict('single-verdict', 'ok', 'No error detected', 'and there is no error.');
    } else if (res.detected) {
      verdict('single-verdict', 'caught', 'Error detected',
        n + ' bit' + (n > 1 ? 's' : '') + ' flipped, an odd count breaks even parity.');
    } else {
      verdict('single-verdict', 'missed', 'No error detected',
        'but ' + n + ' bits are wrong. An even number of flips restores even ' +
        'parity, and the check passes on corrupted data.');
    }

    $('single-catches').innerHTML =
      '<strong>Catches</strong> any <em>odd</em> number of errors. ' +
      '<strong>Blind to</strong> every <em>even</em> number. ' +
      'Not “detects single-bit errors”, that is the common half-truth, and it ' +
      'hides the structure of what gets through.';
  }

  function toggleSingle(i) {
    var at = single.flips.indexOf(i);
    if (at === -1) single.flips.push(i); else single.flips.splice(at, 1);
    renderSingle();
  }

  /* =================================================================== */
  /* 2. Two-dimensional parity                                            */

  var grid = {
    data: P.blankGrid(function (r, c) { return (r * 5 + c * 3 + r * c) % 2; }),
    flips: []
  };
  grid.parity = P.encodeGrid(grid.data);

  function gridReceived() {
    var g = P.cloneGrid(grid.data);
    grid.flips.forEach(function (f) { g[f.r][f.c] ^= 1; });
    return g;
  }

  function renderGrid() {
    var recv = gridReceived();
    var res = P.checkGrid(recv, grid.parity);
    /* Left margin has to clear the "column parity" caption, or it is clipped. */
    var size = 30, left = 88, top = 26;
    var n = P.GRID;
    var w = left + size * (n + 1) + 60;
    var h = top + size * (n + 1) + 30;
    var svg = Draw.svgRoot(w, h);

    Draw.label(svg, 'data', left + size * n / 2, 16, 'middle', 9, C.inkSoft);
    Draw.label(svg, 'row parity', left + size * n + size / 2, 16, 'middle', 9, C.accent);

    var flipped = {};
    grid.flips.forEach(function (f) { flipped[f.r + ',' + f.c] = true; });
    var candidate = {};
    res.candidates.forEach(function (p) { candidate[p.r + ',' + p.c] = true; });

    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var key = r + ',' + c;
        var state = flipped[key] ? 'flipped'
          : (res.verdict === 'located' && candidate[key]) ? 'located' : 'plain';
        (function (rr, cc) {
          Draw.bitCell(svg, left + cc * size, top + rr * size, size - 3,
            recv[rr][cc], state, function () { toggleGrid(rr, cc); });
        })(r, c);
      }
      Draw.bitCell(svg, left + n * size, top + r * size, size - 3,
        grid.parity.rows[r], 'parity', null);
      Draw.label(svg, String(r + 1), left - 10, top + r * size + size * 0.6, 'end', 9);
    }

    for (var c2 = 0; c2 < n; c2++) {
      Draw.bitCell(svg, left + c2 * size, top + n * size, size - 3,
        grid.parity.cols[c2], 'parity', null);
    }
    Draw.bitCell(svg, left + n * size, top + n * size, size - 3,
      grid.parity.corner, 'parity', null);
    Draw.label(svg, 'column parity', left - 10, top + n * size + size * 0.6, 'end', 9, C.accent);

    /* Failing rows and columns are outlined AFTER the cells are drawn. A wash
     * behind them is painted over by each cell's own white fill and survives
     * only in the gaps, which reads as a rendering fault rather than as a
     * highlight. An outline also survives a mono print run, where a pale red
     * wash would not.
     */
    res.failRows.forEach(function (r) {
      Draw.el('rect', {
        x: left - 5, y: top + r * size - 5, width: size * (n + 1) + 7, height: size + 4,
        rx: 3, fill: 'none', stroke: C.error, 'stroke-width': 1.6
      }, svg);
    });
    res.failCols.forEach(function (c) {
      Draw.el('rect', {
        x: left + c * size - 5, y: top - 5, width: size + 4, height: size * (n + 1) + 7,
        rx: 3, fill: 'none', stroke: C.error, 'stroke-width': 1.6
      }, svg);
    });

    /* Ambiguity is shown, not described: every candidate intersection marked. */
    if (res.verdict === 'ambiguous') {
      res.candidates.forEach(function (p) {
        Draw.text(svg, '?', {
          x: left + p.c * size + (size - 3) / 2, y: top + p.r * size + size * 0.68,
          'text-anchor': 'middle', 'font-family': MONO, 'font-size': 15,
          'font-weight': 700, fill: C.error
        });
      });
    }

    svgs.grid = mount('grid-figure', svg);
    updateGridVerdict(res);
  }

  function updateGridVerdict(res) {
    var n = grid.flips.length;
    $('grid-correct').disabled = res.verdict !== 'located';

    if (res.verdict === 'clean' && n === 0) {
      verdict('grid-verdict', 'ok', 'No error detected', 'and there is no error.');
    } else if (res.verdict === 'clean') {
      verdict('grid-verdict', 'missed', 'Every check passes',
        n + ' bits are wrong. Four errors at the corners of a rectangle cancel ' +
        'in both directions at once, this is not bad luck, it is the shape of ' +
        'the blind spot.');
    } else if (res.verdict === 'located') {
      verdict('grid-verdict', 'caught', 'Error located at row ' +
        (res.located.r + 1) + ', column ' + (res.located.c + 1),
        (n === 1
          ? 'One row fails and one column fails. Their intersection names the bit, ' +
            'and naming it means it can be repaired.'
          : 'One row fails and one column fails, which is what one error looks like. ' +
            'With ' + n + ' bits wrong it is not one error: the crossing may be a bit ' +
            'that was never damaged, and correcting it would make things worse.'));
    } else if (res.verdict === 'ambiguous') {
      verdict('grid-verdict', 'partial', 'Error detected, but not located',
        res.failRows.length + ' rows and ' + res.failCols.length +
        ' columns fail, giving ' + res.candidates.length +
        ' candidate intersections and no way to choose between them.');
    } else if (res.verdict === 'rowParityBit' || res.verdict === 'colParityBit') {
      verdict('grid-verdict', 'caught', 'A parity bit itself is wrong',
        'One check fails alone, with nothing to intersect. The data is intact.');
    } else {
      verdict('grid-verdict', 'partial', 'Error detected', '');
    }

    $('grid-catches').innerHTML =
      '<strong>Catches and locates</strong> any single error, at the cost of ' +
      P.PARITY_BITS + ' parity bits for ' + (P.GRID * P.GRID) + ' data bits. ' +
      '<strong>Detects but cannot locate</strong> two scattered errors. ' +
      '<strong>Blind to</strong> four errors at the corners of a rectangle. ' +
      'Correction from structure alone is possible, but neither cheap nor ' +
      'unconditional.';
  }

  function toggleGrid(r, c) {
    var at = -1;
    grid.flips.forEach(function (f, i) { if (f.r === r && f.c === c) at = i; });
    if (at === -1) grid.flips.push({ r: r, c: c }); else grid.flips.splice(at, 1);
    renderGrid();
  }

  /* =================================================================== */
  /* 3. Checksums                                                         */

  var cs = { text: 'CQ DE G0LFT', bytes: null, original: null, note: '' };

  function csReset() {
    cs.bytes = S.toBytes(cs.text);
    cs.original = cs.bytes.slice();
    cs.note = '';
  }
  csReset();

  function renderChecksum() {
    /* Left margin clears the longest scheme name, "One's complement", with
     * room to spare, a label flush against x=0 clips under other fonts. */
    var colW = 30, left = 140, top = 22;
    var n = cs.bytes.length;
    var w = Math.max(430, left + colW * n + 20);
    var h = top + 132;
    var svg = Draw.svgRoot(w, h);

    var changed = cs.bytes.map(function (b, i) { return b !== cs.original[i]; });

    function line(y, values, labelText, mark, mono) {
      Draw.label(svg, labelText, left - 12, y, 'end', 9, C.inkSoft);
      values.forEach(function (v, i) {
        if (mark && changed[i]) {
          Draw.el('rect', { x: left + i * colW, y: y - 12, width: colW - 2,
            height: 17, fill: C.errorWash }, svg);
        }
        Draw.text(svg, v, {
          x: left + i * colW + (colW - 2) / 2, y: y, 'text-anchor': 'middle',
          'font-family': mono === false ? Draw.SANS : MONO, 'font-size': 12,
          'font-weight': mark && changed[i] ? 700 : 400,
          fill: mark && changed[i] ? C.error : C.ink
        });
      });
    }

    line(top, cs.original.map(function (b) { return String.fromCharCode(b); }), 'SENT', false);
    line(top + 22, cs.bytes.map(function (b) { return String.fromCharCode(b); }), 'RECEIVED', true);
    line(top + 42, cs.bytes.map(function (b) { return b.toString(16).toUpperCase().padStart(2, '0'); }), 'hex', true);

    var before = S.all(cs.original), after = S.all(cs.bytes);
    var schemes = [
      ['Simple sum', before.simple, after.simple],
      ['One’s complement', before.onesComplement, after.onesComplement],
      ['Position weighted', before.weighted, after.weighted]
    ];

    var y0 = top + 72;
    var corrupted = changed.some(Boolean);
    Draw.label(svg, 'sent', left + 118, y0 - 12, 'middle', 9, C.inkSoft);
    Draw.label(svg, 'received', left + 196, y0 - 12, 'middle', 9, C.inkSoft);

    schemes.forEach(function (row, i) {
      var y = y0 + i * 19;
      var noticed = row[1] !== row[2];
      Draw.label(svg, row[0], left - 12, y, 'end', 10, C.ink);
      Draw.text(svg, '0x' + row[1].toString(16).toUpperCase().padStart(2, '0'), {
        x: left + 118, y: y, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 12, fill: C.inkSoft
      });
      Draw.text(svg, '0x' + row[2].toString(16).toUpperCase().padStart(2, '0'), {
        x: left + 196, y: y, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 12, 'font-weight': 700,
        fill: !corrupted ? C.inkSoft : (noticed ? C.good : C.error)
      });
      /* With a clean message there is nothing to detect, so a scheme reporting
       * no change has not missed anything. Only call it a miss once the
       * message has actually been corrupted. */
      Draw.text(svg, !corrupted ? 'nothing sent wrong yet'
          : (noticed ? '✓ changed, caught' : '✗ unchanged, missed'), {
        x: left + 236, y: y, 'font-size': 10,
        fill: !corrupted ? C.inkSoft : (noticed ? C.good : C.error)
      });
    });

    svgs.checksum = mount('checksum-figure', svg);

    var dirty = changed.some(Boolean);
    $('cs-catches').innerHTML = !dirty
      ? '<strong>Try it.</strong> Swap two characters and watch which schemes notice.'
      : cs.note + ' <strong>A sum sees <em>what</em> was sent, never <em>in what ' +
        'order</em>.</strong> Weighting each byte by its position fixes that for almost every message.';
  }

  /* =================================================================== */
  /* 4. Check digits                                                      */

  var dg = { scheme: 'isbn13', digits: null, original: null, swapped: null };

  function dgReset() {
    var src = dg.scheme === 'isbn13' ? D.SAMPLES.isbn13
            : dg.scheme === 'isbn10' ? D.SAMPLES.isbn10
            : D.SAMPLES.card;
    dg.digits = D.digitsOf(src);
    dg.original = dg.digits.slice();
    dg.swapped = null;
  }
  dgReset();

  function dgValidate(digits) {
    return dg.scheme === 'isbn13' ? D.isbn13.validate(digits)
         : dg.scheme === 'isbn10' ? D.isbn10.validate(digits)
         : D.luhn.validate(digits);
  }

  function renderDigit() {
    var colW = 34, left = 74, top = 30;
    var n = dg.digits.length;
    /* ISBN-10 is the narrowest number here but carries the longest caption,
     * so the floor is set by the text rather than by the digits. */
    var w = Math.max(dg.scheme === 'isbn10' ? 480 : 440, left + colW * n + 24);
    var h = top + 96;
    var svg = Draw.svgRoot(w, h);

    var terms = dg.scheme === 'isbn13' ? D.isbn13.terms(dg.digits)
              : dg.scheme === 'isbn10' ? D.isbn10.terms(dg.digits)
              : D.luhn.terms(dg.digits);

    Draw.label(svg, dg.scheme === 'luhn' ? 'doubled' : 'weight',
      left - 12, top - 12, 'end', 9, C.inkSoft);
    Draw.label(svg, 'digits', left - 12, top + 20, 'end', 9, C.inkSoft);

    dg.digits.forEach(function (d, i) {
      var isCheck = i === n - 1;
      var moved = d !== dg.original[i];
      var x = left + i * colW;

      /* Weight or doubling indicator above each digit. */
      var t = terms[i];
      var note = isCheck ? 'chk'
        : t ? (dg.scheme === 'luhn' ? (t.doubled ? '×2' : ', ') : '×' + t.weight)
        : '';
      Draw.label(svg, note, x + colW / 2, top - 12, 'middle', 9,
        (note !== 'chk' && note !== ', ' && note !== '×1') ? C.accent : C.inkSoft);

      if (moved) {
        Draw.el('rect', { x: x, y: top, width: colW - 3, height: 30, rx: 2,
          fill: C.errorWash, stroke: C.error, 'stroke-width': 1.2 }, svg);
      } else if (isCheck) {
        Draw.el('rect', { x: x, y: top, width: colW - 3, height: 30, rx: 2,
          fill: C.accentWash, stroke: C.accent, 'stroke-width': 1.2 }, svg);
      }
      /* ISBN-10's check value can be 10, written X, the price of working
       * modulo a prime, and the whole reason the letter exists. */
      Draw.text(svg, d === 10 ? 'X' : String(d), {
        x: x + (colW - 3) / 2, y: top + 21, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 17, 'font-weight': 700,
        fill: moved ? C.error : (isCheck ? C.accent : C.ink)
      });

      /* Click between digits to swap them. */
      if (i < n - 1) {
        var hit = Draw.el('rect', {
          x: x + colW - 11, y: top - 4, width: 19, height: 38,
          fill: 'transparent'
        }, svg);
        hit.style.cursor = 'pointer';
        (function (idx) {
          hit.addEventListener('click', function () { swapDigits(idx); });
        })(i);
        Draw.text(svg, '⇄', {
          x: x + colW - 1.5, y: top + 44, 'text-anchor': 'middle',
          'font-size': 11, fill: C.rule
        });
      }
    });

    Draw.label(svg, dg.scheme === 'isbn13'
      ? 'ISBN-13, alternating weights 1 and 3, mod 10 (composite)'
      : dg.scheme === 'isbn10'
      ? 'ISBN-10, weights 10 down to 2, mod 11 (prime)'
      : 'Luhn, double every second digit from the right, mod 10 (composite)',
      left, top + 66, 'start', 10, C.inkSoft);

    /* The outcome goes in the drawing as well as under it, so that a figure
     * exported from this panel says what happened. */
    if (dg.swapped !== null) {
      var stillValid = dgValidate(dg.digits).valid !== false &&
                       dgValidate(dg.digits) !== false;
      Draw.text(svg, stillValid ? '✗ swap not detected: the check still agrees'
                                : '✓ swap detected: the check no longer agrees', {
        x: left, y: top + 84, 'font-size': 12, 'font-weight': 700,
        fill: stillValid ? C.error : C.good });
    }

    /* For ISBN-10, show what the first nine digits actually demand alongside
     * what is printed. Swapping digits changes the demand, and about one time
     * in eleven the answer is 10, which cannot be written as a digit. That is
     * the X, appearing on its own rather than being asserted in a caption. */
    if (dg.scheme === 'isbn10') {
      var want = D.isbn10.compute(dg.digits.slice(0, 9));
      var got = dg.digits[9];
      /* One text element with tspans, not three positioned runs: the browser
       * lays out the flow, so the mono check value sits hard against its
       * label at any font size instead of at a guessed x offset. */
      var line = Draw.el('text', {
        x: left, y: top + 84, 'font-size': 10, fill: C.inkSoft
      }, svg);
      Draw.el('tspan', {}, line).textContent = 'first nine digits require a check of ';
      Draw.el('tspan', {
        'font-family': MONO, 'font-size': 11, 'font-weight': 700,
        fill: want === got ? C.accent : C.error
      }, line).textContent = D.isbn10.render(want);
      Draw.el('tspan', {}, line).textContent = want === got
        ? ', and that is what is printed'
        : want === 10 ? ', ten, which will not fit in a digit, so it is written X'
        : ', but ' + got + ' is printed';
    }

    svgs.digit = mount('digit-figure', svg);
    updateDigitVerdict();
  }

  function swapDigits(i) {
    dg.digits = D.transposeAt(dg.digits, i);
    dg.swapped = i;
    renderDigit();
  }

  function updateDigitVerdict() {
    var valid = dgValidate(dg.digits);
    var touched = dg.digits.some(function (d, i) { return d !== dg.original[i]; });

    if (!touched) {
      verdict('digit-verdict', 'ok', 'Valid',
        'The check digit agrees. Click between any two digits to swap them.');
    } else if (!valid) {
      verdict('digit-verdict', 'caught', 'Invalid, caught',
        'The transposition changed the weighted total, so the check digit no ' +
        'longer agrees. A plain sum would not have noticed.' +
        (dg.scheme === 'isbn10'
          ? ' Under mod 11 this is not luck, no swap can survive.' : ''));
    } else if (dg.scheme === 'isbn10') {
      /* Unreachable: the mod-11 argument rules this out, and test/checks.js
       * confirms 0 misses in 729. Kept so a future change to the maths
       * announces itself rather than showing a caption for the wrong scheme. */
      verdict('digit-verdict', 'missed', 'Still valid, this should be impossible',
        'ISBN-10 works modulo 11, a prime, and no transposition can survive ' +
        'that. Seeing this means the implementation has broken.');
    } else {
      var a = dg.digits[dg.swapped], b = dg.digits[dg.swapped + 1];
      verdict('digit-verdict', 'missed', 'Still valid, missed',
        'This is a genuine blind spot, not a bug. ' + (dg.scheme === 'isbn13'
          ? 'Swapping adjacent digits shifts the ISBN-13 total by 2(d₁−d₂), which ' +
            'vanishes mod 10 whenever the digits differ by 5, as ' + a + ' and ' +
            b + ' do. Try the same swap under ISBN-10.'
          : 'Luhn’s contribution shift is d for digits up to 4 and d−9 above, so ' +
            '0 and 9 both shift by nothing. They are the only pair it misses.'));
    }

    /* The point of offering all three: the blind spot is not a quirk of a
     * particular scheme, it is arithmetic. Swapping two positions changes a
     * weighted sum by (w₁−w₂)(d₁−d₂). Modulo a prime that can only vanish if a
     * factor does, and neither can. Modulo a composite, two non-zero factors
     * multiply to zero: 2×5 = 10 for ISBN-13, and 2×128 = 256 for the
     * byte-weighted checksum in section 3, which has exactly the same disease. */
    $('digit-catches').innerHTML = dg.scheme === 'isbn10'
      ? '<strong>Catches every single mistyped digit, and every transposition, ' +
        'with no exceptions.</strong> Here is the whole reason, and it is one ' +
        'line of arithmetic you already know. Swap two digits and the total ' +
        'shifts by the gap between their positions times the gap between the ' +
        'digits. Counting to ten, that shift can land on a multiple of ten ' +
        'without either gap being zero, because <strong>2 × 5 = 10</strong>. ' +
        'Eleven is prime: nothing multiplies up to it, so the shift can never ' +
        'come out as nothing, and no swap can hide. ' +
        '<strong>That is what the X is for.</strong> The check now has eleven ' +
        'possible values and only ten digits to write them in, so a tenth ' +
        'symbol had to be invented. ISBN-13 gave the X up to fit a barcode, and ' +
        'bought a blind spot with the change.'
      : dg.scheme === 'isbn13'
      ? '<strong>Catches</strong> every single mistyped digit, and every adjacent ' +
        'transposition <em>except</em> the ten pairs whose digits differ by 5 ' +
        '(<code>05 16 27 38 49</code> and their reverses). Those slip through ' +
        'because the swap shifts the total by a multiple of ten, ' +
        '<strong>2 × 5 = 10</strong>, and a total that has moved by ten looks ' +
        'like a total that has not moved at all. Switch to ISBN-10 for the ' +
        'version with no blind spot.'
      : '<strong>Catches</strong> every single mistyped digit, and every adjacent ' +
        'transposition <em>except</em> <code>09</code> and <code>90</code>, ' +
        'which slip through for the same reason, counting to ten. Switch to ' +
        'ISBN-10 for the version with no exceptions.';
  }

  /* =================================================================== */
  /* Export                                                               */

  function exportTag(which) {
    if (which === 'single') {
      return single.flips.length ? 'flip' + single.flips.slice().sort().join('_') : 'clean';
    }
    if (which === 'grid') {
      return grid.flips.length
        ? 'flip' + grid.flips.map(function (f) { return (f.r + 1) + 'x' + (f.c + 1); }).join('_')
        : 'clean';
    }
    if (which === 'checksum') {
      return cs.bytes.some(function (b, i) { return b !== cs.original[i]; }) ? 'corrupted' : 'clean';
    }
    return dg.scheme + (dg.swapped === null ? '-clean' : '-swap' + dg.swapped);
  }

  /* =================================================================== */
  /* Wiring                                                               */

  function renderAll() {
    renderSingle();
    renderGrid();
    renderChecksum();
    renderDigit();
  }

  function bind() {
    $('single-reset').addEventListener('click', function () {
      single.flips = []; renderSingle();
    });
    $('single-one').addEventListener('click', function () {
      single.flips = [2]; renderSingle();
    });
    $('single-two').addEventListener('click', function () {
      single.flips = [2, 5]; renderSingle();
    });

    $('grid-reset').addEventListener('click', function () {
      grid.flips = []; renderGrid();
    });
    $('grid-one').addEventListener('click', function () {
      grid.flips = [{ r: 3, c: 5 }]; renderGrid();
    });
    $('grid-two').addEventListener('click', function () {
      grid.flips = [{ r: 1, c: 2 }, { r: 5, c: 6 }]; renderGrid();
    });
    $('grid-rect').addEventListener('click', function () {
      grid.flips = [{ r: 2, c: 1 }, { r: 2, c: 6 }, { r: 6, c: 1 }, { r: 6, c: 6 }];
      renderGrid();
    });
    $('grid-correct').addEventListener('click', function () {
      var res = P.checkGrid(gridReceived(), grid.parity);
      if (res.verdict === 'located') {
        toggleGrid(res.located.r, res.located.c);
      }
    });

    $('csmsg').addEventListener('input', function () {
      cs.text = this.value;
      csReset();
      renderChecksum();
    });
    $('cs-reset').addEventListener('click', function () {
      csReset(); renderChecksum();
    });
    $('cs-swap').addEventListener('click', function () {
      /* Pick two positions holding different characters, or the swap is a
       * no-op and the demonstration silently fails. */
      var i = -1, j = -1;
      for (var a = 0; a < cs.bytes.length && i === -1; a++) {
        for (var b = a + 1; b < cs.bytes.length; b++) {
          if (cs.bytes[a] !== cs.bytes[b]) { i = a; j = b; break; }
        }
      }
      if (i === -1) { cs.note = 'Every character is the same, nothing to swap.'; }
      else {
        cs.bytes = S.transpose(cs.bytes, i, j);
        cs.note = 'Swapped positions ' + (i + 1) + ' and ' + (j + 1) + '.';
      }
      renderChecksum();
    });
    $('cs-change').addEventListener('click', function () {
      if (!cs.bytes.length) return;
      var i = Math.min(3, cs.bytes.length - 1);
      cs.bytes = cs.bytes.slice();
      cs.bytes[i] = (cs.bytes[i] + 1) & 0xFF;
      cs.note = 'Changed the character at position ' + (i + 1) + '.';
      renderChecksum();
    });

    Array.prototype.forEach.call(
      document.querySelectorAll('input[name="scheme"]'),
      function (radio) {
        radio.addEventListener('change', function () {
          if (!this.checked) return;
          dg.scheme = this.value;
          dgReset();
          renderDigit();
        });
      }
    );
    $('digit-reset').addEventListener('click', function () {
      dgReset(); renderDigit();
    });

    Array.prototype.forEach.call(
      document.querySelectorAll('[data-export]'),
      function (btn) {
        btn.addEventListener('click', function () {
          var which = this.getAttribute('data-export');
          var fmt = this.getAttribute('data-fmt');
          var svg = svgs[which];
          if (!svg) return;
          var prefix = 'parity-checksum-' + which;
          if (fmt === 'svg') X.downloadSVG(svg, exportTag(which), prefix);
          else X.downloadPNG(svg, exportTag(which), prefix, 2);
        });
      }
    );
  }

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    renderAll();
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
