/* Reed-Solomon, arithmetic in GF(2^m).
 *
 * Classic script: loads from file:// and is require()-able from node.
 *
 * Addition is XOR. That surprises people, and it is the reason the arithmetic
 * is cheap in hardware: no carries, no borrows, and subtraction is the same
 * operation as addition.
 *
 * Multiplication is a table lookup on the sum of logarithms. Every non-zero
 * element is a power of the primitive element alpha, so the field is really a
 * cyclic group of order 2^m - 1 wearing a disguise.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  /* GF(16):  x⁴ + x + 1, small enough to print entire
   * GF(256): x⁸ + x⁴ + x³ + x² + 1, QR codes and most implementations
   */
  var PRIMITIVE = { 4: 0x13, 8: 0x11D };

  function Field(m) {
    var size = 1 << m;
    var order = size - 1;              /* number of non-zero elements */
    var prim = PRIMITIVE[m];
    if (!prim) throw new Error('no primitive polynomial for m = ' + m);

    var exp = new Uint8Array(order * 2);
    var log = new Uint8Array(size);

    var x = 1;
    for (var i = 0; i < order; i++) {
      exp[i] = x;
      log[x] = i;
      x <<= 1;
      if (x & size) x ^= prim;
    }
    /* Doubled so a log sum never needs a modulo in the hot path. */
    for (var j = order; j < order * 2; j++) exp[j] = exp[j - order];

    this.m = m;
    this.size = size;
    this.order = order;
    this.prim = prim;
    this.exp = exp;
    this.log = log;
  }

  Field.prototype.add = function (a, b) { return (a ^ b) & (this.size - 1); };
  Field.prototype.sub = function (a, b) { return (a ^ b) & (this.size - 1); };

  Field.prototype.mul = function (a, b) {
    if (a === 0 || b === 0) return 0;
    return this.exp[this.log[a] + this.log[b]];
  };

  Field.prototype.div = function (a, b) {
    if (b === 0) throw new Error('division by zero in GF(2^' + this.m + ')');
    if (a === 0) return 0;
    return this.exp[this.log[a] + this.order - this.log[b]];
  };

  Field.prototype.inv = function (a) {
    if (a === 0) throw new Error('zero has no inverse');
    return this.exp[this.order - this.log[a]];
  };

  Field.prototype.pow = function (a, e) {
    if (a === 0) return e === 0 ? 1 : 0;
    var t = (this.log[a] * e) % this.order;
    if (t < 0) t += this.order;
    return this.exp[t];
  };

  /* alpha^e, the workhorse: evaluation points and generator roots are both
   * consecutive powers of alpha. */
  Field.prototype.alpha = function (e) {
    var t = e % this.order;
    if (t < 0) t += this.order;
    return this.exp[t];
  };

  /* For the field inspector panel: the alpha-power representation of an
   * element, which is what makes the "scatter of dots" view legible. */
  Field.prototype.asPower = function (a) {
    return a === 0 ? null : this.log[a];
  };

  var cache = {};
  function get(m) {
    if (!cache[m]) cache[m] = new Field(m);
    return cache[m];
  }

  EC.Field = { Field: Field, get: get, PRIMITIVE: PRIMITIVE };
})(typeof globalThis !== 'undefined' ? globalThis : this);
