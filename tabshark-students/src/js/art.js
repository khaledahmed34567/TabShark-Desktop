/* The paper behind everything: halftone dots that breathe slowly and lean away from the pointer; words in big
   square pixels; and squares that fall when something is won. */
(function () {
  'use strict';
  var S = window.S, D = document, cv = S.$('#tone'), c = cv.getContext('2d'), W = 0, H = 0, mx = -999, my = -999, tx = -999, ty = -999, last = 0, still = S.calm;
  function size() { var k = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * k; cv.height = H * k; c.setTransform(k, 0, 0, k, 0, 0); paint(0); }
  function paint(t) {
    c.clearRect(0, 0, W, H); c.fillStyle = '#262335'; var G = 22, rtl = S.ar ? 1 : 0;
    c.beginPath();
    for (var y = G / 2, r = 0; y < H; y += G, r++) for (var x = G / 2 + (r % 2 ? G / 2 : 0); x < W; x += G) {
      var ax = rtl ? x / W : 1 - x / W, ay = y / H, f = Math.max(0, 1 - Math.hypot(ax * 1.25, (1 - ay) * 1.15)), wave = still ? .5 : .5 + .5 * Math.sin(x * .009 + y * .012 - t * .0007);
      var d = Math.hypot(x - mx, y - my), near = d < 150 ? 1 - d / 150 : 0, z = f * 7 * (.62 + .38 * wave) + near * 2.6;
      if (z > .5) { var px = near ? (x - mx) / (d || 1) * near * 7 : 0, py = near ? (y - my) / (d || 1) * near * 7 : 0; c.moveTo(x + px + z / 1.6, y + py); c.arc(x + px, y + py, z / 1.6, 0, 7); }
    }
    c.globalAlpha = .075; c.fill(); c.globalAlpha = 1;
  }
  function loop(t) {
    requestAnimationFrame(loop);
    if (still || D.hidden || t - last < 33 || D.body.dataset.page === 'lab' || D.fullscreenElement) return; last = t;
    mx += (tx - mx) * .14; my += (ty - my) * .14; paint(t);
  }
  addEventListener('resize', size); size(); if (!still) requestAnimationFrame(loop);
  addEventListener('pointermove', function (e) { tx = e.clientX; ty = e.clientY; if (mx < -500) { mx = tx; my = ty; } }, { passive: true });

  /* a word drawn very small and shown very large, square by square */
  S.word = function (cv) {
    var t = cv.dataset.word || '', k = cv.getContext('2d', { willReadFrequently: true }), Z = 22; k.font = '700 ' + Z + 'px Consolas, "Cascadia Mono", "DejaVu Sans Mono", monospace';
    var w = Math.ceil(k.measureText(t).width) + 2; cv.width = w; cv.height = Z; k.font = '700 ' + Z + 'px Consolas, "Cascadia Mono", "DejaVu Sans Mono", monospace'; k.direction = 'ltr'; k.textAlign = 'left'; k.textBaseline = 'alphabetic'; k.fillStyle = '#262335'; k.fillText(t, 1, Z - 4);
    cv.style.aspectRatio = w + '/' + Z;
    /* whole squares only: no half-grey edges */
    var full = k.getImageData(0, 0, w, Z), at = [], i; for (i = 3; i < full.data.length; i += 4) { full.data[i] = full.data[i] > 125 ? 255 : 0; if (full.data[i]) { at.push(i); full.data[i - 3] = 38; full.data[i - 2] = 35; full.data[i - 1] = 53; } }
    k.putImageData(full, 0, 0); if (still || cv.dataset.now) return;
    /* the squares arrive in a random order */
    for (i = at.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), q = at[i]; at[i] = at[j]; at[j] = q; }
    var now = k.createImageData(w, Z), n = 0, step = Math.ceil(at.length / 26); k.clearRect(0, 0, w, Z);
    (function go() { if (!cv.isConnected) return; for (var e = Math.min(at.length, n + step); n < e; n++) { var p = at[n]; now.data[p - 3] = full.data[p - 3]; now.data[p - 2] = full.data[p - 2]; now.data[p - 1] = full.data[p - 1]; now.data[p] = full.data[p]; } k.putImageData(now, 0, 0); if (n < at.length) setTimeout(go, 26); })();
  };
  S.words = function (el) { S.$$('canvas[data-word]', el).forEach(S.word); };

  /* a number that counts up to where it is */
  S.numbers = function (el) {
    S.$$('[data-to]', el).forEach(function (e) {
      var to = +e.dataset.to; if (still || !(to > 0)) { e.textContent = to; return; }
      var t0 = performance.now(); (function f(t) { var k = Math.min(1, (t - t0) / 800); e.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1 && e.isConnected) requestAnimationFrame(f); })(t0);
    });
  };

  /* won something: squares from both sides */
  S.party = function () {
    if (still) return; var v = D.createElement('canvas'); v.className = 'party'; v.width = innerWidth; v.height = innerHeight; D.body.appendChild(v);
    var k = v.getContext('2d'), col = ['#2563EB', '#262335', '#5B8DF6', '#C9D8F8'], b = [], i;
    for (i = 0; i < 120; i++) { var s = i % 2; b.push({ x: s ? v.width : 0, y: v.height * .75, u: (s ? -1 : 1) * (4 + Math.random() * 11), v: -8 - Math.random() * 12, z: 6 + Math.floor(Math.random() * 3) * 5, c: col[i % 4] }); }
    var t0 = performance.now(); (function f(t) { k.clearRect(0, 0, v.width, v.height); b.forEach(function (p) { p.x += p.u; p.y += p.v; p.v += .42; p.u *= .985; k.fillStyle = p.c; k.fillRect(p.x, p.y, p.z, p.z); }); if (t - t0 < 2600) requestAnimationFrame(f); else v.remove(); })(t0);
  };
})();
