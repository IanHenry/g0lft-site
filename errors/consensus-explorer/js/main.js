/* Consensus Explorer, state, wiring, event handlers. */
(function (root) {
  'use strict';

  var EC = root.EC;
  var Noise = EC.Noise, Consensus = EC.Consensus, Logo = EC.Logo, Exporter = EC.Export;

  var $ = function (id) { return document.getElementById(id); };

  var state = {
    message: 'CQ CQ DE G0LFT G0LFT K',
    count: 5,
    pSub: 0.25,
    pDel: 0,
    pIns: 0,
    seed: 2026,
    metric: 'posterior',
    copiesOpen: true
  };

  var current = null;    /* last computed model, for export and tooltips */

  /* ---- compute ---------------------------------------------------------- */

  function compute() {
    var original = Noise.normalise(state.message);
    var copies = Noise.makeCopies(original, state);
    var indels = state.pDel > 0 || state.pIns > 0;

    /* The original is threaded through the same alignment so it lands on the
     * same grid for display, but the anchor is copy 0 and the original is
     * excluded from every statistic. The tool must not quietly consult a
     * message it is supposed to be reconstructing. */
    var seqs = copies.concat([original]);
    var grid = Consensus.align(seqs, { mode: indels ? 'nw' : 'index', ref: 0 });

    var statColumns = grid.columns.map(function (col) { return col.slice(0, copies.length); });
    var originalRow = grid.columns.map(function (col) { return col[copies.length]; });

    var model = Consensus.analyse(statColumns, { metric: state.metric });
    var score = Consensus.compare(model.consensus, original);

    return {
      original: original,
      copies: copies,
      rows: statColumns.length
        ? copies.map(function (_, r) {
            return statColumns.map(function (col) { return col[r]; });
          })
        : [],
      originalRow: originalRow,
      model: model,
      score: score,
      captionText: caption(original, model, score)
    };
  }

  function caption(original, model, score) {
    if (!original) return '';
    return state.count + ' copies · ' +
      Math.round(state.pSub * 100) + '% substitution' +
      (state.pDel > 0 ? ' · ' + Math.round(state.pDel * 100) + '% deletion' : '') +
      (state.pIns > 0 ? ' · ' + Math.round(state.pIns * 100) + '% insertion' : '') +
      ' · seed ' + state.seed +
      ' · ' + score.matched + '/' + score.total + ' characters recovered';
  }

  /* ---- render ----------------------------------------------------------- */

  function mount(host, svg) {
    host.innerHTML = '';
    host.appendChild(svg);
  }

  function render() {
    current = compute();
    var model = current.model;
    var avail = Math.max(320, $('logo-figure').clientWidth || 900);
    var geo = Logo.geometry(model.columns.length, avail);

    var note = $('normalised-note');
    if (current.original !== state.message.toUpperCase()) {
      note.textContent = 'Normalised to ' + Noise.N + ' permitted characters: ' +
        (current.original || '(nothing left)');
    } else {
      note.textContent = '';
    }

    /* Copies */
    var cSvg = Logo.svgRoot(geo.width, 10);
    var cH = Logo.drawCopies(cSvg, current, model, geo, 0);
    cSvg.setAttribute('height', cH);
    cSvg.setAttribute('viewBox', '0 0 ' + geo.width + ' ' + cH);
    cSvg.querySelector('rect').setAttribute('height', cH);
    mount($('copies-figure'), cSvg);

    /* Logo */
    var lSvg = Logo.svgRoot(geo.width, 10);
    var lH = Logo.drawLogo(lSvg, model, geo, 0, {});
    lSvg.setAttribute('height', lH);
    lSvg.setAttribute('viewBox', '0 0 ' + geo.width + ' ' + lH);
    lSvg.querySelector('rect').setAttribute('height', lH);
    attachTooltips(lSvg, model, geo, lH);
    mount($('logo-figure'), lSvg);

    /* Consensus */
    var sSvg = Logo.svgRoot(geo.width, 10);
    var sH = Logo.drawConsensus(sSvg, model, geo, 0);
    sSvg.setAttribute('height', sH);
    sSvg.setAttribute('viewBox', '0 0 ' + geo.width + ' ' + sH);
    sSvg.querySelector('rect').setAttribute('height', sH);
    mount($('consensus-figure'), sSvg);

    /* Readouts */
    $('metric-note').textContent = state.metric === 'posterior'
      ? 'Information about the original character, given the copies and a channel ' +
        'estimated at ' + (100 * model.rate).toFixed(1) + '% error. Rises as copies ' +
        'accumulate: more evidence, more certainty.'
      : 'Schneider’s R_sequence, the sequence-logo standard: how peaked the ' +
        'observed characters are, with a small-sample correction adapted to 38 characters. This measures ' +
        'how alike the copies are, so it falls as copies accumulate and reveal the ' +
        'true spread of the noise.';

    $('logo-readout').innerHTML =
      'Mean information <strong>' + model.meanBits.toFixed(2) + ' bits</strong> ' +
      'of a possible ' + model.maxBits.toFixed(2) + '.';

    $('score-readout').innerHTML = current.original
      ? 'Recovered <strong>' + current.score.matched + ' of ' + current.score.total +
        '</strong> characters (' + current.score.pct.toFixed(1) + '%) from ' +
        state.count + ' copies.'
      : 'Enter a message above.';
  }

  /* ---- tooltips --------------------------------------------------------- */

  function attachTooltips(svg, model, geo, height) {
    var tip = $('tooltip');
    model.columns.forEach(function (col, i) {
      var hit = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hit.setAttribute('x', geo.left + i * geo.colW);
      hit.setAttribute('y', 0);
      hit.setAttribute('width', geo.colW);
      hit.setAttribute('height', height);
      hit.setAttribute('fill', 'transparent');
      hit.addEventListener('mouseenter', function (ev) {
        tip.innerHTML = tooltipHTML(col, i, model);
        tip.hidden = false;
        moveTip(ev);
      });
      hit.addEventListener('mousemove', moveTip);
      hit.addEventListener('mouseleave', function () { tip.hidden = true; });
      svg.appendChild(hit);
    });

    function moveTip(ev) {
      var pad = 14;
      var w = tip.offsetWidth, h = tip.offsetHeight;
      var x = ev.clientX + pad, y = ev.clientY + pad;
      if (x + w > window.innerWidth) x = ev.clientX - w - pad;
      if (y + h > window.innerHeight) y = ev.clientY - h - pad;
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    }
  }

  function tooltipHTML(col, i, model) {
    var rows = col.stack.map(function (item) {
      return '<tr><td>' + (item.ch === ' ' ? '␣' : item.ch) + '</td>' +
        '<td>' + item.count + '/' + col.n + '</td>' +
        '<td>' + (100 * item.p).toFixed(0) + '%</td></tr>';
    }).join('');

    return '<div class="tt-head">Position ' + (i + 1) + '</div>' +
      '<table>' + rows + '</table>' +
      '<div class="tt-sub">H = ' + col.H.toFixed(2) + ' bits' +
      (col.nGap ? ' · ' + col.nGap + ' gap' + (col.nGap > 1 ? 's' : '') : '') + '</div>' +
      '<div class="tt-sub">height = ' + col.bits.toFixed(2) + ' bits' +
      (model.metric === 'posterior'
        ? ' · P(original) = ' + (100 * col.posterior.pTop).toFixed(1) + '%'
        : ' · R = ' + col.R.toFixed(2)) + '</div>';
  }

  /* ---- export ----------------------------------------------------------- */

  function exportFigure(which, fmt) {
    var model = current.model;
    var avail = Math.max(320, $('logo-figure').clientWidth || 900);
    var built = Logo.render(which, current, model, avail);
    var prefix = which === 'logo' ? 'consensus-logo' : 'consensus-composite';
    if (fmt === 'svg') Exporter.downloadSVG(built.svg, state, prefix);
    else Exporter.downloadPNG(built.svg, state, prefix, 2);
  }

  /* ---- wiring ----------------------------------------------------------- */

  function pct(el) { return parseInt(el.value, 10) / 100; }

  function bind() {
    $('message').addEventListener('input', function () {
      state.message = this.value;
      render();
    });

    [['count', 'count-out', function (v) { state.count = parseInt(v, 10); return v; }],
     ['sub', 'sub-out', function (v) { state.pSub = v / 100; return v + '%'; }],
     ['del', 'del-out', function (v) { state.pDel = v / 100; return v + '%'; }],
     ['ins', 'ins-out', function (v) { state.pIns = v / 100; return v + '%'; }]
    ].forEach(function (spec) {
      var input = $(spec[0]), out = $(spec[1]);
      input.addEventListener('input', function () {
        out.textContent = spec[2](parseInt(this.value, 10));
        render();
      });
    });

    $('seed').addEventListener('input', function () {
      var v = parseInt(this.value, 10);
      state.seed = isNaN(v) ? 0 : v;
      render();
    });

    $('randomise').addEventListener('click', function () {
      state.seed = Math.floor(Math.random() * 100000);
      $('seed').value = state.seed;
      render();
    });

    Array.prototype.forEach.call(
      document.querySelectorAll('input[name="metric"]'),
      function (radio) {
        radio.addEventListener('change', function () {
          if (this.checked) { state.metric = this.value; render(); }
        });
      }
    );

    $('toggle-copies').addEventListener('click', function () {
      state.copiesOpen = !state.copiesOpen;
      $('panel-copies').classList.toggle('collapsed', !state.copiesOpen);
      this.textContent = state.copiesOpen ? 'hide' : 'show';
      this.setAttribute('aria-expanded', String(state.copiesOpen));
    });

    Array.prototype.forEach.call(
      document.querySelectorAll('[data-export]'),
      function (btn) {
        btn.addEventListener('click', function () {
          exportFigure(this.getAttribute('data-export'), this.getAttribute('data-fmt'));
        });
      }
    );

    /* A page with five sliders and a long scroll will otherwise have settings
     * silently rewritten by anyone scrolling past them with a wheel. */
    Array.prototype.forEach.call(
      document.querySelectorAll('input[type="range"], input[type="number"]'),
      function (input) {
        input.addEventListener('wheel', function (ev) { ev.preventDefault(); },
          { passive: false });
      }
    );

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(render, 120);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    render();
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
