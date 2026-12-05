/* FT8 waveform: GFSK synthesis and tone demodulation.
 *
 * The modulator is verified by round-tripping through WSJT-X's own decoder:
 * tools/make-wav.js writes a .wav from these functions, jt9 -8 decodes it, and
 * if the message comes back the modulator is right. That is a check against
 * WSJT-X rather than against my belief about WSJT-X, in the same way the CRC
 * and LDPC stages are checked against ft8code.
 *
 * FT8 is continuous-phase 8-FSK with Gaussian frequency shaping (BT = 2.0), so
 * the tone does not step between symbols, it slides, and the phase never
 * jumps. That is what keeps the spectrum inside 50 Hz. A naive modulator that
 * switches frequency abruptly at each symbol boundary produces splatter either
 * side of the signal and would be a poor advertisement for a mode whose whole
 * selling point is bandwidth.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};
  var Sy = EC.Symbols;

  var BT = 2.0;               /* Gaussian shaping factor used by WSJT-X */

  /* The Gaussian smoothing pulse, spanning three symbol periods. */
  function gfskPulse(nsps) {
    var n = 3 * nsps;
    var pulse = new Float64Array(n);
    var c = Math.PI * Math.sqrt(2 / Math.log(2));
    for (var i = 0; i < n; i++) {
      var t = i / nsps - 1.5;
      var a = c * BT * (t + 0.5);
      var b = c * BT * (t - 0.5);
      pulse[i] = 0.5 * (erf(a) - erf(b));
    }
    return pulse;
  }

  /* Abramowitz and Stegun 7.1.26, plenty for shaping a waveform. */
  function erf(x) {
    var sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    var t = 1 / (1 + 0.3275911 * x);
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t
      - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return sign * y;
  }

  /* Synthesise the 79-symbol frame.
   *
   * baseFreq is the tone-0 frequency in Hz; FT8 signals sit wherever in the
   * passband the operator put them, which is why the receiver has to search.
   */
  function synthesise(tones, sampleRate, baseFreq, amplitude) {
    sampleRate = sampleRate || 12000;
    baseFreq = baseFreq === undefined ? 1000 : baseFreq;
    amplitude = amplitude === undefined ? 0.5 : amplitude;

    var nsps = Math.round(sampleRate * Sy.SYMBOL_SECONDS);
    var nsym = tones.length;
    var total = nsps * nsym;
    var pulse = gfskPulse(nsps);

    /* Instantaneous frequency, in tone units, smoothed by the pulse. Each
     * symbol contributes its own shifted copy, which is what makes the
     * transitions continuous. */
    var dphi = new Float64Array(total + 2 * nsps);
    for (var s = 0; s < nsym; s++) {
      var offset = s * nsps;
      for (var i = 0; i < pulse.length; i++) {
        var idx = offset + i;
        if (idx < dphi.length) dphi[idx] += tones[s] * pulse[i];
      }
    }

    var out = new Float64Array(total);
    var phase = 0;
    var twoPi = 2 * Math.PI;
    for (var n = 0; n < total; n++) {
      var f = baseFreq + Sy.TONE_SPACING_HZ * dphi[n + nsps];
      phase += twoPi * f / sampleRate;
      if (phase > twoPi) phase -= twoPi;
      out[n] = amplitude * Math.sin(phase);
    }

    /* Quarter-symbol raised-cosine ramps, so the transmission does not begin
     * and end with a click that spreads across the band. */
    var ramp = Math.round(nsps / 8);
    for (var r = 0; r < ramp; r++) {
      var w = 0.5 * (1 - Math.cos(Math.PI * r / ramp));
      out[r] *= w;
      out[total - 1 - r] *= w;
    }
    return { samples: out, sampleRate: sampleRate, nsps: nsps };
  }

  /* ---- Demodulation -------------------------------------------------------
   * Non-coherent tone detection: correlate each symbol period against each of
   * the eight tones and take the magnitude. Enough to recover the symbols and
   * to produce soft metrics; WSJT-X's real front end does considerably more.
   */
  function toneEnergies(samples, sampleRate, nsps, baseFreq, symbolIndex) {
    var start = symbolIndex * nsps;
    var out = [];
    for (var t = 0; t < 8; t++) {
      var f = baseFreq + Sy.TONE_SPACING_HZ * t;
      var re = 0, im = 0;
      for (var n = 0; n < nsps; n++) {
        var idx = start + n;
        if (idx >= samples.length) break;
        var ph = 2 * Math.PI * f * n / sampleRate;
        re += samples[idx] * Math.cos(ph);
        im += samples[idx] * Math.sin(ph);
      }
      out.push(Math.sqrt(re * re + im * im) / nsps);
    }
    return out;
  }

  function demodulate(samples, sampleRate, baseFreq, nsym) {
    var nsps = Math.round(sampleRate * Sy.SYMBOL_SECONDS);
    nsym = nsym || Sy.TOTAL_SYMBOLS;
    var tones = [], energies = [];
    for (var s = 0; s < nsym; s++) {
      var e = toneEnergies(samples, sampleRate, nsps, baseFreq, s);
      energies.push(e);
      var best = 0;
      for (var t = 1; t < 8; t++) if (e[t] > e[best]) best = t;
      tones.push(best);
    }
    return { tones: tones, energies: energies, nsps: nsps };
  }

  /* Per-bit log-likelihood ratios from the tone energies.
   *
   * Each symbol carries three bits. For each bit, compare the strongest tone
   * that would have a 0 there against the strongest that would have a 1. The
   * difference is the evidence, and unlike a hard tone decision it keeps the
   * information about how close the runner-up was, which is exactly what the
   * Soft Decision Visualiser is about.
   */
  function softBits(energies, scale) {
    scale = scale === undefined ? 8 : scale;
    var llrs = [];
    for (var s = 0; s < energies.length; s++) {
      var e = energies[s];
      for (var bit = 0; bit < 3; bit++) {
        var best0 = -Infinity, best1 = -Infinity;
        for (var tone = 0; tone < 8; tone++) {
          var value = Sy.UNGRAY[tone];
          var b = (value >> (2 - bit)) & 1;
          if (b === 0) { if (e[tone] > best0) best0 = e[tone]; }
          else { if (e[tone] > best1) best1 = e[tone]; }
        }
        llrs.push(scale * (best0 - best1));
      }
    }
    return llrs;
  }

  /* ---- WAV ---------------------------------------------------------------
   * 16-bit mono PCM, which is what jt9 expects.
   */
  function toWav(samples, sampleRate) {
    var n = samples.length;
    var buffer = new ArrayBuffer(44 + n * 2);
    var view = new DataView(buffer);

    function str(offset, s) {
      for (var i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
    }

    str(0, 'RIFF');
    view.setUint32(4, 36 + n * 2, true);
    str(8, 'WAVE');
    str(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);           /* PCM */
    view.setUint16(22, 1, true);           /* mono */
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    str(36, 'data');
    view.setUint32(40, n * 2, true);

    for (var i = 0; i < n; i++) {
      var v = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, Math.round(v * 32767), true);
    }
    return buffer;
  }

  EC.Waveform = {
    BT: BT,
    gfskPulse: gfskPulse,
    synthesise: synthesise,
    toneEnergies: toneEnergies,
    demodulate: demodulate,
    softBits: softBits,
    toWav: toWav
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
