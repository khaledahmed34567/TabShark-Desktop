'use strict';
/* Features and Telegram inside the app: the same words as the site pages, read from /info-content.js.
   One dialog, two tabs. Read-only: it never calls the Worker, and linking itself happens on the account screen. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var BOT = 'https://t.me/tabshark_bot';
  var SITE = (window.TS && window.TS.siteBase) || (/^https?:$/.test(location.protocol) ? location.origin + '/' : 'https://tabshark.cv/');
  var T = {
    en: {
      btn: 'Features', title: 'Features', sub: 'What TabShark does today',
      tabs: ['Features', 'Telegram'],
      tg_sub: 'Link your account to ‎@tabshark_bot‎',
      open: 'Open ‎@tabshark_bot‎', manage: 'Manage in your account',
      note: 'A code works once, for your account only, and lasts ten minutes. The bot never asks for your password and never sees your capture files.',
      lim: 'TabShark reads capture files you already have. It does not capture live traffic, it does not upload your captures, and nothing is analysed on a server.'
    },
    ar: {
      btn: 'الميزات', title: 'الميزات', sub: 'ما يفعله TabShark اليوم',
      tabs: ['الميزات', 'تيليجرام'],
      tg_sub: 'اربط حسابك بـ ‎@tabshark_bot‎',
      open: 'افتح البوت', manage: 'حسابي',
      note: 'الرمز يعمل مرة واحدة، لحسابك وحده، وصلاحيته عشر دقائق. البوت لا يطلب كلمة المرور ولا يرى ملفات الالتقاط أبداً.',
      lim: 'يقرأ TabShark ملفات الالتقاط التي لديك بالفعل. لا يلتقط حركة مباشرة، ولا يرفع ملفاتك، ولا شيء يُحلَّل على خادم.'
    }
  };
  function lang() { try { return localStorage.getItem('tabshark.lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } }
  function info() { return window.TabSharkInfo || { features: [], link: [] }; }
  function groups(host, list, openFirst) {
    host.textContent = '';
    (list || []).forEach(function (grp, i) {
      var d = document.createElement('details'); if (openFirst && i === 0) d.open = true;
      var sm = document.createElement('summary'); sm.textContent = grp.t[lang()] || grp.t.en; d.appendChild(sm);
      var body = document.createElement('div'); body.className = 'dbody';
      var ul = document.createElement('ul');
      (grp.i || []).forEach(function (x) { var li = document.createElement('li'); li.textContent = x[lang()] || x.en; ul.appendChild(li); });
      body.appendChild(ul); d.appendChild(body); host.appendChild(d);
    });
  }
  function pane(id, list, extra, notes) {
    var sec = document.createElement('div'); sec.id = id; sec.hidden = true;
    var wrap = document.createElement('div'); wrap.className = 'detail';
    var host = document.createElement('div'); wrap.appendChild(host);
    if (extra && extra.length) {
      var row = document.createElement('div'); row.className = 'xbtns';
      extra.forEach(function (n) { row.appendChild(n); });
      wrap.appendChild(row);
    }
    groups(host, list, true);
    (notes || []).forEach(function (line) { var p = document.createElement('p'); p.className = 'xnote'; p.textContent = line; wrap.appendChild(p); });
    sec.appendChild(wrap);
    return sec;
  }
  function linkBtn(label, href, ghost) {
    var a = document.createElement('a'); a.className = ghost ? 'btn ghost' : 'btn'; a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.textContent = label; return a;
  }
  var tab = 0, root = null;
  function esc(v) { return String(v).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function build() {
    if (root) root.remove();
    var w = T[lang()];
    root = document.createElement('div');
    root.id = 'xinfo'; root.className = 'xdlg';
    root.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog" role="dialog" aria-modal="true" aria-label="' + esc(w.title) + '">' +
      '<button class="x close" type="button" data-xclose aria-label="Close"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<h2 class="xtitle">' + esc(w.title) + '</h2><p class="xnote">' + esc(w.sub) + '</p>' +
      '<div class="steps-nav" role="tablist"></div><div class="xinfo-body"></div></div>';
    root.addEventListener('click', function (e) { if (e.target.closest('[data-xclose]')) close(); });
    document.body.appendChild(root);
    var nav = root.querySelector('.steps-nav'), body = root.querySelector('.xinfo-body');
    w.tabs.forEach(function (label, i) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = label;
      b.addEventListener('click', function () { show(i); }); nav.appendChild(b);
    });
    var ft = pane('info-ft', info().features);
    var extras = [linkBtn(w.open, BOT), linkBtn(w.manage, SITE + '#/account', true)];
    var tg = pane('info-tg', info().link, extras, [w.tg_sub, w.note, w.lim]);
    body.appendChild(ft); body.appendChild(tg);
    root.setAttribute('dir', lang() === 'ar' ? 'rtl' : 'ltr');
    show(tab);
    return root;
  }
  function show(i) {
    tab = i; if (!root) return;
    var ft = root.querySelector('#info-ft'), tg = root.querySelector('#info-tg'), nav = root.querySelector('.steps-nav');
    if (ft) ft.hidden = i !== 0;
    if (tg) tg.hidden = i !== 1;
    if (nav) Array.prototype.forEach.call(nav.children, function (b, k) { b.classList.toggle('on', k === i); });
  }
  function open(i) { if (i === 0 || i === 1) tab = i; build(); var c = root && root.querySelector('.close'); if (c) c.focus(); }
  function close() { if (root) { root.remove(); root = null; } }
  function init() {
    var l = T[lang()].btn;
    ['btn-info', 'btn-info2'].forEach(function (id) {
      var b = $(id); if (!b) return;
      if (id === 'btn-info') b.textContent = l;
      b.addEventListener('click', function () { open(0); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root) close(); });
  }
  window.TabSharkInfoDialog = { open: open, close: close, build: build, show: show };
})();
