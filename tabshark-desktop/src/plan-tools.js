/* The tools that belong to one kind of plan: thirty for students, sixteen for Pro, six for companies, GitHub
   for all three, and three for everyone. This file is what they share; pack-free.js, pack-student.js, pack-student-lab.js, pack-student-bench.js,
   pack-pro.js, pack-pro-more.js, pack-company.js and pack-more.js hold the tools, and pack-free.js loads before the Pro ones. The same files
   run in the analyzer on the site, in TabShark Desktop and in TabShark Students.
   Which plan opens a tool is decided by the server (PLAN_TOOLS in api-worker/src/plan.js) and read here through
   the page's gate. A tool the server has not said is open stays locked. Everything runs on this device: nothing
   from the capture, and nothing typed into these tools, is sent anywhere, except what the person saves to their
   own GitHub with pack-github.js. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB || window.TabSharkPlanTools) return;
  var esc = TB.esc;
  function isAr() { return document.documentElement.classList.contains('ar') || document.documentElement.lang === 'ar'; }
  function L(en, ar) { return isAr() ? ar : en; }
  function packets() { return App.state.packets || []; }

  /* true: open. false: another plan has it. null: the plan is not known yet. */
  function may(id) {
    if (DEF[id] && DEF[id].group === 'all') return true;
    var P = window.TabSharkPlan, W = window.TabSharkWebGate;
    if (P && P.opens && P.state) return P.state.known ? P.opens(id) : null;
    return W ? W.opens(id) : null;
  }
  var SOLD = {
    lab: { need: 'lab', href: '/students', t: ['This tool comes with the student pass', 'الأداة دي بتيجي مع باقة الطلاب'], b: ['See the student pass', 'شوف باقة الطلاب'] },
    pro: { need: 'pro', href: '/pricing?need=pro&from=app', t: ['This tool is on the Pro plan', 'الأداة دي في باقة برو'], b: ['See the Pro plan', 'شوف باقة برو'] },
    git: { need: 'pro', href: '/pricing?need=pro&from=app', t: ['GitHub comes with Pro, the student pass and the company packages', 'GitHub بييجي مع برو وباقة الطلاب وباقات الشركات'], b: ['See the plans', 'شوف الباقات'] },
    paid: { need: 'basic', href: '/pricing?need=basic&from=app', t: ['This tool comes with every paid plan, from Plus up', 'الأداة دي بتيجي مع كل باقة مدفوعة، من بلس وفوق'], b: ['See the plans', 'شوف الباقات'] },
    sci: { need: 'pro', href: '/pricing?need=pro&from=app', t: ['This tool comes with Pro and the student pass', 'الأداة دي بتيجي مع برو وباقة الطلاب'], b: ['See the plans', 'شوف الباقات'] },
    team: { need: 'company5', href: '/pricing?need=company5&from=app', t: ['This tool comes with the company packages', 'الأداة دي بتيجي مع باقات الشركات'], b: ['See the company packages', 'شوف باقات الشركات'] }
  };
  function locked(d) {
    var s = SOLD[d.group], a = isAr() ? 1 : 0;
    return '<div class="pt-lock" data-ts-tool="' + d.id + '"><b>' + esc(s.t[a]) + '</b><p>' + esc(d.about[a]) + '</p>' + (window.TabSharkPlan
      ? '<button class="btn primary" type="button" data-ts-upgrade="' + s.need + '">' + esc(s.b[a]) + '</button>'
      : '<a class="btn primary" href="' + s.href + '">' + esc(s.b[a]) + '</a>') + '</div>';
  }

  TB.addAR({ 'Plan tools': 'أدوات الباقات' });
  var DEF = {}, asked = 0;
  function body(d) {
    var ok = may(d.id);
    if (ok === null) {
      var W = window.TabSharkWebGate;
      if (W && W.refresh && Date.now() - asked > 4000) { asked = Date.now(); W.refresh().then(function () { redraw(d.id); }); }
      return '<p class="note">' + esc(L('Checking your plan. If this stays here, check your connection and open the tool again.', 'بنتأكد من باقتك. لو الرسالة دي فضلت، اتأكد من النت وافتح الأداة تاني.')) + '</p>';
    }
    if (!ok) return locked(d);
    if (d.capture !== false && !packets().length) return '<p class="note">' + esc(L('Open a capture first: this tool works on it.', 'افتح ملف التقاط الأول: الأداة بتشتغل عليه.')) + '</p>';
    return '<p class="note">' + esc(d.about[isAr() ? 1 : 0]) + '</p>' + d.draw();
  }
  function html(id) { return '<div class="pt" data-pt="' + id + '">' + body(DEF[id]) + '</div>'; }
  function host(id) { return document.querySelector('.xtbout [data-pt="' + id + '"]'); }
  function redraw(id, focus) {
    var h = host(id); if (!h) return;
    h.innerHTML = body(DEF[id]);
    var f = focus && h.querySelector(focus); if (f) f.focus();
  }
  function define(d) {
    var ar = {}; ar[d.n[0]] = d.n[1]; TB.addAR(ar); DEF[d.id] = d;
    TB.register({ id: d.id, g: 'x', n: d.n[0], form: [], out: function () { return html(d.id); } });
  }
  /* every button in these tools carries data-pa="tool:action"; the tool that drew it answers */
  function fire(e, kind) {
    var b = e.target.closest && e.target.closest('[data-pa]'); if (!b || b.disabled) return;
    if ((kind === 'click') !== /^(BUTTON|A)$/.test(b.tagName)) return;
    var a = b.getAttribute('data-pa').split(':'), d = DEF[a[0]];
    if (d && d.on && d.on[a[1]] && may(a[0])) d.on[a[1]](b, host(a[0]));
  }
  document.addEventListener('click', function (e) { fire(e, 'click'); });
  document.addEventListener('change', function (e) { fire(e, 'change'); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    var i = e.target.closest && e.target.closest('[data-enter]'), h = i && i.closest('[data-pt]'), b = h && h.querySelector('[data-pa="' + i.getAttribute('data-enter') + '"]');
    if (b) { e.preventDefault(); b.click(); }
  });

  /* ---- pieces ---- */
  function btn(id, act, label, main, extra) { return '<button class="btn' + (main ? '' : ' ghost') + '" type="button" data-pa="' + id + ':' + act + '"' + (extra || '') + '>' + esc(label) + '</button>'; }
  function field(key, label, val, o) {
    o = o || {};
    var at = ' data-f-key="' + key + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.enter ? ' data-enter="' + o.enter + '"' : '');
    var c = o.opts ? '<select' + at + '>' + o.opts.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === val ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>'
      : o.rows ? '<textarea' + at + ' rows="' + o.rows + '" dir="' + (o.dir || 'auto') + '" spellcheck="false">' + esc(val || '') + '</textarea>'
      : '<input' + at + ' type="' + (o.type || 'text') + '" dir="' + (o.dir || 'auto') + '" value="' + esc(val || '') + '" autocomplete="off" spellcheck="false" maxlength="' + (o.max || 200) + '">';
    return '<label class="xfield' + (o.wide || o.rows ? ' pt-wide' : '') + '"><span>' + esc(label) + '</span>' + c + '</label>';
  }
  function read(h) { var v = {}; if (h) [].forEach.call(h.querySelectorAll('[data-f-key]'), function (x) { v[x.getAttribute('data-f-key')] = x.value; }); return v; }
  function ltr(s) { return '<bdi class="mono" dir="ltr">' + esc(s) + '</bdi>'; }
  function go(no) { return '<button class="mini" type="button" data-no="' + no + '">#' + no + '</button>'; }
  function show(f) { return '<button class="mini" type="button" data-f="' + esc(f) + '">' + esc(L('Show', 'اعرض')) + '</button>'; }
  /* cells are ready markup: escape before calling */
  function table(cols, rows, max) {
    if (!rows.length) return '<p class="note">' + esc(L('Nothing to show.', 'مفيش حاجة تتعرض.')) + '</p>';
    var n = max || 200;
    return '<table class="xtable"><thead><tr>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.slice(0, n).map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' +
      (rows.length > n ? '<p class="note">' + esc(L('The first ' + n + ' of ' + rows.length + ' are shown. The download has them all.', 'المعروض أول ' + n + ' من ' + rows.length + '. ملف التنزيل فيه كله.')) + '</p>' : '');
  }
  /* a cell that starts like a formula is kept as text, so a spreadsheet never runs what a capture says */
  function csv(cols, rows) {
    return '\ufeff' + [cols].concat(rows).map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n') + '\r\n';
  }
  function base() { return String(App.state.name || 'capture').replace(/\.(pcapng|pcap|cap)$/i, '').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80); }
  function save(text, type, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: type }));
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function load(key, def) { try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; } catch (e) { return def; } }
  function store(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); return true; }
    catch (e) { App.toast(L('This could not be saved: storage on this device is full or blocked.', 'ما اتحفظش: التخزين على الجهاز مليان أو مقفول.')); return false; }
  }
  function mb(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; }
  function inside(ip) { return window.TabSharkHunt ? window.TabSharkHunt.isPrivate(ip) : false; }
  function group(ip) { return /^(22[4-9]|23\d|255\.)/.test(ip) || /\.255$/.test(ip) || /^ff/i.test(ip) || ip === '0.0.0.0' || ip === '::'; }
  function when(p) { return new Date(p.sec * 1000 + Math.floor((p.nsec || 0) / 1e6)); }
  function bare(m) { return m.tcp && (m.flags & 2) && !(m.flags & 16); }

  /* The capture in numbers, read once for each open file and shared by the tools that need it. */
  var facts = { P: null };
  function read0() {
    var P = packets(); if (facts.P === P && facts.n === P.length) return facts;
    var f = { P: P, n: P.length, bytes: 0, protos: {}, hosts: {}, out: {}, names: {}, services: {}, ja3: {}, pairs: {} };
    P.forEach(function (p) {
      var m = p.m; f.bytes += p.origLen; f.protos[m.proto] = (f.protos[m.proto] || 0) + 1;
      [[m.ipSrc, m.ethSrc], [m.ipDst, m.ethDst]].forEach(function (x, i) {
        var ip = x[0]; if (!ip || group(ip)) return;
        var set = inside(ip) ? f.hosts : f.out, h = set[ip] || (set[ip] = { ip: ip, mac: '', n: 0, bytes: 0, first: p.no });
        h.n++; h.bytes += p.origLen; if (i === 0 && inside(ip) && x[1]) h.mac = x[1];
      });
      if (m.arp && m.arp.spa && m.arp.spa !== '0.0.0.0' && !group(m.arp.spa)) { var a = f.hosts[m.arp.spa] || (f.hosts[m.arp.spa] = { ip: m.arp.spa, mac: '', n: 0, bytes: 0, first: p.no }); a.mac = a.mac || m.arp.sha; if (!m.ipSrc) a.n++; }
      [].concat(m.dnsNames || [], m.sni || [], m.host || []).forEach(function (n) {
        n = String(n).toLowerCase().replace(/:\d+$/, '').replace(/\.$/, ''); if (!n || /^[\d.:[\]]+$/.test(n) || /\.arpa$|\.local$/.test(n)) return;
        (f.names[n] || (f.names[n] = { name: n, n: 0, first: p.no })).n++;
      });
      if (m.ja3 && m.ja3.hash) (f.ja3[m.ja3.hash] || (f.ja3[m.ja3.hash] = { hash: m.ja3.hash, n: 0, first: p.no, sni: m.sni || '' })).n++;
      var port = 0, l4 = m.l4 === 'udp' ? 'UDP' : 'TCP';
      if (bare(m)) port = m.dp; else if (m.l4 === 'udp' && m.dp && m.dp < 49152 && m.dp <= m.sp) port = m.dp;
      if (port && m.ipSrc && !group(m.ipDst)) {
        var k = l4 + ' ' + port; (f.services[k] || (f.services[k] = { key: k, port: port, l4: l4, n: 0, first: p.no, to: {} })).n++; f.services[k].to[m.ipDst] = 1;
        var pk = m.ipSrc + '>' + m.ipDst + '>' + k, pr = f.pairs[pk] || (f.pairs[pk] = { src: m.ipSrc, dst: m.ipDst, port: port, l4: l4, n: 0, first: p.no }); pr.n++;
      }
    });
    f.secs = P.length ? P[P.length - 1].rel_t - P[0].rel_t : 0;
    f.findings = App.findings ? App.findings(P) : [];
    return (facts = f);
  }
  function values(o) { return Object.keys(o).map(function (k) { return o[k]; }); }
  function sevName(s) { return L({ critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low', info: 'Info' }[s], { critical: 'حرج', high: 'عالي', medium: 'متوسط', low: 'منخفض', info: 'للعلم' }[s]); }
  function say(o) { return o[isAr() ? 'ar' : 'en'] || o.en; }

  /* A page to print or send: one file, no scripts, nothing loaded from outside. */
  function page(title, inner, o) {
    o = o || {};
    return '<!doctype html><html lang="' + (isAr() ? 'ar' : 'en') + '" dir="' + (isAr() ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><style>' +
      'body{margin:0;background:#FAF7F2;color:#262335;font:15px/1.75 "RB","Segoe UI",Tahoma,sans-serif}main{max-width:820px;margin:0 auto;padding:44px 28px 64px;background:#fff;min-height:100vh;box-sizing:border-box}' +
      'h1{font-size:28px;line-height:1.35;margin:0 0 6px;border-bottom:3px solid #2563EB;padding-bottom:14px}h2{font-size:18px;margin:32px 0 10px}table{border-collapse:collapse;width:100%;font-size:13.5px}th,td{border:1px solid #DDD6CA;padding:7px 10px;text-align:start;vertical-align:top;overflow-wrap:anywhere}th{background:#F3EEE5}' +
      'bdi.mono,code{font-family:TSMono,Consolas,RB,monospace;font-size:12.5px}.sub{color:#5A5668;font-size:13px}.box{border:1px solid #DDD6CA;padding:14px 16px;white-space:pre-wrap;min-height:56px}.logo{max-height:64px;max-width:220px;display:block;margin:0 0 18px}.tag{display:inline-block;border:1px solid #262335;padding:1px 10px;font-size:12px}' +
      '.big{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.big div{border:1px solid #DDD6CA;padding:12px}.big b{display:block;font-size:22px}.critical,.high{color:#B3261E;font-weight:700}.medium{color:#8F5600;font-weight:700}tr,h2,.big div{break-inside:avoid}h2{break-after:avoid}' +
      '@media(max-width:640px){main{padding:26px 16px}.big{grid-template-columns:1fr 1fr}}@media print{body,main{background:#fff}main{padding:0;max-width:none}}</style></head><body><main>' + inner +
      '<p class="sub" style="margin-top:36px">' + esc(o.foot || L('Made with TabShark on ', 'اتعمل بـTabShark يوم ')) + '<bdi dir="ltr">' + new Date().toISOString().slice(0, 10) + '</bdi></p></main></body></html>';
  }
  /* in a page the cells are text or {h: markup} */
  function ptable(cols, rows) {
    return '<table><thead><tr>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + (c && c.h !== undefined ? c.h : esc(c)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }

  /* ---- a question that was missed goes in the notebook (the mistakes tool in pack-student.js) ----
     Only plain text is kept. The marked bytes of a header sit between two control characters. */
  var MISS = 'tabshark.mistakes.v1';
  function plain(h) {
    if (!h) return '';
    var d = new DOMParser().parseFromString(String(h).replace(/<mark>/g, '\u0001').replace(/<\/mark>/g, '\u0002').replace(/<br>|<\/li>/g, '\n'), 'text/html');
    return d.body.textContent.replace(/\s+$/, '').slice(0, 1200);
  }
  function miss(x) {
    var l = load(MISS, []), k = x.src + '|' + x.q + '|' + x.right; if (!Array.isArray(l)) l = [];
    l = l.filter(function (o) { return o.k !== k; });
    l.unshift({ k: k, src: x.src, q: x.q, pre: plain(x.pre), right: x.right, opts: x.opts || null, why: x.why || '', ar: isAr(), at: Date.now(), n: 0, due: 0 });
    store(MISS, l.slice(0, 150));
  }

  /* ---- a round of questions with one right answer each ----
     make(seed) -> [{ q, pre, right, wrong: [], why, no }]; every question comes from the open capture. */
  function rand(seed) { var s = (seed * 2654435761) >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function quiz(d, make) {
    var run = null, seed = 1;
    function start() {
      var r = rand(seed + 7), ar = isAr();
      run = { P: packets(), ar: ar, at: 0, score: 0, picked: null, qs: make(r).map(function (q) {
        var w = q.wrong.filter(function (x, i, a) { return x !== q.right && a.indexOf(x) === i; });
        return { q: q.q, pre: q.pre || '', right: q.right, why: q.why, no: q.no, opts: shuffle(shuffle(w, r).slice(0, 3).concat(q.right), r) };
      }).filter(function (q) { return q.opts.length > 1; }) };
    }
    d.draw = function () {
      if (!run || run.P !== packets() || run.ar !== isAr()) start();
      var n = run.qs.length, q = run.qs[run.at], done = run.picked !== null;
      if (!n) return '<p class="note">' + esc(L('This capture has too little in it for fair questions. Try the sample capture.', 'الملف ده فيه حاجات قليلة على أسئلة عادلة. جرّب الملف التجريبي.')) + '</p>';
      if (!q) return '<div class="qz-score" dir="ltr">' + run.score + ' / ' + n + '</div><p>' + esc(run.score === n ? L('Every answer was right.', 'كل الإجابات صح.') : L('Go again: the questions change each time.', 'جرّب تاني: الأسئلة بتتغير كل مرة.')) + '</p>' + btn(d.id, 'again', L('New round', 'جولة جديدة'), 1);
      return '<div class="qz-bar"><i style="width:' + Math.round((run.at + (done ? 1 : 0)) / n * 100) + '%"></i></div><p class="note">' + esc(L('Question ' + (run.at + 1) + ' of ' + n, 'سؤال ' + (run.at + 1) + ' من ' + n)) + '</p>' + q.pre + '<h4>' + esc(q.q) + '</h4><div class="qz-opts">' +
        q.opts.map(function (o, i) { return '<button type="button" dir="' + (isAr() ? 'rtl' : 'ltr') + '" data-pa="' + d.id + ':pick" data-i="' + i + '"' + (done ? ' disabled' : '') + ' class="' + (done && o === q.right ? 'right' : done && i === run.picked ? 'wrong' : '') + '">' + esc(o) + '</button>'; }).join('') + '</div>' +
        (done ? '<p role="status"><b>' + esc(q.opts[run.picked] === q.right ? L('Right.', 'صح.') : L('Not quite.', 'مش مظبوط.')) + '</b> ' + esc(q.why) + '</p><div class="xactions">' + btn(d.id, 'next', run.at + 1 < n ? L('Next question', 'السؤال التالي') : L('See your score', 'شوف نتيجتك'), 1) + (q.no ? ' ' + go(q.no) : '') + '</div>' : '');
    };
    d.on = {
      pick: function (b) { if (run.picked !== null) return; run.picked = Number(b.getAttribute('data-i')); var q = run.qs[run.at]; if (q.opts[run.picked] === q.right) run.score++; else miss({ src: d.id, q: q.q, pre: q.pre, right: q.right, opts: q.opts, why: q.why }); redraw(d.id, '[data-pa$=":next"]'); },
      next: function () { run.at++; run.picked = null; redraw(d.id, '.qz-opts button,[data-pa$=":again"]'); },
      again: function () { seed++; start(); redraw(d.id, '.qz-opts button'); }
    };
    d.make = make; define(d);
  }

  var st = document.createElement('style');
  st.textContent = '.pt-lock{padding:18px 20px;border:1px solid var(--border);border-radius:12px;background:var(--elevated)}.pt-lock b{font-size:16px}.pt-lock p{margin:6px 0 14px;color:var(--text-2)}.pt-lock a.btn{display:inline-flex;text-decoration:none}' +
    '.pt-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 14px}.pt-form .pt-wide{grid-column:1/-1}.pt-form textarea,.pt-form input,.pt-form select{width:100%;box-sizing:border-box}.pt .xactions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:14px 0 4px}' +
    '.pt .qz-opts{display:grid;gap:8px;margin:14px 0}.pt .qz-opts button{text-align:start;padding:12px 14px;border-radius:12px;border:1px solid var(--border);background:var(--elevated);color:var(--text);font:inherit}.pt .qz-opts button:not(:disabled):hover{border-color:var(--accent)}.pt .qz-opts .right{border-color:#22A06B;background:rgba(34,160,107,.16)}.pt .qz-opts .wrong{border-color:#f87171;background:rgba(248,113,113,.13)}.pt .qz-bar{height:5px;border-radius:3px;background:var(--elevated);overflow:hidden}.pt .qz-bar i{display:block;height:100%;background:var(--accent)}.pt .qz-score{font-size:44px;font-weight:700;line-height:1.2;margin:8px 0}' +
    'html .xtbout .pt .xtable td:first-child{font-family:inherit;font-size:inherit;direction:inherit;text-align:start}.pt h4{margin:18px 0 8px}.pt-ok{color:#22A06B;font-weight:700}.pt-bad{color:var(--c-err);font-weight:700}.pt-hex{direction:ltr;text-align:left;font-family:var(--mono);font-size:13px;line-height:1.9;padding:12px 14px;border:1px solid var(--border);border-radius:12px;overflow-x:auto;white-space:pre;margin:0 0 6px}.pt-hex mark{background:var(--accent);color:#fff;border-radius:3px;padding:2px 0}' +
    '.pt-code{direction:ltr;text-align:left;font-family:var(--mono);font-size:12.5px;line-height:1.7;padding:12px 14px;border:1px solid var(--border);border-radius:12px;background:var(--bg);white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 8px}.pt-card{display:grid;place-items:center;text-align:center;min-height:170px;padding:22px;border:1px solid var(--border);border-radius:14px;background:var(--elevated);gap:10px}.pt-card b{font-size:19px;line-height:1.6}.pt-card p{margin:0;color:var(--text-2);max-width:60ch}' +
    '.pt-day{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 12px;align-items:start;padding:10px 14px;border:1px solid var(--border);border-radius:12px;background:var(--elevated);margin:0 0 6px;cursor:pointer}.pt-day input{margin-top:5px}.pt-day b{font-weight:600}.pt-day small{display:block;color:var(--text-2);font-size:13px}.pt-day.on b{text-decoration:line-through;opacity:.65}.pt-day.now{border-color:var(--accent)}.pt-seq{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:6px}.pt-seq li{padding:8px 12px;border:1px solid var(--border);border-radius:10px;background:var(--elevated);font-size:13px}.pt-matrix td{text-align:center}.pt input[type=checkbox]{width:16px;height:16px;accent-color:var(--accent)}@media(max-width:700px){.pt-form{grid-template-columns:1fr}}';
  document.head.appendChild(st);
  /* the list shows which of them are locked, with the same small lock as the buttons */
  var locks = document.createElement('style'); document.head.appendChild(locks);
  function paint() {
    var shut = Object.keys(DEF).filter(function (id) { return !may(id); }).map(function (id) { return '.xtbitem[data-tool="' + id + '"]'; });
    locks.textContent = shut.length ? shut.join(',') + '{opacity:.62}' + shut.map(function (x) { return x + '::after'; }).join(',') + "{content:'';display:inline-block;width:12px;height:12px;margin-inline-start:7px;vertical-align:-2px;background:currentColor;-webkit-mask:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect x='5' y='11' width='14' height='10' rx='2'/%3E%3Cpath d='M8 11V8a4 4 0 0 1 8 0v3' fill='none' stroke='black' stroke-width='2.4'/%3E%3C/svg%3E\") center/contain no-repeat;mask:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect x='5' y='11' width='14' height='10' rx='2'/%3E%3Cpath d='M8 11V8a4 4 0 0 1 8 0v3' fill='none' stroke='black' stroke-width='2.4'/%3E%3C/svg%3E\") center/contain no-repeat}" : '';
  }
  document.addEventListener('tabshark:plan', function () { paint(); Object.keys(DEF).forEach(function (id) { var h = host(id); if (h && h.querySelector('.pt-lock,.note:only-child')) redraw(id); }); });
  setTimeout(paint, 0); addEventListener('load', paint);

  window.TabSharkPlanTools = { L: L, esc: esc, isAr: isAr, packets: packets, may: may, define: define, quiz: quiz, redraw: redraw, html: html, btn: btn, field: field, read: read, ltr: ltr, go: go, show: show, table: table, ptable: ptable, page: page, csv: csv, save: save, base: base,
    load: load, store: store, miss: miss, MISS: MISS, mb: mb, inside: inside, group: group, when: when, bare: bare, facts: read0, values: values, sevName: sevName, say: say, shuffle: shuffle, tools: DEF };
})();
