/* TabShark pack 57 (web + desktop): read a capture step by step.
   A capture answers a question, but the reader has to know which question to ask and in what
   order. This walks four steps over the capture that is open - what it is, who is talking, what
   failed, where to look first - and ends with one filter to start from. Every number comes from
   the open capture; nothing is sent anywhere and no file is written.

   Arabic note: a sentence with a number inside it is translated as a template with {tokens}, and
   the numbers are filled in afterwards inside isolate marks. Concatenating a number onto an Arabic
   sentence never matches the translation table, and it drags the words when it renders. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var STEP = 0;
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var PORTS = (window.TabSharkToolbox && window.TabSharkToolbox.PORTS) || {};
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fill(tpl, vals) {
    var s = tr(tpl);
    Object.keys(vals || {}).forEach(function (k) { s = s.split('{' + k + '}').join(FSI + vals[k] + PDI); });
    return s;
  }
  function pct(n, d) { return d ? Math.round(n / d * 100) + '%' : '0%'; }
  function arUnit(n, one, two, few, many) { return n === 1 ? one : (n === 2 ? two : (n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + many)); }
  function dur(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    if (document.documentElement.lang && String(document.documentElement.lang).slice(0, 2) === 'ar') {
      var as = arUnit(s, '\u062b\u0627\u0646\u064a\u0629 \u0648\u0627\u062d\u062f\u0629', '\u062b\u0627\u0646\u064a\u062a\u0627\u0646', '\u062b\u0648\u0627\u0646\u064d', '\u062b\u0627\u0646\u064a\u0629');
      if (sec < 60) return as;
      var am = arUnit(m, '\u062f\u0642\u064a\u0642\u0629 \u0648\u0627\u062d\u062f\u0629', '\u062f\u0642\u064a\u0642\u062a\u0627\u0646', '\u062f\u0642\u0627\u0626\u0642', '\u062f\u0642\u064a\u0642\u0629');
      return s === 0 ? am : am + ' \u0648' + as;
    }
    if (sec < 60) return sec + ' s';
    return m + ' min ' + s + ' s';
  }
  function isAR() { return String(document.documentElement.lang || '').slice(0, 2) === 'ar'; }
  /* the form of a counted noun comes from the number and the language, not from one template:
     English has one and many, Arabic has one, two, a few (3-10) and many (11 and up). */
  function cnt(n, en1, enN, ar1, ar2, arFew, arMany, vals) {
    var t = isAR() ? (n === 1 ? ar1 : (n === 2 ? ar2 : (n <= 10 ? arFew : arMany))) : (n === 1 ? en1 : enN);
    var v = {}; Object.keys(vals || {}).forEach(function (k) { v[k] = vals[k]; }); if (!('n' in v)) v.n = n;
    return fill(t, v);
  }
  function addrLine(f) {
    var h = f.hostCount, s = f.serviceCount;
    if (isAR()) {
      var hp = h === 1 ? 'عنوان واحد يشارك' : (h === 2 ? 'عنوانان يشاركان' : (h <= 10 ? '{h} عناوين تشارك' : '{h} عنوانًا يشارك'));
      var sp = s === 1 ? 'منفذ خدمة واحد' : (s === 2 ? 'منفذي خدمة' : (s <= 10 ? '{s} منافذ خدمة' : '{s} منفذ خدمة'));
      return fill(hp, { h: h }) + '، ويصل إلى ' + fill(sp, { s: s }) + '.';
    }
    var he = h === 1 ? '{h} address takes part' : '{h} addresses take part';
    var se = s === 1 ? '{s} service port' : '{s} service ports';
    return fill(he, { h: h }) + ', reaching ' + fill(se, { s: s }) + '.';
  }

  /* every fact the walkthrough needs, read once from the open packet list */
  T.build = function (packets, dissect, name) {
    var f = { name: name || '', packets: 0, bytes: 0, dur: 0, hosts: {}, pairs: {}, services: {},
      dnsFail: 0, resets: 0, retrans: 0, httpErr: 0, warns: 0 };
    for (var i = 0; i < packets.length; i++) {
      var p = packets[i], m = dissect(p, false).m;
      f.packets++;
      f.bytes += p.origLen || p.len || 0;
      if (m.ipSrc) f.hosts[m.ipSrc] = (f.hosts[m.ipSrc] || 0) + 1;
      if (m.ipDst) f.hosts[m.ipDst] = (f.hosts[m.ipDst] || 0) + 1;
      if (m.ipSrc && m.ipDst) {
        var a = m.ipSrc < m.ipDst ? m.ipSrc : m.ipDst, b = m.ipSrc < m.ipDst ? m.ipDst : m.ipSrc;
        f.pairs[a + ' <-> ' + b] = (f.pairs[a + ' <-> ' + b] || 0) + 1;
      }
      /* a service is a port that was contacted, so a client's ephemeral source port is not one */
      if (m.ipDst && m.dp && (m.dp < 1024 || PORTS[m.dp])) f.services[m.ipDst + ':' + m.dp] = (f.services[m.ipDst + ':' + m.dp] || 0) + 1;
      if (m.dns && m.dns.qr && m.dns.rc) f.dnsFail++;
      if (m.tcp && (m.tcp.flags & 4)) f.resets++;
      /* retransmission is judged by the flow tracker across the whole capture, so it lives on the stored packet, not on a fresh single-packet dissect */
      if (m.retrans || (p.m && p.m.retrans)) f.retrans++;
      if (m.status >= 400) f.httpErr++;
      if (m.warn) f.warns++;
    }
    if (packets.length) f.dur = (packets[packets.length - 1].rel_t || 0) - (packets[0].rel_t || 0);
    f.hostCount = Object.keys(f.hosts).length;
    f.serviceCount = Object.keys(f.services).length;
    f.topHosts = rank(f.hosts, 3);
    f.topPairs = rank(f.pairs, 3);
    f.topServices = rank(f.services, 3);
    f.failures = f.dnsFail + f.resets + f.retrans + f.httpErr;
    return f;
  };
  function rank(obj, n) {
    return Object.keys(obj).map(function (k) { return { k: k, n: obj[k] }; })
      .sort(function (a, b) { return b.n - a.n || (a.k < b.k ? -1 : 1); }).slice(0, n);
  }

  /* the one filter to start from, and why: the first thing that is actually broken wins */
  T.recommend = function (f) {
    if (f.resets) return { filter: 'tcp.flags.rst', why: function () { return cnt(f.resets, 'Connections are being reset once. Start with the resets: they show where a session was cut off.', 'Connections are being reset {n} times. Start with the resets: they show where a session was cut off.', 'الاتصالات تُعاد تعيينها مرة واحدة. ابدأ بإعادة التعيين: تُظهر أين انقطعت الجلسة.', 'الاتصالات تُعاد تعيينها مرتين. ابدأ بإعادة التعيين: تُظهر أين انقطعت الجلسة.', 'الاتصالات تُعاد تعيينها {n} مرات. ابدأ بإعادة التعيين: تُظهر أين انقطعت الجلسة.', 'الاتصالات تُعاد تعيينها {n} مرة. ابدأ بإعادة التعيين: تُظهر أين انقطعت الجلسة.'); } };
    if (f.dnsFail) return { filter: 'dns', why: function () { return cnt(f.dnsFail, 'A DNS lookup failed. Start with DNS: a name that does not resolve explains the failures after it.', 'DNS lookups failed {n} times. Start with DNS: a name that does not resolve explains the failures after it.', 'فشلت عملية DNS واحدة. ابدأ بـ DNS: اسم لا يُترجَم يفسّر ما بعده من فشل.', 'فشلت عمليتا DNS. ابدأ بـ DNS: اسم لا يُترجَم يفسّر ما بعده من فشل.', 'فشلت {n} عمليات DNS. ابدأ بـ DNS: اسم لا يُترجَم يفسّر ما بعده من فشل.', 'فشلت {n} عملية DNS. ابدأ بـ DNS: اسم لا يُترجَم يفسّر ما بعده من فشل.'); } };
    if (f.retrans) return { filter: 'tcp.analysis.retransmission', why: function () { return cnt(f.retrans, 'TCP retransmitted {n} packet. Start there: it is either loss or a slow link.', 'TCP retransmitted {n} packets. Start there: it is either loss or a slow link.', 'أعاد TCP إرسال حزمة واحدة. ابدأ من هناك: إما فقدان حزم أو وصلة بطيئة.', 'أعاد TCP إرسال حزمتين. ابدأ من هناك: إما فقدان حزم أو وصلة بطيئة.', 'أعاد TCP إرسال {n} حزم. ابدأ من هناك: إما فقدان حزم أو وصلة بطيئة.', 'أعاد TCP إرسال {n} حزمة. ابدأ من هناك: إما فقدان حزم أو وصلة بطيئة.'); } };
    if (f.httpErr) return { filter: 'http', why: function () { return cnt(f.httpErr, 'The server answered with an error once. Start with HTTP to see which request was refused.', 'The server answered with an error {n} times. Start with HTTP to see which request was refused.', 'الخادم رد بخطأ مرة واحدة. ابدأ بـ HTTP لترى أي طلب رُفض.', 'الخادم رد بخطأ مرتين. ابدأ بـ HTTP لترى أي طلب رُفض.', 'الخادم رد بخطأ {n} مرات. ابدأ بـ HTTP لترى أي طلب رُفض.', 'الخادم رد بخطأ {n} مرة. ابدأ بـ HTTP لترى أي طلب رُفض.'); } };
    if (f.topHosts.length) return { filter: 'ip.addr == ' + f.topHosts[0].k, why: ['Nothing failed, so start with the busiest host and read outward from it.', {}] };
    return { filter: '', why: ['This capture has no addresses to filter on.', {}] };
  };

  T.steps = function (f) {
    var out = [];
    out.push({ key: 'what', title: 'What this capture is', lines: [
      function () { return cnt(f.packets, 'File: {f}. {p} packet, {b} bytes, {d} long.', 'File: {f}. {p} packets, {b} bytes, {d} long.', 'الملف: {f}. حزمة واحدة، {b} بايت، والمدة {d}.', 'الملف: {f}. حزمتان، {b} بايت، والمدة {d}.', 'الملف: {f}. {p} حزم، {b} بايت، والمدة {d}.', 'الملف: {f}. {p} حزمة، {b} بايت، والمدة {d}.', { f: f.name || tr('(no file name)'), p: f.packets, b: f.bytes, d: dur(f.dur) }); },
      function () { return addrLine(f); },
      f.warns
        ? function () { return cnt(f.warns, '{w} packet carries a warning flag - the tool that raised it says what it saw.', '{w} packets carry a warning flag - the tool that raised them says what it saw.', 'حزمة واحدة تحمل علامة تحذير، والأداة التي رفعتها تشرح ما رأته.', 'حزمتان تحملان علامة تحذير، والأداة التي رفعتها تشرح ما رأته.', '{w} حزم تحمل علامة تحذير، والأداة التي رفعتها تشرح ما رأته.', '{w} حزمة تحمل علامة تحذير، والأداة التي رفعتها تشرح ما رأته.', { w: f.warns }); }
        : ['No packet raised a warning flag, so nothing here looks wrong on the surface.', {}]
    ] });
    out.push({ key: 'who', title: 'Who is talking', lines: f.topPairs.length ? [
      ['The busiest conversations are listed below with their packet counts.', {}],
      ['A pair with many packets and few bytes is usually control traffic; a pair with many bytes is usually a transfer.', {}],
      function () { return cnt(f.topHosts[0].n, 'The single busiest address is {h} with {n} packet ({p} of all address mentions).', 'The single busiest address is {h} with {n} packets ({p} of all address mentions).', 'أكثر عنوان حركةً هو {h} بحزمة واحدة ({p} من كل ذكر للعناوين).', 'أكثر عنوان حركةً هو {h} بحزمتين ({p} من كل ذكر للعناوين).', 'أكثر عنوان حركةً هو {h} بـ {n} حزم ({p} من كل ذكر للعناوين).', 'أكثر عنوان حركةً هو {h} بـ {n} حزمة ({p} من كل ذكر للعناوين).', { h: f.topHosts[0].k, p: pct(f.topHosts[0].n, f.packets * 2) }); }
    ] : [['This capture has no IP conversations in it.', {}]], pairs: f.topPairs, services: f.topServices });
    out.push({ key: 'broke', title: 'What went wrong', lines: f.failures ? [
      ['Four kinds of trouble are counted here: failed DNS lookups, TCP resets, retransmissions and HTTP error responses.', {}],
      f.dnsFail ? function () { return cnt(f.dnsFail, '{n} DNS lookup came back with an error code.', '{n} DNS lookups came back with an error code.', 'عملية DNS واحدة رجعت برمز خطأ.', 'عمليتا DNS رجعتا برمز خطأ.', '{n} عمليات DNS رجعت برمز خطأ.', '{n} عملية DNS رجعت برمز خطأ.'); } : ['Every DNS lookup that was answered came back clean.', {}],
      f.resets ? function () { return cnt(f.resets, '{n} packet reset a connection.', '{n} packets reset a connection.', 'حزمة واحدة أعادت تعيين اتصال.', 'حزمتان أعادتا تعيين اتصال.', '{n} حزم أعادت تعيين اتصال.', '{n} حزمة أعادت تعيين اتصال.'); } : ['No connection was reset.', {}],
      f.retrans ? function () { return cnt(f.retrans, '{n} packet was retransmitted.', '{n} packets were retransmitted.', 'أُعيد إرسال حزمة واحدة.', 'أُعيد إرسال حزمتين.', 'أُعيد إرسال {n} حزم.', 'أُعيد إرسال {n} حزمة.'); } : ['Nothing was retransmitted.', {}],
      f.httpErr ? function () { return cnt(f.httpErr, '{n} HTTP response carried an error status.', '{n} HTTP responses carried an error status.', 'رد HTTP واحد حمل حالة خطأ.', 'ردّا HTTP حملا حالة خطأ.', '{n} ردود HTTP حملت حالة خطأ.', '{n} رد HTTP حمل حالة خطأ.'); } : ['No HTTP response carried an error status.', {}]
    ] : [
      ['Nothing in this capture failed: no DNS error, no reset, no retransmission, no HTTP error.', {}],
      ['That is a real result. If something felt slow, the next step is the timing tools rather than the error ones.', {}]
    ], broke: true });
    var r = T.recommend(f);
    out.push({ key: 'next', title: 'Where to look first', lines: [r.why,
      ['Applying the filter closes this panel and narrows the packet list; clearing the filter brings everything back.', {}]
    ], rec: r });
    return out;
  };

  function line(l) { return '<p>' + esc(typeof l === 'function' ? l() : fill(l[0], l[1])) + '</p>'; }
  function pairTable(rows) {
    if (!rows.length) return '';
    return '<table class="xtable"><thead><tr><th>' + esc(tr('Conversation')) + '</th><th>' + esc(tr('Packets')) + '</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td dir="ltr">' + esc(r.k) + '</td><td class="num">' + r.n + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function svcTable(rows) {
    if (!rows.length) return '';
    return '<table class="xtable"><thead><tr><th>' + esc(tr('Service')) + '</th><th>' + esc(tr('Packets')) + '</th></tr></thead><tbody>' +
      rows.map(function (r) { var p = r.k.split(':'), nm = PORTS[p[1]]; return '<tr><td dir="ltr">' + esc(r.k) + (nm ? ' <span class="note">' + esc(nm) + '</span>' : '') + '</td><td class="num">' + r.n + '</td></tr>'; }).join('') + '</tbody></table>';
  }

  T.render = function (f, step) {
    var steps = T.steps(f), s = steps[Math.max(0, Math.min(step, steps.length - 1))];
    var h = '<p class="note">' + esc(tr('Step')) + ' ' + FSI + (steps.indexOf(s) + 1) + ' / ' + steps.length + PDI + ' &middot; ' + esc(tr(s.title)) + '</p>';
    h += '<h4>' + esc(tr(s.title)) + '</h4>';
    h += s.lines.filter(Boolean).map(line).join('');
    if (s.pairs) h += pairTable(s.pairs) + (s.services && s.services.length ? '<p class="note">' + esc(tr('Services contacted')) + '</p>' : '') + svcTable(s.services || []);
    if (s.broke) {
      h += '<table class="xtable"><thead><tr><th>' + esc(tr('Kind')) + '</th><th>' + esc(tr('Count')) + '</th></tr></thead><tbody>' +
        [['Failed DNS lookups', f.dnsFail], ['TCP resets', f.resets], ['Retransmissions', f.retrans], ['HTTP error responses', f.httpErr]]
          .map(function (r) { return '<tr><td>' + esc(tr(r[0])) + '</td><td class="num">' + r[1] + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    if (s.rec && s.rec.filter) {
      h += '<p><b>' + esc(tr('Suggested filter')) + ':</b> <code dir="ltr">' + esc(s.rec.filter) + '</code></p>';
    }
    h += '<p class="note">' + esc(tr('Everything on this page is read from the capture on this device.')) + '</p>';
    h += '<p><button class="btn ghost sm" type="button" data-gx-prev' + (step <= 0 ? ' disabled' : '') + '>' + esc(tr('Back')) + '</button> ' +
      (step < steps.length - 1
        ? '<button class="btn" type="button" data-gx-next>' + esc(tr('Next')) + '</button>'
        : (s.rec && s.rec.filter ? '<button class="btn" type="button" data-gx-apply="' + esc(s.rec.filter) + '">' + esc(tr('Apply filter')) + '</button>' : '')) + '</p>';
    return h;
  };

  T.panel = function () {
    var P = App && App.state && App.state.packets;
    if (!P || !P.length) return '<p class="note">' + esc(tr('Open a capture first: this walks through the capture you have open.')) + '</p>';
    return T.render(T.build(P, App.dissect, App.state.name), STEP);
  };

  window.TabSharkPack57 = T;
  var TB = window.TabSharkToolbox; if (!TB || !App) return;
  TB.addAR({
    'Read a capture step by step': 'اقرأ الالتقاط خطوة بخطوة',
    'Open a capture first: this walks through the capture you have open.': 'افتح التقاطًا أولًا: هذه الأداة تمشي في الالتقاط المفتوح.',
    'What this capture is': 'ما هذا الالتقاط', 'Who is talking': 'من يتحدّث',
    'What went wrong': 'ما الذي فشل', 'Where to look first': 'من أين تبدأ',
    'Step': 'خطوة', 'Back': 'السابق', 'Next': 'التالي', 'Apply filter': 'طبّق الفلتر',
    'Suggested filter': 'فلتر مقترح', 'Conversation': 'المحادثة', 'Service': 'الخدمة', 'Services contacted': 'الخدمات التي تم الاتصال بها',
    'Packets': 'الحزم', 'Count': 'العدد', 'Kind': 'النوع', '(no file name)': '(بلا اسم ملف)',
    'Failed DNS lookups': 'عمليات DNS فاشلة', 'TCP resets': 'إعادة تعيين TCP',
    'Retransmissions': 'إعادة إرسال', 'HTTP error responses': 'ردود HTTP بأخطاء',
    'File: {f}. {p} packets, {b} bytes, {d} long.': 'الملف: {f}. {p} حزمة، {b} بايت، والمدة {d}.',
    '{h} addresses take part, reaching {s} service ports.': '{h} عنوانًا يشارك، ويصل إلى {s} من منافذ الخدمات.',
    '{w} packets carry a warning flag - the tool that raised them says what it saw.': '{w} حزمة تحمل علامة تحذير، والأداة التي رفعتها تشرح ما رأته.',
    'No packet raised a warning flag, so nothing here looks wrong on the surface.': 'لا حزمة رفعت علامة تحذير، فلا شيء هنا يبدو خطأً من الظاهر.',
    'The busiest conversations are listed below with their packet counts.': 'أكثر المحادثات حركةً مذكورة أدناه مع عدد حزمها.',
    'A pair with many packets and few bytes is usually control traffic; a pair with many bytes is usually a transfer.': 'الزوج الذي له حزم كثيرة وبايتات قليلة عادةً تحكّم، والزوج الذي له بايتات كثيرة عادةً نقل بيانات.',
    'The single busiest address is {h} with {n} packets ({p} of all address mentions).': 'أكثر عنوان حركةً هو {h} بـ {n} حزمة ({p} من كل ذكر للعناوين).',
    'This capture has no IP conversations in it.': 'لا محادثات IP في هذا الالتقاط.',
    'Four kinds of trouble are counted here: failed DNS lookups, TCP resets, retransmissions and HTTP error responses.': 'أربعة أنواع من المشاكل تُعدّ هنا: عمليات DNS الفاشلة، وإعادة تعيين TCP، وإعادة الإرسال، وردود HTTP بأخطاء.',
    '{n} DNS lookups came back with an error code.': '{n} عملية DNS رجعت برمز خطأ.',
    'Every DNS lookup that was answered came back clean.': 'كل عملية DNS تم الرد عليها رجعت سليمة.',
    '{n} packets reset a connection.': '{n} حزمة أعادت تعيين اتصال.',
    'No connection was reset.': 'لم يُعَد تعيين أي اتصال.',
    '{n} packets were retransmitted.': 'أُعيد إرسال {n} حزمة.',
    'Nothing was retransmitted.': 'لم يُعَد إرسال شيء.',
    '{n} HTTP responses carried an error status.': '{n} رد HTTP حمل حالة خطأ.',
    'No HTTP response carried an error status.': 'لا رد HTTP حمل حالة خطأ.',
    'Nothing in this capture failed: no DNS error, no reset, no retransmission, no HTTP error.': 'لا شيء فشل في هذا الالتقاط: لا خطأ DNS، ولا إعادة تعيين، ولا إعادة إرسال، ولا خطأ HTTP.',
    'That is a real result. If something felt slow, the next step is the timing tools rather than the error ones.': 'هذه نتيجة حقيقية. إن شعرت أن شيئًا بطيء، فالخطوة التالية أدوات التوقيت لا أدوات الأخطاء.',
    'Connections are being reset {n} times. Start with the resets: they show where a session was cut off.': 'الاتصالات تُعاد تعيينها {n} مرة. ابدأ بإعادة التعيين: تُظهر أين انقطعت الجلسة.',
    'DNS lookups failed {n} times. Start with DNS: a name that does not resolve explains the failures after it.': 'فشلت {n} عملية DNS. ابدأ بـ DNS: اسم لا يُترجَم يفسّر ما بعده من فشل.',
    'TCP retransmitted {n} packets. Start there: it is either loss or a slow link.': 'أعاد TCP إرسال {n} حزمة. ابدأ من هناك: إما فقدان حزم أو وصلة بطيئة.',
    'The server answered with an error {n} times. Start with HTTP to see which request was refused.': 'الخادم رد بخطأ {n} مرة. ابدأ بـ HTTP لترى أي طلب رُفض.',
    'Nothing failed, so start with the busiest host and read outward from it.': 'لم يفشل شيء، فابدأ بأكثر الأجهزة حركةً واقرأ من حوله.',
    'This capture has no addresses to filter on.': 'لا عناوين في هذا الالتقاط لتصفيتها.',
    'Applying the filter closes this panel and narrows the packet list; clearing the filter brings everything back.': 'تطبيق الفلتر يغلق هذه النافذة ويضيّق قائمة الحزم، ومسح الفلتر يعيد كل شيء.',
    'Everything on this page is read from the capture on this device.': 'كل ما في هذه الصفحة مقروء من الالتقاط الموجود على هذا الجهاز.'
  });
  TB.register({ id: 'guidedwalk', g: 'h', n: 'Read a capture step by step', form: [], out: function () { return T.panel(); } });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-gx-next],[data-gx-prev],[data-gx-apply]');
    if (!b) return;
    if (b.hasAttribute('data-gx-apply')) {
      var flt = b.getAttribute('data-gx-apply');
      if (flt) App.setFilter(flt);
      var x = document.querySelector('[data-xclose]'); if (x) x.click();
      return;
    }
    STEP = Math.max(0, STEP + (b.hasAttribute('data-gx-next') ? 1 : -1));
    var main = b.closest('.xtbmain'); if (!main) return;
    var out = main.querySelector('.xtbout'); if (out) out.innerHTML = T.panel();
    var nf = main.querySelector(b.hasAttribute('data-gx-next') ? '[data-gx-next]' : '[data-gx-prev]:not([disabled])') || main.querySelector('[data-gx-prev]:not([disabled])'); if (nf) nf.focus();
  });
})();
