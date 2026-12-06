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
    /* House style: a bold verdict heading is a sentence, so it ends with a
     * full stop before the sentence that follows it. */
    if (!/[.!?]$/.test(headline)) headline += '.';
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

    /* Each row in its own group, so the figure exporter can print one SENT row
     * above two received rows (data-row="sent"). */
    function row(y, bits, labelText, interactive) {
      var g = Draw.el('g', { 'data-row': interactive ? 'received' : 'sent' }, svg);
      Draw.label(g, labelText, left - 12, y + size * 0.62, 'end', 10, C.inkSoft);
      bits.forEach(function (b, i) {
        var isParity = i === 7;
        var flipped = interactive && single.flips.indexOf(i) !== -1;
        var state = flipped ? 'flipped' : (isParity ? 'parity' : 'plain');
        Draw.bitCell(g, left + i * size, y, size - 4, b, state,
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
    /* Said in words, and coloured by outcome: green only when the check is
     * right about the message, red when errors got through unseen. */
    var nf = single.flips.length;
    var outcome = !res.even ? res.ones + ' ones: odd, error detected'
      : nf === 0 ? res.ones + ' ones: even, check passes'
      : res.ones + ' ones: even, check passes, ' + nf + ' errors missed';
    Draw.label(svg, outcome, left, top + size * 2 + gapY + 34, 'start', 11,
      !res.even ? C.good : (nf === 0 ? C.good : C.error));

    svgs.single = mount('single-figure', svg);
    updateSingleVerdict(res);
  }

  function updateSingleVerdict(res) {
    var n = single.flips.length;
    if (n === 0) {
      verdict('single-verdict', 'ok', 'No error detected', 'There is no error.');
    } else if (res.detected) {
      verdict('single-verdict', 'caught', 'Error detected',
        (n === 1 ? 'One bit is flipped' : n + ' bits are flipped') +
        ', and an odd number of flips breaks even parity.');
    } else {
      verdict('single-verdict', 'missed', 'No error detected',
        'But ' + n + ' bits are wrong. An even number of flips restores even ' +
        'parity, and the check passes on corrupted data.');
    }

    $('single-catches').innerHTML =
      '<strong>Catches</strong> any <em>odd</em> number of errors. ' +
      '<strong>Blind to</strong> every <em>even</em> number. ' +
      'A parity bit is often said to detect single-bit errors. That undersells ' +
      'it, and it hides the pattern of what gets through.';
  }

  function toggleSingle(i) {
    var at = single.flips.indexOf(i);
    if (at === -1) single.flips.push(i); else single.flips.splice(at, 1);
    renderSingle();
  }

  /* =================================================================== */
  /* 2. Two-dimensional parity                                            */

  var grid = {
    data: P.defaultGrid(),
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
    var h = top + size * (n + 1) + 34;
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

    /* Ambiguity is shown, not described: every candidate intersection marked.
     * The ? sits in the cell's top-left corner, clear of the bit, which stays
     * readable (it used to be drawn on top of the digit). The flipped-bit tick
     * has the top-right corner, so the two marks never collide. */
    if (res.verdict === 'ambiguous') {
      res.candidates.forEach(function (p) {
        Draw.text(svg, '?', {
          x: left + p.c * size + 2.5, y: top + p.r * size + 11,
          'text-anchor': 'start', 'font-family': MONO, 'font-size': 11,
          'font-weight': 700, fill: C.error, 'data-candidate': p.r + ',' + p.c
        });
      });
    }

    /* Errors that every check missed: join them, and say so in the drawing, so
     * an exported panel shows what happened without a caption. */
    if (res.verdict === 'clean' && grid.flips.length > 0) {
      var rs = grid.flips.map(function (f) { return f.r; });
      var cs2 = grid.flips.map(function (f) { return f.c; });
      /* The rectangle runs in the gaps between cells, round the outside of
       * the four errors, so it never crosses a digit. */
      var x0 = left + Math.min.apply(null, cs2) * size - 1.5;
      var x1 = left + Math.max.apply(null, cs2) * size + size - 1.5;
      var y0 = top + Math.min.apply(null, rs) * size - 1.5;
      var y1 = top + Math.max.apply(null, rs) * size + size - 1.5;
      Draw.el('rect', {
        x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0),
        fill: 'none', stroke: C.error, 'stroke-width': 1.6, 'stroke-dasharray': '5 4'
      }, svg);
      Draw.label(svg, 'all checks pass, ' + grid.flips.length + ' errors missed',
        left, top + (n + 1) * size + 16, 'start', 11, C.error);
    }

    svgs.grid = mount('grid-figure', svg);
    updateGridVerdict(res);
  }

  function updateGridVerdict(res) {
    var n = grid.flips.length;
    $('grid-correct').disabled = res.verdict !== 'located';

    if (res.verdict === 'clean' && n === 0) {
      verdict('grid-verdict', 'ok', 'No error detected', 'There is no error.');
    } else if (res.verdict === 'clean') {
      verdict('grid-verdict', 'missed', 'Every check passes',
        n + ' bits are wrong. An even number of errors in every row and column ' +
        'cancels in both directions at once, so no check fails. Four errors at ' +
        'the corners of a rectangle are the smallest pattern that does this, ' +
        'and it is the shape of the blind spot.');
    } else if (res.verdict === 'located') {
      verdict('grid-verdict', 'caught', 'Error located at row ' +
        (res.located.r + 1) + ', column ' + (res.located.c + 1),
        (n === 1
          ? 'One row fails and one column fails. They cross at the damaged bit, ' +
            'and once it has been found it can be flipped back.'
          : 'One row fails and one column fails, which is what one error looks like. ' +
            'With ' + n + ' bits wrong it is not one error. The crossing may be a ' +
            'bit that was never damaged, and correcting it would make things worse.'));
    } else if (res.verdict === 'ambiguous') {
      verdict('grid-verdict', 'partial', 'Error detected, but not located',
        P.describeAmbiguous(res.failRows.length, res.failCols.length, res.candidates.length));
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
      'So the grid can repair one error with nobody asked for a repeat. It ' +
      'costs ' + P.PARITY_BITS + ' extra bits to do it, and it works only when ' +
      'there is exactly one error.';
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
    /* Left margin clears the longest row label, "number the computer stores
     * for each character", with room to spare. A label flush against x=0
     * clips under other fonts. */
    var colW = 30, left = 232, top = 22;
    var n = cs.bytes.length;
    var w = Math.max(490, left + colW * n + 20);
    var h = top + 128;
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
    /* The number a computer stores for each character (A is 65), in decimal:
     * the sums below are sums of these. */
    line(top + 42, cs.bytes.map(function (b) { return String(b); }),
      'number the computer stores for each character', true);
    /* The weight each position is multiplied by in the weighted sum, so a
     * reader can check 4323 and 4309 by hand. */
    Draw.label(svg, 'weight', left - 12, top + 62, 'end', 9, C.inkSoft);
    cs.bytes.forEach(function (_, i) {
      Draw.label(svg, '×' + (i + 1), left + i * colW + (colW - 2) / 2, top + 62,
        'middle', 9, C.accent);
    });

    /* Whole sums, not wrapped to 8 bits, so the numbers are the sums of the
     * codes printed above them (the 8-bit versions behave the same way, and
     * the tests check both). The one's-complement sum is left out: a reader
     * is never told what it is. */
    var schemes = [
      ['plain sum', S.simpleWhole(cs.original), S.simpleWhole(cs.bytes)],
      ['sum weighted by position', S.weightedWhole(cs.original), S.weightedWhole(cs.bytes)]
    ];

    var y0 = top + 92;
    var corrupted = changed.some(Boolean);
    Draw.label(svg, 'sent', left + 118, y0 - 12, 'middle', 9, C.inkSoft);
    Draw.label(svg, 'received', left + 196, y0 - 12, 'middle', 9, C.inkSoft);

    schemes.forEach(function (row, i) {
      var y = y0 + i * 19;
      var noticed = row[1] !== row[2];
      Draw.label(svg, row[0], left - 12, y, 'end', 10, C.ink);
      Draw.text(svg, String(row[1]), {
        x: left + 118, y: y, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 12, fill: C.inkSoft
      });
      Draw.text(svg, String(row[2]), {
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
    /* Drawn larger on screen than its own units, because its type (9 to 12
     * units) was too small to read comfortably. The scale is a stylesheet rule
     * on the host, so the SVG itself, its exports and Figure 3A, which is
     * measured from it, are unchanged. */
    $('checksum-figure').style.setProperty('--fig-w', w);

    var dirty = changed.some(Boolean);
    $('cs-catches').innerHTML = !dirty
      ? '<strong>Try it.</strong> Swap two characters and watch which schemes notice.'
      : cs.note + ' <strong>A sum sees <em>what</em> was sent, never <em>in what ' +
        'order</em>.</strong> Weighting each character by its position fixes that. ' +
        'In the whole sums shown here it catches every swap of two different ' +
        'characters. A real checksum often keeps only the last 8 bits of the ' +
        'total, and then a few rare swaps get through again.';
  }

  /* =================================================================== */
  /* 4. Check digits                                                      */

  var dg = { scheme: 'isbn13', digits: null, original: null, swapped: null, same: false };

  function dgReset() {
    var src = dg.scheme === 'isbn13' ? D.SAMPLES.isbn13
            : dg.scheme === 'isbn10' ? D.SAMPLES.isbn10
            : D.SAMPLES.card;
    dg.digits = D.digitsOf(src);
    dg.original = dg.digits.slice();
    dg.swapped = null;
    dg.same = false;
  }
  dgReset();

  function dgValidate(digits) {
    return dg.scheme === 'isbn13' ? D.isbn13.validate(digits)
         : dg.scheme === 'isbn10' ? D.isbn10.validate(digits)
         : D.luhn.validate(digits);
  }

  function renderDigit() {
    var colW = 34, left = 80, top = 66;
    var n = dg.digits.length;
    /* ISBN-10 is the narrowest number here but carries the longest caption,
     * so the floor is set by the text rather than by the digits. */
    var w = Math.max(dg.scheme === 'isbn10' ? 480 : 440, left + colW * n + 24 +
      (dg.scheme === 'isbn13' ? 84 : 0));
    var h = top + (dg.scheme === 'isbn10' ? 112 : 96);
    var svg = Draw.svgRoot(w, h);

    /* Swapping a pair back by hand returns the number as sent: nothing has
     * moved, so there is no swap to report (it used to stay "not detected" in
     * red beside a number identical to the one sent). */
    if (dg.digits.every(function (d, i) { return d === dg.original[i]; }) && !dg.same) {
      dg.swapped = null;
    }

    /* What was sent, above what arrived, so a reader can see what moved. */
    Draw.label(svg, 'SENT', left - 12, 30, 'end', 9, C.inkSoft);
    dg.original.forEach(function (d, i) {
      Draw.text(svg, d === 10 ? 'X' : String(d), {
        x: left + i * colW + (colW - 3) / 2, y: 30, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 17, 'font-weight': 700, fill: C.accent
      });
    });

    var terms = dg.scheme === 'isbn13' ? D.isbn13.terms(dg.digits)
              : dg.scheme === 'isbn10' ? D.isbn10.terms(dg.digits)
              : D.luhn.terms(dg.digits);

    Draw.label(svg, 'weight', left - 12, top - 12, 'end', 9, C.inkSoft);
    Draw.label(svg, 'RECEIVED', left - 12, top + 20, 'end', 9, C.inkSoft);

    dg.digits.forEach(function (d, i) {
      var isCheck = i === n - 1;
      var moved = d !== dg.original[i];
      var x = left + i * colW;

      /* Weight or doubling indicator above each digit. */
      var t = terms[i];
      /* The check digit's weight is printed like the others where the scheme
       * gives it one (1 in both ISBNs); Luhn's check digit is simply added. */
      var note = isCheck ? (dg.scheme === 'luhn' ? 'chk' : '×1')
        : t ? (dg.scheme === 'luhn' ? (t.doubled ? '×2' : '×1') : '×' + t.weight)
        : '';
      Draw.label(svg, note, x + colW / 2, top - 12, 'middle', 9,
        (note !== 'chk' && note !== '×1') ? C.accent : C.inkSoft);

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

      /* The arrow under each gap is the button that swaps the two digits
       * either side of it. The arrow glyph takes the click itself, and a
       * transparent strip behind it, from the digits down to the arrow,
       * widens the target. The strips stay the only transparent rects in the
       * panel, in digit order: tools/export-figures.html clicks the twelfth
       * one to make Figure 3B, and strips the arrows from the print. */
      if (i < n - 1) {
        var hit = Draw.el('rect', {
          x: x + colW - 11, y: top - 4, width: 19, height: 56,
          fill: 'transparent', 'data-swap': i,
          role: 'button', 'aria-label': 'swap digits ' + (i + 1) + ' and ' + (i + 2)
        }, svg);
        var arrow = Draw.text(svg, '⇄', {
          x: x + colW - 1.5, y: top + 46, 'text-anchor': 'middle',
          'font-size': 16, 'font-weight': 700, fill: C.accent, 'data-swap': i
        });
        [hit, arrow].forEach(function (node) {
          node.style.cursor = 'pointer';
          (function (idx) {
            node.addEventListener('click', function () { swapDigits(idx); });
          })(i);
        });
      }
    });

    Draw.label(svg, dg.scheme === 'isbn13'
      ? 'ISBN-13: digits weighted 1 and 3 in turn, total must end in 0'
      : dg.scheme === 'isbn10'
      ? 'ISBN-10: digits weighted 10 down to 1, total must divide by 11, a prime'
      : 'Luhn: every second digit from the right doubled, total must end in 0',
      left, top + 66, 'start', 10, C.inkSoft);

    /* ISBN-13: the weighted total of each row, so a reader can see both end
     * in 0 and why the check is satisfied either way. */
    if (dg.scheme === 'isbn13') {
      var total = function (ds) {
        return ds.reduce(function (a, d, i) { return a + d * (i % 2 === 0 ? 1 : 3); }, 0);
      };
      var tx = left + n * colW + 10;
      var t0 = total(dg.original), t1 = total(dg.digits);
      Draw.text(svg, 'total ' + t0, { x: tx, y: 30, 'font-size': 12, 'font-weight': 600,
        fill: t0 % 10 === 0 ? C.accent : C.error });
      Draw.text(svg, 'total ' + t1, { x: tx, y: top + 21, 'font-size': 12, 'font-weight': 600,
        fill: t1 % 10 === 0 ? (dg.swapped !== null && !dg.same ? C.error : C.accent) : C.good });
    }

    /* The outcome goes in the drawing as well as under it, so that a figure
     * exported from this panel says what happened. */
    if (dg.same) {
      /* Two equal neighbours: the "swap" changed nothing, so there is nothing
       * for the check to detect and no miss to report. */
      Draw.text(svg, 'those two digits are the same, so the swap changes nothing', {
        x: left, y: top + 84, 'font-size': 12, 'font-weight': 700, fill: C.inkSoft });
    } else if (dg.swapped !== null) {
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
      /* Below the swap outcome, which also sits at top + 84. */
      var line = Draw.el('text', {
        x: left, y: top + (dg.swapped !== null ? 102 : 84), 'font-size': 10, fill: C.inkSoft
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
    /* One swap at a time. Each arrow starts again from the number as sent, so
     * the verdict, the totals and the explanation all describe the same single
     * swap. Swaps used to pile up: two in a row gave a verdict that tested both
     * and explained only the last ("Still valid, missed ... the check fails").
     * Pressing the same arrow again swaps the pair back. */
    if (dg.swapped === i && !dg.same) {
      dg.digits = dg.original.slice();
      dg.swapped = null;
      dg.same = false;
      renderDigit();
      return;
    }
    /* Swapping two equal digits changes nothing. Saying "swap not detected"
     * in red beside a "valid" verdict was a contradiction, so say so. */
    dg.same = dg.original[i] === dg.original[i + 1];
    dg.digits = dg.same ? dg.original.slice() : D.transposeAt(dg.original, i);
    dg.swapped = i;
    renderDigit();
  }

  function updateDigitVerdict() {
    var valid = dgValidate(dg.digits);
    var touched = dg.digits.some(function (d, i) { return d !== dg.original[i]; });

    if (!touched) {
      verdict('digit-verdict', 'ok', 'Valid',
        dg.same
          ? 'Those two digits are the same, so the swap changes nothing and there ' +
            'is nothing for the check to find. Try two different digits.'
          : 'The check digit agrees. Click an arrow under the digits to swap the ' +
            'two either side of it.');
    } else if (!valid) {
      verdict('digit-verdict', 'caught', 'Invalid, caught',
        'The swap changed the weighted total, so the check digit no longer ' +
        'agrees. A plain sum would not have noticed.' +
        (dg.scheme === 'isbn10'
          ? ' With ISBN-10 this is no accident. Because its total is divided by ' +
            '11, no swap of two different digits can get through.' : ''));
    } else if (dg.scheme === 'isbn10') {
      /* Unreachable: the mod-11 argument rules this out, and test/checks.js
       * confirms 0 misses in 729. Kept so a future change to the maths
       * announces itself rather than showing a caption for the wrong scheme. */
      verdict('digit-verdict', 'missed', 'Still valid. This should be impossible.',
        'ISBN-10 works modulo 11, a prime, and no transposition can survive ' +
        'that. Seeing this means the implementation has broken.');
    } else {
      verdict('digit-verdict', 'missed', 'Still valid, so the swap is missed.',
        'This is a real blind spot in the check, and the tool is working ' +
        'correctly. ' + (dg.scheme === 'isbn13'
          ? 'The ISBN-13 weights alternate between 1 and 3, so swapping two ' +
            'neighbours changes the total by twice the difference between them. ' +
            'When they differ by five, that is ten. ' +
            D.isbn13.explainSwap(dg.original, dg.swapped) +
            ' Try the same kind of swap under ISBN-10.'
          : 'Luhn doubles every second digit, and when the double is more than 9 ' +
            'it takes 9 off. A doubled 9 is 18, and taking 9 off leaves 9, the ' +
            'same as an undoubled 9. A doubled 0 is still 0. So swapping a 0 and ' +
            'a 9 leaves the total as it was. They are the only pair Luhn misses.'));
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
        'ISBN-10 weights its digits 10 down to 1 and divides the total by 11. ' +
        'Eleven is prime, so no two smaller numbers multiply to make it, and ' +
        'the shift can never come out as a whole number of elevens. No swap can ' +
        'hide. <strong>That is what the X is for.</strong> The check now has ' +
        'eleven possible values and only ten digits to write them in, so an ' +
        'eleventh symbol had to be invented. ISBN-13 became the book’s EAN-13 ' +
        'barcode number, which uses a mod-10 check with no X, and bought a ' +
        'blind spot with the change.'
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
        'which slip through for the same reason, counting to ten. The card ' +
        'number here is made up, and its ninth and tenth digits are a 9 and a ' +
        '0, so the arrow between them shows the miss. Switch to ISBN-10 for the ' +
        'version with no exceptions.';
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
      if (i === -1) { cs.note = 'Every character is the same, so there is nothing to swap.'; }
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
