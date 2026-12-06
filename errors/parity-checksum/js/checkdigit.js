/* Parity & Checksum, check digits.
 *
 * Check digits are here because figure 3 needs
 * "the same transposition against an ISBN-13 or Luhn check digit: caught" from
 * this app, and SOURCES-article1-alternatives.md recommends the panel outright.
 *
 * The teaching point: these are checksums designed against HUMAN error,
 * mistyping one digit, and transposing two adjacent ones. Compare with CRC,
 * designed against burst noise. Different threat model, different code. That
 * is why FT8's CRC looks nothing like a bank card's Luhn digit.
 *
 * Everything here is computable, so there is no sourcing risk: verify in code
 * against genuinely valid numbers rather than trusting any description.
 */
(function (root) {
  'use strict';

  var EC = root.EC = root.EC || {};

  function digitsOf(value) {
    var out = [], s = String(value);
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch >= '0' && ch <= '9') out.push(ch.charCodeAt(0) - 48);
      else if (ch === 'X' || ch === 'x') out.push(10);      /* ISBN-10 only */
    }
    return out;
  }

  /* ---- ISBN-13 / EAN-13 -------------------------------------------------
   * Alternating weights 1 and 3 over the first twelve digits, mod 10.
   */
  var isbn13 = {
    weights: function (n) {
      var w = [];
      for (var i = 0; i < n; i++) w.push(i % 2 === 0 ? 1 : 3);
      return w;
    },
    compute: function (first12) {
      var d = first12.slice(0, 12), sum = 0;
      for (var i = 0; i < d.length; i++) sum += d[i] * (i % 2 === 0 ? 1 : 3);
      return (10 - (sum % 10)) % 10;
    },
    validate: function (all13) {
      if (all13.length !== 13) return false;
      return isbn13.compute(all13.slice(0, 12)) === all13[12];
    },
    terms: function (all13) {
      return all13.slice(0, 12).map(function (d, i) {
        var w = i % 2 === 0 ? 1 : 3;
        return { digit: d, weight: w, product: d * w };
      });
    },
    /* The article's own words for a missed swap, with this pair's numbers:
     * "A 2 weighted by 3 and a 7 weighted by 1 make 13, and swapped they make
     * 23, ten more, so the last digit of the total doesn't change." `before`
     * is the number before digits i and i + 1 were swapped. The check digit
     * carries weight 1, like every even position. */
    explainSwap: function (before, i) {
      var w = function (k) { return k % 2 === 0 ? 1 : 3; };
      var a = before[i], b = before[i + 1], wa = w(i), wb = w(i + 1);
      var s1 = a * wa + b * wb, s2 = b * wa + a * wb, d = s2 - s1;
      var words = ['', 'ten', 'twenty', 'thirty', 'forty'];
      var by = (words[Math.abs(d) / 10] || String(Math.abs(d))) + (d > 0 ? ' more' : ' less');
      var lastSame = ((s1 % 10) + 10) % 10 === ((s2 % 10) + 10) % 10;
      /* "an 8", "a 7": the article goes by the sound of the digit's name. */
      var an = function (n, cap) { return (cap ? 'A' : 'a') + (n === 8 ? 'n ' : ' ') + n; };
      return an(a, true) + ' weighted by ' + wa + ' and ' + an(b) + ' weighted by ' + wb +
        ' make ' + s1 + '. Swapped they make ' + s2 + ', ' + by +
        (lastSame
          ? ', so the last digit of the total doesn’t change and the check still passes.'
          : ', so the last digit of the total changes and the check fails.');
    }
  };

  /* ---- ISBN-10 ----------------------------------------------------------
   * Weights 10 down to 2 over the first nine digits and 1 on the check digit,
   * so the whole weighted total is divisible by 11, with X standing
   * in for a check value of 10. Mod 11 is why X is needed at all, the check
   * has eleven possible values and only ten digits to write them in.
   */
  var isbn10 = {
    compute: function (first9) {
      var sum = 0;
      for (var i = 0; i < 9; i++) sum += first9[i] * (10 - i);
      return (11 - (sum % 11)) % 11;
    },
    validate: function (all10) {
      if (all10.length !== 10) return false;
      return isbn10.compute(all10.slice(0, 9)) === all10[9];
    },
    render: function (check) { return check === 10 ? 'X' : String(check); },
    terms: function (all10) {
      return all10.slice(0, 9).map(function (d, i) {
        return { digit: d, weight: 10 - i, product: d * (10 - i) };
      });
    }
  };

  /* ---- Luhn -------------------------------------------------------------
   * From the rightmost digit leftwards, double every second one and subtract 9
   * if the result exceeds 9. Valid when the total is divisible by 10.
   */
  var luhn = {
    sum: function (digits) {
      var total = 0, n = digits.length;
      for (var i = 0; i < n; i++) {
        var fromRight = n - 1 - i;              /* 0 for the rightmost digit */
        var v = digits[i];
        if (fromRight % 2 === 1) { v *= 2; if (v > 9) v -= 9; }
        total += v;
      }
      return total;
    },
    validate: function (digits) { return digits.length > 0 && luhn.sum(digits) % 10 === 0; },
    compute: function (withoutCheck) {
      /* The check digit is whatever makes the total a multiple of ten, so
       * compute the sum as if a zero were already appended. */
      var probe = withoutCheck.concat([0]);
      return (10 - (luhn.sum(probe) % 10)) % 10;
    },
    terms: function (digits) {
      var n = digits.length;
      return digits.map(function (d, i) {
        var fromRight = n - 1 - i;
        var doubled = fromRight % 2 === 1;
        var v = d;
        if (doubled) { v *= 2; if (v > 9) v -= 9; }
        return { digit: d, doubled: doubled, contribution: v };
      });
    }
  };

  /* Transposing two adjacent digits: does each scheme notice?
   * Returns per-scheme before/after so the UI can show who caught it. */
  function transposeAt(digits, i) {
    var out = digits.slice();
    var t = out[i]; out[i] = out[i + 1]; out[i + 1] = t;
    return out;
  }

  EC.CheckDigit = {
    digitsOf: digitsOf,
    isbn13: isbn13,
    isbn10: isbn10,
    luhn: luhn,
    transposeAt: transposeAt,

    /* A real ISBN and an obviously made-up card number, so readers can check
     * for themselves. All are validated in test/checks.js rather than trusted.
     * The card counts 1 to 9 and round again, with a Luhn check digit of 2. It
     * replaced the Visa test number 4111111111111111, which has no 0 beside a
     * 9 and so could not show the one swap Luhn misses. Here digits 9 and 10
     * are 9 and 0. */
    SAMPLES: {
      isbn13: '9780131103627',      /* Kernighan & Ritchie, The C Programming Language, 2nd ed */
      isbn10: '0131103628',
      card: '1234567890123452'      /* made up, not a real card */
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
