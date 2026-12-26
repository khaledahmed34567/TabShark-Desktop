/* Watch rules (Pro). A rule is a display filter with a name and a minimum number of packets. Every
   capture that opens is checked against all of them, and the reader is told which ones matched.
   Rules are kept on this device; nothing about the capture leaves it. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var KEY = 'tabshark.watchrules.v1', MAX = 40, esc = TB.esc;
  function L(en, ar) { return document.documentElement.lang === 'ar' ? ar : en; }
  var PRESETS = [
    ['Connections cut off', 'اتصالات اتقطعت', 'tcp.flags.rst', 1],
    ['Web traffic without encryption', 'تصفح من غير تشفير', 'http', 1],
    ['Telnet', 'Telnet', 'tcp.port == 23', 1],
    ['FTP', 'FTP', 'tcp.port == 21', 1],
    ['Remote desktop', 'سطح مكتب بعيد', 'tcp.port == 3389', 1],
    ['Failed name lookups', 'استعلامات أسماء فاشلة', 'dns && error', 1],
    ['Many retransmissions', 'إعادة إرسال كتير', 'tcp.analysis.retransmission', 10]
  ];

  function read() {
    try {
      var a = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(a) ? a.filter(function (r) { return r && typeof r.name === 'string' && typeof r.filter === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function write(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  /* returns '' when the rule was added, or the reason it was not */
  function add(name, filter, min) {
    name = String(name || '').trim().slice(0, 60); filter = String(filter || '').trim(); min = Math.floor(Number(min));
    if (!name) return L('Give the rule a name.', 'اكتب اسم للقاعدة.');
    if (!filter) return L('Write the filter the rule looks for.', 'اكتب الفلتر اللي القاعدة هتدور عليه.');
    if (!(min >= 1)) return L('The minimum has to be 1 packet or more.', 'الحد الأدنى لازم يكون حزمة واحدة أو أكتر.');
    try { App.compileFilter(filter); } catch (e) { return L('This filter does not work: ', 'الفلتر ده مش شغال: ') + e.message; }
    var list = read();
    if (list.length >= MAX) return L('You have 40 rules, the most there can be. Delete one first.', 'عندك 40 قاعدة وده الحد الأقصى. امسح واحدة الأول.');
    if (list.some(function (r) { return r.filter === filter && r.min === min; })) return L('You already have this rule.', 'القاعدة دي موجودة عندك.');
    list.push({ name: name, filter: filter, min: min });
    return write(list) ? '' : L('The rule could not be saved: storage on this device is full or blocked.', 'القاعدة ما اتحفظتش: التخزين على الجهاز مليان أو مقفول.');
  }
  function check(packets, rules) {
    return (rules || read()).map(function (r) {
      var out = { rule: r, count: 0, first: 0, hit: false, bad: false }, pred;
      try { pred = App.compileFilter(r.filter); } catch (e) { out.bad = true; return out; }
      if (!pred) { out.bad = true; return out; }
      for (var i = 0; i < packets.length; i++) if (pred(packets[i])) { if (!out.count) out.first = packets[i].no; out.count++; }
      out.hit = out.count >= (r.min || 1);
      return out;
    });
  }
  function count(n) { return L(n + (n === 1 ? ' packet' : ' packets'), n === 1 ? 'حزمة واحدة' : n === 2 ? 'حزمتان' : n + (n % 100 >= 3 && n % 100 <= 10 ? ' حزم' : ' حزمة')); }

  function panel(err, keep) {
    var P = App.state.packets || [], open = P.length > 0, res = check(P), have = read().map(function (r) { return r.filter; });
    var free = PRESETS.map(function (p, i) { return [p, i]; }).filter(function (x) { return have.indexOf(x[0][2]) < 0; });
    keep = keep || { name: '', filter: '', min: 1 };
    return '<p class="note">' + esc(L('Each rule is checked on its own every time you open a capture, and you get a message when one matches.', 'كل قاعدة بتتفحص لوحدها كل ما تفتح ملف، وبتوصلك رسالة لو واحدة اتحققت.')) + '</p>' +
      (res.length ? '<ul class="wr-list">' + res.map(function (r, i) {
        var state = r.bad ? L('Filter does not work', 'الفلتر مش شغال') : !open ? L('No capture open', 'مفيش ملف مفتوح') : r.hit ? L('Matched: ', 'اتحققت: ') + count(r.count) : r.count ? L('Below the minimum: ', 'أقل من الحد: ') + count(r.count) : L('No match', 'ما اتحققتش');
        return '<li class="' + (open && r.hit ? 'hit' : '') + '"><div class="wr-main"><b dir="auto">' + esc(r.rule.name) + '</b><code dir="ltr">' + esc(r.rule.filter) + (r.rule.min > 1 ? '  ≥ ' + r.rule.min : '') + '</code></div><span class="wr-res">' + esc(state) + '</span>' +
          (open && r.count ? '<button class="btn ghost sm" type="button" data-f="' + esc(r.rule.filter) + '">' + esc(L('Show them', 'اعرضها')) + '</button>' : '') +
          '<button class="btn ghost sm" type="button" data-wr-del="' + i + '" aria-label="' + esc(L('Delete rule: ', 'امسح القاعدة: ') + r.rule.name) + '">' + esc(L('Delete', 'امسح')) + '</button></li>';
      }).join('') + '</ul>' : '<p>' + esc(L('No rules yet. Add a ready one, or write your own below.', 'لسه مفيش قواعد. ضيف واحدة جاهزة أو اكتب قاعدتك تحت.')) + '</p>') +
      (free.length ? '<div class="wr-pre">' + free.map(function (x) { return '<button class="btn ghost sm" type="button" data-wr-pre="' + x[1] + '">+ ' + esc(L(x[0][0], x[0][1])) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="wr-form"><label class="xfield"><span>' + esc(L('Name', 'الاسم')) + '</span><input type="text" data-wr="name" maxlength="60" dir="auto" value="' + esc(keep.name) + '"></label>' +
      '<label class="xfield"><span>' + esc(L('Display filter', 'الفلتر')) + '</span><input type="text" data-wr="filter" dir="ltr" spellcheck="false" autocomplete="off" placeholder="tcp.port == 22" value="' + esc(keep.filter) + '"></label>' +
      '<label class="xfield n"><span>' + esc(L('Minimum packets', 'أقل عدد حزم')) + '</span><input type="number" data-wr="min" min="1" step="1" dir="ltr" value="' + esc(keep.min) + '"></label>' +
      '<button class="btn" type="button" data-wr-add>' + esc(L('Add rule', 'أضف القاعدة')) + '</button></div><p class="wr-err" role="alert">' + esc(err || '') + '</p>';
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-wr-add],[data-wr-del],[data-wr-pre]'), out = b && b.closest('.xtbout'); if (!out) return;
    if (b.hasAttribute('data-wr-del')) {
      var l = read(); l.splice(Number(b.getAttribute('data-wr-del')), 1);
      out.innerHTML = panel(write(l) ? '' : L('The rule could not be deleted.', 'القاعدة ما اتمسحتش.')); focusFirst(out); return;
    }
    if (b.hasAttribute('data-wr-pre')) { var p = PRESETS[Number(b.getAttribute('data-wr-pre'))]; out.innerHTML = panel(add(L(p[0], p[1]), p[2], p[3])); focusFirst(out); return; }
    var v = {}; [].forEach.call(out.querySelectorAll('[data-wr]'), function (i) { v[i.getAttribute('data-wr')] = i.value; });
    var err = add(v.name, v.filter, v.min);
    out.innerHTML = panel(err, err ? v : null); focusFirst(out);
  });
  function focusFirst(out) { var i = out.querySelector('[data-wr="name"]'); if (i) i.focus(); }

  /* the check on every capture that opens */
  var seen = null;
  function onOpen() {
    var P = App.state.packets; if (!P || !P.length || P === seen) return;
    var plan = window.TabSharkPlan; if (!plan || !plan.can || !plan.can('rules')) return; /* asked again when the plan arrives */
    seen = P;
    var hits = check(P).filter(function (r) { return r.hit; }); if (!hits.length) return;
    var names = hits.slice(0, 3).map(function (r) { return r.rule.name; }).join(L(', ', '، '));
    var rest = hits.length > 3 ? L(' and ' + (hits.length - 3) + ' more', ' و' + (hits.length - 3) + ' غيرها') : '';
    App.toast(L('Watch rules matched: ', 'قواعد المراقبة اتحققت: ') + names + rest, true);
  }
  var nm = document.getElementById('fi-format'), box = document.getElementById('fileinfo');
  if (nm && box && window.MutationObserver) {
    var mo = new MutationObserver(function () { setTimeout(onOpen, 0); });
    mo.observe(nm, { childList: true, characterData: true, subtree: true });
    mo.observe(box, { attributes: true, attributeFilter: ['hidden'] });
  }
  document.addEventListener('tabshark:plan', onOpen);

  TB.addAR({ 'Watch rules': 'قواعد المراقبة' });
  TB.register({ id: 'watchrules', g: 'h', n: 'Watch rules', form: [], out: function () { return panel(); } });
  window.TabSharkWatchRules = { read: read, add: add, check: check, panel: panel, KEY: KEY, presets: PRESETS };
})();
