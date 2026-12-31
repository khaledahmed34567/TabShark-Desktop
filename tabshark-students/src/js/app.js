/* Puts it together: the side menu, the finder, keys, and starting up. */
(function () {
  'use strict';
  var S = window.S, L = S.L, D = document, nav = S.$('#nav');
  window.TabSharkHost = { begin: function (n) { S.solve(n); } };
  S.nav = function () {
    var had = S.$('[data-go=community]', nav), n = had ? had.dataset.n : '';
    var shut = S.get('nav', []), shown = S.shown(), row = function (p) { return '<button type="button" data-go="' + p.id + '" title="' + S.esc(S.T(p.name)) + '"' + (p.id === S.at ? ' aria-current="page"' : '') + '>' + S.icon(p.icon) + '<span>' + S.T(p.name) + '</span></button>'; };
    nav.innerHTML = S.groups.map(function (g, i) {
      var l = shown.filter(function (p) { return g[2].indexOf(p.id) >= 0; }); if (!l.length) return ''; if (!g[0]) return l.map(row).join('');
      var open = shut.indexOf(i) < 0 || l.some(function (p) { return p.id === S.at; });
      return '<section' + (open ? '' : ' class="shut-g"') + '><button type="button" class="g" data-g="' + i + '" aria-expanded="' + open + '">' + L(g[0], g[1]) + '</button><div>' + l.map(row).join('') + '</div></section>';
    }).join(''); S.unread(+n || 0);
  };
  D.addEventListener('click', function (e) {
    var f = e.target.closest('[data-g]'); if (f) { var sh = S.get('nav', []), k = +f.dataset.g, on = f.getAttribute('aria-expanded') === 'true'; S.set('nav', on ? sh.concat(k) : sh.filter(function (x) { return x !== k; })); f.setAttribute('aria-expanded', !on); f.parentNode.classList.toggle('shut-g', on); return; }
    var g = e.target.closest('[data-go]'), u = e.target.closest('[data-u]');
    if (g && !g.disabled && !S.busy()) S.go(g.dataset.go); else if (u) S.web(u.dataset.u);
  });
  /* Ctrl+K: any page, any action, any filter */
  function finder() {
    if (S.$('.dlg') || !S.status || !S.status.open || S.busy()) return;
    var acts = S.shown().map(function (p) { return [S.T(p.name), function () { S.go(p.id); }]; }).concat(S.deskTools.map(function (x) { return [L(x[2], x[3]), function () { S.go('desk', x[0]); }]; })).concat(S.practiceTools.map(function (x) { return [L(x[2], x[3]), function () { S.used('tool', x[0]); S.tool(x[0]); }]; })).concat(S.get('notes', []).filter(function (n) { return n.t; }).map(function (n) { return [n.t, function () { S.go('notes', n.id); }, L('note', 'ملاحظة')]; })).concat([[L('Today\'s challenge', 'تحدي النهارده'), function () { S.go('practice', 'day'); }], [L('Review cards', 'راجع البطاقات'), function () { S.go('practice', 'cards'); }], [L('Orca problems', 'مسائل أوركا'), function () { S.go('orca', 'solve'); }]], S.courseFinds(), window.TabSharkStudy.filters.map(function (f) { return [L(f[2], f[3]), function () { S.lab(f[1]); }, f[1]]; }));
    var d = S.dialog(L('Go to', 'روح لـ'), '<input class="find" type="search" autofocus aria-label="' + L('Search', 'بحث') + '" placeholder="' + L('A page, a tool, a note or a filter', 'صفحة أو أداة أو ملاحظة أو فلتر') + '"><ul class="go"></ul>'), i = S.$('.find', d), ul = S.$('.go', d), at = 0, l = [];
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
  /* ten minutes before a lecture, once */
  setInterval(function () {
    if (nav.hidden || !S.status || S.get('quiet', 0)) return; var w = S.get('week', []), n = w.length && window.TabSharkDesk.next(w, new Date()); if (!n || n.on || n.wait > 10) return;
    var k = S.dayKey() + '/' + n.row.id; if (S.get('told', '') === k) return; S.set('told', k); var t = n.row.name + (n.row.room ? L(', ', '، ') + n.row.room : ''), b = L('Starts at ', 'بتبدأ الساعة ') + n.row.from;
    window.tabshark.attention(); if (!S.busy()) S.toast(t + '. ' + b); try { new Notification(t, { body: b }); } catch (e) { /* the notice in the app is there */ }
  }, 30000);
  S.open = function () {
    nav.hidden = false; var f = S.$('#find'); f.hidden = false; f.innerHTML = L('Go to', 'روح لـ') + ' <kbd>Ctrl K</kbd>';
    var at = ''; try { at = sessionStorage.getItem('stu.at') || ''; sessionStorage.removeItem('stu.at'); } catch (e) { }
    S.go(S.pages[at] ? at : 'home'); S.checkNews(); S.badges();
  };
  var intro = S.$('#intro'), seen = false; try { seen = sessionStorage.getItem('stu.intro'); sessionStorage.setItem('stu.intro', '1'); } catch (e) { }
  if (seen || S.calm) intro.remove(); else setTimeout(function () { intro.classList.add('out'); setTimeout(function () { intro.remove(); }, 700); }, 1500);
  S.start();
})();
