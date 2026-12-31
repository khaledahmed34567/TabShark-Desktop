/* Puts it together: the side menu, the finder, keys, and starting up. */
(function () {
  'use strict';
  var S = window.S, L = S.L, D = document, nav = S.$('#nav');
  window.TabSharkHost = { begin: function (n) { S.solve(n); } };
  S.nav = function () {
    var had = S.$('[data-go=community]', nav), n = had ? had.dataset.n : '';
    nav.innerHTML = S.shown().map(function (p, i) { return '<button type="button" data-go="' + p.id + '"' + (p.id === S.at ? ' aria-current="page"' : '') + '>' + S.icon(p.icon) + '<span>' + S.T(p.name) + '</span></button>'; }).join(''); S.unread(+n || 0);
  };
  D.addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]'), u = e.target.closest('[data-u]');
    if (g && !g.disabled && !S.busy()) S.go(g.dataset.go); else if (u) S.web(u.dataset.u);
  });
  /* Ctrl+K: any page, any action, any filter */
  function finder() {
    if (S.$('.dlg') || !S.status || !S.status.open || S.busy()) return;
    var acts = S.shown().map(function (p) { return [S.T(p.name), function () { S.go(p.id); }]; }).concat(S.deskTools.map(function (x) { return [L(x[2], x[3]), function () { S.go('desk', x[0]); }]; })).concat([[L('Today\'s challenge', 'تحدي النهارده'), function () { S.go('practice', 'day'); }], [L('Review cards', 'راجع البطاقات'), function () { S.go('practice', 'cards'); }], [L('Orca problems', 'مسائل أوركا'), function () { S.go('orca', 'solve'); }]], S.courseFinds(), window.TabSharkStudy.filters.map(function (f) { return [L(f[2], f[3]), function () { S.lab(f[1]); }, f[1]]; }));
    var d = S.dialog(L('Go to', 'روح لـ'), '<input class="find" type="search" autofocus aria-label="' + L('Search', 'بحث') + '" placeholder="' + L('A page or a filter', 'صفحة أو فلتر') + '"><ul class="go"></ul>'), i = S.$('.find', d), ul = S.$('.go', d), at = 0, l = [];
    d.classList.add('finder');
    function list() { var q = i.value.trim().toLowerCase(); l = acts.filter(function (a) { return !q ? !a[2] : (a[0] + ' ' + (a[2] || '')).toLowerCase().indexOf(q) >= 0; }).slice(0, 9); at = 0; paint(); }
    function paint() { ul.innerHTML = l.map(function (a, k) { return '<li><button type="button" class="' + (k === at ? 'on' : '') + '">' + S.esc(a[0]) + (a[2] ? '<code dir="ltr">' + S.esc(a[2]) + '</code>' : '') + '</button></li>'; }).join('') || '<li class="wait">' + L('Nothing matches.', 'مفيش حاجة بالاسم ده.') + '</li>'; S.$$('button', ul).forEach(function (b, k) { b.onclick = function () { d.end(); l[k][1](); }; }); }
    i.oninput = list; i.onkeydown = function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % (l.length || 1); paint(); } if (e.key === 'Enter' && l[at]) { e.preventDefault(); d.end(); l[at][1](); } }; list();
  }
  S.$('#find').onclick = finder;
  D.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || nav.hidden || S.busy()) return;
    if (e.key.toLowerCase() === 'k') { e.preventDefault(); finder(); }
    if (/^[1-9]$/.test(e.key)) { var p = S.shown()[+e.key - 1]; if (p) { e.preventDefault(); S.go(p.id); } }
  });
  D.addEventListener('dragover', function (e) { e.preventDefault(); }); D.addEventListener('drop', function (e) { e.preventDefault(); if (!nav.hidden && /Files/.test(String(e.dataTransfer && [].slice.call(e.dataTransfer.types)))) S.toast(L('Open the analyzer, then drop the file there.', 'افتح المحلل، وسيب الملف هناك.')); });
  D.addEventListener('contextmenu', function (e) { if (!e.target.closest('input,textarea')) e.preventDefault(); });

  /* the plan can end while the app is open: ask again every ten minutes, and close when the server says no */
  setInterval(async function () { if (nav.hidden || S.busy()) return; var n = await S.A.student('status'); if (!n || !n.ok) return; if (!n.open) return S.start(); var t = S.status.training; S.status = n; if (n.training !== t) S.nav(); S.checkNews(); }, 600000);
  S.open = function () {
    nav.hidden = false; var f = S.$('#find'); f.hidden = false; f.innerHTML = L('Go to', 'روح لـ') + ' <kbd>Ctrl K</kbd>';
    var at = ''; try { at = sessionStorage.getItem('stu.at') || ''; sessionStorage.removeItem('stu.at'); } catch (e) { }
    S.go(S.pages[at] ? at : 'home'); S.checkNews(); S.badges();
  };
  var intro = S.$('#intro'), seen = false; try { seen = sessionStorage.getItem('stu.intro'); sessionStorage.setItem('stu.intro', '1'); } catch (e) { }
  if (seen || S.calm) intro.remove(); else setTimeout(function () { intro.classList.add('out'); setTimeout(function () { intro.remove(); }, 700); }, 1500);
  S.start();
})();
