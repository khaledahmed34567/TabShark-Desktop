/* TabShark Findings dialog. "Explain with the assistant" hands one finding to the assistant panel (assistant.js).
   The text handed over never holds IP addresses, MAC addresses, domain names, URL paths, packets or passwords:
   hosts become Host A / Host B, domains Domain 1 / 2. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var lang = function () { var v = ''; try { v = window.TabSharkI18n && window.TabSharkI18n.getLang(); } catch (e) { /* none */ } return v === 'ar' ? 'ar' : 'en'; };
  var S = {
    en: { btn: 'Findings', title: 'Findings', none: 'No security or health findings in this capture.', mean: 'What it means', todo: 'What to do', crit: 'Critical', high: 'High', medium: 'Medium', low: 'Low', info: 'Info',
      explain: 'Ask Layth to explain', close: 'Close' },
    ar: { btn: 'النتائج', title: 'النتائج', none: 'لا توجد نتائج أمنية أو صحية في هذا الالتقاط.', mean: 'ماذا يعني', todo: 'ماذا تفعل', crit: 'حرج', high: 'عالٍ', medium: 'متوسط', low: 'منخفض', info: 'معلومة',
      explain: 'خلّي ليث يشرحها', close: 'إغلاق' }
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

  var canAi = function () { var A = window.TabSharkAssistant; return !!A && (!A.allowed || A.allowed()); };

  function css() {
    if ($('ai-css')) return;
    var st = document.createElement('style'); st.id = 'ai-css';
    st.textContent = '.fnd{border:1px solid var(--border,#2a2a2a);border-radius:10px;padding:12px 14px;margin:0 0 10px;background:var(--elevated,#161616)}' +
      '.fnd h4{margin:0 0 6px;font-size:14px;color:var(--text,#eee);text-transform:none;letter-spacing:0}.fnd p{margin:4px 0;font-size:13px;line-height:1.5}.fnd .lb{color:var(--text-2,#9a9a9a);font-size:12px}' +
      '.sevchip{display:inline-block;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;margin-inline-end:8px;color:#0c0c0c}.sev-critical{background:#f87171}.sev-high{background:#fb923c}.sev-medium{background:#facc15}.sev-low{background:#5eead4}.sev-info{background:#94a3b8}' +
      '.fnd .aibtn{margin-top:8px}';
    document.head.appendChild(st);
  }

  function open() {
    css();
    var old = $('fnd-dlg'); if (old) old.remove();
    var lg = lang(), L = S[lg], list = App.findings ? App.findings(App.state.packets) : [];
    var el = document.createElement('div'); el.id = 'fnd-dlg'; el.className = 'xdlg';
    el.setAttribute('dir', lg === 'ar' ? 'rtl' : 'ltr');
    var items = list.length ? list.map(function (f, i) {
      return '<div class="fnd" data-i="' + i + '"><h4><span class="sevchip sev-' + f.sev + '">' + esc(L[f.sev] || f.sev) + '</span>' + esc(f.t[lg] || f.t.en) + '</h4>' +
        '<p><span class="lb">' + esc(L.mean) + ':</span> ' + esc(f.what[lg] || f.what.en) + '</p><p><span class="lb">' + esc(L.todo) + ':</span> ' + esc(f.rec[lg] || f.rec.en) + '</p>' +
        (canAi() ? '<button class="btn sm aibtn" type="button">' + esc(L.explain) + '</button>' : '') + '</div>';
    }).join('') : '<p>' + esc(L.none) + '</p>';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog" role="dialog" aria-modal="true" aria-label="' + esc(L.title) + '"><button class="x close" type="button" data-xclose aria-label="' + esc(L.close) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><h2 class="xtitle">' + esc(L.title) + '</h2><div style="max-height:70vh;overflow:auto">' + items + '</div></div>';
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-xclose]')) { el.remove(); return; }
      var b = e.target.closest('.aibtn'); if (!b) return;
      var f = list[Number(b.closest('.fnd').getAttribute('data-i'))], text = payload(f); el.remove();
      window.TabSharkAssistant.open(function () { window.TabSharkAssistant.ask('finding', '', f.t[lang()] || f.t.en, text); });
    });
    document.body.appendChild(el);
    return el;
  }

  function wire() {
    var rep = $('btn-report'), fi = $('fileinfo'); if (!rep || $('btn-findings')) return;
    var b = document.createElement('button'); b.className = 'btn'; b.id = 'btn-findings'; b.type = 'button'; b.hidden = true; b.innerHTML = '<span></span>';
    var label = function () { b.firstChild.textContent = tx('btn'); };
    label(); rep.parentNode.insertBefore(b, rep); b.addEventListener('click', open);
    new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
    if (fi) { var sync = function () { b.hidden = fi.hidden; }; sync(); new MutationObserver(sync).observe(fi, { attributes: true, attributeFilter: ['hidden'] }); }
  }
  App.explainInternals = { anonymize: anonymize, payload: payload, open: open };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
