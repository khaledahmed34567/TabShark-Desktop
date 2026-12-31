/* TabShark shell: puts the top bar in order.
   Every button is still made and wired by the file that owns it. This file only decides where each one
   sits: the ones used every time stay on the bar, reports go in one menu, the rest in another. Buttons
   that arrive late are picked up when they land. It also draws the plan badge. */
(function () {
  'use strict';
  var bar = document.querySelector('#topbar .actions');
  if (!bar) return;
  var $ = function (id) { return document.getElementById(id); };
  function L(en, ar) { return document.documentElement.lang === 'ar' ? ar : en; }
  var CARET = '<svg class="ic ts-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var GEM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M12 20 8.5 9 12 4l3.5 5z"/></svg>';
  /* a menu reads as a list, so every line in it starts with an icon */
  var ICON = {
    'btn-findings': '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', 'btn-secreport': '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/>',
    'btn-report': '<path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6"/>', 'btn-sharesum': '<path d="M12 15V4M8 8l4-4 4 4M5 13v7h14v-7"/>',
    'btn-contact': '<path d="M3 6h18v12H3zM3 7l9 7 9-7"/>', 'btn-home': '<path d="m3 11 9-7 9 7M6 9v11h12V9"/>', 'btn-dl-win': '<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>'
  };
  function addIcons() {
    Object.keys(ICON).forEach(function (id) {
      /* last in the button, first on screen: the files that own these buttons write their label into firstChild */
      var b = $(id); if (!b || b.querySelector('svg')) return;
      b.insertAdjacentHTML('beforeend', '<svg class="ic ts-mi" viewBox="0 0 24 24" aria-hidden="true">' + ICON[id] + '</svg>');
    });
  }
  var DROPS = [];

  function drop(id, en, ar, items) {
    var wrap = document.createElement('div'); wrap.className = 'ts-drop'; wrap.id = id;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.id = id + '-btn';
    b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', id + '-menu');
    b.innerHTML = '<span></span>' + CARET;
    var m = document.createElement('div'); m.className = 'ts-menu'; m.id = id + '-menu'; m.hidden = true;
    wrap.appendChild(b); wrap.appendChild(m); bar.appendChild(wrap);
    var d = { wrap: wrap, btn: b, menu: m, items: items, label: function () { b.firstChild.textContent = L(en, ar); } };
    d.label(); DROPS.push(d);
    function links() { return [].slice.call(m.children).filter(function (x) { return !x.hidden; }); }
    b.addEventListener('click', function () { show(d, m.hidden); });
    wrap.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !m.hidden) { e.preventDefault(); e.stopPropagation(); show(d, false); b.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault(); e.stopPropagation();
      if (m.hidden) show(d, true);
      var l = links(), i = l.indexOf(document.activeElement);
      if (!l.length) return;
      l[i < 0 ? (e.key === 'ArrowDown' ? 0 : l.length - 1) : (i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus();
    });
    /* the item does its own work; the menu only gets out of the way, and hands focus back to a visible button
       so a dialog that remembers its opener has somewhere to return to */
    m.addEventListener('click', function (e) { if (e.target !== m) { b.focus(); show(d, false); } }, true);
    return d;
  }
  function show(d, on) {
    DROPS.forEach(function (x) { var s = x === d && on; x.menu.hidden = !s; x.btn.setAttribute('aria-expanded', String(s)); });
  }
  document.addEventListener('pointerdown', function (e) {
    if (!e.target.closest || !e.target.closest('.ts-drop')) show(null, false);
  }, true);

  var reports = drop('ts-reports', 'Reports', 'التقارير', ['btn-findings', 'btn-secreport', 'btn-report', 'btn-sharesum']);
  var more = drop('ts-more', 'More', 'المزيد', ['btn-sample', 'btn-help', 'btn-info', 'btn-learn', 'btn-class', 'btn-contest', 'btn-books', 'btn-clubs', 'btn-news', 'btn-devs', 'btn-prefs', 'xb-community', 'btn-contact', 'btn-home', 'btn-dl-win']);
  var plan = document.createElement('button'); plan.type = 'button'; plan.className = 'ts-plan'; plan.id = 'ts-plan';
  plan.addEventListener('click', function () { if (window.TabSharkPages) window.TabSharkPages.open('plans'); });
  bar.appendChild(plan);
  var ORDER = ['btn-open', 'btn-ai', 'xb-saved', 'btn-training', 'btn-space', 'ts-reports', 'btn-clear', 'ts-plan', 'btn-lang', 'xb-theme', 'xb-profile', 'ts-more'];
  var TOOLS = ['xb-toolbox', 'xb-science', 'xb-insights', 'xb-prob', 'xb-stats', 'xb-follow', 'xb-filters', 'xb-goto', 'xb-mark', 'xb-nextmark', 'xb-time', 'xb-csv', 'xb-pcap'];

  /* moves only what is out of place, so running it again on a settled bar changes nothing */
  function place(box, ids) {
    var want = ids.map($).filter(Boolean);
    var rest = [].slice.call(box.children).filter(function (x) { return want.indexOf(x) < 0; });
    var all = want.concat(rest), same = all.length === box.children.length;
    for (var i = 0; same && i < all.length; i++) same = box.children[i] === all[i];
    if (!same) all.forEach(function (x) { box.appendChild(x); });
  }
  function arrange() {
    DROPS.forEach(function (d) { place(d.menu, d.items); });
    addIcons();
    place(bar, ORDER);
    if ($('xbtns')) place($('xbtns'), TOOLS);
    /* the quick filters act on the packet list, so they sit in its header and give their row back to the packets */
    var ph = document.querySelector('#pane-list .pane-head'), chips = $('chips'), meta = $('list-meta');
    if (ph && chips && meta && chips.parentNode !== ph) ph.insertBefore(chips, meta);
    /* the bar shows the file's name; its format and link type are one hover away */
    var fn = $('fi-name'); if (fn) fn.title = ['fi-name', 'fi-format', 'fi-link'].map(function (id) { return $(id) ? $(id).textContent : ''; }).filter(Boolean).join(' · ');
    ['btn-ai', 'xb-saved', 'btn-training', 'btn-space', 'btn-clear'].forEach(function (id) { if ($(id)) $(id).classList.add('ts-keep-icon'); });
    ['btn-clear', 'btn-open'].forEach(function (id) { var b = $(id); if (b) b.title = b.textContent.trim(); });
    reports.wrap.hidden = ![].some.call(reports.menu.children, function (x) { return !x.hidden; });
  }
  function paintPlan() {
    var P = window.TabSharkPlan, n = P && P.display ? P.display() : '';
    plan.innerHTML = GEM + '<span></span>';
    plan.lastChild.textContent = n || L('Plans', 'الباقات');
    plan.title = n ? L('Your plan. Open to compare the plans.', 'باقتك الحالية. اضغط لمقارنة الباقات.') : L('Compare the plans', 'قارن بين الباقات');
  }
  var mo = null, queued = false;
  function later() {
    if (queued) return; queued = true;
    setTimeout(function () { queued = false; arrange(); if (mo) mo.takeRecords(); }, 0);
  }
  arrange(); paintPlan();
  document.addEventListener('tabshark:plan', paintPlan);
  if (window.MutationObserver) {
    mo = new MutationObserver(later);
    mo.observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    if ($('xbtns')) mo.observe($('xbtns'), { childList: true });
    new MutationObserver(function () { DROPS.forEach(function (d) { d.label(); }); paintPlan(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  window.addEventListener('load', later);
  window.TabSharkShell = { arrange: arrange, closeMenus: function () { show(null, false); } };
})();
