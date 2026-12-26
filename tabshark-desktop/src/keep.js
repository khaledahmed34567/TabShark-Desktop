'use strict';
/* TabShark keep: (1) switching the language keeps the open capture, filter and selected packet, (2) captures saved on this device (IndexedDB), listed so they can be reopened.
   Everything stays on this device. Nothing is uploaded here. */
(function () {
  var App = window.TabSharkInternals, Ap = window.TabSharkApp, TB = window.TabSharkToolbox;
  if (!App || !Ap) return;
  var DB = 'tabshark-keep', MAX_ITEMS = 10, MAX_TOTAL = 200 * 1048576, MAX_ONE = 100 * 1048576;
  function open() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('resume'); var s = r.result.createObjectStore('saved', { keyPath: 'id' }); s.createIndex('at', 'at'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function tx(store, mode, fn) {
    return open().then(function (db) { return new Promise(function (res, rej) {
      var t = db.transaction(store, mode), s = t.objectStore(store), out = fn(s);
      t.oncomplete = function () { var v = out && out.result !== undefined ? out.result : out; db.close(); res(v); }; t.onerror = t.onabort = function () { db.close(); rej(t.error); };
    }); });
  }
  var has = function () { return !!(App.state && App.state.raw && App.state.packets && App.state.packets.length); };

  /* ---- 1. language switch keeps the capture ---- */
  function stash() {
    if (!has()) return Promise.resolve(false);
    var s = App.state, rec = { name: s.name, raw: s.raw, filter: ($('filter') || {}).value || '', sel: s.sel, at: Date.now() };
    return tx('resume', 'readwrite', function (st) { return st.put(rec, 'cur'); }).then(function () { return true; }, function () { return false; });
  }
  function $(id) { return document.getElementById(id); }
  async function restore() {
    var rec; try { rec = await tx('resume', 'readwrite', function (st) { var g = st.get('cur'); g.onsuccess = function () { st.delete('cur'); }; return g; }); } catch (e) { return false; }
    if (!rec || !rec.raw || Date.now() - rec.at > 120000) return false;
    await Ap.loadBuffer(rec.raw, rec.name);
    if (rec.filter) App.setFilter(rec.filter);
    var vi = App.state.view.indexOf(rec.sel); if (vi >= 0) App.selectView(vi, true);
    return true;
  }
  /* ---- 2. saved captures ---- */
  /* A record only counts as a saved capture when the bytes it claims are the bytes it holds. A write that was cut
     short (a full disk, a tab closed mid-write) must never be listed as if it were complete, because opening it
     would hand the parser a file that is not what the list promised. */
  var whole = function (r) { return !!(r && r.raw && r.raw.byteLength && r.size && r.raw.byteLength === r.size && r.name); };
  var all = function () { return tx('saved', 'readonly', function (s) { return s.getAll(); }).then(function (a) { return (a || []).filter(whole).sort(function (x, y) { return y.at - x.at; }); }, function () { return []; }); };
  var isQuota = function (e) { var n = String((e && (e.name || e.code)) || e || ''); return /quota|space|storage/i.test(n); };
  async function save() {
    if (!has()) return { ok: false, error: 'empty' };
    var s = App.state, size = s.raw.byteLength; if (size > MAX_ONE) return { ok: false, error: 'big' };
    var list = await all(), total = list.reduce(function (n, x) { return n + x.size; }, 0);
    var dup = list.filter(function (x) { return x.name === s.name && x.size === size; })[0]; if (dup) return { ok: true, id: dup.id, dup: true };
    /* two different walls: ten files, or 200 MB in total. Telling someone with ten small captures that
       their storage is full is simply wrong, so each wall gets its own answer. */
    if (list.length >= MAX_ITEMS) return { ok: false, error: 'many' };
    if (total + size > MAX_TOTAL) return { ok: false, error: 'space' };
    var id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try { await tx('saved', 'readwrite', function (st) { return st.put({ id: id, name: s.name, size: size, packets: s.packets.length, at: Date.now(), raw: s.raw }); }); }
    catch (e) { /* the browser refused the write: the open capture is untouched, and the person is told why */ return { ok: false, error: isQuota(e) ? 'quota' : 'write' }; }
    return { ok: true, id: id };
  }
  var openSaved = function (id) { return tx('saved', 'readonly', function (s) { return s.get(id); }).then(function (r) { if (!whole(r)) return false; return admit(function () { return Ap.loadBuffer(r.raw, r.name); }, { again: true }).then(function (ok) { return ok === undefined ? null : r.name || true; }); }); };
  /* a saved capture was counted the day it was first opened: opening it again needs the plan, not a new count */
  function admit(then, what) { return Promise.resolve(Ap.requireAccount ? Ap.requireAccount(then, what) : then()); }
  var del = function (id) { return tx('saved', 'readwrite', function (s) { return s.delete(id); }); };
  /* openCapture tells a caller whether there is anything to lose. Without it, a failed stash and "nothing was
     open" look the same, and a language switch cannot tell when it is about to close someone's capture. */
  window.TabSharkKeep = { beforeReload: stash, restore: restore, save: save, list: all, openSaved: openSaved, remove: del, openCapture: has, parsing: function () { return PBUSY; }, parseWarning: function () { return PTXT[plang()].warn; }, limits: { items: MAX_ITEMS, total: MAX_TOTAL, one: MAX_ONE } };

  /* ---- 4. a parse that is still running ---- */
  /* A parse hands the page back between chunks, so a reload, a close or a navigation can cut it off in the middle.
     Before that happens the page has to warn, and when it comes back it has to say the parse did not finish
     instead of showing an empty workspace as if nothing had ever been opened. */
  var PKEY = 'tabshark.parse.open', PBUSY = false;
  /* The record of a running parse belongs to this tab, not to the browser. In localStorage a second tab would
     read it and claim a parse was lost when nothing was lost, which teaches people to ignore the notice. */
  var pstore = (function () { try { var s = window.sessionStorage; s.setItem('tabshark.probe', '1'); s.removeItem('tabshark.probe'); return s; } catch (e) { return null; } })();
  var PTXT = {
    en: { warn: 'A capture is still being parsed. If you leave now the parse stops and you will have to open the file again.',
          back: 'The last capture did not finish parsing, so nothing was kept. Open the file again.',
          cancel: 'Parsing stopped. Nothing was opened.',
          nofilter: 'Open a capture first. The filter bar appears here once a capture is loaded.' },
    ar: { warn: 'ما زال تحليل الالتقاط جاريًا. إذا غادرت الآن سيتوقف التحليل وستحتاج إلى فتح الملف مرة أخرى.',
          back: 'لم يكتمل تحليل آخر التقاط، لذلك لم يُحفظ شيء. افتح الملف مرة أخرى.',
          cancel: 'أُلغي التحليل. لم يُفتح شيء.',
          nofilter: 'افتح ملف التقاط أولًا، ثم يظهر شريط التصفية هنا.' }
  };
  function plang() { try { return (document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl') ? 'ar' : 'en'; } catch (e) { return 'en'; } }
  function onLeave(e) {
    var msg = PTXT[plang()].warn;
    try { e.preventDefault(); e.returnValue = msg; } catch (x) { /* none */ }
    return msg;
  }
  function parseBegin(name) {
    PBUSY = true; PCANCEL = false;
    try { parseUI(name); } catch (e) { /* none */ }
    try { if (pstore) pstore.setItem(PKEY, JSON.stringify({ name: String(name || ''), at: Date.now() })); } catch (e) { /* none */ }
    try { window.addEventListener('beforeunload', onLeave); } catch (e) { /* none */ }
    try { document.documentElement.setAttribute('data-parsing', '1'); } catch (e) { /* none */ }
  }
  function parseEnd() {
    PBUSY = false;
    try { parseUIEnd(); } catch (e) { /* none */ }
    try { if (pstore) pstore.removeItem(PKEY); } catch (e) { /* none */ }
    try { window.removeEventListener('beforeunload', onLeave); } catch (e) { /* none */ }
    try { document.documentElement.removeAttribute('data-parsing'); } catch (e) { /* none */ }
  }
  if (typeof Ap.loadBuffer === 'function' && !Ap.__parseGuard) {
    var origLoad = Ap.loadBuffer;
    Ap.loadBuffer = function (buf, name) {
      parseBegin(name);
      var done = false, end = function () { if (!done) { done = true; parseEnd(); } };
      var p;
      try { p = origLoad.apply(Ap, arguments); } catch (e) { end(); throw e; }
      return Promise.resolve(p).then(function (v) {
        end();
        if (v === false && PCANCEL) { PCANCEL = false; try { say(PTXT[plang() === 'ar' ? 'ar' : 'en'].cancel, plang() === 'ar').id = 'ts-parsecancel'; } catch (e) { /* none */ } }
        return v;
      }, function (e) { end(); throw e; });
    };
    Ap.__parseGuard = true;
  }
  function say(msg, ar) {
    var bar = document.createElement('div');
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:12px;z-index:2147482000;max-width:min(680px,92vw);background:#3a2a2a;color:#ffd9d9;border:1px solid #7a4a4a;border-radius:10px;padding:10px 14px;font:14px/1.5 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);display:flex;gap:12px;align-items:flex-start';
    var txt = document.createElement('div');
    txt.textContent = msg;
    txt.setAttribute('dir', ar ? 'rtl' : 'ltr');
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'btn ghost sm'; x.style.cssText = 'flex:none';
    x.textContent = ar ? 'إغلاق' : 'Close';
    x.onclick = function () { try { bar.remove(); } catch (e) { /* none */ } };
    bar.appendChild(txt); bar.appendChild(x);
    try { document.body.appendChild(bar); } catch (e) { /* none */ }
    return bar;
  }

  /* the bar that says a parse is running and offers to stop it, so a huge capture is never a page that
     looks frozen and cannot be called off */
  var PUI = null, PTICK = null, PCANCEL = false;
  function pctNow() { try { var f = document.getElementById('progress-fill'); return (f && f.style.width) || '0%'; } catch (e) { return '0%'; } }
  function parseUI(name) {
    if (PUI) return;
    var ar = plang() === 'ar';
    PUI = document.createElement('div');
    PUI.id = 'ts-parse-ui';
    PUI.setAttribute('role', 'status');
    PUI.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:2147482000;display:flex;gap:12px;align-items:center;background:#262335;color:#e8e6f0;border:1px solid #4a4560;border-radius:10px;padding:8px 12px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4)';
    var sp = document.createElement('span');
    sp.id = 'ts-parse-txt';
    sp.setAttribute('dir', ar ? 'rtl' : 'ltr');
    sp.textContent = (ar ? 'جارٍ تحليل ' : 'Parsing ') + (name || '') + ' — ' + pctNow();
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn ghost sm';
    b.textContent = ar ? 'إلغاء' : 'Cancel';
    b.onclick = function () { PCANCEL = true; try { if (Ap.cancelParse) Ap.cancelParse(); } catch (e) { /* none */ } };
    PUI.appendChild(sp); PUI.appendChild(b);
    try { document.body.appendChild(PUI); } catch (e) { /* none */ }
    PTICK = setInterval(function () {
      try { var el = document.getElementById('ts-parse-txt'); if (el) el.textContent = (ar ? 'جارٍ تحليل ' : 'Parsing ') + (name || '') + ' — ' + pctNow(); } catch (e) { /* none */ }
    }, 150);
  }
  function parseUIEnd() {
    if (PTICK) { clearInterval(PTICK); PTICK = null; }
    if (PUI) { try { PUI.remove(); } catch (e) { /* none */ } PUI = null; }
  }

  /* back on the page after a parse was cut off: say so, and name the file when the record still has it */
  function noticeBack() {
    var rec = null;
    try { rec = JSON.parse((pstore && pstore.getItem(PKEY)) || 'null'); } catch (e) { rec = null; }
    if (!rec) return;
    try { if (pstore) pstore.removeItem(PKEY); } catch (e) { /* none */ }
    var ar = plang() === 'ar', msg = PTXT[ar ? 'ar' : 'en'].back;
    if (rec.name) msg = (ar ? '«' + rec.name + '»: ' : rec.name + ': ') + msg;
    say(msg, ar).id = 'ts-parseback';
  }
  try { setTimeout(noticeBack, 400); } catch (e) { /* none */ }

  /* ---- 5. deep links ---- */
  /* #filters, #account and #devices open the thing they name instead of dropping the person at the top of the
     page. Anything else is left alone, including the #/x/ share links, which have their own handler. */
  function goHash() {
    var h = String(location.hash || '').replace(/^#\/?/, '').toLowerCase();
    if (h !== 'filters' && h !== 'account' && h !== 'devices') return;
    if (h === 'filters') {
      /* a deep link is someone saying where they want to be: if the account dialog is standing in the way,
         close it rather than answering that the panel is open */
      var dlgEl = document.getElementById('xaccount');
      if (dlgEl) { var cx = dlgEl.querySelector('[data-xclose]'); if (cx) { try { cx.click(); } catch (e) { /* none */ } } }
      var f = document.getElementById('filter'), bar = document.getElementById('filterbar');
      /* with no capture open the filter bar is hidden, so there is nothing to put a cursor in: say that
         instead of landing the person on a page that looks like nothing happened */
      if (!f || (bar && bar.hidden)) {
        var ar = plang() === 'ar';
        try { say(PTXT[ar ? 'ar' : 'en'].nofilter, ar).id = 'ts-nofilter'; } catch (e) { /* none */ }
        return;
      }
      try { f.scrollIntoView({ block: 'center' }); } catch (e) { /* none */ }
      setTimeout(function () { try { f.focus({ preventScroll: true }); } catch (e) { /* none */ } }, dlgEl ? 90 : 0);
      return;
    }
    var A = window.TabSharkAccount;
    if (!A || typeof A.show !== 'function') return;
    try { A.show(); } catch (e) { return; }
    if (h !== 'devices') return;
    setTimeout(function () {
      var d = document.getElementById('xa-devs');
      if (!d) return;
      try { d.scrollIntoView({ block: 'center' }); } catch (e) { /* none */ }
      d.setAttribute('tabindex', '-1');
      try { d.focus({ preventScroll: true }); } catch (e) { /* none */ }
      var was = d.style.outline;
      d.style.outline = '2px solid #7a6cff';
      setTimeout(function () { d.style.outline = was; }, 1600);
    }, 280);
  }
  try { window.addEventListener('hashchange', goHash); } catch (e) { /* none */ }
  try { setTimeout(goHash, 320); } catch (e) { /* none */ }

  /* ---- 3. send to my other device: encrypted here, kept 10 minutes on the Worker, opened once by the same account ---- */
  var XMAX = 14 * 1048576, A = function () { return window.TabSharkAccount; };
  var enc = function (u8) { var s = '', i; for (i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  var dec = function (b64) { var s = atob(b64), u = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  var b64u = function (u8) { return enc(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var unb64u = function (s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return dec(s); };
  async function seal(name, raw) {
    var nb = new TextEncoder().encode(String(name).slice(0, 200)), plain = new Uint8Array(2 + nb.length + raw.byteLength);
    plain[0] = nb.length >> 8; plain[1] = nb.length & 255; plain.set(nb, 2); plain.set(new Uint8Array(raw), 2 + nb.length);
    var kb = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    var key = await crypto.subtle.importKey('raw', kb, 'AES-GCM', false, ['encrypt']);
    var ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, plain)), out = new Uint8Array(12 + ct.length);
    out.set(iv, 0); out.set(ct, 12); return { d: enc(out), key: b64u(kb) };
  }
  async function unseal(d, keyStr) {
    var all = dec(d), key = await crypto.subtle.importKey('raw', unb64u(keyStr), 'AES-GCM', false, ['decrypt']);
    var plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, key, all.subarray(12)));
    var n = (plain[0] << 8) | plain[1]; return { name: new TextDecoder().decode(plain.subarray(2, 2 + n)), raw: plain.slice(2 + n).buffer };
  }
  async function sendOther() {
    if (!has()) return { ok: false, error: 'empty' };
    var a = A(); if (!a || !a.session || !a.session() || !a.workerCall) return { ok: false, error: 'signin' };
    if (App.state.raw.byteLength > XMAX) return { ok: false, error: 'big' };
    var sl = await seal(App.state.name, App.state.raw), p = await a.workerCall('/xfer/put', { d: sl.d });
    var m = await a.workerCall('/xfer/mail', { id: p.id, key: sl.key });
    return { ok: true, exp: p.exp };
  }
  async function receive(id, key) {
    var a = A(); var r = await a.workerCall('/xfer/get', { id: id });
    var f = await unseal(r.d, key), ok = await admit(function () { return Ap.loadBuffer(f.raw, f.name); }, { size: f.raw.byteLength, name: f.name, buf: f.raw }); return ok === undefined ? null : f.name;
  }
  window.TabSharkKeep.sendOther = sendOther; window.TabSharkKeep.seal = seal; window.TabSharkKeep.unseal = unseal;
  var HM = /^#\/x\/([A-Za-z0-9_-]{22,40})~([A-Za-z0-9_-]{20,64})$/.exec(location.hash || '');
  if (HM) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* none */ }
    var tries = 0, iv = setInterval(function () {
      var a = A(), gate = document.getElementById('xgate');
      if (++tries > 1200) return clearInterval(iv);
      if (!a || !a.session || !a.session() || gate) return;
      clearInterval(iv);
      receive(HM[1], HM[2]).then(function (n) { if (n) App.toast(TB ? TB.t('File received.') : 'File received.'); try { refreshBtn(); announce(); } catch (e) { /* none */ } }, function () { App.toast(TB ? TB.t('This link has expired or was already used.') : 'This link has expired or was already used.', true); });
    }, 500);
  }
  restore().catch(function () { /* none */ });

  if (!TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'Saved captures': 'الملفات المحفوظة', 'Save this capture on this device': 'احفظ هذا الملف على هذا الجهاز', 'Saved on this device only. Nothing is uploaded.': 'يُحفظ على هذا الجهاز فقط. لا يُرفع شيء.',
    'Open': 'فتح', 'Delete': 'حذف', 'No saved captures yet.': 'لا توجد ملفات محفوظة بعد.', 'Saved.': 'تم الحفظ.', 'Already saved.': 'محفوظ مسبقًا.',
    'Storage is full. Delete a saved capture first.': 'المساحة ممتلئة. احذف ملفًا محفوظًا أولًا.', 'This capture is too large to save (over 100 MB).': 'الملف كبير جدًا للحفظ (أكبر من 100 ميغابايت).',
    'packets': 'حزمة', 'Send to my other device': 'أرسل إلى جهازي الآخر', 'We emailed you a link. It works once, for 10 minutes. Open it on your other device and sign in with the same account.': 'أرسلنا لك رابطًا. يعمل مرة واحدة ولمدة 10 دقائق. افتحه على جهازك الآخر وسجّل الدخول بنفس الحساب.', 'Sign in first.': 'سجّل الدخول أولًا.', 'This capture is too large to send (over 14 MB).': 'الملف كبير جدًا للإرسال (أكبر من 14 ميغابايت).', 'Could not send. Try again later.': 'تعذر الإرسال. حاول لاحقًا.', 'You can send up to 5 files a day.': 'يمكنك إرسال حتى 5 ملفات يوميًا.', 'File received.': 'تم استلام الملف.', 'This link has expired or was already used.': 'انتهت صلاحية هذا الرابط أو سبق استخدامه.', 'The file is encrypted on this device. It is kept for 10 minutes, then deleted. Up to 14 MB.': 'يُشفَّر الملف على هذا الجهاز ويُحفظ 10 دقائق ثم يُحذف. حتى 14 ميغابايت.', 'Could not save on this device.': 'تعذر الحفظ على هذا الجهاز.', 'There is no room left on this device. Delete a saved capture, then save again.': 'لا توجد مساحة متبقية على هذا الجهاز. احذف ملفًا محفوظًا ثم احفظ مرة أخرى.', 'This saved capture is incomplete. Delete it and save the file again.': 'هذا الملف المحفوظ غير مكتمل. احذفه واحفظ الملف مرة أخرى.' });
  var fmt = function (n) { return TB.fmtBytes ? TB.fmtBytes(n) : Math.round(n / 1024) + ' KB'; };
  TB.addAR({ 'A saved capture stays on this device and opens again without the file.': 'الملف المحفوظ يبقى على هذا الجهاز ويُفتح مرة أخرى دون الحاجة إلى الملف.', 'Open a capture first, then save it here.': 'افتح ملف التقاط أولاً ثم احفظه هنا.', 'Opened': 'تم الفتح' });

  /* A visible way in, in the top bar next to Share and Findings. The toolbox entry stays exactly where it
     is: this is the same panel, reached by a door people can find without being told the name of a group
     three hundred rows down a list. The label carries the count so the button says what it holds. */
  function refreshBtn() {
    var b = document.getElementById('xb-saved'); if (!b) return;
    all().then(function (l) {
      var n = (l || []).length, base = t('Saved captures'), lbl = base + (n ? ' (' + n + ')' : '');
      var sp = b.querySelector('.xsv-lbl'); if (sp) sp.textContent = lbl;
      b.setAttribute('aria-label', lbl); b.title = lbl;
    });
  }
  function savedButton() {
    if (document.getElementById('xb-saved')) return;
    var anchor = document.getElementById('btn-secreport') || document.getElementById('btn-findings') ||
      document.getElementById('btn-report') || document.getElementById('btn-sample');
    if (!anchor || !anchor.parentNode) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'xb-saved'; b.className = 'btn ghost';
    b.innerHTML = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg><span class="xsv-lbl"></span>';
    b.addEventListener('click', function () { try { TB.open('saved'); } catch (e) { /* none */ } });
    anchor.parentNode.insertBefore(b, anchor);
    refreshBtn();
    try { new MutationObserver(refreshBtn).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] }); } catch (e) { /* none */ }
  }
  /* The count is a claim about storage, so it has to follow storage. IndexedDB fires no event across
     tabs: a capture deleted in one tab would leave the other tab showing a number that is no longer
     true. One channel carries the news, and a focus or a tab becoming visible asks again in case the
     news was missed while the tab was asleep. */
  var BC = null;
  try { if (window.BroadcastChannel) { BC = new BroadcastChannel('tabshark-keep'); BC.onmessage = function () { refreshBtn(); }; } } catch (e) { BC = null; }
  function announce() { try { if (BC) BC.postMessage('changed'); } catch (e) { /* none */ } }
  try { window.addEventListener('focus', refreshBtn); } catch (e) { /* none */ }
  try { document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshBtn(); }); } catch (e) { /* none */ }
  function landOnCapture() {
    try { var pl = document.getElementById('plist') || document.getElementById('pane-list'); if (pl) { pl.scrollIntoView({ block: 'start' }); if (!pl.hasAttribute('tabindex')) pl.setAttribute('tabindex', '-1'); pl.focus({ preventScroll: true }); } } catch (e) { /* none */ }
  }
  async function listHtml() {
    var l = await all();
    return l.length ? '<ul class="xcm-l xkp-l">' + l.map(function (x) { return '<li class="xcm-p"><span class="xcm-n" dir="auto"><b dir="ltr">' + esc(x.name) + '</b> <span class="xcm-h" dir="ltr">' + esc(fmt(x.size)) + ', ' + x.packets + ' ' + esc(t('packets')) + '</span></span><span class="xcm-b"><button class="btn sm" type="button" data-xkp="open" data-id="' + esc(x.id) + '">' + esc(t('Open')) + '</button><button class="btn ghost sm xdanger" type="button" data-xkp="del" data-id="' + esc(x.id) + '">' + esc(t('Delete')) + '</button></span></li>'; }).join('') + '</ul>' : '<p class="note">' + esc(t('No saved captures yet.')) + ' ' + esc(t('A saved capture stays on this device and opens again without the file.')) + '</p>';
  }
  TB.register({ id: 'saved', g: 's', n: 'Saved captures', form: [], out: function () {
    setTimeout(function () { var h = document.getElementById('xkp-list'); if (h) listHtml().then(function (x) { h.innerHTML = x; }); }, 0);
    return '<p>' + esc(t('Saved on this device only. Nothing is uploaded.')) + '</p>' + (has() ? '' : '<p class="note">' + esc(t('Open a capture first, then save it here.')) + '</p>') + (has() ? '<p><button class="btn primary" type="button" data-xkp="save">' + esc(t('Save this capture on this device')) + '</button></p>' : '') + (has() ? '<h3>' + esc(t('Send to my other device')) + '</h3><p class="note">' + esc(t('The file is encrypted on this device. It is kept for 10 minutes, then deleted. Up to 14 MB.')) + '</p><p><button class="btn" type="button" data-xkp="send">' + esc(t('Send to my other device')) + '</button></p>' : '') + '<div class="xmsg" id="xkp-msg" role="status"></div><div id="xkp-list"></div>';
  } });
  try { setTimeout(savedButton, 0); } catch (e) { /* none */ }
  try { window.addEventListener('load', savedButton); } catch (e) { /* none */ }
  document.addEventListener('click', async function (e) {
    var b = e.target.closest && e.target.closest('[data-xkp]'); if (!b) return;
    var a = b.getAttribute('data-xkp'), id = b.getAttribute('data-id'), m = document.getElementById('xkp-msg'), say = function (s, ok) { if (m) { m.textContent = s; m.className = 'xmsg ' + (ok ? 'ok' : 'err'); } };
    try {
      if (a === 'save') { var r = await save(); say(r.ok ? t(r.dup ? 'Already saved.' : 'Saved.') : t(r.error === 'big' ? 'This capture is too large to save (over 100 MB).' : r.error === 'quota' ? 'There is no room left on this device. Delete a saved capture, then save again.' : r.error === 'many' ? 'You have 10 saved captures, the limit. Delete one first.' : r.error === 'space' ? 'Your saved captures already take 200 MB, the limit. Delete one first.' : 'Could not save on this device.'), r.ok); }
      else if (a === 'send') { b.disabled = true; try { var r2 = await sendOther(); say(r2.ok ? t('We emailed you a link. It works once, for 10 minutes. Open it on your other device and sign in with the same account.') : t(r2.error === 'signin' ? 'Sign in first.' : r2.error === 'big' ? 'This capture is too large to send (over 14 MB).' : 'Could not send. Try again later.'), r2.ok); } catch (x) { say(t(x && x.code === 'rate' ? 'You can send up to 5 files a day.' : 'Could not send. Try again later.'), false); } b.disabled = false; return; }
      else if (a === 'del') await del(id);
      else if (a === 'open') { var got = await openSaved(id); if (got === null) return; /* the plan card has the answer */ if (!got) { say(t('This saved capture is incomplete. Delete it and save the file again.'), false); return; } document.querySelectorAll('.xdlg, .dialog').forEach(function (x) { if (x.classList.contains('xdlg')) x.remove(); }); landOnCapture(); try { App.toast(t('Opened') + (typeof got === 'string' ? ': ' + got : '')); } catch (e) { /* none */ } refreshBtn(); return; }
      refreshBtn(); announce();
      var h = document.getElementById('xkp-list'); if (h) h.innerHTML = await listHtml();
    } catch (x) { say(t('Could not save on this device.'), false); }
  });
})();
