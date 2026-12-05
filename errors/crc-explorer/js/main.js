/* CRC Explorer, state, rendering, wiring. */
(function (root) {
  'use strict';

  var EC = root.EC;
  var CRC = EC.CRC, Steps = EC.Steps, Draw = EC.Draw, X = EC.Export;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  var $ = function (id) { return document.getElementById(id); };
  var svgs = {};

  var state = {
    message: 'G0LFT',
    params: null,
    presetId: 'crc8',
    corrupted: null,      /* bytes, or null when clean */
    lastAction: '',
    step: 0,
    playing: false,
    timer: null
  };

  function params() { return state.params; }
  function cleanBytes() { return CRC.toBytes(state.message); }
  function workingBytes() { return state.corrupted || cleanBytes(); }

  /* ---- number parsing ---------------------------------------------------
   * Accepts 0x1021, 1021h or plain hex. Anything unreadable is rejected
   * rather than silently coerced to zero, which would look like a working
   * CRC of a different polynomial. */
  function parseNum(text, fallback) {
    var s = String(text).trim().replace(/^0x/i, '').replace(/h$/i, '');
    if (!/^[0-9a-f]+$/i.test(s)) return fallback;
    var v = parseInt(s, 16);
    return isFinite(v) ? (v >>> 0) : fallback;
  }

  /* =================================================================== */
  /* 1. Setup                                                             */

  function loadPreset(id) {
    var p = CRC.preset(id);
    if (!p) return;
    state.presetId = id;
    state.params = {
      width: p.width, poly: p.poly, init: p.init,
      refin: p.refin, refout: p.refout, xorout: p.xorout
    };
    syncParamInputs();
    $('preset-use').textContent = p.use;
  }

  function syncParamInputs() {
    var p = params();
    $('p-width').value = p.width;
    $('p-poly').value = CRC.hex(p.poly, p.width);
    $('p-init').value = CRC.hex(p.init, p.width);
    $('p-xorout').value = CRC.hex(p.xorout, p.width);
    $('p-refin').checked = p.refin;
    $('p-refout').checked = p.refout;
  }

  function readParamInputs() {
    var w = parseInt($('p-width').value, 10);
    if (!(w >= 3 && w <= 32)) w = params().width;
    var mask = CRC.maskOf(w);
    state.params = {
      width: w,
      poly: parseNum($('p-poly').value, params().poly) & mask,
      init: parseNum($('p-init').value, params().init) & mask,
      xorout: parseNum($('p-xorout').value, params().xorout) & mask,
      refin: $('p-refin').checked,
      refout: $('p-refout').checked
    };
  }

  /* Does the current parameter set still match a catalogue entry? If so the
   * published vector can be shown as a live check the reader can verify. */
  function matchingPreset() {
    var p = params();
    for (var i = 0; i < CRC.PRESETS.length; i++) {
      var q = CRC.PRESETS[i];
      if (q.width === p.width && q.poly === p.poly && q.init === p.init &&
          q.refin === p.refin && q.refout === p.refout && q.xorout === p.xorout) return q;
    }
    return null;
  }

  function renderSetup() {
    var p = params();
    var clean = CRC.compute(cleanBytes(), p);
    var now = CRC.compute(workingBytes(), p);
    var differs = state.corrupted && now !== clean;

    $('value-readout').className = 'verdict ' + (state.corrupted ? (differs ? 'caught' : 'missed') : 'ok');
    $('value-readout').innerHTML =
      '<strong>Check value ' + CRC.hex(now, p.width) + '</strong> ' +
      '<span>' + CRC.bin(now, p.width) + '</span>';

    var q = matchingPreset();
    if (q) {
      var vector = CRC.computeText('123456789', p);
      $('vector-note').innerHTML =
        'These parameters are <strong>' + q.name + '</strong>. Its published ' +
        'check value, the CRC of the ASCII string <code>123456789</code>, is ' +
        CRC.hex(q.check, q.width) + ', and this tool computes ' +
        CRC.hex(vector, p.width) +
        (vector === q.check ? '. They agree.' : '. <strong>They do not agree.</strong>');
    } else {
      $('vector-note').innerHTML =
        'These parameters do not match any catalogue entry, so there is no ' +
        'published vector to check against. CRC-12, CRC-16 and CRC-32 each have ' +
        'several incompatible definitions in circulation under the same name, ' +
        'which is why every preset here is named for its full parameter set ' +
        'rather than its width.';
    }
  }

  /* =================================================================== */
  /* 2 & 3. Division and register, from one step model                    */

  function model() { return Steps.build(workingBytes(), params()); }

  function renderDivision(m) {
    var p = params();
    var cw = 15, rowH = 19, left = 116, top = 18;
    var cols = m.dividend.length;
    var shown = m.steps.slice(0, state.step).filter(function (s) { return s.xored; });
    var rows = shown.length;
    var w = left + cols * cw + 24;
    var h = top + (rows + 3) * rowH + 34;
    var svg = Draw.svgRoot(w, h);

    function bitRow(y, bits, from, labelText, fill, faded) {
      if (labelText) Draw.label(svg, labelText, left - 10, y + 12, 'end', 9, C.inkSoft);
      for (var i = 0; i < bits.length; i++) {
        var col = (from || 0) + i;
        Draw.text(svg, String(bits[i]), {
          x: left + col * cw + cw / 2, y: y + 13, 'text-anchor': 'middle',
          'font-family': MONO, 'font-size': 12,
          'font-weight': faded ? 400 : 600,
          fill: faded ? C.rule : (fill || C.ink)
        });
      }
    }

    /* The dividend: message bits, then the appended zeros that make the
     * remainder come out as the check value. */
    bitRow(top, m.dividend.slice(0, m.msgBits), 0, 'message', C.ink);
    bitRow(top, m.dividend.slice(m.msgBits), m.msgBits, null, C.accent);
    Draw.label(svg, '+ ' + p.width + ' zeros', left + m.msgBits * cw + 2, top - 4,
      'start', 8, C.accent);

    Draw.el('line', {
      x1: left - 4, y1: top + rowH - 2, x2: left + cols * cw, y2: top + rowH - 2,
      stroke: C.rule, 'stroke-width': 1
    }, svg);

    /* One row per XOR performed so far. */
    var y = top + rowH;
    shown.forEach(function (s, k) {
      bitRow(y, m.generator, s.index, k === 0 ? 'generator' : null, C.error);
      Draw.label(svg, 'step ' + (s.index + 1), left + (s.index + p.width + 1) * cw + 4,
        y + 13, 'start', 8, C.inkSoft);
      y += rowH;
    });

    /* Working remainder as it stands at the current step. */
    Draw.el('line', {
      x1: left - 4, y1: y + 2, x2: left + cols * cw, y2: y + 2,
      stroke: C.rule, 'stroke-width': 1
    }, svg);

    var partial = partialWork(m, state.step);
    bitRow(y + 4, partial, 0, 'working', C.ink);

    /* Once complete, the last `width` bits are the remainder. */
    if (state.step >= m.steps.length) {
      var rx = left + (cols - p.width) * cw;
      Draw.el('rect', {
        x: rx - 2, y: y + 2, width: p.width * cw + 4, height: rowH,
        fill: 'none', stroke: C.good, 'stroke-width': 1.6, rx: 3
      }, svg);
      Draw.label(svg, 'remainder = ' + CRC.hex(m.remainder, p.width),
        rx - 2, y + rowH + 18, 'start', 10, C.good);
    }

    svgs.division = mountInto('division-figure', svg);
  }

  /* Replay the division to an arbitrary step, so stepping backwards works
   * without keeping a full snapshot per step. */
  function partialWork(m, upto) {
    var p = params();
    var work = m.dividend.slice();
    for (var i = 0; i < upto && i < m.steps.length; i++) {
      if (work[i] === 1) {
        for (var j = 0; j <= p.width; j++) work[i + j] ^= m.generator[j];
      }
    }
    return work;
  }

  function renderRegister(m) {
    var p = params();
    var size = Math.max(16, Math.min(30, 520 / p.width));
    var left = 116, top = 44;
    var w = left + p.width * size + 150;
    var h = top + size + 74;
    var svg = Draw.svgRoot(w, h);

    var idx = Math.min(state.step, m.steps.length) - 1;
    var s = idx >= 0 ? m.steps[idx] : null;
    var reg = s ? s.register : (p.init & CRC.maskOf(p.width));

    /* No "register" caption on this row: it collides with the outgoing-bit
     * indicator to its left, and the section heading already says what this
     * is. Taps sit where the generator has set bits, the same 1s shown in the
     * division's generator row. */
    for (var i = 0; i < p.width; i++) {
      var bitPos = p.width - 1 - i;
      var value = (reg >>> bitPos) & 1;
      var tap = (p.poly >>> bitPos) & 1;
      Draw.bitCell(svg, left + i * size, top, size - 3, value,
        tap ? 'parity' : 'plain', null);
      if (tap) {
        Draw.text(svg, '⊕', {
          x: left + i * size + (size - 3) / 2, y: top - 6, 'text-anchor': 'middle',
          'font-size': 11, fill: C.accent
        });
      }
    }

    Draw.label(svg, 'XOR taps at the generator’s set bits', left, top - 22, 'start', 9, C.accent);

    /* The bit leaving on the left, and the message bit arriving on the right. */
    if (s) {
      Draw.text(svg, '← ' + s.msb, {
        x: left - 58, y: top + size * 0.65, 'font-family': MONO, 'font-size': 12,
        fill: s.msb ? C.error : C.inkSoft
      });
      Draw.text(svg, s.fed + ' →', {
        x: left + p.width * size + 8, y: top + size * 0.65,
        'font-family': MONO, 'font-size': 12, fill: C.ink
      });
      Draw.label(svg, 'in', left + p.width * size + 8, top - 6, 'start', 8, C.inkSoft);
      Draw.label(svg, 'out', left - 58, top - 6, 'start', 8, C.inkSoft);

      Draw.text(svg,
        'decision ' + s.msb + ' ⊕ ' + s.fed + ' = ' + s.decision +
        (s.decision ? '  → XOR the generator in' : '  → shift only'), {
        x: left, y: top + size + 22, 'font-size': 11,
        fill: s.decision ? C.error : C.inkSoft
      });
    } else {
      Draw.text(svg, 'Starts at zero: this is the raw division. Step forward to clock the message in.', {
        x: left, y: top + size + 22, 'font-size': 11, fill: C.inkSoft
      });
    }

    Draw.text(svg, CRC.hex(reg, p.width) + '   ' + CRC.bin(reg, p.width), {
      x: left, y: top + size + 44, 'font-family': MONO, 'font-size': 12, fill: C.ink
    });

    svgs.register = mountInto('register-figure', svg);
  }

  /* =================================================================== */
  /* 4. Corruption laboratory                                             */

  function renderLab() {
    var p = params();
    var clean = cleanBytes(), now = workingBytes();
    var bits = now.length * 8;
    var cw = Math.max(11, Math.min(17, 640 / Math.max(1, bits)));
    var left = 78, top = 34, rowH = 22;
    var w = left + bits * cw + 20;
    var h = top + rowH * 2 + 34;
    var svg = Draw.svgRoot(w, h);

    Draw.label(svg, 'sent', left - 10, top + 14, 'end', 9, C.inkSoft);
    Draw.label(svg, 'received', left - 10, top + rowH + 14, 'end', 9, C.inkSoft);

    for (var i = 0; i < bits; i++) {
      var a = CRC.getBit(clean, i, false);
      var b = CRC.getBit(now, i, false);
      var flipped = a !== b;

      Draw.text(svg, String(a), {
        x: left + i * cw + cw / 2, y: top + 14, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 11, fill: C.inkSoft
      });

      if (flipped) {
        Draw.el('rect', {
          x: left + i * cw, y: top + rowH, width: cw - 1, height: rowH - 2,
          fill: C.errorWash
        }, svg);
      }
      var cell = Draw.text(svg, String(b), {
        x: left + i * cw + cw / 2, y: top + rowH + 14, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 11,
        'font-weight': flipped ? 700 : 400,
        fill: flipped ? C.error : C.ink
      });
      cell.style.cursor = 'pointer';
      (function (pos) {
        cell.addEventListener('click', function () { flipLabBit(pos); });
      })(i);

      /* Byte boundaries, so a burst's extent is readable. */
      if (i % 8 === 0 && i > 0) {
        Draw.el('line', {
          x1: left + i * cw - 0.5, y1: top - 2, x2: left + i * cw - 0.5, y2: top + rowH * 2,
          stroke: C.grid, 'stroke-width': 1
        }, svg);
      }
    }

    svgs.lab = mountInto('lab-figure', svg);
    updateLabVerdict();
  }

  function flipLabBit(pos) {
    var b = workingBytes().slice();
    CRC.flipBit(b, pos, false);
    state.corrupted = b;
    state.lastAction = 'flip' + pos;
    renderAll();
  }

  function updateLabVerdict() {
    var p = params();
    var clean = CRC.compute(cleanBytes(), p);
    var now = CRC.compute(workingBytes(), p);
    var diff = 0, a = cleanBytes(), b = workingBytes();
    for (var i = 0; i < a.length * 8; i++) {
      if (CRC.getBit(a, i, false) !== CRC.getBit(b, i, false)) diff++;
    }

    if (!state.corrupted || diff === 0) {
      Draw.PALETTE;
      setVerdict('ok', 'Nothing corrupted yet',
        'Click a received bit, drag the burst controls, or craft an undetectable error.');
    } else if (now !== clean) {
      setVerdict('caught', 'Error detected',
        diff + ' bit' + (diff > 1 ? 's' : '') + ' changed, the check value moved from ' +
        CRC.hex(clean, p.width) + ' to ' + CRC.hex(now, p.width) + '.');
    } else {
      setVerdict('missed', 'Not detected',
        diff + ' bits are wrong and the check value is unchanged at ' +
        CRC.hex(clean, p.width) + '. This error pattern is a multiple of the ' +
        'generator, the blind spot has structure, and it can be constructed ' +
        'to order.');
    }

    /* The burst guarantee is not a property of the degree alone. It needs the
     * generator to have a non-zero constant term, because the argument is
     * "G cannot divide x^i·B(x) when deg B < deg G", and that step assumes
     * gcd(G, x) = 1. The polynomial here is a free text field, so a reader can
     * type 06 and falsify a printed "always" in thirty seconds. Say when the
     * guarantee applies rather than asserting it unconditionally. */
    var hasConstantTerm = (p.poly & 1) === 1;
    $('lab-catches').innerHTML = (hasConstantTerm
      ? '<strong>Guaranteed</strong> to detect every burst of length ≤ ' + p.width +
        ', the generator’s degree. Not usually, always. ' +
        (p.refin ? 'With <em>Reflect in</em> set, a burst means bits next to each other ' +
          'as they are sent, low bit of each byte first, which is not the order ' +
          'drawn above, so a run of flips that looks short here may not be. ' : '')
      : '<strong>No burst guarantee with this generator, it ends in a 0.</strong> ' +
        'The guarantee works because a short burst is always too small to ' +
        'divide by the generator exactly. That argument needs the generator’s ' +
        'last bit to be a 1. This one ends in 0, which makes it a shorter ' +
        'generator with a shift bolted on, and bursts landing far enough to ' +
        'the left fall through the gap. Every CRC in the catalogue ends in a 1, ' +
        'for exactly this reason. ') +
      '<strong>Blind to</strong> exactly those error patterns that are multiples ' +
      'of the generator. ' +
      '<strong>Not a security mechanism:</strong> a CRC is linear, so anyone can ' +
      'modify a message and repair the check value. It protects against noise, ' +
      'never against intent.';
  }

  function setVerdict(kind, headline, detail) {
    var box = $('lab-verdict');
    box.className = 'verdict ' + kind;
    box.innerHTML = '<strong>' + headline + '</strong> <span>' + detail + '</span>';
  }

  /* =================================================================== */

  function mountInto(id, svg) {
    var host = $(id);
    host.innerHTML = '';
    host.appendChild(svg);
    return svg;
  }

  function renderAll() {
    var m = model();
    var maxStep = m.steps.length;
    if (state.step > maxStep) state.step = maxStep;

    renderSetup();
    renderDivision(m);
    renderRegister(m);
    renderLab();

    $('step-count').textContent = 'step ' + state.step + ' of ' + maxStep;

    var bits = workingBytes().length * 8;
    var pos = $('burst-pos');
    var len = parseInt($('burst-len').value, 10);
    pos.max = Math.max(0, bits - len);
    $('burst-len').max = Math.max(1, bits);
    $('burst-out').textContent = len;
    $('pos-out').textContent = pos.value;
  }

  /* ---- stepping --------------------------------------------------------- */

  function setStep(n) {
    var maxStep = model().steps.length;
    state.step = Math.max(0, Math.min(maxStep, n));
    renderAll();
  }

  function stopPlaying() {
    state.playing = false;
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
    $('step-play').textContent = '▶ Play';
  }

  function togglePlay() {
    if (state.playing) { stopPlaying(); return; }
    var maxStep = model().steps.length;
    if (state.step >= maxStep) state.step = 0;
    state.playing = true;
    $('step-play').textContent = '❚❚ Pause';
    state.timer = setInterval(function () {
      if (state.step >= model().steps.length) { stopPlaying(); return; }
      setStep(state.step + 1);
    }, 260);
  }

  /* =================================================================== */

  function exportTag() {
    var bits = [state.presetId || 'custom'];
    if (state.lastAction) bits.push(state.lastAction);
    return bits.join('-');
  }

  function bind() {
    var sel = $('preset');
    CRC.PRESETS.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.name;
      sel.appendChild(o);
    });
    sel.value = state.presetId;
    sel.addEventListener('change', function () {
      loadPreset(this.value);
      state.step = 0;
      stopPlaying();
      renderAll();
    });

    ['p-width', 'p-poly', 'p-init', 'p-xorout'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        readParamInputs();
        state.step = 0;
        stopPlaying();
        renderAll();
      });
    });
    ['p-refin', 'p-refout'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        readParamInputs();
        renderAll();
      });
    });

    $('message').addEventListener('input', function () {
      state.message = this.value;
      state.corrupted = null;
      state.lastAction = '';
      state.step = 0;
      stopPlaying();
      renderAll();
    });

    $('step-fwd').addEventListener('click', function () { stopPlaying(); setStep(state.step + 1); });
    $('step-back').addEventListener('click', function () { stopPlaying(); setStep(state.step - 1); });
    $('step-end').addEventListener('click', function () { stopPlaying(); setStep(model().steps.length); });
    $('step-reset').addEventListener('click', function () { stopPlaying(); setStep(0); });
    $('step-play').addEventListener('click', togglePlay);

    $('burst-len').addEventListener('input', function () { renderAll(); });
    $('burst-pos').addEventListener('input', function () { renderAll(); });

    $('lab-reset').addEventListener('click', function () {
      state.corrupted = null;
      state.lastAction = '';
      renderAll();
    });

    $('lab-burst').addEventListener('click', function () {
      var len = parseInt($('burst-len').value, 10);
      var pos = parseInt($('burst-pos').value, 10);
      state.corrupted = CRC.applyBurst(cleanBytes(), params(), pos, len, null);
      state.lastAction = 'burst' + len + 'at' + pos;
      renderAll();
    });

    $('lab-craft').addEventListener('click', function () {
      var got = CRC.craftUndetectable(cleanBytes(), params(), null);
      if (!got) {
        setVerdict('partial', 'Message too short',
          'Crafting a multiple of the generator needs at least ' +
          (params().width + 1) + ' bits to work with. Lengthen the message.');
        return;
      }
      state.corrupted = got.bytes;
      state.lastAction = 'crafted-at' + got.offset;
      renderAll();
    });

    $('toggle-fec').addEventListener('click', function () {
      var body = $('fec-body');
      var open = body.hasAttribute('hidden');
      if (open) body.removeAttribute('hidden'); else body.setAttribute('hidden', '');
      this.textContent = open ? 'hide' : 'show';
      this.setAttribute('aria-expanded', String(open));
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (btn) {
      btn.addEventListener('click', function () {
        var which = this.getAttribute('data-export');
        var svg = svgs[which];
        if (!svg) return;
        var prefix = 'crc-' + which;
        if (this.getAttribute('data-fmt') === 'svg') X.downloadSVG(svg, exportTag(), prefix);
        else X.downloadPNG(svg, exportTag(), prefix, 2);
      });
    });

    /* Scrolling past a slider must not silently rewrite it. */
    Array.prototype.forEach.call(
      document.querySelectorAll('input[type="range"], input[type="number"]'),
      function (input) {
        input.addEventListener('wheel', function (ev) { ev.preventDefault(); },
          { passive: false });
      }
    );
  }

  document.addEventListener('DOMContentLoaded', function () {
    loadPreset('crc8');
    bind();
    renderAll();
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
