/* TabShark analytics share: sends the recipient a summary (numbers and charts) by the existing private, end-to-end encrypted,
   email-verified link. It NEVER contains the capture file, packets, payloads or passwords.
   Critical findings and host/IP names are added only when the owner ticks the box for them (both off by default). */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var lang = function () { var v = ''; try { v = window.TabSharkI18n && window.TabSharkI18n.getLang(); } catch (e) { /* none */ } if (!v) { try { v = localStorage.getItem('tabshark.lang'); } catch (e2) { /* none */ } } return v === 'ar' ? 'ar' : 'en'; };
  var SITE = (window.TS && window.TS.siteBase) || (/^https?:$/.test(location.protocol) ? location.origin + '/' : 'https://tabshark.cv/');
  var S = {
    en: { fileH: 'Capture file (optional)', fileL: 'Also share the capture file and the full analyses', fileWarn: 'Warning: the capture file holds the real packets, addresses and any data that was not encrypted. Recipients will be able to download it and read every analysis. Off by default. Only you can approve this.', apprL: 'I approve sharing the capture file and full analyses with:', e_big: 'The capture file is too large to share (limit 1.2 MB).', e_approve: 'Tick the approval box to share the capture file.', t: 'Share analytics by email', intro: 'Each recipient gets an email, confirms with a one-time code, and sees summary analytics only. The capture file, packets and raw data are shared only if you tick the approval box below.',
      incl: 'Always included: packet and byte totals, duration, protocol mix, TCP handshake times, DNS and HTTP counts, packet sizes.',
      names: 'Also include IP addresses and domain names (top conversations, hosts)', crit: 'Also include critical findings',
      critWarn: 'Warning: critical findings describe real problems in this capture and can include IP addresses and what was found. Share them only with people you trust. Off by default.',
      yname: 'Your name', rcpt: 'Recipients (up to 3). Each must confirm with a code.', rname: 'Name', remail: 'Email', exp: 'Link expires after', d1: '1 day', d3: '3 days', d7: '7 days', make: 'Create private link', wait: 'Please wait...',
      linkT: 'Your private link. Copy it now: it holds the key and cannot be shown again.', copy: 'Copy link', copied: 'Copied.', invited: 'Invitation emails sent: ', signin: 'Sign in to your TabShark account to share.', close: 'Close',
      e_email: 'Enter a valid email address and a name for every recipient.', e_yname: 'Enter your name.', e_offline: 'No internet connection.', e_rate: 'Daily sharing limit reached. Try again tomorrow.', e_busy: 'Busy right now. Try again in a minute.', e_verify: 'Verify your account email first.', e_many: 'Too many active links. Revoke one first.', e_auth: 'Sign in again.', e_other: 'Could not create the link. Try again.' },
    ar: { fileH: 'ملف الالتقاط (اختياري)', fileL: 'شارك أيضًا ملف الالتقاط والتحليلات الكاملة', fileWarn: 'تحذير: ملف الالتقاط يحتوي الحزم الحقيقية والعناوين وأي بيانات غير مشفرة. سيتمكن المستلمون من تنزيله وقراءة كل التحليلات. مطفأ افتراضيًا. أنت وحدك من يوافق على ذلك.', apprL: 'أوافق على مشاركة ملف الالتقاط والتحليلات الكاملة مع:', e_big: 'ملف الالتقاط كبير جدًا للمشاركة (الحد 1.2 ميجابايت).', e_approve: 'ضع علامة الموافقة لمشاركة ملف الالتقاط.', t: 'مشاركة التحليلات بالبريد', intro: 'يصل كل مستلم إيميل، ويؤكد بريده برمز لمرة واحدة، ثم يرى ملخص التحليلات فقط. ملف الالتقاط والحزم والبيانات الخام لا تُشارَك إلا إذا وافقت بنفسك بعلامة الموافقة أدناه.',
      incl: 'يُضاف دائمًا: إجمالي الحزم والبايتات، المدة، توزيع البروتوكولات، أزمنة مصافحة TCP، أعداد DNS وHTTP، أحجام الحزم.',
      names: 'أضف أيضًا عناوين IP وأسماء النطاقات (أكثر المحادثات، الأجهزة)', crit: 'أضف أيضًا النتائج الحرجة',
      critWarn: 'تحذير: النتائج الحرجة تصف مشاكل حقيقية في هذا الالتقاط وقد تتضمن عناوين IP وما تم اكتشافه. شاركها مع من تثق بهم فقط. مطفأة افتراضيًا.',
      yname: 'اسمك', rcpt: 'المستلمون (حتى 3). يؤكد كل واحد منهم برمز.', rname: 'الاسم', remail: 'البريد', exp: 'ينتهي الرابط بعد', d1: 'يوم', d3: '3 أيام', d7: '7 أيام', make: 'إنشاء رابط خاص', wait: 'من فضلك انتظر...',
      linkT: 'رابطك الخاص. انسخه الآن: يحمل المفتاح ولا يمكن عرضه مرة أخرى.', copy: 'نسخ الرابط', copied: 'تم النسخ.', invited: 'رسائل الدعوة المرسلة: ', signin: 'سجّل الدخول إلى حسابك في TabShark للمشاركة.', close: 'إغلاق',
      e_email: 'أدخل بريدًا صحيحًا واسمًا لكل مستلم.', e_yname: 'أدخل اسمك.', e_offline: 'لا يوجد اتصال بالإنترنت.', e_rate: 'تم بلوغ حد المشاركة اليومي. جرّب غدًا.', e_busy: 'مشغول الآن. جرّب بعد دقيقة.', e_verify: 'أكّد بريد حسابك أولًا.', e_many: 'روابط نشطة كثيرة. ألغِ واحدًا أولًا.', e_auth: 'سجّل الدخول من جديد.', e_other: 'تعذّر إنشاء الرابط. جرّب مرة أخرى.' }
  };
  var tx = function (k) { return S[lang()][k]; };
  var FILE_MAX = 1200000;
  var b64u = function (u8) { var s = ''; for (var i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var fileSize = function () { var r = App.state.raw; return r ? (r.byteLength || r.length || 0) : 0; };
  var canShare = function () { var A = window.TabSharkAccount; return !!(A && A.cfg && A.cfg.otpUrl && A.workerCall); };
  var signedIn = function () { var A = window.TabSharkAccount; try { return !!(A && A.session && A.session()); } catch (e) { return false; } };

  /* The payload. Only aggregates. No packet, no payload, no file name beyond the capture title, no passwords. */
  function summaryData(days, opts) {
    var pk = App.state.packets, X = window.TabSharkExtras, N = window.TabSharkNetwork, now = Date.now(), st = X.stats(pk);
    var hs = N.summary(N.handshakes(pk)), dn = N.dnsInsights(pk), ht = N.httpInsights(pk);
    var d = { v: 1, kind: 'summary', name: String(App.state.name || '').slice(0, 120), created: new Date(now).toISOString(), expires: new Date(now + days * 86400000).toISOString(),
      ownerName: opts.ownerName || '', recipients: opts.recipients || [],
      stats: { packets: st.packets, bytes: st.bytes, duration: st.duration, protos: st.protos.map(function (r) { return { proto: r.proto, packets: r.packets, bytes: r.bytes }; }), problems: { retrans: st.problems.retrans, reset: st.problems.reset, other: st.problems.other } },
      handshake: hs ? { count: hs.count, min: hs.min, median: hs.median, max: hs.max } : null,
      dns: dn.queries ? { queries: dn.queries, answered: dn.answered, unanswered: dn.unanswered.length, failed: dn.failed, median: dn.median, types: dn.types.slice(0, 8), codes: dn.codes } : null,
      http: ht.requests || ht.responses ? { requests: ht.requests, responses: ht.responses, client: ht.client, server: ht.server, methods: ht.methods.slice(0, 8), codes: ht.codes.slice(0, 10) } : null,
      sizes: N.sizes(pk), includes: { names: !!opts.names, critical: !!opts.critical } };
    if (opts.file && App.state.raw) {
      /* Owner approved sharing the capture file and the full analyses. Everything stays inside the same end-to-end encrypted blob. */
      opts.names = true; opts.critical = true; d.includes.names = true; d.includes.critical = true; d.includes.file = true;
      d.file = { name: String(App.state.name || 'capture.pcap').slice(0, 120), size: fileSize(), b64: b64u(new Uint8Array(App.state.raw)) };
      var H = window.TabSharkHunt, hres = H && H.analyze ? H.analyze(pk, 'normal') : null;
      d.analyses = { findings: App.findings ? App.findings(pk).map(function (f) { return { sev: String(f.sev), count: f.count, t: { en: f.t.en, ar: f.t.ar }, what: { en: f.what.en, ar: f.what.ar }, rec: { en: f.rec.en, ar: f.rec.ar } }; }) : [],
        hunt: hres ? { score: hres.score, level: hres.level, items: hres.findings.map(function (f) { var x = H.describe(f); return { sev: f.sev, t: { en: x.en[0], ar: x.ar[0] }, what: { en: x.en[1], ar: x.ar[1] }, rec: { en: x.en[2], ar: x.ar[2] } }; }) } : null };
    }
    if (opts.names) {
      d.top = st.top.map(function (r) { return { name: r.name, packets: r.packets, bytes: r.bytes }; });
      d.hosts = N.hosts(pk).slice(0, 15).map(function (h) { return { ip: h.ip, sentBytes: h.sentBytes, recvBytes: h.recvBytes }; });
    }
    if (opts.critical && App.findings) {
      d.critical = App.findings(pk).filter(function (f) { return f.sev === 'critical'; }).map(function (f) {
        return { count: f.count, t: { en: f.t.en, ar: f.t.ar }, what: { en: f.what.en, ar: f.what.ar }, rec: { en: f.rec.en, ar: f.rec.ar } };
      });
    }
    return d;
  }

  var msg = function (el, key, ok) { var m = el.querySelector('#ss-out'); m.innerHTML = key ? '<p class="shmsg ' + (ok ? 'ok' : 'err') + '">' + esc(tx(key)) + '</p>' : ''; };
  var errKey = function (e) { return { offline: 'e_offline', rate: 'e_rate', busy: 'e_busy', verify: 'e_verify', many: 'e_many', auth: 'e_auth' }[e && e.code] || 'e_other'; };

  function open() {
    try { App.shareInternals.css(); } catch (e0) { /* styles only */ }
    var old = $('sum-dlg'); if (old) old.remove();
    if (!App.state.packets.length) return null;
    var lg = lang(), L = S[lg], el = document.createElement('div');
    el.id = 'sum-dlg'; el.className = 'xdlg'; el.setAttribute('dir', lg === 'ar' ? 'rtl' : 'ltr');
    var form = '';
    if (!canShare()) form = '<p>' + esc(L.signin) + '</p>';
    else if (!signedIn()) form = '<p>' + esc(L.signin) + '</p>';
    else form = '<div class="shs" id="ss-form"><label for="ss-oname">' + esc(L.yname) + '</label><input id="ss-oname" maxlength="60" autocomplete="name"><label>' + esc(L.rcpt) + '</label>' +
      [0, 1, 2].map(function (i) { return '<div class="shrow"><input data-rn="' + i + '" maxlength="60" placeholder="' + esc(L.rname) + '"><input data-re="' + i + '" type="email" dir="ltr" maxlength="120" placeholder="' + esc(L.remail) + '"></div>'; }).join('') +
      '<label for="ss-days">' + esc(L.exp) + '</label><select id="ss-days"><option value="1">' + esc(L.d1) + '</option><option value="3">' + esc(L.d3) + '</option><option value="7" selected>' + esc(L.d7) + '</option></select>' +
      '<div class="shrow"><label style="display:flex;gap:8px;align-items:center;width:100%"><input type="checkbox" id="ss-names" style="width:auto;flex:none;margin:0"> ' + esc(L.names) + '</label></div>' +
      '<div class="shrow"><label style="display:flex;gap:8px;align-items:center;width:100%"><input type="checkbox" id="ss-crit" style="width:auto;flex:none;margin:0"> ' + esc(L.crit) + '</label></div>' +
      '<p class="shmsg err" id="ss-critwarn">' + esc(L.critWarn) + '</p>' +
      '<div class="ssfile"><h3>' + esc(L.fileH) + '</h3>' +
      '<div class="shrow"><label style="display:flex;gap:8px;align-items:center;width:100%"><input type="checkbox" id="ss-file" style="width:auto;flex:none;margin:0"> ' + esc(L.fileL) + '</label></div>' +
      '<div id="ss-filebox" hidden><p class="shmsg err" id="ss-filewarn">' + esc(L.fileWarn) + '</p><div class="shrow"><label style="display:flex;gap:8px;align-items:flex-start;width:100%"><input type="checkbox" id="ss-appr" style="width:auto;flex:none;margin:3px 0 0"> <span>' + esc(L.apprL) + ' <b id="ss-apprto" dir="ltr"></b></span></label></div></div>' +
      '</div>' +
      '<div class="shrow"><button class="btn" id="ss-make" type="button">' + esc(L.make) + '</button></div><div id="ss-out" role="status"></div></div>';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog" role="dialog" aria-modal="true" aria-label="' + esc(L.t) + '"><button class="x close" type="button" data-xclose aria-label="' + esc(L.close) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<h2 class="xtitle">' + esc(L.t) + '</h2><p>' + esc(L.intro) + '</p><p class="note">' + esc(L.incl) + '</p>' + form + '</div>';
    el.addEventListener('click', function (e) { if (e.target.closest('[data-xclose]')) el.remove(); });
    document.body.appendChild(el);
    var on = el.querySelector('#ss-oname'); if (on) { try { on.value = localStorage.getItem('tabshark.ownername') || ''; } catch (e) { /* ok */ } }
    var fl = el.querySelector('#ss-file'), fb = el.querySelector('#ss-filebox');
    var apprTo = function () { var t = []; Array.prototype.forEach.call(el.querySelectorAll('[data-re]'), function (x) { if (x.value.trim()) t.push(x.value.trim()); }); el.querySelector('#ss-apprto').textContent = t.join(', '); };
    if (fl) {
      fl.addEventListener('change', function () { fb.hidden = !fl.checked; el.querySelector('#ss-appr').checked = false; apprTo(); });
      el.addEventListener('input', function (e) { if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-re')) { el.querySelector('#ss-appr').checked = false; apprTo(); } });
    }
    try { App.shareInternals.rcMount(el); } catch (e5) { /* optional */ }
    var mk = el.querySelector('#ss-make'); if (mk) mk.addEventListener('click', function () { create(el); });
    return el;
  }

  async function create(el) {
    var L = S[lang()], days = Number(el.querySelector('#ss-days').value), oname = String(el.querySelector('#ss-oname').value || '').trim(), rc = [], bad = false, hs = (window.TabSharkCommunity && window.TabSharkCommunity.selected(el)) || [];
    for (var i = 0; i < 3; i++) {
      var n = String(el.querySelector('[data-rn="' + i + '"]').value || '').trim(), e = String(el.querySelector('[data-re="' + i + '"]').value || '').trim().toLowerCase();
      if (!n && !e && (i || hs.length)) continue;
      if (!n || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) || e.length > 120) bad = true; else rc.push({ name: n.slice(0, 60), email: e });
    }
    if (!oname) { msg(el, 'e_yname', false); return; }
    if (bad || (!rc.length && !hs.length)) { msg(el, 'e_email', false); return; }
    var wantFile = el.querySelector('#ss-file').checked;
    if (wantFile && !el.querySelector('#ss-appr').checked) { msg(el, 'e_approve', false); return; }
    if (wantFile && (!fileSize() || fileSize() > FILE_MAX)) { msg(el, 'e_big', false); return; }
    try { localStorage.setItem('tabshark.ownername', oname); } catch (e2) { /* ok */ }
    var data = summaryData(days, { ownerName: oname.slice(0, 60), recipients: rc.concat(hs.map(function (h) { return { name: h.name, email: '@' + h.handle }; })), names: el.querySelector('#ss-names').checked, critical: el.querySelector('#ss-crit').checked, file: wantFile });
    var btn = el.querySelector('#ss-make'); btn.disabled = true; msg(el, 'wait', true);
    try {
      var enc = await App.shareInternals.encryptReport(data);
      var d = await window.TabSharkAccount.workerCall('/share/create', { ct: enc.ct, iv: enc.iv, rcpts: rc, handles: hs.map(function (h) { return h.handle; }), ownerName: oname, days: days, lang: lang(), withKey: false });
      var base = (window.TabSharkAccount.cfg && window.TabSharkAccount.cfg.siteUrl) || SITE, link = base.replace(/\/?$/, '/') + '#/r/' + d.id + '~' + enc.key;
      el.querySelector('#ss-out').innerHTML = '<p class="shmsg ok">' + esc(L.invited) + esc(d.invited) + '. ' + esc(L.linkT) + '</p><input class="shlink" id="ss-link" readonly value="' + esc(link) + '"><div class="shrow"><button class="btn sm" id="ss-copy" type="button">' + esc(L.copy) + '</button></div>';
      el.querySelector('#ss-copy').addEventListener('click', function () { var i2 = el.querySelector('#ss-link'); i2.select(); try { if (navigator.clipboard) navigator.clipboard.writeText(i2.value); else document.execCommand('copy'); } catch (e3) { /* manual */ } });
      try { App.shareInternals.rcSave(rc); if (el._rcDraw) el._rcDraw(); } catch (e6) { /* optional */ }
      Array.prototype.forEach.call(el.querySelectorAll('[data-rn],[data-re]'), function (x) { x.value = ''; });
    } catch (e4) { msg(el, errKey(e4), false); } finally { btn.disabled = false; }
  }
  window.TabSharkShareSummary = { open: open, summaryData: summaryData, FILE_MAX: FILE_MAX };
})();
