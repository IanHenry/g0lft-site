/* FT8 Explorer, state, rendering, wiring. */
(function (root) {
  'use strict';

  var EC = root.EC;
  var L = EC.LDPC, CRC = EC.CRC14, Sy = EC.Symbols, W = EC.Waveform,
      Payloads = EC.Payloads, Draw = EC.Draw, X = EC.Export;
  var C = Draw.PALETTE, MONO = Draw.MONO;

  var $ = function (id) { return document.getElementById(id); };
  var svgs = {};

  var SR = 4000;           /* enough for 8 tones near 1000 Hz, and fast */
  var F0 = 1000;

  var state = { index: 0, snr: -15, offset: 0, model: null };

  function mount(id, svg) {
    var host = $(id);
    host.innerHTML = '';
    host.appendChild(svg);
    return svg;
  }

  function rng(seed) {
    var a = seed | 0;
    return function () {
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function gaussian(r) {
    var u = 0, v = 0;
    while (u === 0) u = r();
    while (v === 0) v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* ---- the whole pipeline, recomputed when anything changes -------------- */
  function build() {
    var p = Payloads[state.index];
    var bits77 = p.bits.split('').map(Number);
    var payload91 = CRC.appendCrc(bits77);
    var codeword = L.encode(payload91);
    var dataTones = Sy.bitsToSymbols(codeword);
    var tones = Sy.assemble(dataTones);

    var wave = W.synthesise(tones, SR, F0, 0.5);

    /* Noise referenced to a 2500 Hz band, as FT8 SNR is. */
    var sig = 0;
    for (var i = 0; i < wave.samples.length; i++) sig += wave.samples[i] * wave.samples[i];
    sig /= wave.samples.length;
    var sigma = Math.sqrt(sig * ((SR / 2) / 2500) / Math.pow(10, state.snr / 10));

    var r = rng(4242);
    var shift = state.offset * wave.nsps;
    var noisy = new Float64Array(wave.samples.length + Math.abs(shift) + wave.nsps);
    for (i = 0; i < noisy.length; i++) noisy[i] = sigma * gaussian(r);
    var base = Math.max(0, shift);
    for (i = 0; i < wave.samples.length; i++) noisy[base + i] += wave.samples[i];

    /* Receiver: demodulate from sample zero, so a non-zero offset really does
     * have to be found rather than being handed over. */
    var dem = W.demodulate(noisy, SR, F0, Sy.TOTAL_SYMBOLS + 8);
    var sync = Sy.findSync(dem.tones, 8);

    var start = Math.max(0, sync.offset);
    var alignedTones = dem.tones.slice(start, start + Sy.TOTAL_SYMBOLS);
    var alignedEnergies = dem.energies.slice(start, start + Sy.TOTAL_SYMBOLS);
    var dataEnergies = alignedEnergies.slice(7, 36).concat(alignedEnergies.slice(43, 72));

    var llr = W.softBits(dataEnergies, 40);
    var res = L.decode(llr, 50);
    var frame = res.bits.slice(0, 91);
    var crcCheck = CRC.checkFrame(frame);
    var correct = frame.join('') === payload91.join('');

    return {
      payload: p, bits77: bits77, payload91: payload91, codeword: codeword,
      dataTones: dataTones, tones: tones, wave: wave, noisy: noisy, sigma: sigma,
      dem: dem, sync: sync, alignedTones: alignedTones, dataEnergies: dataEnergies,
      llr: llr, result: res, crc: crcCheck, correct: correct
    };
  }

  /* ---- 1. pipeline ------------------------------------------------------- */

  function renderPipeline(m) {
    var stages = [
      { label: '77', sub: 'message', tag: 'source encoded' },
      { label: '91', sub: '+ CRC-14', tag: 'detection · part 1' },
      { label: '174', sub: 'LDPC', tag: 'correction · part 2' },
      { label: '58', sub: 'symbols', tag: 'Gray mapped' },
      { label: '79', sub: '+ Costas', tag: 'sync · part 3' }
    ];
    var boxW = 92, gap = 34, top = 34, boxH = 48;
    var w = 20 + stages.length * (boxW + gap), h = top + boxH + 62;
    var svg = Draw.svgRoot(w, h);

    stages.forEach(function (s, i) {
      var x = 14 + i * (boxW + gap);
      var accent = i === 1 || i === 2;
      Draw.el('rect', { x: x, y: top, width: boxW, height: boxH, rx: 4,
        fill: accent ? C.accentWash : C.paper,
        stroke: accent ? C.accent : C.rule, 'stroke-width': 1.6 }, svg);
      Draw.text(svg, s.label, { x: x + boxW / 2, y: top + 24, 'text-anchor': 'middle',
        'font-family': MONO, 'font-size': 17, 'font-weight': 700,
        fill: accent ? C.accent : C.ink });
      Draw.text(svg, s.sub, { x: x + boxW / 2, y: top + 39, 'text-anchor': 'middle',
        'font-size': 11, fill: C.inkSoft });
      Draw.text(svg, s.tag, { x: x + boxW / 2, y: top + boxH + 16, 'text-anchor': 'middle',
        'font-size': 10.5, fill: C.inkSoft });

      if (i < stages.length - 1) {
        var ax = x + boxW + 6, ay = top + boxH / 2;
        Draw.el('line', { x1: ax, y1: ay, x2: ax + gap - 14, y2: ay,
          stroke: C.rule, 'stroke-width': 1.6 }, svg);
        Draw.el('path', { d: 'M' + (ax + gap - 14) + ',' + ay + ' l-8,-4 l0,8 Z',
          fill: C.rule }, svg);
      }
    });

    Draw.label(svg, '79 symbols × 0.16 s = 12.64 seconds · 8 tones × 6.25 Hz = 50 Hz occupied',
      14, h - 12, 'start', 11, C.inkSoft);

    svgs.pipeline = mount('pipeline-figure', svg);
    $('message-note').textContent = m.payload.note;
  }

  /* ---- 2. waterfall ------------------------------------------------------ */

  function renderWaterfall(m) {
    var n = Sy.TOTAL_SYMBOLS;
    var cw = 9, rowH = 15, left = 46, top = 20;
    var w = left + n * cw + 20, h = top + 8 * rowH + 44;
    var svg = Draw.svgRoot(w, h);

    var energies = m.dem.energies.slice(Math.max(0, m.sync.offset),
                                       Math.max(0, m.sync.offset) + n);
    var peak = 0;
    energies.forEach(function (e) { e.forEach(function (v) { if (v > peak) peak = v; }); });
    if (peak <= 0) peak = 1;

    for (var t = 7; t >= 0; t--) {
      var y = top + (7 - t) * rowH;
      Draw.label(svg, String(t), left - 8, y + 11, 'end', 8, C.inkSoft);
      for (var s = 0; s < n; s++) {
        var e = energies[s] ? energies[s][t] / peak : 0;
        var shade = Math.max(0, Math.min(1, e));
        Draw.el('rect', { x: left + s * cw, y: y, width: cw - 1, height: rowH - 1,
          fill: C.ink, 'fill-opacity': (shade * 0.92).toFixed(3) }, svg);
      }
    }

    /* Mark the three Costas groups. */
    Sy.COSTAS_POSITIONS.forEach(function (pos) {
      Draw.el('rect', { x: left + pos * cw - 1, y: top - 4, width: 7 * cw,
        height: 8 * rowH + 8, fill: 'none', stroke: C.accent,
        'stroke-width': 1.2, 'stroke-dasharray': '3 2' }, svg);
    });

    Draw.label(svg, 'tone', 14, top - 6, 'start', 9, C.inkSoft);
    Draw.label(svg, 'time: 79 symbols, 12.64 seconds. Dashed: the Costas sync groups.',
      left, h - 12, 'start', 9, C.inkSoft);

    svgs.waterfall = mount('waterfall-figure', svg);

    var visible = m.snrVisible;
    $('channel-verdict').className = 'verdict ' + (m.correct ? 'caught' : 'missed');
    $('channel-verdict').innerHTML = m.correct
      ? '<strong>Decoded at ' + state.snr + ' dB</strong> <span>' +
        (state.snr <= -18
          ? 'The signal is faint in the waterfall above, and the message came ' +
            'back anyway.'
          : 'Still comfortably above the noise.') + '</span>'
      : '<strong>No decode at ' + state.snr + ' dB</strong> <span>Past the ' +
        'threshold. Nothing is reported, which is the point of the last panel.</span>';
  }

  /* ---- 3. sync ----------------------------------------------------------- */

  function renderSync(m) {
    var profile = m.sync.profile;
    var cw = 30, left = 52, top = 22, plotH = 92;
    var w = left + profile.length * cw + 20, h = top + plotH + 48;
    var svg = Draw.svgRoot(w, h);

    Draw.el('line', { x1: left, y1: top + plotH, x2: left + profile.length * cw,
      y2: top + plotH, stroke: C.rule, 'stroke-width': 1 }, svg);
    Draw.label(svg, 'sync', left - 10, top + plotH / 2, 'end', 9, C.inkSoft);

    profile.forEach(function (p, i) {
      var barH = (p.score / 21) * plotH;
      var best = p.offset === m.sync.offset;
      Draw.el('rect', { x: left + i * cw + 3, y: top + plotH - barH,
        width: cw - 6, height: Math.max(1, barH),
        fill: best ? C.good : C.grid, stroke: best ? C.good : C.rule,
        'stroke-width': 1 }, svg);
      if (p.offset % 2 === 0) {
        Draw.label(svg, String(p.offset), left + i * cw + cw / 2, top + plotH + 14,
          'middle', 8, C.inkSoft);
      }
      if (best) {
        Draw.text(svg, p.score + '/21', { x: left + i * cw + cw / 2,
          y: top + plotH - barH - 5, 'text-anchor': 'middle',
          'font-size': 9, 'font-weight': 700, fill: C.good });
      }
    });

    Draw.label(svg, 'symbols of timing offset, the peak is where the signal starts',
      left, h - 12, 'start', 9, C.inkSoft);

    svgs.sync = mount('sync-figure', svg);

    var found = m.sync.offset === state.offset;
    $('sync-verdict').className = 'verdict ' + (found ? 'caught' : 'missed');
    $('sync-verdict').innerHTML = found
      ? '<strong>Found at offset ' + m.sync.offset + '</strong> <span>' +
        m.sync.score + ' of 21 sync symbols matched' +
        (state.offset === 0 ? '.' : ', and the signal was shifted by ' + state.offset +
          ' symbols, the receiver was not told that.') + '</span>'
      : '<strong>Sync landed on ' + m.sync.offset + ', not ' + state.offset + '</strong> ' +
        '<span>Only ' + m.sync.score + ' of 21 matched. With the noise this deep the ' +
        'correlation peak is no longer reliable, and everything downstream is ' +
        'working on the wrong samples.</span>';
  }

  /* ---- 4. soft bits ------------------------------------------------------ */

  function renderLlr(m) {
    var show = 48;
    var cw = 13, left = 52, top = 18, plotH = 96;
    var w = left + show * cw + 20, h = top + plotH + 46;
    var svg = Draw.svgRoot(w, h);
    var mid = top + plotH / 2;

    var peak = 1;
    m.llr.forEach(function (v) { if (Math.abs(v) > peak) peak = Math.abs(v); });

    Draw.el('line', { x1: left, y1: mid, x2: left + show * cw, y2: mid,
      stroke: C.rule, 'stroke-width': 1 }, svg);
    Draw.label(svg, 'LLR', left - 10, mid + 3.5, 'end', 9, C.inkSoft);
    Draw.label(svg, '0', left - 10, top + 10, 'end', 8, C.inkSoft);
    Draw.label(svg, '1', left - 10, top + plotH - 2, 'end', 8, C.inkSoft);

    for (var i = 0; i < show; i++) {
      var v = m.llr[i] / peak;
      var barH = Math.abs(v) * (plotH / 2);
      var weak = Math.abs(v) < 0.18;
      Draw.el('rect', {
        x: left + i * cw + 2, y: v > 0 ? mid - barH : mid,
        width: cw - 4, height: Math.max(1, barH),
        fill: weak ? C.error : (v > 0 ? C.accent : C.ink) }, svg);
    }

    Draw.label(svg, 'first ' + show + ' of 174 coded bits, height is confidence, ' +
      'red is a bit the receiver is barely sure of',
      left, h - 12, 'start', 9, C.inkSoft);

    svgs.llr = mount('llr-figure', svg);
  }

  /* ---- 5. iterations ----------------------------------------------------- */

  function renderIterations(m) {
    var hist = m.result.history;
    /* One bar width and one vertical scale whatever happens, so a decode that
     * takes nine passes and one that gives up after fifty can be compared. */
    var cw = 11, slots = 51;
    var left = 58, top = 26, plotH = 112, scaleMax = 40;
    var w = left + slots * cw + 16, h = top + plotH + 44;
    var svg = Draw.svgRoot(w, h);

    var peak = scaleMax;
    hist.forEach(function (p) { if (p.failing > peak) peak = p.failing; });

    [0, 20, 40].forEach(function (t) {
      var ty = top + plotH - (t / peak) * plotH;
      Draw.el('line', { x1: left, y1: ty, x2: left + slots * cw, y2: ty,
        stroke: t === 0 ? C.rule : C.grid, 'stroke-width': 1 }, svg);
      Draw.label(svg, String(t), left - 7, ty + 4, 'end', 12, C.inkSoft);
    });
    Draw.text(svg, 'checks failing, of 83', {
      transform: 'translate(15,' + (top + plotH / 2) + ') rotate(-90)',
      'text-anchor': 'middle', 'font-size': 12, fill: C.ink });

    hist.forEach(function (p, i) {
      var barH = (p.failing / peak) * plotH;
      var done = p.failing === 0;
      Draw.el('rect', { x: left + i * cw + 1, y: top + plotH - barH,
        width: Math.max(2, cw - 3), height: Math.max(done ? 0 : 1, barH),
        fill: done ? C.good : C.accent, 'fill-opacity': done ? 1 : 0.85 }, svg);
      if (done) {
        Draw.el('circle', { cx: left + i * cw + cw / 2, cy: top + plotH - 6, r: 6,
          fill: C.good }, svg);
      }
    });

    var last = hist[hist.length - 1];
    var solved = last && last.failing === 0;
    Draw.text(svg, solved
      ? 'every check satisfied after ' + (hist.length - 1) + ' passes: decoded'
      : last.failing + ' checks still failing after ' + (hist.length - 1) + ' passes: nothing reported',
      { x: left + slots * cw, y: top - 8, 'text-anchor': 'end', 'font-size': 13,
        'font-weight': 700, fill: solved ? C.good : C.error });
    Draw.label(svg, 'decoding pass', left + slots * cw / 2, h - 10, 'middle', 12, C.ink);

    svgs.iterations = mount('iterations-figure', svg);

    var res = m.result;
    var box = $('decode-verdict');
    if (m.correct && m.crc.ok) {
      box.className = 'verdict caught';
      box.innerHTML = '<strong>“' + m.payload.text + '”, decoded and verified</strong> ' +
        '<span>Belief propagation converged in ' + res.iterations +
        ' iteration' + (res.iterations === 1 ? '' : 's') + ', all 83 checks satisfied, ' +
        'and the CRC agrees. This is what appears on the screen.</span>';
    } else if (res.converged && !m.crc.ok) {
      box.className = 'verdict missed';
      box.innerHTML = '<strong>Settled on the wrong message, and the CRC caught it</strong> ' +
        '<span>The decoder found a message the code considers perfectly legal. ' +
        'Every one of the ' +
        '83 parity checks is satisfied. It is simply not the one that was sent, and ' +
        'nothing inside the code could tell. The CRC fails, the frame is discarded, ' +
        'and nothing is reported. <strong>This is why your waterfall does not fill ' +
        'with invented callsigns.</strong></span>';
    } else {
      box.className = 'verdict partial';
      box.innerHTML = '<strong>Decoding failure, nothing reported</strong> ' +
        '<span>After ' + res.iterations + ' iterations, ' +
        (res.history[res.history.length - 1].failing) + ' of the 83 parity checks ' +
        'still fail. The decoder cannot help and says so. Silence is the correct ' +
        'output.</span>';
    }

    $('decode-catches').innerHTML =
      'Two things stop a wrong message reaching the screen. The first is the ' +
      'code: when the decoder cannot satisfy all 83 checks it knows it has ' +
      'failed, and nearly every failure ends that way. The second is the CRC. ' +
      'Near the threshold this decoder satisfies every check with the wrong ' +
      'message a few times in every ten thousand transmissions, and in ' +
      'simulation the CRC has rejected every one. In part one a CRC detected damage so that a message ' +
      'could be sent again. Here it checks a correction.';
  }

  /* ---- shared ------------------------------------------------------------ */

  function renderAll() {
    var m = build();
    state.model = m;
    renderPipeline(m);
    renderWaterfall(m);
    renderSync(m);
    renderLlr(m);
    renderIterations(m);
  }

  function bind() {
    var sel = $('message');
    Payloads.forEach(function (p, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = p.text;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      state.index = parseInt(this.value, 10);
      renderAll();
    });

    var snrTimer = null;
    $('snr').addEventListener('input', function () {
      state.snr = parseInt(this.value, 10) / 10;
      $('snr-out').textContent = (state.snr < 0 ? '−' : '') +
        Math.abs(state.snr).toFixed(0) + ' dB';
      clearTimeout(snrTimer);
      snrTimer = setTimeout(renderAll, 60);
    });

    var offTimer = null;
    $('offset').addEventListener('input', function () {
      state.offset = parseInt(this.value, 10);
      $('offset-out').textContent = state.offset;
      clearTimeout(offTimer);
      offTimer = setTimeout(renderAll, 60);
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), function (btn) {
      btn.addEventListener('click', function () {
        var which = this.getAttribute('data-export');
        var svg = svgs[which];
        if (!svg) return;
        var tag = Payloads[state.index].text.replace(/[^A-Za-z0-9]+/g, '') +
          '-' + state.snr + 'dB';
        if (this.getAttribute('data-fmt') === 'svg') X.downloadSVG(svg, tag, 'ft8-' + which);
        else X.downloadPNG(svg, tag, 'ft8-' + which, 2);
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
