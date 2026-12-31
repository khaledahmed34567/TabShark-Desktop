/* What the plan opens, for the desktop app.
   plan.js reads the plan and locks the toolbox; this file stands in front of the files and the buttons, with
   the same rules and the same words as the analyzer on the site (site-worker/public/app/gate.js):
   - Free opens one capture a day, counted by the server, and shows the file details only;
   - a paid plan opens the capture inside its size and daily limits, and each button opens on the plans it is
     sold with;
   - a plan that is not known opens nothing.
   The server is told how big a capture is and nothing else about it. A plan read in the last day keeps a paid
   account working without a connection: those captures are kept in a short list and counted later. */
(function () {
  'use strict';
  var P = window.TabSharkPlan, A = window.TabSharkAccount;
  if (!P || !A) return;
  var PEND = 'ts.app.pending';
  var T = {
    ar: {
      t: 'التحليل محتاج خطة',
      p: 'حسابك على الخطة المجانية. المجاني بيفتح التقاط واحد في اليوم بحجم 5 ميجا وبيوريك بيانات الملف بس: الاسم والحجم وعدد الحزم والمدة. الأدوات والتحليل محتاجين خطة.',
      cta: 'شوف الخطط', close: 'مش دلوقتي', note: 'ملفاتك تفضل على جهازك.',
      wait: 'لحظة...', open: 'بيانات الملف',
      name: 'الاسم', size: 'الحجم', packets: 'الحزم', dur: 'المدة', mb: 'ميجابايت', kb: 'كيلوبايت', sec: 'ثانية',
      used: 'استخدمت التقاط النهارده. المجاني بيفتح ملف واحد في اليوم، والعداد بيبدأ من جديد 12 بالليل بتوقيت UTC.',
      big: 'الملف أكبر من 5 ميجا، وده حد المجاني.',
      bad: 'الملف ده مش ملف التقاط نقدر نقراه (pcap أو pcapng). متحسبش عليك.',
      off: 'معرفناش نتأكد من خطتك دلوقتي، فالملف متفتحش. اتأكد من النت وجرّب تاني.', offT: 'جرّب تاني', retry: 'جرّب تاني',
      lim: 'وصلت لحد النهارده في خطتك. العداد بيبدأ من جديد 12 بالليل بتوقيت UTC.', limT: 'خلصت التقاطات النهارده',
      over: 'الملف أكبر من حد خطتك للملف الواحد:', overT: 'الملف كبير على خطتك'
    },
    en: {
      t: 'Analysis needs a plan',
      p: 'Your account is on Free. Free opens one capture a day, up to 5 MB, and shows the file details only: name, size, packet count and duration. The tools and the analysis need a plan.',
      cta: 'See the plans', close: 'Not now', note: 'Your files stay on your device.',
      wait: 'One moment...', open: 'File details',
      name: 'Name', size: 'Size', packets: 'Packets', dur: 'Duration', mb: 'MB', kb: 'KB', sec: 's',
      used: 'You have used today\'s capture. Free opens one file a day, and the count starts again at midnight UTC.',
      big: 'This file is over 5 MB, which is the limit on Free.',
      bad: 'This is not a capture file we can read (pcap or pcapng). It was not counted.',
      off: 'We could not check your plan just now, so the file was not opened. Check your connection and try again.', offT: 'Try again', retry: 'Try again',
      lim: 'You have reached today\'s limit on your plan. The count starts again at midnight UTC.', limT: 'Today\'s captures are used up',
      over: 'This file is over your plan\'s limit per file:', overT: 'The file is too big for your plan'
    }
  };

  var CSS = ''
    + '#ts-gate{position:fixed;inset:0;z-index:100000;display:none;align-items:center;justify-content:center;padding:20px;'
    + 'background:rgba(10,12,18,.55);backdrop-filter:blur(3px)}'
    + '#ts-gate.on{display:flex}'
    + '#ts-gate .g-card{position:relative;width:100%;max-width:430px;border-radius:18px;padding:26px 24px;'
    + 'background:var(--surface,#1f2027);color:var(--text,#f4f3f8);border:1px solid var(--border,#3a3b46);'
    + 'box-shadow:0 18px 50px rgba(0,0,0,.35);font-family:var(--ui,"RB","Segoe UI",system-ui,sans-serif);text-align:start}'
    + '#ts-gate h2{margin:0 0 10px;font-size:20px;line-height:1.4}'
    + '#ts-gate p{margin:0 0 18px;font-size:14.5px;line-height:1.7;opacity:.85}'
    + '#ts-gate .g-row{display:flex;gap:10px;flex-wrap:wrap}'
    + '#ts-gate button.g-btn{flex:1 1 auto;min-width:120px;text-align:center;text-decoration:none;'
    + 'padding:11px 16px;border-radius:999px;font-size:14.5px;border:1px solid var(--accent,#2f6bff);cursor:pointer;'
    + 'background:transparent;color:var(--accent,#2f6bff);font-family:inherit}'
    + '#ts-gate .g-msg{padding:10px 12px;border-radius:10px;border:1px solid var(--border,#3a3b46);opacity:1}'
    + '#ts-gate button.g-pri{background:var(--accent,#2f6bff);color:#fff}'
    + '#ts-gate dl{margin:0 0 18px;display:grid;grid-template-columns:auto 1fr;gap:8px 18px;font-size:14.5px}'
    + '#ts-gate dt{opacity:.65}#ts-gate dd{margin:0;overflow-wrap:anywhere;font-weight:600}'
    + '#ts-gate .g-note{margin:14px 0 0;font-size:12.5px;opacity:.6}'
    + '#ts-gate .g-x{position:absolute;inset-inline-end:10px;top:6px;background:none;border:0;color:inherit;font-size:22px;cursor:pointer;opacity:.6}';

  var box = null, back = null;

  function lang() { return /^ar/.test(document.documentElement.lang || '') ? 'ar' : 'en'; }
  function text() { return T[lang()]; }
  function safe(x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function uid() { try { var s = A.session(); return s && s.uid ? String(s.uid) : ''; } catch (e) { return ''; } }
  function today() { return Math.floor(Date.now() / 86400000); }

  /* The plan as this file needs it, or null when it is not known. */
  function known() {
    P.allows(); /* drops a plan that belongs to someone else or is over a day old */
    var s = P.state, c = s.caps || {};
    if (!uid() || !s.known) return null;
    return { id: s.plan, paid: s.entitled && c.captures_per_day > 0, perDay: c.captures_per_day || 0, mb: c.mb_per_capture || 0, until: s.paidUntil, renews: !!s.renews };
  }
  function late(p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(null); }, ms); })]); }
  /* reads the plan again when the last answer is over five minutes old; a slow network does not hold a paid one up */
  function settle(force) { return late(Promise.resolve(P.refresh(!!force)), force ? 12000 : 5000).then(known); }

  /* ---- today's count ---- */
  var day = { uid: '', day: 0, left: null };
  function left(o) {
    var n = day.uid === uid() && day.day === today() ? day.left : null, w = pending().length;
    return n === null ? (w ? Math.max(0, o.perDay - w) : null) : Math.max(0, n - w);
  }
  function pending() {
    try { var p = JSON.parse(localStorage.getItem(PEND) || 'null'); return p && p.uid === uid() && p.day === today() && Array.isArray(p.sizes) ? p.sizes : []; } catch (e) { return []; }
  }
  function hold(sizes) { try { if (sizes.length) localStorage.setItem(PEND, JSON.stringify({ uid: uid(), day: today(), sizes: sizes })); else localStorage.removeItem(PEND); } catch (e) { /* private mode */ } }
  function count(size) {
    var u = uid();
    return A.countCapture(size).then(function (j) {
      if (j && typeof j.left === 'number' && u === uid()) { day = { uid: u, day: today(), left: j.left }; setTimeout(panel, 0); }
      return j;
    }, function () { return null; });
  }
  /* what the site and this app have used today, so the start screen can say what is left */
  var askedFor = '';
  function today0() {
    var k = uid() + today(); if (!uid() || !A.appHome || askedFor === k) return;
    askedFor = k;
    A.appHome().then(function (h) { if (h && h.ok && h.captures && k === uid() + today() && !(day.uid === uid() && day.day === today())) window.TabSharkGate.saw(h.captures.left); else if (!h) askedFor = ''; }, function () { askedFor = ''; });
  }
  /* what was opened without a connection is counted when there is one, oldest first */
  var flushing = null;
  function flush() {
    if (flushing) return flushing;
    var l = pending(); if (!l.length) return Promise.resolve();
    return (flushing = count(l[0]).then(function (j) { flushing = null; if (!j) return; hold(pending().slice(1)); return flush(); }));
  }

  /* Packets and first/last time, read here in the page. Null when it is not a capture. */
  function facts(buf) {
    var v = new DataView(buf), n = 0, a = Infinity, b = 0, o, len;
    function seen(t) { if (t > 0) { if (t < a) a = t; if (t > b) b = t; } }
    if (buf.byteLength < 24) return null;
    var m = v.getUint32(0), le = m === 0xd4c3b2a1 || m === 0x4d3cb2a1;
    if (le || m === 0xa1b2c3d4 || m === 0xa1b23c4d) {
      var ns = m === 0x4d3cb2a1 || m === 0xa1b23c4d ? 1e9 : 1e6;
      for (o = 24; o + 16 <= buf.byteLength; o += 16 + len) {
        len = v.getUint32(o + 8, le);
        if (o + 16 + len > buf.byteLength) break;
        n++; seen(v.getUint32(o, le) + v.getUint32(o + 4, le) / ns);
      }
    } else if (m === 0x0a0d0d0a) {
      var L = true, unit = [];
      for (o = 0; o + 12 <= buf.byteLength; o += len) {
        var type = v.getUint32(o, L);
        if (v.getUint32(o) === 0x0a0d0d0a) { L = v.getUint32(o + 8) === 0x4d3c2b1a; unit = []; type = 0; }
        len = v.getUint32(o + 4, L);
        if (len < 12 || len % 4 || o + len > buf.byteLength) break;
        if (type === 1) {
          var u = 1e-6, q = o + 16;
          while (q + 4 <= o + len - 4) {
            var c = v.getUint16(q, L), l = v.getUint16(q + 2, L);
            if (!c) break;
            if (c === 9 && l) { var x = v.getUint8(q + 4); u = x & 128 ? Math.pow(2, -(x & 127)) : Math.pow(10, -x); }
            q += 4 + l + (4 - l % 4) % 4;
          }
          unit.push(u);
        } else if (type === 6 && len >= 32) {
          n++; seen((v.getUint32(o + 12, L) * 4294967296 + v.getUint32(o + 16, L)) * (unit[v.getUint32(o + 8, L)] || 1e-6));
        } else if (type === 3 || type === 2) n++;
      }
    } else return null;
    return { packets: n, seconds: b > a ? b - a : 0 };
  }

  /* ---- the cards ---- */
  function build() {
    if (box) return box;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    box = document.createElement('div'); box.id = 'ts-gate';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    document.body.appendChild(box);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-need],[data-close]');
      if (e.target === box || (b && b.hasAttribute('data-close'))) return hide();
      if (b) { hide(); site(b.getAttribute('data-need')); }
    });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return hide(); }
      if (e.key !== 'Tab') return;
      var f = box.querySelectorAll('button:not([disabled])'), n = f.length, i = [].indexOf.call(f, document.activeElement);
      if (n && (e.shiftKey ? i <= 0 : i === n - 1)) { e.preventDefault(); f[e.shiftKey ? n - 1 : 0].focus(); }
    });
    return box;
  }
  function hide() { if (!box || !box.classList.contains('on')) return; box.classList.remove('on'); if (back && back.isConnected && back.focus) back.focus(); back = null; }
  function site(need) { P.openUrl('https://tabshark.cv/pricing?need=' + encodeURIComponent(sold(need)) + '&from=app'); }

  /* One card for every plan answer. `body` is markup; `first` is the button that comes before the plans one. */
  function card(title, body, first, need) {
    var t = text(), el = build();
    if (!el.classList.contains('on')) back = document.activeElement;
    el.setAttribute('aria-label', title);
    el.innerHTML = '<div class="g-card" role="document">'
      + '<button class="g-x" type="button" data-close="1" aria-label="' + (lang() === 'ar' ? 'إغلاق' : 'Close') + '">&times;</button>'
      + '<h2>' + title + '</h2>' + body + '<div class="g-row">' + (first || '')
      + '<button class="g-btn' + (first ? '' : ' g-pri') + '" type="button" data-need="' + sold(need) + '">' + t.cta + '</button>'
      + '<button class="g-btn" type="button" data-close="1">' + t.close + '</button></div>'
      + '<p class="g-note">' + t.note + '</p></div>';
    el.classList.add('on');
    el.querySelector('.g-row .g-btn').focus();
    return el;
  }
  function msg(m) { return m ? '<p class="g-msg" role="alert">' + m + '</p>' : ''; }
  function showUpgrade(m) { var t = text(); card(t.t, msg(m) + '<p>' + t.p + '</p>'); }
  function unsure(again) {
    var t = text(), el = card(t.offT, '<p>' + t.off + '</p>', '<button class="g-btn g-pri" type="button" data-again="1">' + t.retry + '</button>');
    el.querySelector('[data-again]').addEventListener('click', function () { this.disabled = true; this.textContent = t.wait; settle(true).then(function (o) { if (o) { hide(); again(); } else unsure(again); }); });
  }

  /* Free: the file's four facts, and nothing of it reaches the analyzer. */
  function freeFile(name, size, buf, o, again) {
    var t = text(), k = null;
    if (size > (o.mb || 5) * 1048576) return card(t.t, msg(t.big) + '<p>' + t.p + '</p>');
    if (left(o) === 0) return showUpgrade(t.used);
    try { k = facts(buf); } catch (e) { k = null; }
    if (!k) return card(t.t, msg(t.bad) + '<p>' + t.p + '</p>');
    return count(size).then(function (j) {
      if (j && j.error === 'daily_limit') { day = { uid: uid(), day: today(), left: 0 }; return showUpgrade(t.used); }
      if (!j || !j.ok) return unsure(again);
      card(t.open, '<dl><dt>' + t.name + '</dt><dd dir="auto">' + safe(name) + '</dd>'
        + '<dt>' + t.size + '</dt><dd><bdi dir="ltr">' + (size < 104858 ? (size / 1024).toFixed(1) : (size / 1048576).toFixed(2)) + '</bdi> ' + (size < 104858 ? t.kb : t.mb) + '</dd>'
        + '<dt>' + t.packets + '</dt><dd><bdi dir="ltr">' + k.packets.toLocaleString('en-US') + '</bdi></dd>'
        + '<dt>' + t.dur + '</dt><dd><bdi dir="ltr">' + k.seconds.toFixed(3) + '</bdi> ' + t.sec + '</dd></dl><p>' + t.p + '</p>');
    });
  }

  /* Every way a capture gets in comes through here. `w`: { file } or { name, size, buf } for a capture,
     { sample } for the bundled example (never counted, not on Free), { again } for one that was already
     counted. Resolves to what `then` returned, or undefined when the capture was not opened. */
  async function admit(then, w) {
    var o = known(), again = function () { return admit(then, w); };
    if (!o || Date.now() - P.state.at > 300000 || P.state.source !== 'api') o = await settle();
    if (!o) { unsure(again); return undefined; }
    var t = text();
    if (w.sample || w.again) { if (o.paid) return then(); showUpgrade(); return undefined; }
    var size = w.file ? w.file.size : w.size, name = w.file ? w.file.name : w.name;
    if (!o.paid) { await freeFile(name, size, size > (o.mb || 5) * 1048576 ? null : w.file ? await w.file.arrayBuffer() : w.buf, o, again); return undefined; }
    if (!size) return then(); /* an empty file: the reader says what is wrong with it */
    if (o.mb && size > o.mb * 1048576) { card(t.overT, '<p>' + t.over + ' <bdi dir="ltr">' + o.mb + ' MB</bdi></p>', '', o.id === 'basic' ? 'pro' : ''); return undefined; }
    if (left(o) === 0) { await flush(); if (left(o) === 0) { card(t.limT, '<p>' + t.lim + '</p>', '', o.id === 'basic' ? 'pro' : ''); return undefined; } }
    var j = await late(count(size), 6000);
    if (j && j.error === 'daily_limit') { day = { uid: uid(), day: today(), left: 0 }; card(t.limT, '<p>' + t.lim + '</p>', '', o.id === 'basic' ? 'pro' : ''); return undefined; }
    if (j && j.error === 'too_large') { P.refresh(true); card(t.overT, '<p>' + t.over + ' <bdi dir="ltr">' + ((j.limit || {}).mb_per_capture || o.mb) + ' MB</bdi></p>'); return undefined; }
    if (j && j.ok) flush(); else hold(pending().concat(size));
    return then();
  }

  /* ---- the plan panel and the locks: the same list as the site's analyzer ---- */
  var PLAN_LIST = [
    ['summary', 'Capture summary', 'خلاصة الالتقاط', 'app2'], ['longest', 'Longest conversations', 'أطول الاتصالات', 'app2'],
    ['tcphealth', 'TCP connection health', 'صحة اتصالات TCP', 'app2'], ['udp', 'UDP flows', 'تدفقات UDP', 'app2'],
    ['throughput', 'Throughput', 'معدل النقل', 'app2'], ['jitter', 'Jitter', 'التذبذب', 'app2'],
    ['tcpoptions', 'TCP options', 'خيارات TCP', 'app2'], ['addrrange', 'Address range', 'نطاق العناوين', 'app2'],
    ['servers', 'Servers and services', 'الخوادم والخدمات', 'app2'], ['balance', 'Upload and download balance', 'توازن الرفع والتنزيل', 'app2'],
    ['community', 'Community', 'المجتمع', 'app2'], ['sharing', 'File sharing', 'مشاركة الملفات', 'app2'],
    ['threats', 'Threat detection (run all checks)', 'كشف التهديدات (شغّل كل الفحوص)', 'app4'], ['dns', 'DNS analysis', 'تحليل DNS', 'app4'],
    ['tls', 'TLS analysis', 'تحليل TLS', 'app4'], ['stealth', 'Stealth scan flags', 'أعلام فحص التخفي', 'app4'],
    ['tcpseq', 'TCP sequence problems', 'مشاكل تسلسل TCP', 'app4'], ['security', 'Security report', 'تقرير الأمان', 'app4'], ['pdf', 'PDF export', 'تصدير PDF', 'app4'],
    ['toolbox', 'Toolbox', 'صندوق الأدوات', 'app2'],
    ['filters', 'Saved filters', 'الفلاتر المحفوظة', 'basic'],
    ['timefmt', 'Time format', 'شكل الوقت', 'basic'],
    ['goto', 'Go to packet', 'اذهب إلى حزمة', 'basic'],
    ['mark', 'Mark a packet', 'علّم حزمة', 'basic'],
    ['nextmark', 'Next mark', 'العلامة التالية', 'basic'],
    ['stats', 'Statistics', 'إحصائيات', 'pro'],
    ['follow', 'Follow stream', 'تتبع الجلسة', 'pro'],
    ['csv', 'CSV export', 'تصدير CSV', 'pro'],
    ['pcap', 'Save as pcap', 'حفظ كملف pcap', 'pro'],
    ['problems', 'Problems list', 'قائمة المشاكل', 'pro'],
    ['insights', 'Insights', 'تحليلات', 'pro']
  ];
  var PLAN_NAME = { free: ['Free', 'المجاني'], app2: ['App Starter', 'أب ستارتر'], app4: ['App Pro', 'أب برو'], teacher: ['Teacher', 'باقة المعلم'], basic: ['Plus', 'بلس'], pro: ['Pro', 'برو'], company5: ['Company 5', 'شركة 5'], company10: ['Company 10', 'شركة 10'], company25: ['Company 25', 'شركة 25'], student5: ['Student pass', 'باقة الطلاب'], student15: ['Student pass', 'باقة الطلاب'] };
  /* App Starter and App Pro are not sold any more: what they opened is sold from Plus. */
  function sold(min) { return min === 'app2' || min === 'app4' ? 'basic' : min || 'basic'; }
  /* the analyzer's own buttons, and the tool in the list each one belongs to */
  var LOCKS = [['[data-tool="scan"]', 'threats'], ['#btn-findings', 'threats'], ['[data-tool="dnsnames"]', 'dns'], ['[data-tool="sni"]', 'tls'], ['[data-tool="flagseen"]', 'stealth'], ['[data-tool="retrans"]', 'tcpseq'], ['[data-tool="zerowin"]', 'tcpseq'], ['#btn-secreport', 'security'], ['#btn-report', 'pdf'], ['#xb-pdf', 'pdf'],
    ['#xb-community', 'community'], ['#xb-toolbox', 'toolbox'], ['#xb-science', 'toolbox'], ['#xb-filters', 'filters'], ['#xb-time', 'timefmt'], ['#xb-goto', 'goto'], ['#xb-mark', 'mark'], ['#xb-nextmark', 'nextmark'], ['#xb-stats', 'stats'], ['#xb-follow', 'follow'], ['[data-tool="streamplus"]', 'follow'],
    ['#xb-csv', 'csv'], ['#xb-pcap', 'pcap'], ['[data-tool="saveview"]', 'pcap'], ['#xb-prob', 'problems'], ['#xb-insights', 'insights']];
  var LOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>', TICK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var lockCss = null;

  function row(id) { for (var i = 0; i < PLAN_LIST.length; i++) if (PLAN_LIST[i][0] === id) return PLAN_LIST[i]; }
  function dayOf(x) { var d = new Date(x); return isNaN(d) ? '' : d.toLocaleDateString(lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }

  function panel() {
    var el = document.getElementById('ts-planbox'), a = lang() === 'ar' ? 1 : 0, L = function (en, ar) { return a ? ar : en; }, o = known(), has = !!uid();
    if (!lockCss) { lockCss = document.createElement('style'); document.head.appendChild(lockCss); }
    var shut = LOCKS.filter(function (k) { return !P.opens(k[1]); }).map(function (k) { return k[0]; });
    lockCss.textContent = shut.length ? shut.join(',') + '{opacity:.62}' + shut.map(function (x) { return x + '::after'; }).join(',') + "{content:'';display:inline-block;width:13px;height:13px;margin-inline-start:7px;vertical-align:-2px;background:currentColor;-webkit-mask:var(--ts-lock) center/contain no-repeat;mask:var(--ts-lock) center/contain no-repeat}:root{--ts-lock:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z'/%3E%3C/svg%3E\")}" : '';
    if (!el) return;
    var free = !o || !o.paid, name = o ? (PLAN_NAME[o.id] ? PLAN_NAME[o.id][a] : safe(P.display() || o.id)) : '';
    var head = !has ? [L('Not signed in', 'مش داخل بحساب'), L('A free account opens one capture a day.', 'الحساب المجاني بيفتح التقاط واحد في اليوم.')]
      : !o ? [L('Plan not known yet', 'الباقة لسه مش معروفة'), L('Until it is known, nothing opens.', 'لحد ما نعرفها، مفيش حاجة بتتفتح.')]
      : [name, o.id === 'free' ? L('No renewal: Free has no end date.', 'مفيش تجديد: المجاني ملوش تاريخ انتهاء.') : o.until && dayOf(o.until) ? (o.renews ? L('Renews on ', 'بتتجدد يوم ') : L('Ends on ', 'بتنتهي يوم ')) + dayOf(o.until) : L('No end date on this plan.', 'الباقة دي من غير تاريخ انتهاء.')];
    var perDay = free ? 1 : o.perDay, mb = free ? 5 : o.mb, rest = o ? left(o) : null;
    var item = function (x) {
      var on = P.opens(x[0]);
      return on ? '<li class="on">' + TICK_SVG + '<span>' + x[a + 1] + '</span></li>'
        : '<li><a href="https://tabshark.cv/pricing" data-need="' + sold(x[3]) + '">' + LOCK_SVG + '<span>' + x[a + 1] + '</span></a></li>';
    };
    var part = function (min) {
      var l = PLAN_LIST.filter(function (x) { return sold(x[3]) === min; }), on = l.every(function (x) { return P.opens(x[0]); });
      return '<div class="tp-col"><h3>' + (on ? L('Open on your plan', 'مفتوحة في باقتك') : L('From ', 'من باقة ') + PLAN_NAME[min][a]) + '</h3><ul>' + l.map(item).join('') + '</ul>'
        + (on ? '' : '<a class="tp-go" href="https://tabshark.cv/pricing" data-need="' + min + '">' + L('Open with ', 'افتحها مع ') + PLAN_NAME[min][a] + '</a>') + '</div>';
    };
    var h = '<div class="tp-head"><div><small>' + L('Your plan', 'باقتك') + '</small><h2>' + head[0] + '</h2><p>' + head[1] + '</p></div>'
      + '<dl><div><dt>' + L('Captures a day', 'التقاط في اليوم') + '</dt><dd>' + perDay + '</dd></div>'
      + (rest === null ? '' : '<div><dt>' + L('Left today', 'باقي النهارده') + '</dt><dd>' + rest + '</dd></div>')
      + '<div><dt>' + L('Largest file', 'أكبر ملف') + '</dt><dd dir="ltr">' + mb + ' MB</dd></div></dl></div>'
      + '<div class="tp-grid"><div class="tp-col free"><h3>' + L('Free', 'المجاني') + '</h3><ul>'
      + [L('One capture a day, up to 5 MB', 'التقاط واحد في اليوم، لحد 5 ميجا'), L('File name', 'اسم الملف'), L('File size', 'حجم الملف'), L('Packet count', 'عدد الحزم'), L('Duration', 'المدة')].map(function (x) { return '<li class="on">' + TICK_SVG + '<span>' + x + '</span></li>'; }).join('')
      + [['linkcheck', L('Check a link', 'فحص لينك')], ['netexplain', L('Explain my network', 'شرح شبكتي')]].map(function (x) { return '<li class="on">' + TICK_SVG + '<button type="button" class="tp-free" data-free-tool="' + x[0] + '">' + x[1] + '</button></li>'; }).join('')
      + '</ul></div>' + part('basic') + part('pro') + '</div>';
    if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
  }

  function stop(e) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
  /* A button whose tool is not in the plan opens the plan card instead. Unknown is locked too. */
  document.addEventListener('click', function (e) {
    var hit = null, tool = '';
    if (!e.target.closest) return;
    LOCKS.some(function (k) { hit = e.target.closest(k[0]); tool = k[1]; return hit; });
    if (hit) guard(e, tool, function () { hit.click(); });
  }, true);
  /* The same tools by keyboard: Ctrl+G goes to a packet, M marks one, Shift+M finds the next mark. */
  document.addEventListener('keydown', function (e) {
    var k = String(e.key).toLowerCase(), mod = e.ctrlKey || e.metaKey, t = e.target;
    if (mod && k === 'g') guard(e, 'goto');
    else if (k === 'm' && !mod && !e.altKey && t && t.closest && t.closest('#plist')) guard(e, e.shiftKey ? 'nextmark' : 'mark');
  }, true);
  function guard(e, tool, again) {
    if (P.opens(tool)) return;
    stop(e);
    var say = function () {
      var x = row(tool), a = lang() === 'ar' ? 1 : 0;
      card(x[a + 1], '<p>' + (a ? 'الأداة دي بتتفتح مع باقة ' + PLAN_NAME[sold(x[3])][1] + ' أو أعلى.' : 'This opens with ' + PLAN_NAME[sold(x[3])][0] + ' or any plan above it.') + '</p>', '', x[3]);
    };
    if (!uid()) return;
    if (known() && P.state.open && Date.now() - P.state.at < 300000) return say();
    (function ask() { settle(true).then(function (o) { if (P.opens(tool)) { if (again) again(); } else if (o && P.state.open) say(); else unsure(ask); }); })();
  }
  /* The files the compare tool reads count like any other capture. */
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || t.type !== 'file' || t.id === 'file' || !t.files || !t.files[0] || t.__ok) return;
    if (!t.matches('[data-xcmp-a],[data-xcmp-b]')) return;
    stop(e);
    admit(function () { t.__ok = true; t.dispatchEvent(new Event('change', { bubbles: true })); t.__ok = false; return true; }, { file: t.files[0] }).then(function (ok) { if (!ok) t.value = ''; });
  }, true);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#ts-planbox [data-need]'); if (b) { e.preventDefault(); site(b.getAttribute('data-need')); }
  });

  new MutationObserver(panel).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  document.addEventListener('tabshark:plan', function () { panel(); flush().then(today0); });
  document.addEventListener('tabshark:unlocked', panel);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', panel); else panel();
  window.TabSharkGate = { admit: admit, left: function () { var o = known(); return o ? left(o) : null; }, saw: function (n) { day = { uid: uid(), day: today(), left: n }; panel(); }, facts: facts, list: PLAN_LIST, locks: LOCKS };
})();
