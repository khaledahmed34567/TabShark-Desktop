/* What every page here uses: two languages, small storage for each account, the router, dialogs and short messages. */
(function () {
  'use strict';
  var S = window.S = {}, D = document, A = window.TabSharkAccount;
  S.A = A;
  S.ar = D.documentElement.lang === 'ar';
  S.L = function (en, ar) { return S.ar ? ar : en; };
  S.T = function (p) { return p ? p[S.ar ? 1 : 0] : ''; };
  S.esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  S.n = function (v) { return '<bdi dir="ltr">' + S.esc(v) + '</bdi>'; };
  S.$ = function (q, el) { return (el || D).querySelector(q); };
  S.$$ = function (q, el) { return [].slice.call((el || D).querySelectorAll(q)); };
  S.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  S.date = function (x, o) { var d = new Date(x); return isNaN(d) ? '' : d.toLocaleDateString(S.ar ? 'ar-EG-u-nu-latn' : 'en-GB', o || { day: 'numeric', month: 'long', year: 'numeric' }); };
  S.dayKey = function (x) { var d = x ? new Date(x) : new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  /* Arabic counts: one, two, three to ten, eleven and up */
  S.count = function (n, en1, enN, one, two, few, many) {
    if (!S.ar) return n + ' ' + (n === 1 ? en1 : enN);
    return n === 1 ? one : n === 2 ? two : '\u2066' + n + '\u2069 ' + (n % 100 >= 3 && n % 100 <= 10 ? few : many);
  };

  /* ---- storage on this device, kept apart for each account ---- */
  var uid = function () { var s = A.session(); return s ? s.uid : 'none'; };
  S.get = function (k, d) { try { var v = localStorage.getItem('stu.' + uid() + '.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  S.set = function (k, v) { try { localStorage.setItem('stu.' + uid() + '.' + k, JSON.stringify(v)); return true; } catch (e) { S.toast(S.L('This device has no room left to save.', 'مفيش مساحة على الجهاز للحفظ.'), 1); return false; } };

  /* ---- what a day holds: minutes of focus, questions, right answers. The streak and the badges read it. ---- */
  S.log = function (what, by) {
    var days = S.get('days', {}), k = S.dayKey(), d = days[k] || (days[k] = {}); d[what] = (d[what] || 0) + (by == null ? 1 : by);
    var keys = Object.keys(days).sort(); while (keys.length > 400) delete days[keys.shift()];
    S.set('days', days); if (S.badges) S.badges();
  };
  S.streak = function () {
    var days = S.get('days', {}), n = 0, d = new Date(); if (!days[S.dayKey(d)]) d.setDate(d.getDate() - 1);
    while (days[S.dayKey(d)]) { n++; d.setDate(d.getDate() - 1); } return n;
  };
  S.total = function (what) { var days = S.get('days', {}); return Object.keys(days).reduce(function (a, k) { return a + (days[k][what] || 0); }, 0); };

  /* ---- short messages and dialogs ---- */
  S.toast = function (t, bad) {
    var e = D.createElement('div'); e.className = 'toast' + (bad ? ' bad' : ''); e.textContent = t; S.$('#toasts').appendChild(e);
    setTimeout(function () { e.classList.add('out'); setTimeout(function () { e.remove(); }, 400); }, 4200);
  };
  S.dialog = function (title, html, o) {
    var last = D.activeElement, d = D.createElement('div'); d.className = 'dlg'; o = o || {};
    d.innerHTML = '<div class="dlg-in card" role="dialog" aria-modal="true" aria-label="' + S.esc(title) + '" tabindex="-1"><div class="dlg-h"><h2>' + S.esc(title) + '</h2><button class="x" type="button" aria-label="' + S.L('Close', 'اقفل') + '">×</button></div>' + html + '</div>';
    d.end = function () { D.removeEventListener('keydown', key, true); d.remove(); if (o.end) o.end(); if (last && last.isConnected) last.focus(); };
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); d.end(); }
      if (e.key !== 'Tab') return;
      var f = S.$$('button,a[href],input,textarea,select', d).filter(function (x) { return !x.disabled && x.offsetParent; }); if (!f.length) return;
      var first = f[0], end = f[f.length - 1], at = D.activeElement;
      if (e.shiftKey && (at === first || !d.contains(at))) { e.preventDefault(); end.focus(); } else if (!e.shiftKey && (at === end || !d.contains(at))) { e.preventDefault(); first.focus(); }
    }
    D.addEventListener('keydown', key, true); D.body.appendChild(d);
    S.$('.x', d).onclick = d.end; d.onmousedown = function (e) { if (e.target === d) d.end(); };
    (S.$('[autofocus]', d) || d.firstChild).focus(); return d;
  };
  S.ask = function (title, text, yes, fn) {
    var d = S.dialog(title, '<p>' + S.esc(text) + '</p><div class="row"><button class="btn blue" data-y type="button">' + S.esc(yes) + '</button><button class="btn" data-n type="button">' + S.L('Cancel', 'إلغاء') + '</button></div>');
    S.$('[data-y]', d).onclick = function () { d.end(); fn(); }; S.$('[data-n]', d).onclick = d.end;
  };
  S.copy = function (t, b) {
    window.tabshark.copyText(t).then(function () { if (!b) return S.toast(S.L('Copied', 'اتنسخ')); var was = b.textContent; b.textContent = S.L('Copied', 'اتنسخ'); b.disabled = true; setTimeout(function () { b.textContent = was; b.disabled = false; }, 1500); });
  };
  S.web = function (u) { window.tabshark.openExternal(u); };
  S.save = function (name, text, type) { var u = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' })), a = D.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); };

  /* ---- pages ---- */
  S.pages = {}; S.order = [];
  /* a page: { id, name: [en, ar], icon, draw(el), leave(), hidden() } */
  S.page = function (p) { S.pages[p.id] = p; S.order.push(p.id); };
  /* the menu, in parts; its order is the order of the tracks and of Ctrl+1 to 9 */
  S.groups = [['', '', ['home']], ['Learn', 'اتعلّم', ['learn', 'files', 'lab', 'practice', 'library', 'orca']], ['Your day', 'يومك', ['desk', 'notes', 'space', 'layth']], ['People', 'الناس', ['community', 'clubs']], ['More', 'كمان', ['all', 'devices', 'speed', 'me', 'help']]];
  S.shown = function () {
    var l = []; S.groups.forEach(function (g) { l = l.concat(g[2]); }); l = l.concat(S.order.filter(function (k) { return l.indexOf(k) < 0; }));
    return l.map(function (k) { return S.pages[k]; }).filter(function (p) { return p && (!p.hidden || !p.hidden()); });
  };
  /* what is opened most comes first on the home page */
  S.used = function (page, id) { var u = S.get('used', {}), k = page + '/' + id; u[k] = (u[k] || 0) + 1; S.set('used', u); };
  /* everything this account keeps on this computer */
  S.keep = function () { var out = {}, h = 'stu.' + uid() + '.', i, k; for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); if (k.indexOf(h) === 0 && !/^(seen|told|nav)$/.test(k.slice(h.length))) try { out[k.slice(h.length)] = JSON.parse(localStorage.getItem(k)); } catch (e) { } } return out; };
  S.at = '';
  S.go = function (id, arg) {
    var p = S.pages[id]; if (!p || (p.hidden && p.hidden())) { id = 'home'; p = S.pages.home; }
    var was = S.pages[S.at]; if (was && was.leave) was.leave();
    S.at = id; var v = S.$('#view');
    D.body.dataset.page = id; D.title = S.T(p.name) + ' · TabShark Students';
    S.$('#lab').hidden = id !== 'lab'; v.hidden = id === 'lab';
    v.innerHTML = ''; v.scrollTop = 0; v.className = 'p-' + id;
    if (S.nav) S.nav(); p.draw(v, arg); S.enter(v);
    if (id !== 'lab') v.focus({ preventScroll: true });
  };
  S.redraw = function () { if (S.at) S.go(S.at); };
  /* things come in one after another, the first ones first */
  S.enter = function (v) { if (S.calm) return; S.$$('[data-in]', v).slice(0, 24).forEach(function (e, i) { e.style.setProperty('--i', i); e.classList.add('in'); }); };
  /* the poster head of a page */
  S.head = function (track, word, small, big, tag, text, more) {
    return '<header class="poster" data-in><div class="p-top"><span class="track">' + S.esc(track) + '</span><span class="p-date" dir="ltr">' + new Date().getFullYear() + '<br>TABSHARK.CV</span></div>' +
      '<div class="p-body"><canvas class="word" data-word="' + S.esc(word) + '" aria-hidden="true"></canvas><div class="p-text"><h1><small>' + small + '</small>' + big + '</h1><p class="tag" dir="ltr">' + S.esc(tag) + '</p><p class="lead">' + text + '</p>' + (more || '') + '</div></div></header>';
  };
  S.track = function (id) { var l = S.shown().map(function (p) { return p.id; }); return 'TRACK ' + ('0' + (l.indexOf(id) + 1)).slice(-2) + '/' + ('0' + l.length).slice(-2); };
  S.chips = function (l, on) { return '<div class="chips" dir="ltr" aria-hidden="true">' + l.map(function (c, i) { return '<span' + (i === (on || 0) ? ' class="on"' : '') + '>/' + S.esc(c) + '</span>'; }).join('') + '</div>'; };
  S.icon = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">' + d + '</svg>'; };
  S.arrow = '<svg class="arrow" viewBox="0 0 90 60" aria-hidden="true"><path pathLength="1" d="M84 8C62 6 34 20 14 46"/><path pathLength="1" d="M34 42 13 48 14 26"/></svg>';
})();
