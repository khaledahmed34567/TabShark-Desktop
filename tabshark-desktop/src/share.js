/* TabShark security report: exposed credentials (service, host, packet, username, MASKED password) and a private, end-to-end encrypted share link.
   The report is encrypted here with AES-256-GCM. The key is put only in the link fragment (after #), which browsers never send to any server.
   The TabShark server stores only the encrypted blob, an expiry and a keyed hash of the recipient email. The recipient opens the link on the TabShark site
   with that email and a code sent to it. Full passwords are never kept: only a mask like ab**** exists in the report. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var lang = function () { var v = ''; try { v = window.TabSharkI18n && window.TabSharkI18n.getLang(); } catch (e) { /* none */ } return v === 'ar' ? 'ar' : 'en'; };
  var SITE = (window.TS && window.TS.siteBase) || (/^https?:$/.test(location.protocol) ? location.origin + '/' : 'https://tabshark.cv/');
  var S = {
    en: { btn: 'Security report', title: 'Security report: exposed credentials', none: 'No exposed credentials were found in this capture.',
      svc: 'Service', host: 'Host', pkt: 'Packet', user: 'Username', pw: 'Password (masked)', typed: 'typed in the session (not extracted)',
      note: 'Passwords are shown masked (for example ab****). The full password is never stored, shown or shared by TabShark. Change every password listed here.',
      toSum: 'Share the analytics summary, or the capture file itself (optional), by email', mailKey: 'Also email the full private link to the recipients (includes the key)', mailKeyWarn: 'Warning: the mail provider and the TabShark server would then see the key and could read the report. Leave this off to send the link yourself.', shareT: 'Share this report privately', shareP: 'The report is encrypted on this device. The TabShark server stores only the encrypted file, never the key. The key is inside the link. The person opens it on the TabShark site with their email and a code we send to it.',
      rcpt: 'Recipients (up to 3). Each gets an email from TabShark and must confirm with a code.', yname: 'Your name', rname: 'Name', remail: 'Email', optional: '(optional)', exp: 'Link expires after', d1: '1 day', d3: '3 days', d7: '7 days', make: 'Create private link', wait: 'Encrypting and uploading...',
      linkT: 'Your private link. Copy it now: it holds the key and cannot be shown again.', copy: 'Copy link', copied: 'Copied.', linkNote: 'TabShark emailed each recipient an invitation (who shared it, the expiry and the report page). That email does NOT contain the key. Send this private link to them yourself. They must use the email you entered for them. Anyone who holds the link but not an allowed email cannot open it.',
      signin: 'Sign in to your TabShark account to share a report.', mine: 'Reports you shared', noneShared: 'You have not shared any report.', to: 'To', created: 'Created', expires: 'Expires', revoke: 'Revoke', revoked: 'Revoked.', confirm: 'Revoke this link? It stops working right away (up to a minute at most).',
      e_email: 'Enter a valid email address and a name for every recipient.', e_yname: 'Enter your name.', invited: 'Invitation emails sent: ', e_none: 'There is nothing to share.', e_offline: 'No internet connection.', e_rate: 'Daily sharing limit reached. Try again tomorrow.', e_busy: 'The free daily sharing limit is used up. Try again tomorrow.', e_verify: 'Verify your email first.', e_many: 'You have 20 active shares. Revoke one first.', e_auth: 'Sign in again.', e_other: 'Could not share. Try again later.', close: 'Close' },
    ar: { btn: 'تقرير الأمان', title: 'تقرير الأمان: بيانات الدخول المكشوفة', none: 'لم تُكتشف بيانات دخول مكشوفة في هذا الالتقاط.',
      svc: 'الخدمة', host: 'المضيف', pkt: 'الحزمة', user: 'اسم المستخدم', pw: 'كلمة المرور (مخفية)', typed: 'كُتبت داخل الجلسة (لم تُستخرج)',
      note: 'تظهر كلمات المرور مخفية (مثل ab****). لا يحفظ TabShark كلمة المرور كاملة ولا يعرضها ولا يشاركها. غيّر كل كلمة مرور مذكورة هنا.',
      toSum: 'شارك ملخص التحليلات، أو ملف الالتقاط نفسه (اختياري)، بالبريد', mailKey: 'أرسل الرابط الخاص الكامل للمستلمين بالبريد أيضاً (يتضمن المفتاح)', mailKeyWarn: 'تحذير: إذا فعّلت هذا فسيرى مزود البريد وخادم TabShark المفتاح ويستطيعان قراءة التقرير. اتركه مغلقاً لترسل الرابط بنفسك.', shareT: 'شارك هذا التقرير بشكل خاص', shareP: 'يُشفَّر التقرير على جهازك. يحفظ خادم TabShark الملف المشفر فقط ولا يملك المفتاح أبدًا. المفتاح داخل الرابط. يفتحه الشخص في موقع TabShark بإيميله ورمز نرسله إليه.',
      rcpt: 'المستلمون (حتى 3). يصل كل واحد منهم إيميل من TabShark ويؤكد بريده برمز.', yname: 'اسمك', rname: 'الاسم', remail: 'البريد', optional: '(اختياري)', exp: 'ينتهي الرابط بعد', d1: 'يوم', d3: '3 أيام', d7: '7 أيام', make: 'إنشاء رابط خاص', wait: 'جارٍ التشفير والرفع...',
      linkT: 'رابطك الخاص. انسخه الآن: يحمل المفتاح ولا يمكن عرضه مرة أخرى.', copy: 'نسخ الرابط', copied: 'تم النسخ.', linkNote: 'أرسل TabShark دعوة بالبريد لكل مستلم (من شاركه وموعد الانتهاء وصفحة التقرير). هذه الرسالة لا تحتوي على المفتاح. أرسل هذا الرابط الخاص لهم بنفسك. عليهم استخدام البريد الذي أدخلته لهم. من يملك الرابط دون بريد مسموح لا يستطيع فتحه.',
      signin: 'سجّل الدخول إلى حسابك في TabShark لمشاركة تقرير.', mine: 'التقارير التي شاركتها', noneShared: 'لم تشارك أي تقرير.', to: 'إلى', created: 'أُنشئ', expires: 'ينتهي', revoke: 'إلغاء', revoked: 'تم الإلغاء.', confirm: 'إلغاء هذا الرابط؟ يتوقف فورًا (بحد أقصى دقيقة).',
      e_email: 'أدخل بريدًا صحيحًا واسمًا لكل مستلم.', e_yname: 'أدخل اسمك.', invited: 'رسائل الدعوة المرسلة: ', e_none: 'لا يوجد ما يمكن مشاركته.', e_offline: 'لا يوجد اتصال بالإنترنت.', e_rate: 'بلغت الحد اليومي للمشاركة. حاول غدًا.', e_busy: 'استُنفد الحد اليومي المجاني للمشاركة. حاول غدًا.', e_verify: 'أكّد بريدك الإلكتروني أولًا.', e_many: 'لديك 20 مشاركة نشطة. ألغِ واحدة أولًا.', e_auth: 'سجّل الدخول مرة أخرى.', e_other: 'تعذّرت المشاركة. حاول لاحقًا.', close: 'إغلاق' }
  };
  var tx = function (k) { return S[lang()][k]; };

  /* ---- crypto: AES-256-GCM, random key and IV, base64url ---- */
  var b64u = function (u8) { var s = ''; for (var i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  async function encryptReport(obj) {
    var c = window.crypto, key = c.getRandomValues(new Uint8Array(32)), iv = c.getRandomValues(new Uint8Array(12));
    var k = await c.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
    var ct = new Uint8Array(await c.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj))));
    return { ct: b64u(ct), iv: b64u(iv), key: b64u(key) };
  }
  function reportData(days, extra) {
    var items = App.credentials ? App.credentials(App.state.packets) : [], now = Date.now();
    return { v: 1, kind: 'credentials', name: String(App.state.name || '').slice(0, 120), created: new Date(now).toISOString(), expires: new Date(now + days * 86400000).toISOString(), ownerName: (extra && extra.ownerName) || '', recipients: (extra && extra.recipients) || [], items: items.map(function (e) { return { service: e.service, host: e.host, addr: e.addr, pkt: e.pkt, user: e.user, pw: e.pw, typed: !!e.typed }; }) };
  }
  var canShare = function () { var A = window.TabSharkAccount; return !!(A && A.cfg && A.cfg.otpUrl && A.workerCall); };
  var signedIn = function () { var A = window.TabSharkAccount; try { return !!(A && A.session && A.session()); } catch (e) { return false; } };
  var when = function (ms) { return new Date(ms).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'; };

  function css() {
    if ($('sh-css')) return;
    var st = document.createElement('style'); st.id = 'sh-css';
    st.textContent = '.shs{margin:16px 0 0;border-top:1px solid var(--border,#2a2a2a);padding-top:12px}.shs h3{margin:0 0 6px;font-size:14px;color:var(--text,#eee);text-transform:none;letter-spacing:0}.shs p{font-size:13px;line-height:1.6;margin:4px 0;color:var(--text-2,#9a9a9a)}' +
      '.shs label{display:block;font-size:12px;color:var(--text-2,#9a9a9a);margin:8px 0 3px}.shs input,.shs select{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:8px;border:1px solid var(--border,#2a2a2a);background:#0c0c0c;color:#eee;font:inherit;user-select:text}' +
      '.shrow{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.shmsg{font-size:13px;margin-top:8px}.shmsg.err{color:#fca5a5}.shmsg.ok{color:#5eead4}.shlink{direction:ltr;text-align:left;font:12px ui-monospace,Consolas,monospace}' +
      '.shlist{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:6px}.shlist li{display:flex;justify-content:space-between;gap:8px;align-items:center;border:1px solid var(--border,#2a2a2a);border-radius:8px;padding:8px 10px;font-size:12px}' +
      '.credtbl{width:100%;border-collapse:collapse;font-size:12.5px;margin:8px 0}.credtbl th,.credtbl td{text-align:start;padding:6px 8px;border-bottom:1px solid var(--border,#2a2a2a);word-break:break-word}.credtbl th{color:var(--text-2,#9a9a9a);font-weight:500}.credtbl td.m{font-family:ui-monospace,Consolas,monospace;direction:ltr}';
    document.head.appendChild(st);
  }


  /* Saved recipients: names and emails of people you shared with, kept in this browser only (localStorage), so you can pick them next time. Each can be removed. */
  var RK = 'tabshark.recipients';
  var RS = { en: { t: 'People you shared with before (saved on this device only)', rm: 'Remove', clear: 'Remove all', add: 'Add' }, ar: { t: 'أشخاص شاركت معهم من قبل (محفوظون على هذا الجهاز فقط)', rm: 'إزالة', clear: 'إزالة الكل', add: 'إضافة' } };
  function rcLoad() { try { var a = JSON.parse(localStorage.getItem(RK) || '[]'); return (Array.isArray(a) ? a : []).filter(function (x) { return x && typeof x.email === 'string' && typeof x.name === 'string'; }).slice(0, 50); } catch (e) { return []; } }
  function rcStore(a) { try { if (a.length) localStorage.setItem(RK, JSON.stringify(a.slice(0, 50))); else localStorage.removeItem(RK); } catch (e) { /* storage full or blocked */ } }
  function rcSave(list) {
    var cur = rcLoad(), seen = {}, out = [];
    (list || []).concat(cur).forEach(function (x) { var e = String(x.email || x.e || '').trim().toLowerCase(), n = String(x.name || x.n || '').trim().slice(0, 60); if (e && n && !seen[e]) { seen[e] = 1; out.push({ name: n, email: e }); } });
    rcStore(out);
  }
  function rcRemove(email) { rcStore(rcLoad().filter(function (x) { return x.email !== String(email).toLowerCase(); })); }
  function rcMount(el) {
    var first = el.querySelector('[data-rn]'); if (!first) return; var row = first.parentNode, box = el.querySelector('.shsaved');
    if (!box) { box = document.createElement('div'); box.className = 'shsaved'; row.parentNode.insertBefore(box, row); }
    function draw() {
      var L = RS[lang()], list = rcLoad(); box.innerHTML = ''; box.hidden = !list.length; if (!list.length) return;
      var t = document.createElement('div'); t.className = 'note'; t.textContent = L.t; box.appendChild(t);
      var ul = document.createElement('div'); ul.className = 'shrow'; box.appendChild(ul);
      list.forEach(function (x) {
        var w = document.createElement('span'); w.className = 'shchip'; w.style.cssText = 'display:inline-flex;gap:4px;align-items:center';
        var b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.setAttribute('data-rcpick', x.email); b.title = L.add; b.textContent = x.name + ' · ' + x.email; b.setAttribute('dir', 'auto');
        var r = document.createElement('button'); r.type = 'button'; r.className = 'btn sm'; r.setAttribute('data-rcrm', x.email); r.setAttribute('aria-label', L.rm + ': ' + x.email); r.title = L.rm; r.textContent = '\u00d7';
        b.addEventListener('click', function () {
          var ns = el.querySelectorAll('[data-rn]'), es = el.querySelectorAll('[data-re]'), i;
          for (i = 0; i < es.length; i++) if (es[i].value.trim().toLowerCase() === x.email) return;
          for (i = 0; i < es.length; i++) if (!es[i].value.trim() && !ns[i].value.trim()) break;
          if (i >= es.length) return;
          ns[i].value = x.name; es[i].value = x.email; [ns[i], es[i]].forEach(function (f) { f.dispatchEvent(new Event('input', { bubbles: true })); });
        });
        r.addEventListener('click', function () { rcRemove(x.email); draw(); });
        w.appendChild(b); w.appendChild(r); ul.appendChild(w);
      });
      var c = document.createElement('button'); c.type = 'button'; c.className = 'btn sm'; c.setAttribute('data-rcclear', '1'); c.textContent = L.clear; c.addEventListener('click', function () { rcStore([]); draw(); }); ul.appendChild(c);
    }
    el._rcDraw = draw; draw();
    try { if (window.TabSharkCommunity) window.TabSharkCommunity.mountPicker(el, row); } catch (e9) { /* optional */ }
  }

  function open() {
    css();
    var old = $('sec-dlg'); if (old) old.remove();
    var lg = lang(), L = S[lg], list = App.credentials ? App.credentials(App.state.packets) : [];
    var el = document.createElement('div'); el.id = 'sec-dlg'; el.className = 'xdlg'; el.setAttribute('dir', lg === 'ar' ? 'rtl' : 'ltr');
    var rows = list.map(function (e) { return '<tr><td>' + esc(e.service) + '</td><td class="m">' + esc(e.host) + '</td><td class="m">' + e.pkt + '</td><td class="m">' + esc(e.user || '-') + '</td><td class="m">' + (e.typed ? '<span style="font-family:inherit;direction:' + (lg === 'ar' ? 'rtl' : 'ltr') + '">' + esc(L.typed) + '</span>' : esc(e.pw || '-')) + '</td></tr>'; }).join('');
    var tbl = list.length ? '<table class="credtbl"><thead><tr><th>' + esc(L.svc) + '</th><th>' + esc(L.host) + '</th><th>' + esc(L.pkt) + '</th><th>' + esc(L.user) + '</th><th>' + esc(L.pw) + '</th></tr></thead><tbody>' + rows + '</tbody></table><p class="lb" style="font-size:12px;color:var(--text-2,#9a9a9a)">' + esc(L.note) + '</p>' : '<p>' + esc(L.none) + '</p>';
    var share = '';
    if (list.length && canShare()) {
      share = '<div class="shs"><p><button class="btn primary" type="button" data-sharesum-open>' + esc(L.toSum) + '</button></p><h3>' + esc(L.shareT) + '</h3><p>' + esc(L.shareP) + '</p>' + (signedIn() ?
        '<div id="sh-form"><label for="sh-oname">' + esc(L.yname) + '</label><input id="sh-oname" maxlength="60" autocomplete="name"><label>' + esc(L.rcpt) + '</label>' + [0, 1, 2].map(function (i) { return '<div class="shrow"><input data-rn="' + i + '" maxlength="60" placeholder="' + esc(L.rname + (i ? ' ' + L.optional : '')) + '" style="flex:1 1 40%"><input data-re="' + i + '" type="email" dir="ltr" maxlength="120" placeholder="' + esc(L.remail + (i ? ' ' + L.optional : '')) + '" autocomplete="off" style="flex:1 1 55%"></div>'; }).join('') + '<label for="sh-days">' + esc(L.exp) + '</label><select id="sh-days"><option value="1">' + esc(L.d1) + '</option><option value="3">' + esc(L.d3) + '</option><option value="7" selected>' + esc(L.d7) + '</option></select>' +
        '<div class="shrow"><label style="display:flex;gap:8px;align-items:center;width:100%"><input type="checkbox" id="sh-mailkey" style="width:auto;flex:none;margin:0"> ' + esc(L.mailKey) + '</label></div><p class="shmsg err" id="sh-mailwarn" style="font-size:12px">' + esc(L.mailKeyWarn) + '</p>' + '<div class="shrow"><button class="btn sm" id="sh-make" type="button">' + esc(L.make) + '</button></div></div><div id="sh-out"></div>' : '<p>' + esc(L.signin) + '</p>') +
        (signedIn() ? '<h3 style="margin-top:16px">' + esc(L.mine) + '</h3><ul class="shlist" id="sh-list"></ul>' : '') + '</div>';
    }
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog" role="dialog" aria-modal="true" aria-label="' + esc(L.title) + '"><button class="x close" type="button" data-xclose aria-label="' + esc(L.close) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><h2 class="xtitle">' + esc(L.title) + '</h2><div style="max-height:72vh;overflow:auto">' + tbl + share + '</div></div>';
    el.addEventListener('click', function (e) { if (e.target.closest('[data-xclose]')) el.remove(); });
    document.body.appendChild(el);
    if (App.sealInto) App.sealInto(el.querySelector('.xdialog > div'), list.length);
    var on = el.querySelector('#sh-oname'); if (on) { try { on.value = localStorage.getItem('tabshark.ownername') || ''; } catch (e) { /* ok */ } }
    rcMount(el);
    var mk = el.querySelector('#sh-make'); if (mk) { mk.addEventListener('click', function () { create(el); }); refresh(el); }
    return el;
  }
  var msg = function (el, key, ok) { var m = el.querySelector('#sh-out'); m.innerHTML = key ? '<p class="shmsg ' + (ok ? 'ok' : 'err') + '">' + esc(tx(key)) + '</p>' : ''; };
  var errKey = function (e) { return { offline: 'e_offline', rate: 'e_rate', busy: 'e_busy', verify: 'e_verify', many: 'e_many', auth: 'e_auth' }[e && e.code] || 'e_other'; };

  async function create(el) {
    var L = S[lang()], days = Number(el.querySelector('#sh-days').value), oname = String(el.querySelector('#sh-oname').value || '').trim(), rc = [], bad = false, hs = (window.TabSharkCommunity && window.TabSharkCommunity.selected(el)) || [];
    for (var i = 0; i < 3; i++) {
      var n = String(el.querySelector('[data-rn="' + i + '"]').value || '').trim(), e = String(el.querySelector('[data-re="' + i + '"]').value || '').trim().toLowerCase();
      if (!n && !e && (i || hs.length)) continue;
      if (!n || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) || e.length > 120) bad = true; else rc.push({ name: n.slice(0, 60), email: e });
    }
    if (!oname) { msg(el, 'e_yname', false); return; }
    if (bad || (!rc.length && !hs.length)) { msg(el, 'e_email', false); return; }
    try { localStorage.setItem('tabshark.ownername', oname); } catch (e2) { /* ok */ }
    var data = reportData(days, { ownerName: oname.slice(0, 60), recipients: rc }); if (!data.items.length) { msg(el, 'e_none', false); return; }
    var mailKey = !!(el.querySelector('#sh-mailkey') || {}).checked; var btn = el.querySelector('#sh-make'); btn.disabled = true; msg(el, 'wait', true);
    try {
      var enc = await encryptReport(data);
      var d = await window.TabSharkAccount.workerCall('/share/create', { ct: enc.ct, iv: enc.iv, rcpts: rc, handles: hs.map(function (h) { return h.handle; }), ownerName: oname, days: days, lang: lang(), withKey: mailKey, key: mailKey ? enc.key : undefined });
      var base = (window.TabSharkAccount.cfg && window.TabSharkAccount.cfg.siteUrl) || SITE, link = base.replace(/\/?$/, '/') + '#/r/' + d.id + '~' + enc.key;
      el.querySelector('#sh-out').innerHTML = '<p class="shmsg ok">' + esc(L.invited) + esc(d.invited) + '. ' + esc(L.linkT) + '</p><input class="shlink" id="sh-link" readonly value="' + esc(link) + '"><div class="shrow"><button class="btn sm" id="sh-copy" type="button">' + esc(L.copy) + '</button></div><p>' + esc(mailKey ? L.mailKeyWarn : L.linkNote) + '</p>';
      el.querySelector('#sh-copy').addEventListener('click', function () { var i = el.querySelector('#sh-link'); i.select(); try { if (navigator.clipboard) navigator.clipboard.writeText(i.value); else document.execCommand('copy'); } catch (e) { /* manual copy */ } this.textContent = tx('copied'); });
      rcSave(rc); if (el._rcDraw) el._rcDraw();
      Array.prototype.forEach.call(el.querySelectorAll('[data-rn],[data-re]'), function (x) { x.value = ''; }); refresh(el);
    } catch (e) { msg(el, errKey(e), false); } finally { btn.disabled = false; }
  }
  async function refresh(el) {
    var ul = el.querySelector('#sh-list'); if (!ul) return; var L = S[lang()];
    try {
      var d = await window.TabSharkAccount.workerCall('/share/list', {});
      ul.innerHTML = d.items.length ? d.items.map(function (x) { return '<li><span dir="ltr">' + esc(L.to) + ': ' + esc([].concat(x.r).join(', ')) + ' &middot; ' + esc(L.expires) + ': ' + esc(when(x.e)) + '</span><button class="btn ghost sm" type="button" data-rv="' + esc(x.id) + '">' + esc(L.revoke) + '</button></li>'; }).join('') : '<li>' + esc(L.noneShared) + '</li>';
      Array.prototype.forEach.call(ul.querySelectorAll('[data-rv]'), function (b) { b.addEventListener('click', async function () {
        if (!window.confirm(L.confirm)) return; b.disabled = true;
        try { await window.TabSharkAccount.workerCall('/share/revoke', { id: b.getAttribute('data-rv') }); msg(el, 'revoked', true); } catch (e) { msg(el, errKey(e), false); }
        refresh(el); }); });
    } catch (e) { ul.innerHTML = ''; }
  }

  function wire() {
    var rep = $('btn-report'), fi = $('fileinfo'); if (!rep || $('btn-secreport')) return;
    var b = document.createElement('button'); b.className = 'btn'; b.id = 'btn-secreport'; b.type = 'button'; b.hidden = true; b.innerHTML = '<span></span>';
    var label = function () { b.firstChild.textContent = tx('btn'); };
    label(); rep.parentNode.insertBefore(b, $('btn-findings') || rep); b.addEventListener('click', open);
    new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
    if (fi) { var sync = function () { b.hidden = fi.hidden; }; sync(); new MutationObserver(sync).observe(fi, { attributes: true, attributeFilter: ['hidden'] }); }
  }
  App.shareInternals = { rcLoad: rcLoad, rcSave: rcSave, rcRemove: rcRemove, rcMount: rcMount, encryptReport: encryptReport, reportData: reportData, open: open, css: css };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
