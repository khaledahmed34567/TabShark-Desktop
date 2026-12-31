/* TabShark's speed test: one engine for the phone, the site and the computer apps. It asks TabShark's own server for noise and
   sends noise back, over several lines at once, and counts bytes against the clock. The start of each part is thrown away: a
   connection climbs to its speed, and the climb is not the speed. While it is busy it keeps asking for a small answer, which
   shows how the line behaves when somebody else is using it. */
(function () {
  'use strict';
  var now = function () { return performance.now(); }, mid = function (l) { if (!l.length) return 0; var s = l.slice().sort(function (a, b) { return a - b; }), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; }, nap = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  /* o: { base, k, light, say(part, value, share), stop: AbortSignal } */
  window.TabSharkSpeed = async function (o) {
    var url = function (w, q) { return o.base + '/' + w + '?k=' + o.k + (q || '') + '&r=' + Math.random().toString(36).slice(2); }, say = o.say || function () {}, used = 0, dead = function () { if (o.stop && o.stop.aborted) throw new Error('stopped'); };
    async function ping() { var t = now(), c = new AbortController(), w = setTimeout(function () { c.abort(); }, 2500); try { var r = await fetch(url('ping'), { cache: 'no-store', signal: c.signal }); var j = await r.json(); if (!r.ok) throw new Error(j.error); return { ms: now() - t, at: j.at }; } catch (e) { if (e.message === 'ticket') throw e; return null; } finally { clearTimeout(w); } }
    var first = await ping() || await ping(); if (!first) throw new Error('offline'); await ping();
    var P = [], lost = 0, many = o.light ? 8 : 14; for (var i = 0; i < many; i++) { dead(); var p = await ping(); if (p) P.push(p.ms); else if (++lost > 3) throw new Error('offline'); say('ping', mid(P), (i + 1) / many); await nap(45); }
    if (!P.length) throw new Error('offline'); var steps = P.slice(1).map(function (x, n) { return Math.abs(x - P[n]); }), base = mid(P), jitter = steps.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, steps.length);
    /* one direction: `line` moves bytes and calls add(n) as they pass */
    async function way(part, line, ms, most) {
      var t0 = now(), marks = [[0, 0]], sum = 0, ends = [], loaded = [], over = false, size = part === 'down' ? 400000 : 150000, fails = 0;
      var add = function (n) { sum += n; used += n; marks.push([now() - t0, sum]); }, stop = function () { if (over) return; over = true; ends.forEach(function (f) { f(); }); };
      var clock = setInterval(function () { var t = now() - t0, a = marks[0]; for (var j = marks.length - 1; j >= 0; j--) if (marks[j][0] < t - 1200) { a = marks[j]; break; } if (t > 250) say(part, (sum - a[1]) * 8 / Math.max(1, t - a[0]) / 1000, Math.min(1, t / ms)); if (t >= ms || sum >= most || (o.stop && o.stop.aborted)) stop(); }, 120);
      var bell = (async function () { await nap(900); while (!over) { var p = await ping(); if (p && !over) loaded.push(p.ms); await nap(260); } })();
      var lane = async function (n) { await nap(n * 90); while (!over) { var t = now(), s = size; try { await line(s, add, function (f) { ends.push(f); }); if (now() - t < 700) size = Math.min(part === 'down' ? 25000000 : 12000000, Math.max(size, s * 2.5)) | 0; } catch (e) { if (over) return; if (++fails > 5) { stop(); return; } await nap(200); } } };
      await Promise.all([0, 1, 2, 3, 4].slice(0, o.light ? 3 : 5).map(lane)); clearInterval(clock); stop(); await bell; dead();
      var last = marks[marks.length - 1], from = marks[0], cut = Math.min(last[0] * .3, 2200); for (var j = 0; j < marks.length; j++) if (marks[j][0] >= cut) { from = marks[j]; break; }
      if (last[1] < 20000) throw new Error('offline'); var v = last[0] - from[0] > 300 ? (last[1] - from[1]) * 8 / (last[0] - from[0]) / 1000 : last[1] * 8 / last[0] / 1000; return { v: v, busy: loaded.length ? mid(loaded) : 0 };
    }
    var down = await way('down', async function (n, add, end) {
      var c = new AbortController(); end(function () { c.abort(); }); var r = await fetch(url('down', '&n=' + n), { cache: 'no-store', signal: c.signal }); if (!r.ok) throw new Error('refused'); var b = r.body.getReader(); for (;;) { var x = await b.read(); if (x.done) return; add(x.value.byteLength); }
    }, o.light ? 5000 : 9000, o.light ? 15e6 : 120e6);
    var seed = new Uint8Array(65536); crypto.getRandomValues(seed);
    var up = await way('up', function (n, add, end) {
      return new Promise(function (ok, no) { var parts = [], left = n; while (left > 0) { parts.push(left >= 65536 ? seed : seed.subarray(0, left)); left -= 65536; } var x = new XMLHttpRequest(), had = 0; end(function () { x.abort(); }); x.open('POST', url('up')); x.upload.onprogress = function (e) { add(e.loaded - had); had = e.loaded; }; x.onload = function () { if (x.status === 200) { if (n > had) add(n - had); ok(); } else no(new Error('refused')); }; x.onerror = x.onabort = function () { no(new Error('cut')); }; x.send(new Blob(parts)); });
    }, o.light ? 4000 : 8000, o.light ? 8e6 : 50e6);
    var r1 = function (v) { return Math.round(v * 10) / 10; }; return { down: r1(down.v), up: r1(up.v), ping: Math.round(base), jitter: r1(jitter), busyDown: Math.round(down.busy), busyUp: Math.round(up.busy), lost: lost, used: used, colo: first.at || '', light: !!o.light, at: Date.now() };
  };
  /* what a result is good for: the numbers a call, a film or a game really needs */
  window.TabSharkSpeed.fit = function (r) {
    var busy = Math.max(r.busyDown || 0, r.busyUp || 0) || r.ping;
    return [{ id: 'read', ok: r.down >= 1.5 }, { id: 'lesson', ok: r.down >= 5 }, { id: 'call', ok: r.down >= 3 && r.up >= 2 && r.ping < 150 && r.jitter < 30, near: r.down >= 1.5 && r.up >= 1 }, { id: 'film', ok: r.down >= 25, near: r.down >= 8 }, { id: 'game', ok: r.ping < 60 && r.jitter < 15, near: r.ping < 110 }, { id: 'send', ok: r.up >= 10, near: r.up >= 3 }, { id: 'house', ok: busy - r.ping < 60, near: busy - r.ping < 200 }];
  };
})();
