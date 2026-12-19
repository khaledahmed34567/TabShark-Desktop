/* TabShark Findings dialog and the optional "Explain with AI" button.
   The AI part is OFF by default. When it is on, one finding at a time can be sent to the TabShark Worker
   (Cloudflare Workers AI, free plan) after the user has seen the exact text. The text never holds IP addresses,
   MAC addresses, domain names, URL paths, packets or passwords: hosts become Host A / Host B, domains Domain 1 / 2. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App) return;
  var KEY = 'tabshark.ai';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var lang = function () { var v = ''; try { v = window.TabSharkI18n && window.TabSharkI18n.getLang(); } catch (e) { /* none */ } return v === 'ar' ? 'ar' : 'en'; };
  var S = {
    en: { btn: 'Findings', title: 'Findings', none: 'No security or health findings in this capture.', mean: 'What it means', todo: 'What to do', crit: 'Critical', high: 'High', medium: 'Medium', low: 'Low', info: 'Info',
      aiOn: 'Enable AI explanations', aiNote: 'Off by default. Uses a free AI service (Cloudflare Workers AI) through the TabShark server. Only the text you see and approve is sent, one finding at a time. Hosts are written as Host A / Host B, domain names as Domain 1 / Domain 2, machines as Machine A. No IP addresses, domain names, URL paths, packets or passwords are sent, and nothing is saved.',
      explain: 'Explain with AI', willSend: 'This exact text will be sent. Nothing else leaves your device:', send: 'Send', cancel: 'Cancel', wait: 'Asking the AI...', ans: 'AI explanation', warn: 'Written by an AI. It can be wrong. Check it before you act.',
      left: 'Explanations left today: ', e_offline: 'No internet connection.', e_rate: 'Daily limit for your account reached. Try again tomorrow.', e_busy: 'The free daily limit for all users is used up. Try again tomorrow.', e_auth: 'Sign in again to use this.', e_verify: 'Verify your email first.', e_off: 'AI explanations are not available right now.', e_other: 'Could not get an explanation. Try again later.', close: 'Close', lang: 'Answer language: English' },
    ar: { btn: 'النتائج', title: 'النتائج', none: 'لا توجد نتائج أمنية أو صحية في هذا الالتقاط.', mean: 'ماذا يعني', todo: 'ماذا تفعل', crit: 'حرج', high: 'عالٍ', medium: 'متوسط', low: 'منخفض', info: 'معلومة',
      aiOn: 'تفعيل شرح الذكاء الاصطناعي', aiNote: 'معطّل افتراضيًا. يستخدم خدمة ذكاء اصطناعي مجانية (Cloudflare Workers AI) عبر خادم TabShark. لا يُرسل إلا النص الذي تراه وتوافق عليه، نتيجة واحدة في كل مرة. تُكتب الأجهزة هكذا: Host A / Host B، وأسماء النطاقات هكذا: Domain 1 / Domain 2، والأجهزة المسماة هكذا: Machine A. لا تُرسل عناوين IP ولا أسماء نطاقات ولا مسارات روابط ولا حزم ولا كلمات مرور، ولا يُحفظ شيء.',
      explain: 'اشرح بالذكاء الاصطناعي', willSend: 'سيُرسل هذا النص بالضبط. لا يغادر جهازك أي شيء آخر:', send: 'إرسال', cancel: 'إلغاء', wait: 'جارٍ سؤال الذكاء الاصطناعي...', ans: 'شرح الذكاء الاصطناعي', warn: 'كتبه ذكاء اصطناعي وقد يخطئ. تحقق منه قبل أي إجراء.',
      left: 'الشروحات المتبقية اليوم: ', e_offline: 'لا يوجد اتصال بالإنترنت.', e_rate: 'بلغ حسابك الحد اليومي. حاول غدًا.', e_busy: 'استُنفد الحد اليومي المجاني لكل المستخدمين. حاول غدًا.', e_auth: 'سجّل الدخول مرة أخرى لاستخدام هذه الميزة.', e_verify: 'أكّد بريدك الإلكتروني أولًا.', e_off: 'شرح الذكاء الاصطناعي غير متاح الآن.', e_other: 'تعذّر الحصول على شرح. حاول لاحقًا.', close: 'إغلاق', lang: 'لغة الإجابة: العربية' }
  };
  var tx = function (k) { return S[lang()][k]; };

  /* ---- privacy: build the text that may be sent. Hosts become Host A / Host B, nothing else identifying stays. ---- */
  function anonymize(text) {
    var hosts = {}, nh = 0, devs = {}, nd = 0, doms = {}, ndm = 0, mach = {}, nm = 0, bare = {}, nb = 0;
    var letter = function (n) { return n < 26 ? String.fromCharCode(65 + n) : String(n + 1); };
    var s = String(text == null ? '' : text);
    /* A URL carries the address in its host and the secret in its path and query. Only the host is kept, so a
       token in ?token= or a user name in a path never leaves the device. */
    s = s.replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi, function (m) {
      return m.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0].replace(/^[^@]*@/, '').replace(/:\d+$/, '');
    });
    /* A secret written into a sentence is still a secret: anything quoted after the usual words goes. */
    s = s.replace(/\b(password|passwd|pwd|secret|token|api[_-]?key)\b([^"'\n]{0,24})("[^"]{1,80}"|'[^']{1,80}')/gi, '$1$2 secret');
    s = s.replace(/\b(password|passwd|pwd|secret|token|api[_-]?key)\s*[:=]\s*([^\s,;]{3,80})/gi, '$1: secret');
    s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'email');
    s = s.replace(/\b[0-9a-f]{2}(?:[:-][0-9a-f]{2}){5}\b/gi, function (m) { m = m.toLowerCase(); return devs[m] || (devs[m] = 'Device ' + letter(nd++)); });
    s = s.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, function (m) { return hosts[m] || (hosts[m] = 'Host ' + letter(nh++)); });
    s = s.replace(/(?<![\w:])(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}(?![\w:])/gi, function (m) {
      /* a clock time looks like an address to this pattern, and the explanation needs the time */
      if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(m)) return m;
      m = m.toLowerCase(); return hosts[m] || (hosts[m] = 'Host ' + letter(nh++));
    });
    /* A home directory names a person even when the file name does not: /home/khaled and C:\\Users\\khaled
       keep the shape of the path and lose the account name. */
    s = s.replace(/((?:\/home|\/Users)\/)([A-Za-z0-9._-]{2,})/g, '$1person');
    s = s.replace(/([A-Za-z]:\\Users\\)([A-Za-z0-9._-]{2,})/gi, '$1person');
    /* A phone number is a person. Only shapes that really are numbers: a port, a packet number, a year or a
       timestamp has fewer digits and is left alone. */
    s = s.replace(/\+\d{1,3}[\s.-]?(?:\(?\d{1,4}\)?[\s.-]?){2,}\d{2,4}/g, 'number');
    s = s.replace(/\b0\d{9,11}\b/g, 'number');
    s = s.replace(/\b\d{3}[-.]\d{3}[-.]\d{4}\b/g, 'number');
    s = s.replace(/\(\d{3}\)\s?\d{3}[-.]\d{4}/g, 'number');
    /* Long digit runs are identifiers: a national id, an SSN written without dashes, a device serial number. */
    s = s.replace(/\b\d{3}-\d{2}-\d{4}\b/g, 'number');
    s = s.replace(/\b\d{9,}\b/g, 'number');
    /* A place is a person's whereabouts: a decimal pair or a degrees-minutes-seconds fix. */
    s = s.replace(/\b-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}\b/g, 'location');
    s = s.replace(/\b\d{1,3}\u00b0\s?\d{1,2}'\s?[\d.]*"?\s*[NSEW]?/gi, 'location');
    s = s.replace(/\b\d{1,3}\u00b0\s?\d{1,2}'\s?[\d.]*"?\s*[\u0660-\u0669]?\s*[\u0634\u062c\u0642\u063a]?/g, 'location');
    /* A name after a word that introduces a person. English and Arabic both. */
    s = s.replace(/\b(user(?: ?name)?|operator|customer|owner|account holder|subscriber|person|by)\b\s*[:=]?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,1})/g, '$1 person');
    s = s.replace(/(المستخدم|اسم المستخدم|الاسم|بواسطة|المالك|العميل|المشترك)\s*[:=]?\s+([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+){0,1})/g, '$1 person');
    /* DOMAIN\\user names a machine and a person in one token. */
    s = s.replace(/\b[A-Za-z0-9][A-Za-z0-9._-]{1,30}\\[A-Za-z0-9._-]{1,30}\b/g, function (m) { var k = m.toLowerCase(); return mach[k] || (mach[k] = 'Machine ' + letter(nm++)); });
    s = s.replace(/\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}\b/gi, function (m) { m = m.toLowerCase(); return doms[m] || (doms[m] = 'Domain ' + (++ndm)); });
    /* A bare host name is still a host name: server01, fileserver, printer2, nas-01, WORKGROUP. Anything with a
       digit in it, or ending in a word people name machines with, is mapped before it can be sent. */
    s = s.replace(/\b[A-Za-z][A-Za-z0-9_-]*\d[A-Za-z0-9_-]*\b/g, function (m) { var k = m.toLowerCase(); return bare[k] || (bare[k] = 'Host ' + letter(nh++)); });
    s = s.replace(/\b[A-Za-z][A-Za-z0-9-]*(?:server|srv|host|printer|nas|router|switch|workstation|laptop|desktop)\b/gi, function (m) { var k = m.toLowerCase(); return bare[k] || (bare[k] = 'Host ' + letter(nh++)); });
    return s.replace(/\s+/g, ' ').trim();
  }

  var NOEV = { cleartext: 1, dnstunnel: 1, dns_tunnel: 1, tunnel: 1 };
  function payload(f) {
    var t = f.t && f.t.en || '', ev = '';
    if (!NOEV[f.id] && !/tunnel|password|credential/i.test(String(f.id))) { try { ev = f.ev ? f.ev('en') : ''; } catch (e) { ev = ''; } }
    var body = 'Finding type: ' + String(f.id || 'other').replace(/[^a-z0-9_-]/gi, '') + '\nSeverity: ' + f.sev + '\nTimes seen: ' + f.count + '\nSummary: ' + anonymize(t) + (ev ? '\nDetails: ' + anonymize(ev) : '');
    return body.slice(0, 700);
  }

  function enabled() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function setEnabled(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* session only */ } }
  var canAi = function () { var A = window.TabSharkAccount; return !!(A && A.cfg && A.cfg.otpUrl && A.workerCall); };

  function css() {
    if ($('ai-css')) return;
    var st = document.createElement('style'); st.id = 'ai-css';
    st.textContent = '.fnd{border:1px solid var(--border,#2a2a2a);border-radius:10px;padding:12px 14px;margin:0 0 10px;background:var(--elevated,#161616)}' +
      '.fnd h4{margin:0 0 6px;font-size:14px;color:var(--text,#eee);text-transform:none;letter-spacing:0}.fnd p{margin:4px 0;font-size:13px;line-height:1.5}.fnd .lb{color:var(--text-2,#9a9a9a);font-size:12px}' +
      '.sevchip{display:inline-block;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;margin-inline-end:8px;color:#0c0c0c}.sev-critical{background:#f87171}.sev-high{background:#fb923c}.sev-medium{background:#facc15}.sev-low{background:#5eead4}.sev-info{background:#94a3b8}' +
      '.aibox{border:1px solid var(--border,#2a2a2a);border-radius:10px;padding:10px 14px;margin:0 0 12px}.aibox label{display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600;cursor:pointer}.aibox small{display:block;margin-top:6px;color:var(--text-2,#9a9a9a);line-height:1.5}' +
      '.aisend{margin-top:8px;border:1px dashed #14B8A6;border-radius:8px;padding:10px}.aisend pre{white-space:pre-wrap;word-break:break-word;margin:6px 0;font:12px ui-monospace,Consolas,monospace;direction:ltr;text-align:left;user-select:text}.airow{display:flex;gap:8px;margin-top:8px}' +
      '.aians{margin-top:8px;border-inline-start:3px solid #14B8A6;padding:4px 10px;font-size:13px;line-height:1.6;white-space:pre-wrap;user-select:text}.aians small{display:block;color:var(--text-2,#9a9a9a);margin-top:6px}.aierr{color:#fca5a5;font-size:13px;margin-top:6px}';
    document.head.appendChild(st);
  }

  var cache = {};
  function open() {
    css();
    var old = $('fnd-dlg'); if (old) old.remove();
    var lg = lang(), L = S[lg], list = App.findings ? App.findings(App.state.packets) : [];
    var el = document.createElement('div'); el.id = 'fnd-dlg'; el.className = 'xdlg';
    el.setAttribute('dir', lg === 'ar' ? 'rtl' : 'ltr');
    var ai = canAi() ? '<div class="aibox"><label><input type="checkbox" id="ai-on"' + (enabled() ? ' checked' : '') + '> ' + esc(L.aiOn) + '</label><small>' + esc(L.aiNote) + '</small></div>' : '';
    var items = list.length ? list.map(function (f, i) {
      return '<div class="fnd" data-i="' + i + '"><h4><span class="sevchip sev-' + f.sev + '">' + esc(L[f.sev] || f.sev) + '</span>' + esc(f.t[lg] || f.t.en) + '</h4>' +
        '<p><span class="lb">' + esc(L.mean) + ':</span> ' + esc(f.what[lg] || f.what.en) + '</p><p><span class="lb">' + esc(L.todo) + ':</span> ' + esc(f.rec[lg] || f.rec.en) + '</p>' +
        '<div class="aislot"></div>' + (canAi() && enabled() ? '<button class="btn sm aibtn" type="button">' + esc(L.explain) + '</button>' : '') + '</div>';
    }).join('') : '<p>' + esc(L.none) + '</p>';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog" role="dialog" aria-modal="true" aria-label="' + esc(L.title) + '"><button class="x close" type="button" data-xclose aria-label="' + esc(L.close) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><h2 class="xtitle">' + esc(L.title) + '</h2><div style="max-height:70vh;overflow:auto">' + ai + items + '</div></div>';
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-xclose]')) { el.remove(); return; }
      var b = e.target.closest('.aibtn'); if (b) preview(el, list, b);
    });
    var on = el.querySelector('#ai-on'); if (on) on.addEventListener('change', function () { setEnabled(on.checked); open(); });
    document.body.appendChild(el);
    return el;
  }

  function preview(el, list, btn) {
    var card = btn.closest('.fnd'), f = list[Number(card.getAttribute('data-i'))], L = S[lang()], slot = card.querySelector('.aislot');
    var text = payload(f), lg = lang();
    slot.innerHTML = '<div class="aisend"><div class="lb">' + esc(L.willSend) + '</div><pre class="aitext">' + esc(text + '\nAnswer language: ' + (lg === 'ar' ? 'Arabic' : 'English'))+'</pre><div class="airow"><button class="btn sm aisendbtn" type="button">' + esc(L.send) + '</button><button class="btn ghost sm aicancel" type="button">' + esc(L.cancel) + '</button></div></div>';
    btn.hidden = true;
    slot.querySelector('.aicancel').addEventListener('click', function () { slot.innerHTML = ''; btn.hidden = false; });
    slot.querySelector('.aisendbtn').addEventListener('click', function () { send(slot, btn, text, lg); });
  }
  async function send(slot, btn, text, lg) {
    var L = S[lg];
    slot.innerHTML = '<div class="lb">' + esc(L.wait) + '</div>';
    try {
      var d = await window.TabSharkAccount.workerCall('/ai/explain', { text: text, lang: lg });
      slot.innerHTML = '<div class="aians" dir="' + (lg === 'ar' ? 'rtl' : 'ltr') + '"><b>' + esc(L.ans) + '</b><br>' + esc(d.text) + '<small>' + esc(L.warn) + (d.left != null ? ' ' + esc(L.left) + esc(d.left) : '') + '</small></div>';
    } catch (e) {
      var c = e && e.code, m = { offline: 'e_offline', rate: 'e_rate', busy: 'e_busy', auth: 'e_auth', verify: 'e_verify', not_configured: 'e_off', off: 'e_off' }[c] || 'e_other';
      slot.innerHTML = '<div class="aierr">' + esc(L[m]) + '</div>'; btn.hidden = false;
    }
  }

  function wire() {
    var rep = $('btn-report'), fi = $('fileinfo'); if (!rep || $('btn-findings')) return;
    var b = document.createElement('button'); b.className = 'btn'; b.id = 'btn-findings'; b.type = 'button'; b.hidden = true; b.innerHTML = '<span></span>';
    var label = function () { b.firstChild.textContent = tx('btn'); };
    label(); rep.parentNode.insertBefore(b, rep); b.addEventListener('click', open);
    new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
    if (fi) { var sync = function () { b.hidden = fi.hidden; }; sync(); new MutationObserver(sync).observe(fi, { attributes: true, attributeFilter: ['hidden'] }); }
  }
  App.explainInternals = { anonymize: anonymize, payload: payload, open: open, enabled: enabled };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
