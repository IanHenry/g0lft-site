/* Consensus Explorer, SVG and PNG download.
 *
 * Figure reproducibility depends on the filename: seed and settings are
 * encoded into it so a figure can be regenerated from its name alone months
 * later, which is the only realistic way to answer "how was this made?" when
 * the article comes back from the editor.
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

  /* `tag` describes the exact state being exported, for this tool that means
   * which bits were flipped, since the figures are all about specific error
   * patterns. A figure has to be reproducible from its filename alone. */
  function filename(prefix, tag, ext) {
    var parts = [prefix];
    if (tag) parts.push(String(tag).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    return parts.join('-') + '.' + ext;
  }

  function downloadSVG(svg, tag, prefix) {
    save(new Blob([serialise(svg)], { type: 'image/svg+xml;charset=utf-8' }),
      filename(prefix, tag, 'svg'));
  }

  /* Rasterised at 2x for print. The SVG carries its own styling as
   * presentation attributes, so nothing is lost crossing into the Image. */
  function downloadPNG(svg, tag, prefix, scale) {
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
        if (blob) save(blob, filename(prefix, tag, 'png'));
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
