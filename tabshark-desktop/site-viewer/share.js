'use strict';
/* TabShark private report viewer. The link looks like  #/r/<id>~<key>. The part after # is never sent to any server.
   The report is encrypted with AES-GCM; this page decrypts it here, after the recipient confirmed their email with a code. */
(function () {
  var C = window.TS || {}, $ = function (id) { return document.getElementById(id); };
  var S = {
    en: {
      sT: 'Analytics summary', sOnly: 'This report contains summary analytics only. It does not contain the capture file, packets or raw data.', fT: 'Capture file and full analyses', fNote: 'The sender approved sharing this capture file. It may contain private data. Keep it safe and do not forward it.', fDl: 'Download capture file', fAll: 'All findings', fHunt: 'Threat hunt', fRisk: 'Risk score', fNone: 'Nothing found.', sPk: 'Packets', sBy: 'Bytes', sDu: 'Duration', sPr: 'Protocols', sHs: 'TCP handshake time', sHsN: 'Handshakes measured', sMin: 'Fastest', sMed: 'Median', sMax: 'Slowest', sDns: 'DNS', sQ: 'Queries', sAns: 'Answered', sUn: 'Unanswered', sFail: 'Failed replies', sHttp: 'HTTP', sRq: 'Requests', sRs: 'Responses', s4: 'Client errors (4xx)', s5: 'Server errors (5xx)', sSz: 'Packet sizes', sPb: 'Problems', sRe: 'Retransmissions', sRst: 'Resets', sOt: 'Other', sTop: 'Top conversations', sHosts: 'Hosts', sCrit: 'Critical findings', sNoCrit: 'The sender chose not to share critical findings.', sNoNames: 'IP addresses and domain names were not included.', sWhat: 'What it means', sRec: 'What to do', sNone0: 'No critical findings.',
      t: 'Open a shared security report', intro: 'Someone shared a private TabShark report with you. It is encrypted: only this page, with the private link, can read it.', left: 'This link expires in ', gone: 'This link has expired or was revoked.', expd: 'Expired',
      key: 'Private link or key from the sender', email: 'Your email address (the one the sender used)', sendc: 'Send me a code', codeSent: 'If this email is allowed, a code was sent. It works for 10 minutes.', code: 'Code from the email', open: 'Open report', wait: 'Please wait...',
      hello: 'Hello ', by: 'Shared by ', cap: 'Capture', made: 'Created', rt: 'Time left', title: 'Exposed credentials', svc: 'Service', host: 'Host', pkt: 'Packet', user: 'Username', pw: 'Password (masked)', typed: 'typed in the session (not extracted)', none: 'No exposed credentials in this report.',
      note: 'Passwords are masked. The full password is not in this report. Change every password listed here.', print: 'Print or save as PDF', close: 'Close report',
      e_key: 'The link is incomplete. Paste the full private link you received from the sender.', e_email: 'Enter a valid email address.', e_wrong: 'Wrong code or email.', e_expired: 'The code expired. Send a new one.', e_locked: 'Too many wrong tries. Send a new code.', e_rate: 'Too many requests. Try again later.', e_busy: 'Busy right now. Try again tomorrow.', e_limit: 'This report was opened too many times.', e_net: 'No internet connection.', e_dec: 'This link is damaged or the key is wrong.', e_other: 'Something went wrong. Try again.', d: 'd', h: 'h', m: 'min' },
    ar: {
      sT: 'ملخص التحليلات', sOnly: 'يحتوي هذا التقرير على ملخص التحليلات فقط. لا يحتوي على ملف الالتقاط أو الحزم أو البيانات الخام.', fT: 'ملف الالتقاط والتحليلات الكاملة', fNote: 'وافق المرسل على مشاركة ملف الالتقاط هذا. قد يحتوي بيانات خاصة. احفظه بأمان ولا تعيد إرساله.', fDl: 'تنزيل ملف الالتقاط', fAll: 'كل النتائج', fHunt: 'صيد التهديدات', fRisk: 'درجة الخطر', fNone: 'لا توجد نتائج.', sPk: 'الحزم', sBy: 'البايتات', sDu: 'المدة', sPr: 'البروتوكولات', sHs: 'زمن مصافحة TCP', sHsN: 'مصافحات تم قياسها', sMin: 'الأسرع', sMed: 'الوسيط', sMax: 'الأبطأ', sDns: 'DNS', sQ: 'الاستعلامات', sAns: 'تم الرد', sUn: 'بدون رد', sFail: 'ردود فاشلة', sHttp: 'HTTP', sRq: 'الطلبات', sRs: 'الردود', s4: 'أخطاء العميل (4xx)', s5: 'أخطاء الخادم (5xx)', sSz: 'أحجام الحزم', sPb: 'المشاكل', sRe: 'إعادة إرسال', sRst: 'إعادة ضبط', sOt: 'أخرى', sTop: 'أكثر المحادثات نشاطًا', sHosts: 'الأجهزة', sCrit: 'النتائج الحرجة', sNoCrit: 'اختار المرسل عدم مشاركة النتائج الحرجة.', sNoNames: 'لم تُضمَّن عناوين IP وأسماء النطاقات.', sWhat: 'ماذا يعني', sRec: 'ماذا تفعل', sNone0: 'لا توجد نتائج حرجة.',
      t: 'افتح تقرير أمان مشارك', intro: 'شاركك شخص تقريرًا خاصًا من TabShark. التقرير مشفّر: هذه الصفحة وحدها، مع الرابط الخاص، تستطيع قراءته.', left: 'ينتهي هذا الرابط بعد ', gone: 'انتهى هذا الرابط أو أُلغي.', expd: 'انتهى',
      key: 'الرابط الخاص أو المفتاح من المرسل', email: 'بريدك الإلكتروني (الذي استخدمه المرسل)', sendc: 'أرسل لي رمزًا', codeSent: 'إن كان هذا البريد مسموحًا فقد أُرسل رمز. يعمل 10 دقائق.', code: 'الرمز من الإيميل', open: 'فتح التقرير', wait: 'من فضلك انتظر...',
      hello: 'مرحبًا ', by: 'شاركه ', cap: 'الالتقاط', made: 'تاريخ الإنشاء', rt: 'الوقت المتبقي', title: 'بيانات الدخول المكشوفة', svc: 'الخدمة', host: 'المضيف', pkt: 'الحزمة', user: 'اسم المستخدم', pw: 'كلمة المرور (مخفية)', typed: 'كُتبت داخل الجلسة (لم تُستخرج)', none: 'لا توجد بيانات دخول مكشوفة في هذا التقرير.',
      note: 'كلمات المرور مخفية. كلمة المرور الكاملة ليست في هذا التقرير. غيّر كل كلمة مرور مذكورة هنا.', print: 'طباعة أو حفظ PDF', close: 'إغلاق التقرير',
      e_key: 'الرابط ناقص. الصق الرابط الخاص الكامل الذي وصلك من المرسل.', e_email: 'أدخل بريدًا إلكترونيًا صحيحًا.', e_wrong: 'الرمز أو البريد غير صحيح.', e_expired: 'انتهى الرمز. أرسل رمزًا جديدًا.', e_locked: 'محاولات خاطئة كثيرة. أرسل رمزًا جديدًا.', e_rate: 'طلبات كثيرة. حاول لاحقًا.', e_busy: 'الخدمة مشغولة الآن. حاول غدًا.', e_limit: 'فُتح هذا التقرير مرات كثيرة.', e_net: 'لا يوجد اتصال بالإنترنت.', e_dec: 'الرابط تالف أو المفتاح خاطئ.', e_other: 'حدث خطأ. حاول مرة أخرى.', d: 'يوم', h: 'ساعة', m: 'دقيقة' }
  };
  var L = function (k) { var l = document.documentElement.lang === 'ar' ? 'ar' : 'en'; return S[l][k]; };
  var st = { id: '', key: '', exp: 0, skew: 0, email: '', timer: 0, data: null, meta: null };
  var url = function (p) { return String(C.otpUrl || '').replace(/\/$/, '') + p; };
  async function post(p, body) {
    var r, d = {}; try { r = await fetch(url(p), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { var x = new Error('net'); x.k = 'e_net'; throw x; }
    try { d = await r.json(); } catch (e) { /* empty */ }
    if (!r.ok || !d.ok) { var m = { wrong: 'e_wrong', expired: 'e_expired', locked: 'e_locked', rate: 'e_rate', busy: 'e_busy', limit: 'e_limit', gone: 'gone' }[d.error] || 'e_other', er = new Error(d.error || 'http'); er.k = m; er.left = d.left; throw er; }
    return d;
  }
  var unb64 = function (s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function decrypt(ct, iv, key) {
    var k = await crypto.subtle.importKey('raw', unb64(key), 'AES-GCM', false, ['decrypt']);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, k, unb64(ct))));
  }
  function parseKey(v) { var m = /(?:~|^)([A-Za-z0-9_-]{43})$/.exec(String(v || '').trim()); return m ? m[1] : ''; }
  var left = function () { return st.exp - (Date.now() + st.skew); };
  function fmtLeft(ms) { if (ms <= 0) return L('expd'); var m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); m = m % 60; return (d ? d + ' ' + L('d') + ' ' : '') + (d || h ? h + ' ' + L('h') + ' ' : '') + m + ' ' + L('m'); }
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function msg(text, ok) { var m = $('sh-msg'); m.textContent = text || ''; m.className = 'msg ' + (ok ? 'ok' : 'err'); }
  function clock() { var n = $('sh-left'); if (!n) return; var ms = left(); if (!st.exp || isNaN(ms)) { n.textContent = ''; n.hidden = true; return; } n.hidden = false; n.textContent = ms <= 0 ? L('gone') : L('left') + fmtLeft(ms); n.className = 'tag ' + (ms < 3600000 ? 'warn' : 'ok'); if (ms <= 0 && st.exp) expire(); }
  function expire() { clearInterval(st.timer); st.data = null; $('sh-report').textContent = ''; $('sh-gate').hidden = true; $('sh-report').hidden = true; $('sh-left').textContent = ''; msg(L('gone'), false); }

  function build() {
    var root = $('sh-root'); root.textContent = '';
    root.appendChild(el('h2', '', L('t'))); var p = el('p', '', L('intro')); root.appendChild(p);
    root.appendChild(el('p', 'tag ok', '')).id = 'sh-left';
    var g = el('div', ''); g.id = 'sh-gate';
    var lab = function (text, id, type, ac) { var l = el('label', ''), s = el('span', '', text), i = document.createElement('input'); i.id = id; i.type = type || 'text'; i.setAttribute('dir', 'ltr'); i.autocomplete = ac || 'off'; i.maxLength = 400; l.appendChild(s); l.appendChild(i); return l; };
    if (!st.key) g.appendChild(lab(L('key'), 'sh-key'));
    g.appendChild(lab(L('email'), 'sh-email', 'email', 'email'));
    var r1 = el('div', 'row'), b1 = el('button', 'btn', L('sendc')); b1.type = 'button'; b1.id = 'sh-send'; r1.appendChild(b1); g.appendChild(r1);
    var c = el('div', ''); c.id = 'sh-step2'; c.hidden = true; c.appendChild(lab(L('code'), 'sh-code', 'text', 'one-time-code')); var r2 = el('div', 'row'), b2 = el('button', 'btn', L('open')); b2.type = 'button'; b2.id = 'sh-go'; r2.appendChild(b2); c.appendChild(r2); g.appendChild(c);
    root.appendChild(g); var m = el('p', 'msg'); m.id = 'sh-msg'; m.setAttribute('role', 'status'); root.appendChild(m);
    var rep = el('div', ''); rep.id = 'sh-report'; rep.hidden = true; root.appendChild(rep);
    b1.addEventListener('click', sendCode); b2.addEventListener('click', openReport);
    clock();
  }
  function keyNow() { var k = st.key; if (!k) { var i = $('sh-key'); k = parseKey(i && i.value); } return k; }
  async function sendCode() {
    var email = String($('sh-email').value || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg(L('e_email'), false); return; }
    if (!keyNow()) { msg(L('e_key'), false); return; }
    var b = $('sh-send'); b.disabled = true; msg(L('wait'), true);
    try { await post('/share/otp', { id: st.id, email: email, lang: document.documentElement.lang }); st.email = email; $('sh-step2').hidden = false; msg(L('codeSent'), true); $('sh-code').focus(); }
    catch (e) { msg(L(e.k === 'gone' ? 'gone' : e.k || 'e_other'), false); } finally { b.disabled = false; }
  }
  async function openReport() {
    var key = keyNow(); if (!key) { msg(L('e_key'), false); return; }
    var b = $('sh-go'); b.disabled = true; msg(L('wait'), true);
    try {
      var d = await post('/share/open', { id: st.id, email: st.email, code: String($('sh-code').value || '').replace(/\D/g, '') });
      var data; try { data = await decrypt(d.ct, d.iv, key); } catch (e) { var x = new Error('dec'); x.k = 'e_dec'; throw x; }
      st.key = key; st.exp = d.exp; st.skew = (d.now || Date.now()) - Date.now(); st.data = data; render(data, d); msg('', true);
    } catch (e) { msg(L(e.k || 'e_other') + (e.left != null ? ' (' + e.left + ')' : ''), false); } finally { b.disabled = false; }
  }
  /* analytics summary: numbers only, built with textContent (never innerHTML). No capture file, packets or raw data exist in this payload. */
  function renderSummary(r, data) {
    var lg = document.documentElement.lang === 'ar' ? 'ar' : 'en', num = function (v) { return typeof v === 'number' && isFinite(v) ? v : 0; };
    var fb = function (n) { n = num(n); return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };
    var ms = function (v) { v = num(v) * 1000; return v.toFixed(v < 10 ? 2 : 1) + ' ms'; };
    var cards = function (rows) { return tableRows(rows); };
    var tableRows;
    var table = tableRows = function (rows) { var t = el('table', 'credtbl'), tb = el('tbody'); rows.forEach(function (x) { var tr = el('tr'); x.forEach(function (v, i) { var td = el('td', i ? 'mono' : '', String(v)); td.setAttribute('dir', 'ltr'); tr.appendChild(td); }); tb.appendChild(tr); }); t.appendChild(tb); var w = el('div', 'scroll'); w.appendChild(t); return w; };
    var st = data.stats || {};
    r.appendChild(el('h3', '', L('sT'))); if (!(data.includes && data.includes.file)) r.appendChild(el('p', 'note', L('sOnly')));
    r.appendChild(cards([[L('sPk'), num(st.packets)], [L('sBy'), fb(st.bytes)], [L('sDu'), num(st.duration).toFixed(3) + ' s']]));
    if ((st.protos || []).length) { r.appendChild(el('h3', '', L('sPr'))); r.appendChild(table(st.protos.slice(0, 20).map(function (p) { return [String(p.proto).slice(0, 20), num(p.packets) + ' / ' + fb(p.bytes)]; }))); }
    if (data.handshake) { var h = data.handshake; r.appendChild(el('h3', '', L('sHs'))); r.appendChild(cards([[L('sHsN'), num(h.count)], [L('sMin'), ms(h.min)], [L('sMed'), ms(h.median)], [L('sMax'), ms(h.max)]])); }
    if (data.dns) { var d = data.dns; r.appendChild(el('h3', '', L('sDns'))); r.appendChild(cards([[L('sQ'), num(d.queries)], [L('sAns'), num(d.answered)], [L('sUn'), num(d.unanswered)], [L('sFail'), num(d.failed)]])); }
    if (data.http) { var q = data.http; r.appendChild(el('h3', '', L('sHttp'))); r.appendChild(cards([[L('sRq'), num(q.requests)], [L('sRs'), num(q.responses)], [L('s4'), num(q.client)], [L('s5'), num(q.server)]])); }
    if ((data.sizes || []).length) { r.appendChild(el('h3', '', L('sSz'))); r.appendChild(table(data.sizes.slice(0, 10).map(function (x) { return [String(x.range).slice(0, 12), num(x.count)]; }))); }
    var pb = st.problems; if (pb) { r.appendChild(el('h3', '', L('sPb'))); r.appendChild(cards([[L('sRe'), num(pb.retrans)], [L('sRst'), num(pb.reset)], [L('sOt'), num(pb.other)]])); }
    var inc = data.includes || {};
    if (inc.names) {
      if ((data.top || []).length) { r.appendChild(el('h3', '', L('sTop'))); r.appendChild(table(data.top.slice(0, 8).map(function (x) { return [String(x.name).slice(0, 80), num(x.packets) + ' / ' + fb(x.bytes)]; }))); }
      if ((data.hosts || []).length) { r.appendChild(el('h3', '', L('sHosts'))); r.appendChild(table(data.hosts.slice(0, 15).map(function (x) { return [String(x.ip).slice(0, 60), fb(x.sentBytes) + ' / ' + fb(x.recvBytes)]; }))); }
    } else r.appendChild(el('p', 'note', L('sNoNames')));
    if (inc.critical) {
      r.appendChild(el('h3', '', L('sCrit')));
      if (!(data.critical || []).length) r.appendChild(el('p', '', L('sNone0')));
      (data.critical || []).slice(0, 20).forEach(function (f) {
        var box = el('div', 'note'); box.appendChild(el('b', '', String((f.t && (f.t[lg] || f.t.en)) || '').slice(0, 300)));
        var w1 = el('p', '', L('sWhat') + ': ' + String((f.what && (f.what[lg] || f.what.en)) || '').slice(0, 800)), w2 = el('p', '', L('sRec') + ': ' + String((f.rec && (f.rec[lg] || f.rec.en)) || '').slice(0, 800));
        box.appendChild(w1); box.appendChild(w2); r.appendChild(box);
      });
    } else r.appendChild(el('p', 'note', L('sNoCrit')));
    if (inc.file && data.file && typeof data.file.b64 === 'string') renderFile(r, data, lg, num);
  }
  /* Owner-approved capture file and full analyses. textContent only. The file is decoded here and offered as a download, never opened or run. */
  function renderFile(r, data, lg, num) {
    var sev = function (v) { return /^(critical|high|medium|low)$/.test(v) ? v : 'low'; };
    var items = function (arr) {
      if (!(arr || []).length) { r.appendChild(el('p', '', L('fNone'))); return; }
      arr.slice(0, 60).forEach(function (f) {
        var box = el('div', 'note'); box.appendChild(el('b', '', '[' + sev(f.sev) + '] ' + String((f.t && (f.t[lg] || f.t.en)) || '').slice(0, 300) + (f.count ? ' (' + num(f.count) + ')' : '')));
        box.appendChild(el('p', '', L('sWhat') + ': ' + String((f.what && (f.what[lg] || f.what.en)) || '').slice(0, 800)));
        box.appendChild(el('p', '', L('sRec') + ': ' + String((f.rec && (f.rec[lg] || f.rec.en)) || '').slice(0, 800))); r.appendChild(box);
      });
    };
    r.appendChild(el('h3', '', L('fT'))); r.appendChild(el('p', 'note', L('fNote')));
    var a = data.analyses || {};
    r.appendChild(el('h3', '', L('fAll'))); items(a.findings);
    if (a.hunt) { r.appendChild(el('h3', '', L('fHunt') + ': ' + L('fRisk') + ' ' + num(a.hunt.score) + '/100')); items(a.hunt.items); }
    var name = String(data.file.name || 'capture.pcap').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80) || 'capture.pcap';
    var row = el('div', 'row'), b = el('button', 'btn', L('fDl') + ' (' + name + ')'); b.type = 'button';
    b.addEventListener('click', function () {
      var u = unb64(data.file.b64), url = URL.createObjectURL(new Blob([u], { type: 'application/octet-stream' })), x = document.createElement('a');
      x.href = url; x.download = name; document.body.appendChild(x); x.click(); x.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    });
    row.appendChild(b); r.appendChild(row);
  }
  function render(data, d) {
    $('sh-gate').hidden = true; var r = $('sh-report'); r.textContent = ''; r.hidden = false;
    var me = (data.recipients || []).filter(function (x) { return x.email === st.email; })[0];
    if (me) r.appendChild(el('h3', '', L('hello') + me.name + ','));
    var by = (d.ownerName || data.ownerName || '') + (d.owner ? ' (' + d.owner + ')' : ''); if (by.trim()) r.appendChild(el('p', '', L('by') + by.trim()));
    var meta = el('p', 'note'); meta.textContent = (data.name ? L('cap') + ': ' + data.name + ' · ' : '') + L('made') + ': ' + String(data.created || '').replace('T', ' ').slice(0, 16) + ' UTC'; r.appendChild(meta);
    if (data.kind === 'summary') renderSummary(r, data);
    else {
    r.appendChild(el('h3', '', L('title')));
    var items = data.items || [];
    if (!items.length) r.appendChild(el('p', '', L('none')));
    else {
      var w = el('div', 'scroll'), t = el('table', 'credtbl'), hd = el('tr');
      ['svc', 'host', 'pkt', 'user', 'pw'].forEach(function (k) { hd.appendChild(el('th', '', L(k))); }); var th = el('thead'); th.appendChild(hd); t.appendChild(th); var tb = el('tbody');
      items.forEach(function (x) { var tr = el('tr'); [x.service, x.host, String(x.pkt), x.user || '-', x.typed ? L('typed') : (x.pw || '-')].forEach(function (v, i) { var td = el('td', i && i < 5 && !(i === 4 && x.typed) ? 'mono' : '', v); if (i && !(i === 4 && x.typed)) td.setAttribute('dir', 'ltr'); tr.appendChild(td); }); tb.appendChild(tr); });
      t.appendChild(tb); w.appendChild(t); r.appendChild(w);
    }
    r.appendChild(el('p', 'note', L('note')));
    }
    var row = el('div', 'row'), pb = el('button', 'btn ghost', L('print')); pb.type = 'button'; pb.addEventListener('click', function () { window.print(); });
    var cb = el('button', 'btn ghost', L('close')); cb.type = 'button'; cb.addEventListener('click', function () { st.data = null; clearInterval(st.timer); build(); start('r/' + st.id + '~' + st.key, true); });
    row.appendChild(pb); row.appendChild(cb); r.appendChild(row);
    clearInterval(st.timer); st.timer = setInterval(clock, 20000); clock();
  }
  async function start(h, keep) {
    var m = /^r\/([A-Za-z0-9_-]{16,32})(?:~([A-Za-z0-9_-]{43}))?$/.exec(String(h || '')); clearInterval(st.timer);
    st = { id: m ? m[1] : '', key: m && m[2] || '', exp: 0, skew: 0, email: '', timer: 0, data: null };
    build();
    if (!m) { $('sh-gate').hidden = true; msg(L('gone'), false); return; }
    try { var d = await post('/share/meta', { id: st.id }); st.exp = d.exp; st.skew = d.now - Date.now(); $('sh-gate').hidden = false; msg('', true); clock(); st.timer = setInterval(clock, 20000); }
    catch (e) { $('sh-gate').hidden = true; msg(L(e.k === 'e_net' ? 'e_net' : 'gone'), false); }
  }
  new MutationObserver(function () { if ($('v-share') && !$('v-share').hidden && !st.data) { var e = $('sh-email'), k = $('sh-key'), ev = e && e.value, kv = k && k.value; build(); if ($('sh-email') && ev) $('sh-email').value = ev; if ($('sh-key') && kv) $('sh-key').value = kv; } else if (st.data) render(st.data, { owner: '', ownerName: '' }); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  window.TabSharkShare = { tick: clock, start: start, decrypt: decrypt, parseKey: parseKey, fmtLeft: fmtLeft };
})();
