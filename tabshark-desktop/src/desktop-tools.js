'use strict';
/* TabShark desktop-only tools. Loaded by the desktop app only (window.tabshark is set by preload.js); the web page never includes this file.
   Everything runs on this device. Batch 1: Go to packet (Ctrl+G), Command palette (Ctrl+K), Shortcuts panel (Ctrl+/), Export JSON, File info and hash. */
(function () {
  var bridge = window.tabshark, App = window.TabSharkInternals, TB = window.TabSharkToolbox;
  if (!bridge || !App || !TB) return;
  var esc = TB.esc, t = TB.t, $ = function (id) { return document.getElementById(id); };
  var isAr = function () { return document.documentElement.classList.contains('ar') || document.documentElement.lang === 'ar'; };
  TB.addAR({
    'Go to packet': 'اذهب إلى الحزمة', 'Packet number': 'رقم الحزمة', 'Go': 'اذهب', 'No such packet.': 'لا توجد حزمة بهذا الرقم.', 'Open a capture first.': 'افتح ملف التقاط أولًا.',
    'Command palette': 'لوحة الأوامر', 'Type a command': 'اكتب أمرًا', 'No matching command.': 'لا يوجد أمر مطابق.',
    'Open capture': 'فتح ملف التقاط', 'Load sample capture': 'تحميل ملف تجريبي', 'Close capture': 'إغلاق الملف', 'Export packets as CSV': 'تصدير الحزم CSV', 'Export packets as JSON': 'تصدير الحزم JSON',
    'Show keyboard shortcuts': 'عرض اختصارات لوحة المفاتيح', 'Open the help guide': 'فتح دليل الاستخدام', 'Keyboard shortcuts': 'اختصارات لوحة المفاتيح', 'Focus the filter bar': 'التركيز على شريط التصفية',
    'Export JSON': 'تصدير JSON', 'Export the packets in the current view as a JSON file. Nothing leaves your device.': 'صدّر الحزم في العرض الحالي كملف JSON. لا يغادر شيء جهازك.',
    'File info and hash': 'معلومات الملف والبصمة', 'Name': 'الاسم', 'Size': 'الحجم', 'SHA-256': 'SHA-256', 'Packets': 'الحزم', 'Duration': 'المدة', 'Started': 'بدأ', 'Hash is calculated when you open a file from disk.': 'تُحسب البصمة عند فتح ملف من القرص.',
    'Copy hash': 'نسخ البصمة', 'Copied.': 'تم النسخ.', 'Exported.': 'تم التصدير.', 'Previous': 'السابق'
  });

  /* ---- Go to packet ---- */
  function gotoPacket(no) {
    var s = App.state, n = Math.floor(Number(no));
    if (!s.packets || !s.packets.length) return { ok: false, error: 'No capture' };
    for (var vi = 0; vi < s.view.length; vi++) if (s.packets[s.view[vi]].no === n) return { ok: true, vi: vi };
    return { ok: false, error: 'No such packet.' };
  }
  /* Every dialog here takes focus when it opens, keeps Tab inside itself, and gives focus
     back to whatever had it when it closes - Escape or a button, same rule. A dialog that
     drops focus on the page behind it is a keyboard trap with a friendly face. */
  function dialog(title, body) {
    document.querySelectorAll('.xdlg.xdt').forEach(function (x) { x.remove(); });
    var prev = document.activeElement;
    var el = document.createElement('div'); el.className = 'xdlg xdt';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1"><button class="x close" type="button" data-xclose aria-label="' + esc(t('Close')) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><h2 class="xtitle">' + esc(title) + '</h2>' + body + '</div>';
    function close() {
      el.remove();
      /* give focus back where it came from; if that element cannot take it any more, land on
         the filter bar rather than on the bare page, so the keyboard user keeps their place */
      try {
        if (prev && prev.focus && document.contains(prev)) {
          prev.focus();
          if (document.activeElement === prev) return;
        }
      } catch (e) { /* gone */ }
      var fb = document.getElementById('filter');
      if (fb && fb.focus) fb.focus();
    }
    function focusables() {
      return Array.prototype.slice.call(el.querySelectorAll('button, input, select, textarea')).filter(function (x) { return !x.disabled && x.type !== 'hidden'; });
    }
    el.addEventListener('click', function (e) { if (e.target.closest('[data-xclose]')) close(); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); close(); return; }
      if (e.key === 'Tab') {
        var f = focusables(); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      }
    });
    document.body.appendChild(el);
    el._close = close;
    try {
      var firstInput = el.querySelector('input, textarea, select');
      var bodyEl = el.querySelector('.dialog');
      (firstInput || el.querySelector('.x.close') || bodyEl).focus();
    } catch (e) { /* nothing to focus */ }
    return el;
  }
  function showGoto() {
    if (!App.state.packets || !App.state.packets.length) { App.toast(t('Open a capture first.'), true); return; }
    var el = dialog(t('Go to packet'), '<label for="xdt-no">' + esc(t('Packet number')) + '</label><div class="xrow"><input id="xdt-no" inputmode="numeric" dir="ltr" maxlength="9" autocomplete="off"><button class="btn primary" id="xdt-go" type="button">' + esc(t('Go')) + '</button></div><div class="xmsg" role="status" id="xdt-msg"></div>');
    var inp = el.querySelector('#xdt-no'), go = function () {
      var r = gotoPacket(inp.value);
      if (r.ok) { el._close(); var rows = document.querySelectorAll('#vrows .row'); App.selectView(r.vi, true); } else { var m = el.querySelector('#xdt-msg'); m.textContent = t(r.error); m.className = 'xmsg err'; }
    };
    el.querySelector('#xdt-go').addEventListener('click', go); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); }); inp.focus();
  }

  /* ---- Export JSON ---- */
  function toJSON(packets, view) {
    return JSON.stringify(view.map(function (i) { var p = packets[i], m = p.m || {}; return { no: p.no, time: Number((p.rel_t || 0).toFixed(6)), source: m.src || '', destination: m.dst || '', protocol: m.proto || '', length: p.origLen, info: m.info || '' }; }), null, 2);
  }
  function save(blob, name) { var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); }
  function exportJSON() {
    var s = App.state; if (!s.packets || !s.packets.length) { App.toast(t('Open a capture first.'), true); return; }
    save(new Blob([toJSON(s.packets, s.view)], { type: 'application/json' }), (s.name || 'capture').replace(/\.[^.]+$/, '').replace(/[^\w.\- ]+/g, '_') + '-packets.json');
    App.toast(t('Exported.'));
  }

  /* ---- File info and hash ---- */
  var info = { name: '', size: 0, sha: '' };
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  async function hashBytes(u8) { try { return hex(await crypto.subtle.digest('SHA-256', u8)); } catch (e) { return ''; } }
  if (bridge.onFileOpened) bridge.onFileOpened(function (p) { info = { name: p.name, size: p.data.byteLength, sha: '' }; hashBytes(p.data).then(function (h) { if (info.name === p.name) info.sha = h; }); });
  function fileInfoHtml() {
    var s = App.state; if (!s.packets || !s.packets.length) return TB.needCap()();
    var P = s.packets, first = P[0], last = P[P.length - 1], dur = (last.rel_t || 0);
    var started = first.sec ? new Date(first.sec * 1000).toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : '';
    var row = function (k, v, id) { return '<tr><th scope="row">' + esc(t(k)) + '</th><td dir="ltr"' + (id ? ' id="' + id + '"' : '') + '>' + esc(v) + '</td></tr>'; };
    return '<table class="xtbl">' + row('Name', s.name) + (info.size ? row('Size', TB.fmtBytes(info.size)) : '') + row('Packets', String(P.length)) + row('Duration', dur.toFixed(3) + ' s') + row('Started', started) +
      row('SHA-256', info.sha || '', 'xdt-sha') + '</table>' + (info.sha ? '<p><button class="btn sm" type="button" data-xdt-copy>' + esc(t('Copy hash')) + '</button></p>' : '<p class="note">' + esc(t('Hash is calculated when you open a file from disk.')) + '</p>');
  }
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-xdt-copy]')) return;
    try { navigator.clipboard.writeText(info.sha); App.toast(t('Copied.')); } catch (x) { /* none */ }
  });
  TB.register({ id: 'fileinfo', g: 's', n: 'File info and hash', form: [], out: fileInfoHtml });
  TB.register({ id: 'exportjson', g: 's', n: 'Export JSON', form: [], out: function () {
    if (!App.state.packets || !App.state.packets.length) return TB.needCap()();
    return '<p>' + esc(t('Export the packets in the current view as a JSON file. Nothing leaves your device.')) + '</p><p><button class="btn primary" type="button" data-xdt-json>' + esc(t('Export JSON')) + '</button></p>';
  } });
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-xdt-json]')) exportJSON(); });

  /* ---- Shortcuts panel and command palette ---- */
  var SHORTCUTS = [['Ctrl+O', 'Open capture'], ['Ctrl+K', 'Command palette'], ['Ctrl+G', 'Go to packet'], ['Ctrl+F', 'Focus the filter bar'], ['Ctrl+/', 'Keyboard shortcuts']];
  function showShortcuts() {
    dialog(t('Keyboard shortcuts'), '<table class="xtbl">' + SHORTCUTS.map(function (r) { return '<tr><th scope="row" dir="ltr"><kbd>' + esc(r[0]) + '</kbd></th><td>' + esc(t(r[1])) + '</td></tr>'; }).join('') + '</table>');
  }
  function commands() {
    var click = function (id) { return function () { var b = $(id); if (b) b.click(); }; };
    return [
      { n: 'Open capture', k: 'Ctrl+O', run: function () { bridge.openFile(); } },
      { n: 'Load sample capture', run: click('btn-sample') },
      { n: 'Close capture', run: click('btn-clear') },
      { n: 'Go to packet', k: 'Ctrl+G', run: showGoto },
      { n: 'Focus the filter bar', k: 'Ctrl+F', run: function () { var f = $('filter'); if (f) f.focus(); } },
      { n: 'Export packets as CSV', run: click('xb-csv') },
      { n: 'Export packets as JSON', run: exportJSON },
      { n: 'Open the help guide', run: click('btn-help') },
      { n: 'Show keyboard shortcuts', k: 'Ctrl+/', run: showShortcuts }
    ];
  }
  function match(list, q) { q = String(q || '').trim().toLowerCase(); return list.filter(function (c) { return !q || c.n.toLowerCase().indexOf(q) >= 0 || t(c.n).toLowerCase().indexOf(q) >= 0; }); }
  function showPalette() {
    var all = commands(), sel = 0, cur = all;
    var el = dialog(t('Command palette'), '<input id="xdt-q" placeholder="' + esc(t('Type a command')) + '" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="xdt-l"><ul class="xcm-l" id="xdt-l" role="listbox"></ul>');
    var q = el.querySelector('#xdt-q'), ul = el.querySelector('#xdt-l');
    function paint() { cur = match(all, q.value); sel = Math.min(sel, Math.max(0, cur.length - 1));
      ul.innerHTML = cur.length ? cur.map(function (c, i) { return '<li role="option" id="xdt-o' + i + '" class="xcm-p" aria-selected="' + (i === sel) + '"><button type="button" class="btn ghost sm' + (i === sel ? ' primary' : '') + '" data-xdt-i="' + i + '" style="width:100%;justify-content:space-between"><span>' + esc(t(c.n)) + '</span>' + (c.k ? '<kbd dir="ltr">' + esc(c.k) + '</kbd>' : '') + '</button></li>'; }).join('') : '<li class="note">' + esc(t('No matching command.')) + '</li>';
      /* a screen reader follows the highlighted command, not the cursor */
      if (cur.length) q.setAttribute('aria-activedescendant', 'xdt-o' + sel); else q.removeAttribute('aria-activedescendant');
    }
    function run(i) { var c = cur[i]; if (!c) return; el._close(); setTimeout(c.run, 0); }
    q.addEventListener('input', function () { sel = 0; paint(); });
    q.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { sel = Math.min(cur.length - 1, sel + 1); paint(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); paint(); e.preventDefault(); }
      else if (e.key === 'Home') { sel = 0; paint(); e.preventDefault(); }
      else if (e.key === 'End') { sel = Math.max(0, cur.length - 1); paint(); e.preventDefault(); }
      else if (e.key === 'Enter') run(sel);
    });
    ul.addEventListener('click', function (e) { var b = e.target.closest('[data-xdt-i]'); if (b) run(+b.getAttribute('data-xdt-i')); });
    paint(); q.focus();
  }
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    var k = e.key.toLowerCase();
    if (k === 'k') { e.preventDefault(); showPalette(); }
    else if (k === 'g') { e.preventDefault(); showGoto(); }
    else if (k === '/') { e.preventDefault(); showShortcuts(); }
    else if (k === 'f') { var f = $('filter'); if (f) { e.preventDefault(); f.focus(); f.select(); } }
  });
  window.TabSharkDesktopTools = { gotoPacket: gotoPacket, toJSON: toJSON, match: match, commands: commands, fileInfoHtml: fileInfoHtml };
})();
