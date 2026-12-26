/* A small QR encoder: byte mode, error correction M, versions 1 to 20. TabSharkQR(text) returns rows of 0/1
   without the quiet zone, or null when the text is too long. Nothing is sent anywhere. */
(function (root) {
  'use strict';
  /* per version: ecc codewords per block, blocks in group 1, data words in it, blocks in group 2 */
  var V = [[10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0], [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1],
    [30, 1, 50, 4], [22, 6, 36, 2], [22, 8, 37, 1], [24, 4, 40, 5], [24, 5, 41, 5], [28, 7, 45, 3], [28, 10, 46, 1], [26, 9, 43, 4], [26, 3, 44, 11], [26, 3, 41, 13]];
  var AL = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90]];
  var EXP = [], LOG = [], x = 1, i;
  for (i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
  function mul(a, b) { return a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0; }
  function ecc(data, n) {
    var g = [1], r = [], j, k;
    for (j = 0; j < n; j++) { var h = []; for (k = 0; k <= g.length; k++) h[k] = (k < g.length ? g[k] : 0) ^ (k ? mul(g[k - 1], EXP[j]) : 0); g = h; }
    for (j = 0; j < n; j++) r.push(0);
    data.forEach(function (d) { var f = d ^ r.shift(); r.push(0); for (var q = 0; q < n; q++) r[q] ^= mul(g[q + 1], f); });
    return r;
  }
  function words(ver) { var v = V[ver - 1]; return v[1] * v[2] + v[3] * (v[2] + 1); }
  function bch(v, poly, bits) { var d = v << bits, top = poly.toString(2).length; while (d.toString(2).length >= top && d) d ^= poly << (d.toString(2).length - top); return (v << bits) | d; }
  root.TabSharkQR = function (text) {
    var b = Array.from(new TextEncoder().encode(String(text))), ver = 1, j, k;
    while (ver <= V.length && words(ver) < b.length + (ver < 10 ? 2 : 3)) ver++;
    if (ver > V.length) return null;
    var bits = '0100' + ('0000000000000000' + b.length.toString(2)).slice(ver < 10 ? -8 : -16) + b.map(function (c) { return ('0000000' + c.toString(2)).slice(-8); }).join('');
    var cap = words(ver) * 8; bits += '0000'.slice(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits += '0';
    var data = bits.match(/.{8}/g).map(function (s) { return parseInt(s, 2); }); for (j = 0; data.length < words(ver); j++) data.push(j % 2 ? 0x11 : 0xec);
    var v = V[ver - 1], blocks = [], at = 0;
    for (j = 0; j < v[1] + v[3]; j++) { var len = v[2] + (j >= v[1] ? 1 : 0); blocks.push(data.slice(at, at + len)); at += len; }
    var ecs = blocks.map(function (d) { return ecc(d, v[0]); }), out = [];
    for (k = 0; k <= v[2]; k++) blocks.forEach(function (d) { if (k < d.length) out.push(d[k]); });
    for (k = 0; k < v[0]; k++) ecs.forEach(function (d) { out.push(d[k]); });
    var n = ver * 4 + 17, M = [], R = [];
    for (j = 0; j < n; j++) { M.push(new Array(n).fill(0)); R.push(new Array(n).fill(false)); }
    function put(r, c, d) { if (r >= 0 && c >= 0 && r < n && c < n) { M[r][c] = d ? 1 : 0; R[r][c] = true; } }
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (p) { for (var r = -1; r < 8; r++) for (var c = -1; c < 8; c++) put(p[0] + r, p[1] + c, r >= 0 && r < 7 && c >= 0 && c < 7 && (r % 6 === 0 || c % 6 === 0 || (r > 1 && r < 5 && c > 1 && c < 5))); });
    for (j = 8; j < n - 8; j++) { put(6, j, j % 2 === 0); put(j, 6, j % 2 === 0); }
    var al = AL[ver - 1], last = al.length - 1;
    al.forEach(function (r, a) { al.forEach(function (c, d) { if ((!a && !d) || (!a && d === last) || (a === last && !d)) return; for (var y = -2; y < 3; y++) for (var z = -2; z < 3; z++) put(r + y, c + z, Math.max(Math.abs(y), Math.abs(z)) !== 1); }); });
    function format(m, mask) {
      var f = (bch(mask, 0x537, 10) ^ 0x5412), g = function (q) { return (f >> q) & 1; }, q;
      for (q = 0; q < 6; q++) m(q, 8, g(q)); m(7, 8, g(6)); m(8, 8, g(7)); m(8, 7, g(8)); for (q = 9; q < 15; q++) m(8, 14 - q, g(q));
      for (q = 0; q < 8; q++) m(8, n - 1 - q, g(q)); for (q = 8; q < 15; q++) m(n - 15 + q, 8, g(q)); m(n - 8, 8, 1);
    }
    format(put, 0);
    if (ver > 6) { var vi = bch(ver, 0x1f25, 12); for (j = 0; j < 18; j++) { put(Math.floor(j / 3), n - 11 + j % 3, (vi >> j) & 1); put(n - 11 + j % 3, Math.floor(j / 3), (vi >> j) & 1); } }
    var bit = 0, up = true;
    for (var c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (j = 0; j < n; j++) { var r = up ? n - 1 - j : j; for (k = 0; k < 2; k++) if (!R[r][c - k]) { M[r][c - k] = bit < out.length * 8 ? (out[bit >> 3] >> (7 - bit % 8)) & 1 : 0; bit++; } } up = !up; }
    var F = [function (r, c) { return (r + c) % 2; }, function (r) { return r % 2; }, function (r, c) { return c % 3; }, function (r, c) { return (r + c) % 3; }, function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2; }, function (r, c) { return r * c % 2 + r * c % 3; }, function (r, c) { return (r * c % 2 + r * c % 3) % 2; }, function (r, c) { return ((r + c) % 2 + r * c % 3) % 2; }];
    var best = null, low = Infinity;
    F.forEach(function (f, mask) {
      var m = M.map(function (row, r) { return row.map(function (d, c) { return R[r][c] ? d : d ^ (f(r, c) === 0 ? 1 : 0); }); });
      format(function (r, c, d) { m[r][c] = d ? 1 : 0; }, mask);
      var p = 0, dark = 0, line = function (s) { (s.match(/0{5,}|1{5,}/g) || []).forEach(function (t) { p += t.length - 2; }); for (var o = 0; (o = s.indexOf('1011101', o)) >= 0; o++) if (s.substr(o + 7, 4) === '0000' || (o > 3 && s.substr(o - 4, 4) === '0000')) p += 40; };
      for (var r = 0; r < n; r++) {
        line(m[r].join('')); line(m.map(function (row) { return row[r]; }).join(''));
        for (var c = 0; c < n; c++) { dark += m[r][c]; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3; }
      }
      p += Math.floor(Math.abs(dark / n / n - 0.5) * 20) * 10;
      if (p < low) { low = p; best = m; }
    });
    return best;
  };
})(typeof window !== 'undefined' ? window : globalThis);
