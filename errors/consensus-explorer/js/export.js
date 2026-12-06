/* Consensus Explorer, SVG and PNG download.
 *
 * Figure reproducibility depends on the filename: seed and settings are
 * encoded into it so that, with the same message typed in, a figure can be
 * made again months later. The message itself is not in the name, so the
 * name alone is not enough. Recording the settings is still the only
 * realistic way to answer "how was this made?" when the article comes back
 * from the editor.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  function serialise(svg) {
    var clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      new XMLSerializer().serializeToString(clone);
  }

  function save(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function filename(prefix, state, ext) {
    var bits = [
      prefix,
      'seed' + state.seed,
      'n' + state.count,
      'sub' + Math.round(state.pSub * 100)
    ];
    if (state.pDel > 0) bits.push('del' + Math.round(state.pDel * 100));
    if (state.pIns > 0) bits.push('ins' + Math.round(state.pIns * 100));
    bits.push(state.metric === 'observed' ? 'observed' : 'posterior');
    return bits.join('-') + '.' + ext;
  }

  function downloadSVG(svg, state, prefix) {
    save(new Blob([serialise(svg)], { type: 'image/svg+xml;charset=utf-8' }),
      filename(prefix, state, 'svg'));
  }

  /* Rasterised at 2x for print. The SVG carries its own styling as
   * presentation attributes, so nothing is lost crossing into the Image. */
  function downloadPNG(svg, state, prefix, scale) {
    scale = scale || 2;
    var w = parseFloat(svg.getAttribute('width'));
    var h = parseFloat(svg.getAttribute('height'));
    var src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(serialise(svg));

    var img = new Image();
    img.onload = function () {
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(function (blob) {
        if (blob) save(blob, filename(prefix, state, 'png'));
      }, 'image/png');
    };
    img.onerror = function () {
      root.alert('PNG export failed. The SVG download will still work.');
    };
    img.src = src;
  }

  EC.Export = {
    serialise: serialise,
    filename: filename,
    downloadSVG: downloadSVG,
    downloadPNG: downloadPNG
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
