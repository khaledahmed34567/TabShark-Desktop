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
  var all = function () { return tx('saved', 'readonly', function (s) { return s.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return y.at - x.at; }); }, function () { return []; }); };
  async function save() {
    if (!has()) return { ok: false, error: 'empty' };
    var s = App.state, size = s.raw.byteLength; if (size > MAX_ONE) return { ok: false, error: 'big' };
    var list = await all(), total = list.reduce(function (n, x) { return n + x.size; }, 0);
    var dup = list.filter(function (x) { return x.name === s.name && x.size === size; })[0]; if (dup) return { ok: true, id: dup.id, dup: true };
    if (list.length >= MAX_ITEMS || total + size > MAX_TOTAL) return { ok: false, error: 'full' };
    var id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await tx('saved', 'readwrite', function (st) { return st.put({ id: id, name: s.name, size: size, packets: s.packets.length, at: Date.now(), raw: s.raw }); });
    return { ok: true, id: id };
  }
  var openSaved = function (id) { return tx('saved', 'readonly', function (s) { return s.get(id); }).then(function (r) { if (!r) return false; return Ap.loadBuffer(r.raw, r.name).then(function () { return true; }); }); };
  var del = function (id) { return tx('saved', 'readwrite', function (s) { return s.delete(id); }); };
  window.TabSharkKeep = { beforeReload: stash, restore: restore, save: save, list: all, openSaved: openSaved, remove: del, limits: { items: MAX_ITEMS, total: MAX_TOTAL, one: MAX_ONE } };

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
    var f = await unseal(r.d, key); await Ap.loadBuffer(f.raw, f.name); return f.name;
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
      receive(HM[1], HM[2]).then(function () { App.toast(TB ? TB.t('File received.') : 'File received.'); }, function () { App.toast(TB ? TB.t('This link has expired or was already used.') : 'This link has expired or was already used.', true); });
    }, 500);
  }
  restore().catch(function () { /* none */ });

  if (!TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'Saved captures': 'الملفات المحفوظة', 'Save this capture on this device': 'احفظ هذا الملف على هذا الجهاز', 'Saved on this device only. Nothing is uploaded.': 'يُحفظ على هذا الجهاز فقط. لا يُرفع شيء.',
    'Open': 'فتح', 'Delete': 'حذف', 'No saved captures yet.': 'لا توجد ملفات محفوظة بعد.', 'Saved.': 'تم الحفظ.', 'Already saved.': 'محفوظ مسبقًا.',
    'Storage is full. Delete a saved capture first.': 'المساحة ممتلئة. احذف ملفًا محفوظًا أولًا.', 'This capture is too large to save (over 100 MB).': 'الملف كبير جدًا للحفظ (أكبر من 100 ميغابايت).',
    'packets': 'حزمة', 'Send to my other device': 'أرسل إلى جهازي الآخر', 'We emailed you a link. It works once, for 10 minutes. Open it on your other device and sign in with the same account.': 'أرسلنا لك رابطًا. يعمل مرة واحدة ولمدة 10 دقائق. افتحه على جهازك الآخر وسجّل الدخول بنفس الحساب.', 'Sign in first.': 'سجّل الدخول أولًا.', 'This capture is too large to send (over 14 MB).': 'الملف كبير جدًا للإرسال (أكبر من 14 ميغابايت).', 'Could not send. Try again later.': 'تعذر الإرسال. حاول لاحقًا.', 'You can send up to 5 files a day.': 'يمكنك إرسال حتى 5 ملفات يوميًا.', 'File received.': 'تم استلام الملف.', 'This link has expired or was already used.': 'انتهت صلاحية هذا الرابط أو سبق استخدامه.', 'The file is encrypted on this device. It is kept for 10 minutes, then deleted. Up to 14 MB.': 'يُشفَّر الملف على هذا الجهاز ويُحفظ 10 دقائق ثم يُحذف. حتى 14 ميغابايت.', 'Could not save on this device.': 'تعذر الحفظ على هذا الجهاز.' });
  var fmt = function (n) { return TB.fmtBytes ? TB.fmtBytes(n) : Math.round(n / 1024) + ' KB'; };
  async function listHtml() {
    var l = await all();
    return l.length ? '<ul class="xcm-l xkp-l">' + l.map(function (x) { return '<li class="xcm-p"><span class="xcm-n" dir="auto"><b dir="ltr">' + esc(x.name) + '</b> <span class="xcm-h" dir="ltr">' + esc(fmt(x.size)) + ', ' + x.packets + ' ' + esc(t('packets')) + '</span></span><span class="xcm-b"><button class="btn sm" type="button" data-xkp="open" data-id="' + esc(x.id) + '">' + esc(t('Open')) + '</button><button class="btn ghost sm xdanger" type="button" data-xkp="del" data-id="' + esc(x.id) + '">' + esc(t('Delete')) + '</button></span></li>'; }).join('') + '</ul>' : '<p class="note">' + esc(t('No saved captures yet.')) + '</p>';
  }
  TB.register({ id: 'saved', g: 's', n: 'Saved captures', form: [], out: function () {
    setTimeout(function () { var h = document.getElementById('xkp-list'); if (h) listHtml().then(function (x) { h.innerHTML = x; }); }, 0);
    return '<p>' + esc(t('Saved on this device only. Nothing is uploaded.')) + '</p>' + (has() ? '<p><button class="btn primary" type="button" data-xkp="save">' + esc(t('Save this capture on this device')) + '</button></p>' : '') + (has() ? '<h3>' + esc(t('Send to my other device')) + '</h3><p class="note">' + esc(t('The file is encrypted on this device. It is kept for 10 minutes, then deleted. Up to 14 MB.')) + '</p><p><button class="btn" type="button" data-xkp="send">' + esc(t('Send to my other device')) + '</button></p>' : '') + '<div class="xmsg" id="xkp-msg" role="status"></div><div id="xkp-list"></div>';
  } });
  document.addEventListener('click', async function (e) {
    var b = e.target.closest && e.target.closest('[data-xkp]'); if (!b) return;
    var a = b.getAttribute('data-xkp'), id = b.getAttribute('data-id'), m = document.getElementById('xkp-msg'), say = function (s, ok) { if (m) { m.textContent = s; m.className = 'xmsg ' + (ok ? 'ok' : 'err'); } };
    try {
      if (a === 'save') { var r = await save(); say(r.ok ? t(r.dup ? 'Already saved.' : 'Saved.') : t(r.error === 'big' ? 'This capture is too large to save (over 100 MB).' : r.error === 'full' ? 'Storage is full. Delete a saved capture first.' : 'Could not save on this device.'), r.ok); }
      else if (a === 'send') { b.disabled = true; try { var r2 = await sendOther(); say(r2.ok ? t('We emailed you a link. It works once, for 10 minutes. Open it on your other device and sign in with the same account.') : t(r2.error === 'signin' ? 'Sign in first.' : r2.error === 'big' ? 'This capture is too large to send (over 14 MB).' : 'Could not send. Try again later.'), r2.ok); } catch (x) { say(t(x && x.code === 'rate' ? 'You can send up to 5 files a day.' : 'Could not send. Try again later.'), false); } b.disabled = false; return; }
      else if (a === 'del') await del(id);
      else if (a === 'open') { await openSaved(id); document.querySelectorAll('.xdlg, .dialog').forEach(function (x) { if (x.classList.contains('xdlg')) x.remove(); }); return; }
      var h = document.getElementById('xkp-list'); if (h) h.innerHTML = await listHtml();
    } catch (x) { say(t('Could not save on this device.'), false); }
  });
})();
