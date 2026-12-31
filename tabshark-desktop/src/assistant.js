/* The assistant: written answers about the open capture, in a panel beside the packets.
   The same file runs on the site and in the desktop app.
   What leaves the device is a short description built here - counts, protocols, ports and findings - with
   stand-ins for every address and name (HOST_1, NAME_1, MAC_1). The list that says which is which stays in
   this file's memory, so an answer about HOST_1 is shown with the real address on this screen only. Packets,
   passwords, page paths and the file name are never part of it. Each answer can show the exact text sent. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App || window.TabSharkAssistant) return;
  var OK = 'tabshark.ai.ok';
  var $ = function (id) { return document.getElementById(id); };
  var ar = function () { return document.documentElement.lang === 'ar'; };
  var L = function (e, a) { return ar() ? a : e; };
  var FACE = '<img class="as-face" src="assistant.webp?v=1" alt="" width="22" height="22">';

  /* ---- stand-ins, one list per open capture ---- */
  var real = {}, stand = {}, n = {}, forRaw;
  function fresh() {
    if (forRaw === App.state.raw) return;
    forRaw = App.state.raw; real = {}; stand = {}; n = { HOST: 0, NAME: 0, MAC: 0 }; talk = []; log && (log.textContent = '');
  }
  function put(kind, v) {
    v = String(v); var k = v.toLowerCase();
    if (!stand[k]) { stand[k] = kind + '_' + (++n[kind]); real[stand[k]] = v; }
    return stand[k];
  }
  var FIELD = /^(?:frame|eth|ip|ipv6|tcp|udp|dns|http|tls)\./i;
  function mask(s) {
    return String(s == null ? '' : s)
      .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi, function (m) { return m.replace(/^[^:]+:\/\//, '').split(/[/?#]/)[0].replace(/^[^@]*@/, '').replace(/:\d+$/, ''); })
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
      .replace(/\b[A-Za-z]:\\[^\s"'<>|]+|(^|\s)\/(?:home|users|mnt|var|etc|opt|root|tmp)\/[^\s"'<>|]+/gi, '$1[path]')
      .replace(/\b[A-Za-z0-9][\w.-]{1,30}\\[\w.-]{1,30}\b/g, '[account]')
      .replace(/\bSN[-: ]?[A-Z0-9][A-Z0-9-]{4,}\b/gi, '[serial]')
      .replace(/-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}|\d{1,3}°\s*\d{1,2}['′]\s*[\d.]*["″]?\s*[NSEW]?/g, '[place]')
      .replace(/\+\d[\d ()-]{7,}\d|\b\d{3}-\d{2,3}-\d{4}\b|\b\d{10,}\b/g, '[number]')
      .replace(/\b(password|passwd|pwd|secret|token|api[_-]?key|authorization|cookie)\b\s*[:=]\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1: [hidden]')
      .replace(/\b[0-9a-f]{2}(?:[:-][0-9a-f]{2}){5}\b/gi, function (m) { return put('MAC', m); })
      .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, function (m) { return put('HOST', m); })
      .replace(/(^|[^\w:])((?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4})(?![\w:])/gi, function (m, a, b) { return /^:+$/.test(b) ? m : a + put('HOST', b); })
      .replace(/\b(?:[a-z0-9_](?:[a-z0-9_-]*[a-z0-9])?\.)+[a-z]{2,}\b/gi, function (m) { return FIELD.test(m) ? m : put('NAME', m); });
  }
  var TOKEN = /\b(?:HOST|NAME|MAC)_\d{1,5}\b/g;
  function unmask(s) { return String(s).replace(TOKEN, function (t) { return real[t] || t; }); }

  /* ---- what the capture looks like, in a few lines ---- */
  function bump(o, k, by) { if (k) o[k] = (o[k] || 0) + (by || 1); }
  function top(o, m) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, m); }
  function kind(ip) { return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.|fe80|f[cd])/i.test(ip) ? 'private' : /^(22[4-9]|23\d|255)\.|^ff/i.test(ip) ? 'group' : 'public'; }
  var kb = function (b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b > 1024 ? (b / 1024).toFixed(1) + ' KB' : b + ' B'; };
  function digest() {
    var P = App.state.packets || [], pr = {}, hb = {}, cv = {}, ports = {}, nx = {}, asked = {}, codes = {}, sni = {}, bytes = 0, c = { syn: 0, synack: 0, rst: 0, re: 0, zero: 0, err: 0, warn: 0 }, zw = {}, reFrom = {};
    P.forEach(function (p) {
      var m = p.m || {}, f = m.flags || 0, a = m.ipSrc || m.src, b = m.ipDst || m.dst, len = p.origLen || 0;
      bytes += len; bump(pr, m.proto || '?');
      if (m.ipSrc) { bump(hb, a, len); bump(hb, b, len); bump(cv, [a, b].sort().join(' '), len); }
      if (m.l4 === 'tcp') {
        if ((f & 18) === 2) { c.syn++; bump(ports, 'tcp/' + m.dp); } else if ((f & 18) === 18) c.synack++;
        if (f & 4) c.rst++;
        if (m.retrans) { c.re++; bump(reFrom, a); }
        if (m.tcp && m.tcp.win === 0 && !(f & 4)) { c.zero++; bump(zw, a); }
      } else if (m.l4 === 'udp') bump(ports, 'udp/' + Math.min(m.sp, m.dp));
      if (m.dnsNames && m.dnsNames.length) { bump(asked, m.dnsNames[0]); if (m.error) bump(nx, m.dnsNames[0]); }
      if (m.status) bump(codes, m.status); if (m.sni) bump(sni, m.sni);
      if (m.error) c.err++; if (m.warn) c.warn++;
    });
    var last = P.length ? P[P.length - 1].rel_t || 0 : 0, out = [];
    var line = function (t, a) { if (a.length) out.push(t + ': ' + a.join(', ')); };
    out.push('packets ' + P.length + ', duration ' + last.toFixed(2) + ' s, bytes ' + kb(bytes));
    line('protocols', top(pr, 12).map(function (k) { return k + ' ' + pr[k]; }));
    line('hosts by traffic', top(hb, 8).map(function (k) { return put('HOST', k) + ' (' + kind(k) + ') ' + kb(hb[k]); }));
    line('busiest conversations', top(cv, 8).map(function (k) { var x = k.split(' '); return put('HOST', x[0]) + ' and ' + put('HOST', x[1]) + ' ' + kb(cv[k]); }));
    line('service ports', top(ports, 10).map(function (k) { return k + ' x' + ports[k]; }));
    out.push('TCP: ' + c.syn + ' connection requests, ' + c.synack + ' accepted, ' + c.rst + ' resets, ' + c.re + ' retransmissions, ' + c.zero + ' zero window');
    line('retransmissions sent by', top(reFrom, 4).map(function (k) { return put('HOST', k) + ' x' + reFrom[k]; }));
    line('zero window sent by', top(zw, 4).map(function (k) { return put('HOST', k) + ' x' + zw[k]; }));
    line('names looked up (packets)', top(asked, 10).map(function (k) { return put('NAME', k) + ' ' + asked[k]; }));
    line('DNS errors for', top(nx, 6).map(function (k) { return put('NAME', k) + ' x' + nx[k]; }));
    line('HTTP status codes', top(codes, 8).map(function (k) { return k + ' x' + codes[k]; }));
    line('TLS server names', top(sni, 8).map(function (k) { return put('NAME', k); }));
    out.push('packets marked as errors: ' + c.err + ', with warnings: ' + c.warn);
    var F = []; try { F = App.findings ? App.findings(P) : []; } catch (e) { F = []; }
    out.push('findings by TabShark:' + (F.length ? '' : ' none'));
    F.slice(0, 10).forEach(function (f) { out.push('- ' + f.sev + ', ' + f.id + ', seen ' + f.count + ': ' + mask(f.what && f.what.en || '').slice(0, 170)); });
    return out.join('\n').slice(0, 6500);
  }
  function packet() {
    var i = App.state.view && App.state.view[App.state.sel], p = i == null ? null : App.state.packets[i], m = p && p.m;
    if (!p) return '';
    var one = function (p, i) {
      var m = p.m, f = m.flags || 0, fl = ['FIN', 'SYN', 'RST', 'PSH', 'ACK', 'URG'].filter(function (x, k) { return f & (1 << k); }), h = /HTTP/i.test(m.proto || '');
      return ['packet ' + p.no + ' at ' + (p.rel_t || 0).toFixed(6) + ' s', 'from ' + (m.src ? mask(m.src) : '?') + ' to ' + (m.dst ? mask(m.dst) : '?'),
        'layers ' + (m.protos || []).join(' > ') + ', shown as ' + m.proto, 'length ' + p.origLen + ' bytes' + (p.capLen < p.origLen ? ' (only ' + p.capLen + ' captured)' : ''),
        m.l4 ? m.l4 + ' port ' + m.sp + ' to ' + m.dp : '', m.ttl != null ? 'ttl ' + m.ttl : '', m.l4 === 'tcp' ? 'flags ' + fl.join(' ') + ', window ' + (m.tcp ? m.tcp.win : '?') + ', data ' + (m.tcp ? m.tcp.len : 0) + ' bytes' + (m.retrans ? ', a retransmission' : '') : '',
        h ? 'http ' + (m.method || '') + (m.status ? ' status ' + m.status : '') : m.info ? 'info: ' + mask(m.info).slice(0, 240) : '', m.warnKind ? 'warning: ' + m.warnKind : ''].filter(Boolean).join('; ');
    };
    var key = function (m) { return [m.ipSrc + ':' + m.sp, m.ipDst + ':' + m.dp].sort().join() + m.l4; }, near = [];
    if (m.l4) for (var k = Math.max(0, i - 400); k < Math.min(App.state.packets.length, i + 400) && near.length < 60; k++) { var q = App.state.packets[k]; if (k !== i && q.m && q.m.l4 && key(q.m) === key(m)) near.push(k); }
    near = near.sort(function (a, b) { return Math.abs(a - i) - Math.abs(b - i); }).slice(0, 5).sort(function (a, b) { return a - b; });
    return 'THE PACKET\n' + one(p, i) + (near.length ? '\nSAME CONVERSATION, NEAREST\n' + near.map(function (x) { return one(App.state.packets[x], x); }).join('\n') : '');
  }

  /* ---- asking ---- */
  async function post(body) {
    var A = window.TabSharkAccount, W = window.TabSharkWebSession;
    if (A && A.askAssistant) return A.askAssistant(body);
    try {
      var h = W && W.headers && await W.headers(); if (!h) return { ok: false, error: 'unauthorized' };
      var head = new Headers(h); head.set('content-type', 'application/json');
      var stop = new AbortController(), t = setTimeout(function () { stop.abort(); }, 45000);
      try { var r = await fetch('/v1/app/ai', { method: 'POST', headers: head, body: JSON.stringify(body), signal: stop.signal }); return await r.json(); } finally { clearTimeout(t); }
    } catch (e) { return null; }
  }
  function why(j) {
    var c = j ? j.error : 'offline';
    return {
      offline: L('No answer from the server. Check your connection and try again.', 'مفيش رد من السيرفر. اتأكد من النت وجرّب تاني.'),
      unauthorized: L('Sign in again to use Layth.', 'سجّل دخولك تاني عشان تستخدم ليث.'),
      plan_required: L('Layth opens with Plus or any plan above it.', 'ليث بيتفتح مع باقة بلس أو أعلى.'),
      daily_limit: L('You have used today\'s answers on your plan. They come back at ', 'خلصت إجابات النهارده في باقتك. بيرجعوا الساعة ') + resets() + '.',
      quiz_plan: L('Questions about a capture are for students and teachers.', 'الأسئلة على الملف للطلاب والمعلمين.'),
      slow_down: L('Too many questions in a minute. Wait a little.', 'أسئلة كتير في دقيقة واحدة. استنى شوية.'),
      too_long: L('The question is too long.', 'السؤال طويل زيادة.')
    }[c] || L('Layth could not answer. This one was not counted. Try again.', 'ليث معرفش يرد. المحاولة دي متحسبتش عليك. جرّب تاني.');
  }

  /* ---- the panel ---- */
  var panel = null, log = null, talk = [], busy = false, left = null, meter = false, shown = 100, limit, quizzes = false, asked = false;
  var QUICK = [
    ['summary', 'Summarise the capture', 'لخّص الالتقاط'], ['problem', 'What is wrong, and how do I fix it?', 'إيه المشكلة وأحلها إزاي؟'],
    ['steps', 'What should I check first?', 'أراجع إيه الأول؟'],
    ['packet', 'Explain the selected packet', 'اشرح الحزمة المحددة'], ['readfilter', 'Explain my filter', 'اشرح الفلتر بتاعي'], ['report', 'Write a message to the network team', 'اكتب رسالة لفريق الشبكة']
  ];
  function css() {
    if ($('asst-css')) return;
    var s = document.createElement('style'); s.id = 'asst-css';
    s.textContent = '#asst{position:fixed;inset-block:0;inset-inline-end:0;width:min(420px,100vw);z-index:70;display:flex;flex-direction:column;background:var(--surface);color:var(--text);border-inline-start:1px solid var(--border);box-shadow:0 0 60px rgba(8,6,18,.35);font-size:14px}#asst[hidden]{display:none}'
      + '#asst header{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--border)}#asst header h2{margin:0;font-size:16px;font-weight:700;color:var(--text);text-transform:none;letter-spacing:0}#asst .ic{width:18px;height:18px}#asst header .ic{color:var(--accent)}#asst .as-lim{margin:12px 16px 0;font-size:12.5px;color:var(--text-2)}#asst .as-met{height:10px;border-radius:6px;background:var(--border);overflow:hidden;margin:7px 0 5px}#asst .as-met i{display:block;height:100%;border-radius:6px;background:var(--accent)}#asst .as-met.low i{background:#F0803C}#asst .as-met.go i{background-image:repeating-linear-gradient(115deg,rgba(255,255,255,.28) 0 8px,transparent 8px 18px);background-size:200% 100%;animation:asmet .9s linear}@keyframes asmet{to{background-position:-60px 0}}#asst .as-lim>div{display:flex;justify-content:space-between;gap:10px;align-items:baseline}#asst .as-lim b{color:var(--text);font-size:13px}#asst .as-bar{display:flex;gap:4px;margin-top:7px}#asst .as-bar i{flex:1;height:7px;border-radius:4px;background:var(--border)}#asst .as-bar i.on{background:#2563eb}#asst .as-bar.low i.on{background:#d97706}#asst .as-up{color:var(--accent);cursor:pointer;text-decoration:underline;text-underline-offset:3px;background:none;border:0;padding:0;font:inherit}'
      + '#asst .as-x{margin-inline-start:auto;border:0;background:transparent;color:var(--text-2);width:32px;height:32px;border-radius:8px;font-size:20px;line-height:1;cursor:pointer}#asst .as-x:hover{background:var(--elevated);color:var(--text)}'
      + '#asst .as-quick{display:flex;flex-wrap:wrap;gap:8px;padding:14px 16px 0}#asst .as-quick button{border:1px solid var(--border);background:var(--elevated);color:var(--text);border-radius:999px;padding:7px 13px;font:inherit;font-size:13px;cursor:pointer}#asst .as-quick button:hover:not(:disabled){border-color:var(--accent)}#asst button:disabled{opacity:.5;cursor:default}'
      + '#asst .as-log{flex:1;overflow:auto;padding:14px 16px;display:flex;flex-direction:column;gap:12px}#asst .as-q{align-self:flex-end;max-width:88%;background:#2563eb;color:#fff;border-radius:14px;padding:8px 13px;overflow-wrap:anywhere}#asst .as-a{background:var(--elevated);border:1px solid var(--border);border-radius:14px;padding:12px 14px;line-height:1.75;user-select:text;-webkit-user-select:text;overflow-wrap:anywhere}'
      + '#asst .as-a p{margin:0 0 8px;color:var(--text)}#asst .as-a ul{margin:0 0 8px;padding-inline-start:18px}#asst .as-a li{margin:3px 0}#asst bdi{font-family:TSMono,Consolas,RB,monospace;font-size:.92em}#asst .as-f{display:block;direction:ltr;text-align:left;font:13px TSMono,Consolas,RB,monospace;background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:8px 10px;margin:0 0 8px;color:var(--text)}'
      + '#asst.as-on .as-quick{flex-wrap:nowrap;overflow-x:auto;padding-bottom:8px;scrollbar-width:thin}#asst.as-on .as-quick button{flex:none}'
      + '#asst .as-steps{margin:0 0 6px;padding:0;list-style:none;counter-reset:s}#asst .as-steps li{counter-increment:s;margin:0;padding:10px 0;border-top:1px solid var(--border)}#asst .as-steps li:first-child{border:0;padding-top:0}#asst .as-steps li>p:first-child{font-weight:600}#asst .as-steps li>p:first-child::before{content:counter(s) ". "}#asst .as-steps .as-why{color:var(--text-2);font-size:13px}'
      + '#asst .as-qz{border:0;margin:0 0 14px;padding:0;min-width:0}#asst .as-qz legend{padding:0;font-weight:600;margin-bottom:8px}#asst .as-qz button{display:block;width:100%;text-align:start;margin:0 0 6px;padding:9px 12px;border:1px solid var(--border);border-radius:9px;background:var(--surface);color:var(--text);font:inherit;font-size:13.5px;cursor:pointer;overflow-wrap:anywhere}#asst .as-qz button:hover:not(:disabled){border-color:var(--accent)}#asst .as-qz button:disabled{opacity:1}#asst .as-qz .yes{background:#15803d;border-color:#15803d;color:#fff}#asst .as-qz .no{background:#b42318;border-color:#b42318;color:#fff}#asst .as-score{font-weight:700;font-size:16px}'
      + '#btn-ai .as-n{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:99px;background:#2563eb;color:#fff;font:700 11.5px/1 "RB",sans-serif}#btn-ai .as-n.low{background:#b45309}@media(max-width:1180px){#topbar #btn-ai .as-n:not([hidden]){display:inline-grid}}#btn-ai .as-n[hidden]{display:none}#asst .as-reset{margin-top:6px}'
      + 'body:has(#asst:not([hidden])) #ts79-lang{display:none!important}#btn-ai .as-n svg{width:12px;height:12px}#btn-ai.as-shut .as-face{filter:grayscale(1);opacity:.65}#asst .as-lock{display:flex;align-items:center;gap:12px;margin:0 16px;padding:13px 15px;border-radius:12px;background:#0B1020;color:#fff}#asst .as-lock[hidden]{display:none}#asst .as-lock svg{flex:none;color:#FFC53D}#asst .as-lock div{flex:1;min-width:0}#asst .as-lock b{display:block;font-size:14px;color:#fff}#asst .as-lock .as-clock{display:inline-block;font:700 20px/1.4 "RB",sans-serif;font-variant-numeric:tabular-nums;color:#9DBEFF}#asst .as-lock .as-up{flex:none;color:#fff}#asst.as-shut form textarea{cursor:not-allowed;opacity:.55}#asst.as-shut .as-a .as-act button{opacity:1}'
      + '#asst .as-act{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:4px}#asst .as-act button,#asst .as-act a{border:1px solid var(--border);background:transparent;color:var(--text);border-radius:8px;padding:5px 11px;font:inherit;font-size:12.5px;cursor:pointer;text-decoration:none}#asst .as-act .pri,#asst form .pri{background:#2563eb;border-color:#2563eb;color:#fff}'
      + '#asst details{margin-top:8px;font-size:12px;color:var(--text-2)}#asst summary{cursor:pointer}#asst pre{white-space:pre-wrap;overflow-wrap:anywhere;direction:ltr;text-align:left;font:11.5px/1.6 TSMono,Consolas,RB,monospace;margin:6px 0 0;max-height:220px;overflow:auto}'
      + '#asst form{padding:12px 16px 8px;border-top:1px solid var(--border)}#asst textarea{width:100%;box-sizing:border-box;resize:none;height:64px;border-radius:10px;border:1px solid var(--border);background:var(--elevated);color:var(--text);font:inherit;padding:9px 11px}#asst form .as-act{margin-top:8px}#asst form .as-act button{padding:7px 15px;font-size:13px}#asst .as-note{margin:0;padding:0 16px 12px;font-size:11.5px;color:var(--text-2);line-height:1.6}'
      + '#asst-hi{position:fixed;inset:0;z-index:75;display:grid;place-items:center;padding:16px;background:rgba(10,8,18,.62);overflow:auto}#asst-hi .as-card{position:relative;width:min(560px,100%);box-sizing:border-box;max-height:calc(100vh - 32px);overflow:auto;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:20px;padding:26px 28px 22px;box-shadow:0 30px 90px rgba(8,6,18,.45);font-size:14px;line-height:1.75}'
      + '#asst-hi .as-face{display:block;width:104px;height:104px;margin:0 auto 6px}#asst-hi h2{margin:0;text-align:center;font-size:25px;font-weight:700;color:var(--text);text-transform:none;letter-spacing:0;line-height:1.4}#asst-hi .as-bio{margin:4px auto 16px;text-align:center;max-width:44ch;color:var(--text-2)}'
      + '#asst-hi .as-can{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 14px;padding:0;list-style:none}#asst-hi .as-can li{background:var(--elevated);border:1px solid var(--border);border-radius:12px;padding:10px 13px;font-size:13px;line-height:1.6}#asst-hi .as-can b{display:block;font-size:14px}'
      + '#asst-hi .as-priv{margin:0 0 16px;font-size:13px;color:var(--text-2)}#asst-hi .as-priv b{color:var(--text)}#asst-hi .as-priv ul{margin:4px 0 0;padding-inline-start:18px}#asst-hi .as-act{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}#asst-hi .as-act button{border:1px solid var(--border);background:transparent;color:var(--text);border-radius:10px;padding:10px 22px;font:inherit;font-weight:600;cursor:pointer}#asst-hi .as-act .pri{background:#2563eb;border-color:#2563eb;color:#fff}#asst-hi .as-act button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}@media(max-width:520px){#asst-hi .as-can{grid-template-columns:1fr}}'
      + '.as-face{width:24px;height:24px;object-fit:contain;flex:none;filter:drop-shadow(0 0 .6px #fff) drop-shadow(0 0 .6px #fff)}html[data-theme="light"] .as-face{filter:none}#asst header .as-face{width:34px;height:34px}@media(prefers-reduced-motion:no-preference){#asst .as-wait{animation:asw 1.2s ease-in-out infinite alternate}@keyframes asw{from{opacity:.45}to{opacity:1}}}';
    document.head.appendChild(s);
  }
  function el(tag, cls, txt) { var x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; }
  function btn(txt, cls, fn) { var b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function agreed() { try { return localStorage.getItem(OK) === '1'; } catch (e) { return !!agreed.now; } }
  /* text only: an answer can never bring markup, and the real addresses are put back here */
  function into(box, text) {
    var ul = null;
    function line(node, s) {
      var at = 0; s.replace(TOKEN, function (t, i) { if (i > at) node.appendChild(document.createTextNode(s.slice(at, i))); var b = document.createElement('bdi'); b.dir = 'ltr'; b.textContent = real[t] || t; node.appendChild(b); at = i + t.length; return t; });
      if (at < s.length) node.appendChild(document.createTextNode(s.slice(at)));
    }
    String(text).split(/\n+/).forEach(function (s) {
      s = s.trim(); if (!s) return;
      var li = /^(?:[-•]|\d+[.)])\s+(.*)$/.exec(s), x;
      if (li) { if (!ul) { ul = el('ul'); box.appendChild(ul); } x = el('li'); line(x, li[1]); ul.appendChild(x); }
      else { ul = null; x = el('p'); line(x, s); box.appendChild(x); }
    });
  }
  function draw() {
    css();
    var was = panel && !panel.hidden, old = log;
    if (panel) panel.remove();
    panel = el('aside'); panel.id = 'asst'; panel.setAttribute('role', 'dialog'); panel.dir = ar() ? 'rtl' : 'ltr'; panel.hidden = !was;
    panel.setAttribute('aria-label', L('Layth, the assistant', 'ليث، المساعد الذكي'));
    var h = el('header'); h.innerHTML = FACE; h.appendChild(el('h2', '', L('Layth, the assistant', 'ليث، المساعد الذكي')));
    var x = btn('×', 'as-x', close); x.setAttribute('aria-label', L('Close', 'إغلاق')); h.appendChild(x); panel.appendChild(h); panel.appendChild(el('div', 'as-lim'));
    var q = el('div', 'as-quick'); QUICK.forEach(function (k) { q.appendChild(btn(L(k[1], k[2]), '', function () { ask(k[0], '', L(k[1], k[2])); })); }); panel.appendChild(q);
    var z = btn(L('Quiz me on this capture', 'اسألني في الملف ده'), 'as-quiz', function () { ask('quiz', '', L('Quiz me on this capture', 'اسألني في الملف ده')); }); z.hidden = !quizzes; q.appendChild(z);
    if (window.TabSharkToolbox && window.TabSharkToolbox.open) q.appendChild(btn(L('Compare two captures', 'قارن التقاطين'), '', function () { close(); window.TabSharkToolbox.open('comparecaps'); }));
    log = old || el('div', 'as-log'); log.setAttribute('aria-live', 'polite'); panel.appendChild(log);
    var lk = el('div', 'as-lock'); lk.hidden = true; lk.setAttribute('role', 'status'); panel.appendChild(lk);
    var f = el('form'), t = el('textarea'); t.maxLength = 500; t.placeholder = L('Ask about this capture, or describe the packets you want to see', 'اسأل عن الالتقاط، أو اوصف الحزم اللي عاوز تشوفها'); t.setAttribute('aria-label', t.placeholder);
    var go = function (tool) { var v = t.value.trim(); if (v.length < 2) { t.focus(); return; } if (ask(tool, v, v)) t.value = ''; };
    t.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go('ask'); } });
    f.addEventListener('submit', function (e) { e.preventDefault(); }); f.appendChild(t);
    var a2 = el('div', 'as-act'); a2.appendChild(btn(L('Ask', 'اسأل'), 'pri', function () { go('ask'); })); a2.appendChild(btn(L('Make a filter', 'اعملها فلتر'), '', function () { go('filter'); }));
    var sv = btn(L('Save the chat', 'احفظ المحادثة'), 'as-save', save); sv.hidden = !log.querySelector('[data-done]'); a2.appendChild(sv); f.appendChild(a2); panel.appendChild(f);
    panel.appendChild(el('p', 'as-note', L('Layth is an AI and can be wrong. Check before you act.', 'ليث ذكاء اصطناعي وممكن يغلط. راجع قبل ما تنفّذ.')));
    document.body.appendChild(panel); state();
  }
  /* the count starts again at midnight UTC: said in the clock of whoever is reading */
  function resets() { var d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toLocaleTimeString(ar() ? 'ar-EG-u-nu-latn' : 'en-US', { hour: 'numeric', minute: '2-digit' }); }
  /* the day's share is used: everything that asks is shut until midnight UTC, and the clock runs down to it */
  var LOCK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>', tick = 0;
  function spent() { return typeof limit === 'number' && left === 0; }
  function togo() { var s = Math.max(0, Math.ceil((86400000 - Date.now() % 86400000) / 1000)), z = function (v) { return (v < 10 ? '0' : '') + v; }; return z(Math.floor(s / 3600)) + ':' + z(Math.floor(s / 60) % 60) + ':' + z(s % 60); }
  function lock() {
    var on = spent(), b = $('btn-ai'), c = panel && panel.querySelector('.as-lock');
    if (b) { b.classList.toggle('as-shut', on); if (on) b.title = L('Layth is closed for today. He opens again at ', 'ليث قفل النهارده. بيفتح تاني الساعة ') + resets(); else label(b); }
    if (panel) { panel.classList.toggle('as-shut', on); var t = panel.querySelector('textarea'); if (t) t.disabled = on; }
    if (c) {
      c.hidden = !on; c.textContent = '';
      if (on) {
        c.innerHTML = LOCK; var w = el('div'); w.appendChild(el('b', '', L('Layth is closed until ', 'ليث مقفول لحد الساعة ') + resets())); var k = el('span', 'as-clock', togo()); k.dir = 'ltr'; w.appendChild(k); c.appendChild(w);
        if (!meter && limit < 100) { var u = btn(L('100 a day on Pro', '100 في اليوم مع برو'), 'as-up', function () { plans('pro'); }); c.appendChild(u); }
      }
    }
    if (on && !tick) { var day = Math.floor(Date.now() / 86400000); tick = setInterval(function () {
      if (Math.floor(Date.now() / 86400000) !== day) { clearInterval(tick); tick = 0; left = limit; state(); post({ tool: 'status' }).then(function (j) { if (j && j.ok) count(j); }); return; }
      var x = panel && panel.querySelector('.as-clock'); if (x) x.textContent = togo();
    }, 1000); }
    if (!on && tick) { clearInterval(tick); tick = 0; }
  }
  function badge() {
    var n = document.querySelector('#btn-ai .as-n'); if (!n) return; var on = typeof limit === 'number' && typeof left === 'number';
    n.hidden = !on; if (!on) return; if (spent()) { n.className = 'as-n low'; n.innerHTML = LOCK; n.title = ''; return; } n.textContent = left; n.className = 'as-n' + (left <= limit * .3 ? ' low' : ''); if (meter) n.textContent = left + '%'; n.title = meter ? L(left + '% of today is left', 'باقي ' + left + '% من النهارده') : L(left + ' of ' + limit + ' answers left today', 'باقي ' + left + ' من ' + limit + ' إجابات النهارده');
  }
  function state() {
    badge(); if (!panel) return;
    var z = panel.querySelector('.as-quiz'), sv = panel.querySelector('.as-save'); if (z) z.hidden = !quizzes; if (sv) sv.hidden = !log.querySelector('[data-done]'); panel.classList.toggle('as-on', !!log.firstChild);
    [].forEach.call(panel.querySelectorAll('.as-quick button, form button, .as-more'), function (b) { b.disabled = busy || spent() && !b.classList.contains('as-save'); }); lock();
    /* the day's answers, one cell each: a full bar in the morning, empty when they are used. No limit, no bar. */
    var l = panel.querySelector('.as-lim'); if (!l) return; l.textContent = ''; l.hidden = limit === undefined;
    if (l.hidden) return;
    var t = el('div'); l.appendChild(t);
    if (limit === null) { t.appendChild(el('b', '', L('No daily limit on your plan', 'من غير حد يومي في باقتك'))); return; }
    if (meter) { drawMeter(l, t); return; }
    var k = left == null ? limit : left, bar = el('div', 'as-bar' + (k <= limit * .3 ? ' low' : '')), cells = Math.min(limit, 20), on = Math.ceil(k / limit * cells);
    t.appendChild(el('b', '', k ? L(k + ' of ' + limit + ' answers left today', 'باقي ' + k + ' من ' + limit + ' إجابات النهارده') : L('Today\'s answers are used up', 'خلصت إجابات النهارده')));
    var up = btn(L('100 a day on Pro', '100 في اليوم مع برو'), '', function () { plans('pro'); }); up.className = 'as-up'; if (limit < 100) t.appendChild(up);
    bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', t.firstChild.textContent);
    for (var i = 0; i < cells; i++) bar.appendChild(el('i', i < on ? 'on' : '')); l.appendChild(bar);
    l.appendChild(el('div', 'as-reset', L('Your ' + limit + ' answers come back at ', 'الـ' + limit + ' إجابات بيرجعوا الساعة ') + resets()));
  }
  /* one line that shrinks as the day is used: it runs from where it stood to where it is now, and the figure with it */
  function drawMeter(l, t) {
    var to = left == null ? 100 : left, from = shown, fig = el('b', '', ''), up = L('Layth today', 'ليث النهارده'), bar = el('div', 'as-met'), fill = el('i');
    t.appendChild(el('span', '', up)); fig.dir = 'ltr'; t.appendChild(fig); bar.appendChild(fill); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', up + ' ' + to + '%'); l.appendChild(bar);
    var put = function (v) { fig.textContent = Math.round(v) + '%'; fill.style.width = v + '%'; bar.classList.toggle('low', v <= 20); };
    l.appendChild(el('div', 'as-reset', to ? L('Full again at ', 'بيرجع كامل الساعة ') + resets() : L('That is all for today. Full again at ', 'خلص نصيب النهارده. بيرجع كامل الساعة ') + resets()));
    if (from === to || window.matchMedia('(prefers-reduced-motion:reduce)').matches) { shown = to; put(to); return; }
    var t0 = 0; put(from); bar.classList.add('go');
    requestAnimationFrame(function step(n) { t0 = t0 || n; var x = Math.min(1, (n - t0) / 900), v = from + (to - from) * (1 - Math.pow(1 - x, 3)); shown = v; put(v); if (x < 1 && fill.isConnected) requestAnimationFrame(step); else { bar.classList.remove('go'); if (x >= 1) shown = to; } });
  }
  function count(j) { if (!j) return; if (typeof j.limit === 'number') meter = !!j.meter; if (j.limit === null || typeof j.limit === 'number' && j.limit > 0) limit = j.limit; if (typeof j.left === 'number') left = j.left; if (typeof j.quiz === 'boolean') quizzes = j.quiz; state(); }
  /* Free has no Layth at all: no button, no panel. A plan that is not known yet counts as closed. */
  function allowed() {
    try {
      var D = window.TabSharkPlan; if (D && D.allows) return !!D.allows();
      var s = JSON.parse(localStorage.getItem('ts.session') || localStorage.getItem('tabshark.session') || 'null'), o = JSON.parse(localStorage.getItem('ts.plan') || 'null');
      return !!(s && o && o.uid === s.uid && o.paid === true);
    } catch (e) { return false; }
  }
  var opener = null, then0 = null;
  function open(then) {
    if (!allowed()) return;
    opener = document.activeElement;
    if (!agreed()) { hello(then); return; }
    show(then);
  }
  function show(then) {
    fresh(); if (!panel) draw(); panel.hidden = false;
    if (!busy) post({ tool: 'status' }).then(function (j) { if (j && j.ok) count(j); });
    if (then) then(); else { var t = panel.querySelector('textarea'); if (t) t.focus(); }
  }
  /* the first time: who Layth is, what he does, and what leaves the device. Nothing is sent before "Start". */
  function hello(then) {
    css(); then0 = then || null; var was = $('asst-hi'); if (was) was.remove();
    var h = el('div'), c = el('div', 'as-card'), out = function () { h.remove(); then0 = null; if (opener && opener.focus && opener.isConnected) opener.focus(); };
    h.id = 'asst-hi'; h.dir = ar() ? 'rtl' : 'ltr'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); c.setAttribute('aria-labelledby', 'asst-hi-t');
    c.innerHTML = FACE; var t = el('h2', '', L('Hi, I am Layth', 'أهلا، أنا ليث')); t.id = 'asst-hi-t'; c.appendChild(t);
    c.appendChild(el('p', 'as-bio', L('The AI assistant in TabShark. Open a capture and I will tell you what is going on in it, in plain words.', 'المساعد الذكي في تابشارك. افتح ملف التقاط وأنا أقولك إيه اللي بيحصل فيه بكلام بسيط.')));
    var u = el('ul', 'as-can');
    [[L('Summary', 'ملخص'), L('What the traffic is and who talks most.', 'نوع الحركة ومين أكتر جهاز بيتكلم.')],
      [L('Problems and fixes', 'المشاكل وحلها'), L('What is wrong, the evidence and the steps.', 'إيه الغلط والدليل عليه وخطوات الحل.')],
      [L('Filters from words', 'فلتر من كلامك'), L('Describe the packets and get the filter.', 'اوصف الحزم اللي عاوزها وخد الفلتر جاهز.')],
      [L('Packets and messages', 'شرح ورسايل'), L('Explains a packet, or writes to the network team.', 'يشرح حزمة، أو يكتب لفريق الشبكة.')]].forEach(function (x) { var i = el('li'); i.appendChild(el('b', '', x[0])); i.appendChild(document.createTextNode(x[1])); u.appendChild(i); });
    c.appendChild(u);
    var p = el('div', 'as-priv'), v = el('ul'); p.appendChild(el('b', '', L('Your privacy', 'خصوصيتك')));
    [L('Answers are written by an outside AI provider. It gets a short description of the capture and your question.', 'الإجابات بيكتبها مزوّد ذكاء اصطناعي خارجي، وبيوصله وصف مختصر للالتقاط وسؤالك.'),
      L('Addresses and names are replaced with stand-ins such as HOST_1. The capture file and the packet contents are not sent.', 'العناوين والأسماء بتتبدّل بأسماء مستعارة زي HOST_1. ملف الالتقاط ومحتوى الحزم مش بيتبعتوا.'),
      L('Do not write private information in a question. Under each answer you can read the exact text that was sent.', 'متكتبش بيانات خاصة في السؤال. وتحت كل إجابة تقدر تشوف النص اللي اتبعت بالظبط.')].forEach(function (s) { v.appendChild(el('li', '', s)); });
    p.appendChild(v); c.appendChild(p);
    var a = el('div', 'as-act'), go = btn(L('Agree and start', 'موافق، ابدأ'), 'pri', function () { var g = then0; agreed.now = true; try { localStorage.setItem(OK, '1'); } catch (e) { /* this visit only */ } h.remove(); then0 = null; show(g); }), no = btn(L('Not now', 'مش دلوقتي'), '', out);
    a.appendChild(go); a.appendChild(no); c.appendChild(a); h.appendChild(c); document.body.appendChild(h); go.focus();
    h.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); out(); } if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === go ? no : go).focus(); } });
  }
  function close() { if (panel) panel.hidden = true; if (opener && opener.focus && opener.isConnected) opener.focus(); }

  function ask(tool, q, shown, ready) {
    fresh(); if (busy) return false; if (spent()) { state(); return false; }
    if (tool === 'readfilter') { q = ($('filter-field') && $('filter-field').value || '').trim(); if (q) shown = L('Explain my filter: ', 'اشرح الفلتر بتاعي: ') + q; }
    var data = ready || (tool === 'readfilter' ? '' : tool === 'packet' ? packet() : tool === 'filter' ? '' : digest()), said = mask(q), lang = ar() ? 'ar' : 'en', mine = forRaw;
    var box = el('div', 'as-a'); log.appendChild(el('div', 'as-q', shown)); log.appendChild(box);
    if (tool === 'packet' && !data) { into(box, L('Select a packet in the list first.', 'اختار حزمة من القايمة الأول.')); down(); return true; }
    if (tool === 'readfilter' && q.length < 2) { into(box, L('Write a filter in the filter box first.', 'اكتب فلتر في خانة الفلتر الأول.')); down(); return true; }
    box.appendChild(el('p', 'as-wait', L('Writing...', 'بيكتب...'))); down(); busy = true; state();
    var body = { tool: tool, lang: lang, data: data, q: said };
    if (tool === 'ask') body.turns = talk.slice(-3);
    post(body).then(function (j) {
      busy = false; state(); count(j);
      if (mine !== App.state.raw) return; /* another capture was opened while this one was being answered */
      box.textContent = '';
      if (!j || !j.ok) {
        into(box, why(j)); var a = el('div', 'as-act');
        if (j && j.error === 'plan_required') a.appendChild(btn(L('See the plans', 'شوف الباقات'), 'pri', function () { plans(); }));
        else if (!j || /ai_unavailable|slow_down/.test(j.error)) a.appendChild(btn(L('Try again', 'جرّب تاني'), '', function () { ask(tool, q, shown, ready); }));
        box.appendChild(a); down(); return;
      }
      box.dataset.done = '1';
      if (j.steps) steps(box, j.steps); else if (j.questions) quiz(box, j.questions); else into(box, j.text || '');
      var act = el('div', 'as-act'), f = j.filter ? unmask(j.filter) : '';
      if (f) { box.insertBefore(el('code', 'as-f', f), box.firstChild); act.appendChild(btn(L('Apply the filter', 'طبّق الفلتر'), 'pri', function () { apply(f, box); })); }
      if (j.text && !f && !j.steps && !j.questions) [[L('Simpler', 'أبسط من كده'), L('Say your last answer again in simpler words, for someone new to networks.', 'اشرح إجابتك الأخيرة تاني بكلام أبسط، لحد لسه بيبدأ في الشبكات.')], [L('More detail', 'بتفصيل أكتر'), L('Go deeper into your last answer, with the evidence from the capture.', 'ادخل في إجابتك الأخيرة بتفصيل أكتر، ومعاها الدليل من الملف.')]].forEach(function (x) { var m = btn(x[0], 'as-more', function () { ask('ask', x[1], x[0]); }); m.disabled = spent(); act.appendChild(m); });
      act.appendChild(btn(L('Copy', 'نسخ'), '', function () { var b = this; copy(f || unmask(j.text)).then(function (k) { b.textContent = k ? L('Copied', 'اتنسخ') : L('Could not copy', 'معرفناش ننسخ'); }); }));
      box.appendChild(act);
      var d = el('details'); d.appendChild(el('summary', '', L('What was sent', 'النص اللي اتبعت'))); d.appendChild(el('pre', '', [data, said].filter(Boolean).join('\n\n'))); box.appendChild(d);
      if (tool !== 'filter') { talk.push({ q: said || shown, a: String(j.text || '').slice(0, 1500) }); talk = talk.slice(-3); }
      state(); if (j.questions || j.steps) log.scrollTop = box.offsetTop - log.offsetTop - 60; else down();
    });
    return true;
  }
  /* what to look at first: each step opens its own packets */
  function steps(box, list) {
    var o = el('ol', 'as-steps');
    list.forEach(function (x) {
      var li = el('li'), f = unmask(x.filter || ''); into(li, x.do); if (x.why) { var w = el('div', 'as-why'); into(w, x.why); li.appendChild(w); }
      if (f) { li.appendChild(el('code', 'as-f', f)); var a = el('div', 'as-act'); a.appendChild(btn(L('Show these packets', 'وريني الحزم دي'), '', function () { apply(f, li); })); li.appendChild(a); }
      o.appendChild(li);
    });
    box.appendChild(o);
  }
  /* three questions about the open capture; the marking happens here, and costs nothing more */
  function quiz(box, list) {
    var done = 0, good = 0;
    list.forEach(function (x, n) {
      var s = el('fieldset', 'as-qz'); s.appendChild(el('legend', '', (n + 1) + '. ' + unmask(x.q)));
      x.options.forEach(function (o, i) {
        var b = btn(unmask(o), '', function () {
          var all = [].slice.call(s.querySelectorAll('button')); all.forEach(function (y) { y.disabled = true; });
          all[x.right].classList.add('yes'); if (i === x.right) good++; else b.classList.add('no');
          var w = el('div'); w.setAttribute('role', 'status'); into(w, (i === x.right ? L('Right. ', 'صح. ') : L('Not this one. ', 'مش دي. ')) + x.why); s.appendChild(w);
          if (++done === list.length) { var p = el('p', 'as-score', L('You got ' + good + ' of ' + list.length, 'جاوبت ' + good + ' من ' + list.length + ' صح')); s.parentNode.insertBefore(p, s.parentNode.querySelector('.as-act')); }
        }); b.dir = 'auto'; s.appendChild(b);
      });
      box.appendChild(s);
    });
  }
  /* the chat as a text file, made on this device */
  function save() {
    var out = [L('Layth, TabShark', 'ليث، تابشارك') + ' ' + new Date().toLocaleString(ar() ? 'ar-EG-u-nu-latn' : 'en-US'), ''];
    [].forEach.call(log.children, function (b) {
      if (b.className === 'as-q') { out.push('', '> ' + b.textContent); return; } if (!b.dataset.done) return;
      [].forEach.call(b.querySelectorAll('p,li,legend,.as-f,.as-qz button'), function (x) { if (x.tagName === 'LI' && x.querySelector('p') || x.className === 'as-said') return; out.push((x.tagName === 'LI' || x.tagName === 'BUTTON' ? '- ' : '') + x.textContent + (x.classList.contains('yes') ? ' ✓' : '')); });
    });
    var u = URL.createObjectURL(new Blob(['\ufeff' + out.join('\r\n')], { type: 'text/plain;charset=utf-8' })), a = el('a'); a.href = u; a.download = 'tabshark-layth.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  function down() { if (log) log.scrollTop = log.scrollHeight; }
  function plans(need) { var A = window.TabSharkAccount; if (A && A.askAssistant) { if ($('ts-plan')) $('ts-plan').click(); } else location.href = '/pricing?need=' + (need === 'pro' ? 'pro' : 'basic') + '&from=assistant'; }
  function apply(f, box) {
    App.setFilter(f); var bad = $('filter-field') && $('filter-field').classList.contains('bad'), p = box.querySelector('.as-said') || box.insertBefore(el('p', 'as-said'), box.querySelector('.as-act'));
    if (bad) App.setFilter('');
    p.textContent = bad ? L('TabShark could not read this filter. Ask again in other words.', 'تابشارك معرفش يقرا الفلتر ده. اطلبه بكلمات تانية.') : L('Applied. Packets shown: ', 'اتطبّق. الحزم المعروضة: ') + App.state.view.length;
  }
  function copy(s) {
    var old = function () { var t = document.createElement('textarea'); t.value = s; t.style.cssText = 'position:fixed;opacity:0;user-select:text'; document.body.appendChild(t); t.select(); var k = false; try { k = document.execCommand('copy'); } catch (e) { k = false; } t.remove(); return k; };
    return navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(s).then(function () { return true; }, old) : Promise.resolve(old());
  }

  /* ---- where it opens from ---- */
  function label(b) { b.querySelector('.as-t').textContent = L('Layth', 'ليث'); b.title = L('Ask Layth about this capture', 'اسأل ليث عن الالتقاط ده'); }
  function wire() {
    var bar = document.querySelector('#topbar .actions'), fi = $('fileinfo'); if (!bar || $('btn-ai')) return;
    css();
    var b = el('button', 'btn ghost'); b.id = 'btn-ai'; b.type = 'button'; b.innerHTML = FACE + '<span class="as-t"></span><span class="as-n" hidden></span>'; label(b);
    b.addEventListener('click', function () { if (panel && !panel.hidden) close(); else open(); });
    bar.appendChild(b);
    var sync = function () { b.hidden = !fi || fi.hidden || !allowed(); if (b.hidden && panel) panel.hidden = true; if (b.hidden && $('asst-hi')) $('asst-hi').remove();
      if (!b.hidden && !asked) { asked = true; post({ tool: 'status' }).then(function (j) { if (j && j.ok) count(j); else asked = false; }); } }; sync();
    if (fi) new MutationObserver(sync).observe(fi, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('tabshark:plan', sync); /* the plan was read, or changed */
    new MutationObserver(function () { label(b); if (panel) draw(); if ($('asst-hi')) hello(then0); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel && !panel.hidden && panel.contains(document.activeElement)) close(); });
    /* two captures compared: a button under the result hands the list of changes over, without the file names */
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('[data-xcmp-run]')) return;
      var main = e.target.closest('.xtbmain') || document, out = main.querySelector('[data-xcmp-out]'), tries = 0;
      var names = ['a', 'b'].map(function (k) { var i = main.querySelector('[data-xcmp-' + k + ']'); return i && i.files && i.files[0] ? i.files[0].name : ''; });
      var t = setInterval(function () {
        if (++tries > 600 || !out || !out.isConnected) return clearInterval(t);
        if (!out.innerText.trim() || out.querySelector('.as-cmp')) return;
        clearInterval(t);
        var b = btn(L('Ask Layth to explain the difference', 'خلّي ليث يشرح الفرق'), 'btn sm as-cmp', function () {
          var s = out.cloneNode(true); [].forEach.call(s.querySelectorAll('.as-cmp'), function (x) { x.remove(); });
          [].forEach.call(s.querySelectorAll('tr'), function (r) { r.appendChild(document.createTextNode('\n')); }); [].forEach.call(s.querySelectorAll('td,th'), function (c) { c.appendChild(document.createTextNode(' | ')); });
          var txt = s.textContent; names.forEach(function (n, i) { if (n) txt = txt.split(n).join(i ? 'AFTER' : 'BEFORE'); });
          open(function () { ask('compare', '', L('Explain the difference between the two captures', 'اشرح الفرق بين الالتقاطين'), 'Two captures compared, BEFORE then AFTER\n' + mask(txt).replace(/[ \t]+/g, ' ').slice(0, 5000)); });
        });
        out.insertBefore(b, out.firstChild);
      }, 150);
    }, true);
  }
  window.TabSharkAssistant = { allowed: allowed, open: open, ask: ask, digest: function () { fresh(); return digest(); }, packet: packet, mask: mask, unmask: unmask };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
