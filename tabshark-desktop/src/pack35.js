/* TabShark pack 35 (web): top findings digest, which DNS servers were used, a short start-here guide. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function isPriv(ip) {
    var m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip || ''); if (!m) return /^(fe80|fc|fd)/i.test(ip || '');
    var a = +m[1], b = +m[2];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 127;
  }
  var T = {};
  T.resolvers = function (P) {
    var H = {}, order = [], ext = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || m.dns.qr || !m.ipDst) return;
      var k = m.ipDst, h = H[k];
      if (!h) { h = H[k] = { s: k, q: 0, c: {}, idx: i, no: p.no, out: !isPriv(k) }; order.push(k); }
      h.q++; h.c[m.ipSrc || '?'] = 1;
    });
    order.forEach(function (k) { if (H[k].out) ext++; });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.q - a.q; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.s, h.q, keys(h.c).length, h.out ? 'Outside' : 'Inside'], idx: h.idx, no: h.no }; }), sum: [['DNS servers', order.length], ['Outside resolvers', ext]], emptyNote: 'No DNS queries in this capture.' };
  };
  T.topfindings = function (P) {
    var KIT = window.TabSharkKit; if (!KIT || !KIT.rows) return { rows: [], emptyNote: 'No findings to show.' };
    var CUR = ['p32horizontalscan', 'p28externalexposure', 'p18refused', 'p31unansweredrequests', 'p33tlsold', 'p20resetshost', 'p26payloadshare', 'p19hidden', 'p30errorhosts', 'p27firstcontact'];
    var out = [], order = [];
    CUR.forEach(function (id) {
      var r = KIT.rows(id, P); if (!r || !r.rows.length) return;
      var first = r.rows[0].c, s = (r.sum || []).map(function (x) { return String(x[1]); }).join(' | ');
      order.push({ id: id, n: r.n, top: first.slice(0, 3).map(function (v) { return String(v); }).join(' | '), s: s, no: r.rows[0].no, idx: r.rows[0].idx });
    });
    var rows = order.slice(0, 8);
    return { rows: rows.map(function (h) { return { c: [h.n, h.top, h.s], idx: h.idx, no: h.no }; }), sum: [['Findings', order.length]], emptyNote: 'Nothing stood out in this capture.' };
  };
  window.TabSharkPack35 = T;
  var TB = window.TabSharkToolbox, KIT = window.TabSharkKit; if (!TB || !KIT) return;
  var esc = TB.esc, t = TB.t;
  var STEPS = [
    ['Take a capture', 'أخذ التقاط', 'Start the capture, use the network normally for a minute or two, then stop it. Everything is read on your computer.', 'ابدأ الالتقاط، واستخدم الشبكة طبيعياً دقيقة أو دقيقتين، ثم أوقفه. كل شيء يُقرأ على جهازك.'],
    ['Read the summary first', 'اقرأ الملخص أولاً', 'The plain summary and the health score say whether anything is worth chasing before you open a single tool.', 'الملخص البسيط ودرجة الصحة يقولان إن كان هناك ما يستحق المتابعة قبل أن تفتح أي أداة.'],
    ['Then one tool at a time', 'ثم أداة واحدة في كل مرة', 'Every tool answers one question. The line under its title says what that question is and what the answer means.', 'كل أداة تجيب عن سؤال واحد. السطر تحت عنوانها يقول ما السؤال وماذا يعني الجواب.'],
    ['Keep only what matters', 'احتفظ بالمهم فقط', 'Each table exports as CSV, JSON or a text report, and Copy summary takes three lines for a message.', 'كل جدول يُصدَّر بصيغة CSV أو JSON أو تقرير نصي، ونسخ الملخص يأخذ ثلاثة أسطر لرسالة.'],
    ['Remember the limits', 'تذكّر الحدود', 'Encrypted traffic shows addresses, names and sizes only. The app never sees a person, a password or a file.', 'الحركة المشفرة تُظهر العناوين والأسماء والأحجام فقط. التطبيق لا يرى شخصاً ولا كلمة مرور ولا ملفاً.']
  ];
  TB.addAR({ 'Start here': 'ابدأ من هنا', 'Step': 'الخطوة', 'What to do': 'ما تفعله', 'Steps': 'الخطوات', 'Five short steps from a fresh capture to a finding you can act on.': 'خمس خطوات قصيرة من التقاط جديد إلى نتيجة يمكن التصرف بناء عليها.' });
  var SAR = {}; STEPS.forEach(function (s) { SAR[s[0]] = s[1]; SAR[s[2]] = s[3]; }); TB.addAR(SAR);
  TB.register({ id: 'p35start', g: 'h', n: 'Start here', form: [], out: function () {
    var h = '<p class="note">' + esc(t('Five short steps from a fresh capture to a finding you can act on.')) + '</p>';
    h += '<table class="xtable"><thead><tr><th>' + esc(t('Step')) + '</th><th>' + esc(t('What to do')) + '</th></tr></thead><tbody>';
    h += STEPS.map(function (s) { return '<tr><td>' + esc(t(s[0])) + '</td><td>' + esc(t(s[2])) + '</td></tr>'; }).join('');
    h += '</tbody></table><p>' + esc(t('Steps')) + ': <b>' + STEPS.length + '</b></p>';
    return h;
  } });
  var D = [
    ['topfindings', 'Top findings', 'أهم النتائج', ['Finding', 'Top result', 'Numbers'], 'The strongest signals in this capture in one list, strongest first, with the numbers behind each one. Start here when you do not know where to look.', 'أقوى الإشارات في هذا الالتقاط في قائمة واحدة، الأقوى أولاً، مع الأرقام خلف كل إشارة. ابدأ هنا إن لم تعرف من أين تنظر.', { 'Finding': 'النتيجة', 'Top result': 'أعلى نتيجة', 'Numbers': 'الأرقام', 'Findings': 'النتائج', 'Nothing stood out in this capture.': 'لم يبرز شيء في هذا الالتقاط.', 'No findings to show.': 'لا توجد نتائج لعرضها.' }],
    ['resolvers', 'Which DNS servers were used', 'خوادم DNS المستخدمة', ['DNS server', 'Queries', 'Clients', 'Where'], 'Every DNS server this capture asked, how many questions went to it, and how many devices used it. A device asking an outside resolver is worth knowing about.', 'كل خادم DNS سُئل في هذا الالتقاط، وعدد الأسئلة التي ذهبت إليه، وعدد الأجهزة التي استخدمته. جهاز يسأل خادماً خارجياً أمر يستحق المعرفة.', { 'DNS server': 'خادم DNS', 'Queries': 'الأسئلة', 'Clients': 'الأجهزة', 'Where': 'المكان', 'Outside': 'خارجي', 'Inside': 'داخلي', 'DNS servers': 'خوادم DNS', 'Outside resolvers': 'خوادم خارجية', 'No DNS queries in this capture.': 'لا توجد استعلامات DNS في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p35' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
