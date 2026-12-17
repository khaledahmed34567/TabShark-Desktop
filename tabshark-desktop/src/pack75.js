/* TabShark pack75: Arabic field names for DNS, HTTP, TLS and ICMP (feature 115).
   115 the second group of decoded layers stayed English in the Arabic build. This pack translates
       their field labels and their layer headings. Values are never touched: HTTP header lines,
       cipher-suite names, JA3 hashes, record types and every other value stay byte-for-byte.
   No-ops unless the page language is Arabic. */
(function () {
  'use strict';
  if (window.__ts75) { return; }
  window.__ts75 = true;

  var AR = {
    /* DNS */
    'Transaction ID': 'مُعرِّف المعاملة',
    'Questions': 'الأسئلة',
    'Answer RRs': 'سجلات الإجابة',
    'Authority RRs': 'سجلات الجهة المرجعية',
    'Additional RRs': 'سجلات إضافية',
    'Name': 'الاسم',
    'Class': 'الفئة',
    'Data length': 'طول البيانات',
    'Address': 'العنوان',
    'Response': 'الاستجابة',
    'Opcode': 'رمز العملية',
    'Authoritative': 'مرجعي',
    'Truncated': 'مبتور',
    'Recursion desired': 'التكرار مطلوب',
    'Recursion available': 'التكرار متاح',
    'Answer authenticated': 'الإجابة موثقة',
    'Non-authenticated data': 'بيانات غير موثقة',
    'Reply code': 'رمز الرد',
    /* HTTP */
    'Request Method': 'طريقة الطلب',
    'Request URI': 'مسار الطلب',
    'Full request URI': 'مسار الطلب الكامل',
    'Request Version': 'إصدار الطلب',
    'Status Code': 'رمز الحالة',
    'Response Phrase': 'عبارة الاستجابة',
    'Response Version': 'إصدار الاستجابة',
    'File Data': 'بيانات الملف',
    /* TLS */
    'Content Type': 'نوع المحتوى',
    'Handshake Type': 'نوع المصافحة',
    'Session ID': 'مُعرِّف الجلسة',
    'Session ID Length': 'طول مُعرِّف الجلسة',
    'Cipher Suite': 'مجموعة التشفير',
    'Cipher Suites Length': 'طول مجموعات التشفير',
    'Compression Method': 'طريقة الضغط',
    'Compression Methods': 'طرق الضغط',
    'Compression Methods Length': 'طول طرق الضغط',
    'Extensions Length': 'طول الامتدادات',
    'Supported Version': 'الإصدار المدعوم',
    'Supported Versions': 'الإصدارات المدعومة',
    'ALPN Protocols': 'بروتوكولات ALPN',
    'Server Name': 'اسم الخادم',
    'Random': 'القيمة العشوائية',
    'Encrypted Application Data': 'بيانات التطبيق المشفرة',
    'Change Cipher Spec Message': 'رسالة تغيير مواصفات التشفير',
    'JA3 fingerprint': 'بصمة JA3',
    'JA3 string': 'سلسلة JA3',
    'JA3S fingerprint': 'بصمة JA3S',
    'JA3S string': 'سلسلة JA3S',
    /* ICMP */
    'Identifier (BE)': 'المُعرِّف (BE)',
    'Sequence Number (BE)': 'رقم التسلسل (BE)',
    'Code': 'الرمز',
    /* DNS sub-headings and TLS sub-labels */
    'Queries': 'الاستعلامات',
    'Answers': 'الإجابات',
    'Server Name Indication extension': 'امتداد الإشارة إلى اسم الخادم',
    '[SEQ/ACK analysis]': '[تحليل SEQ/ACK]',
    '[TCP Analysis Flags]': '[أعلام تحليل TCP]'
  };

  var HEAD = [
    ['TLSv1.3 Record Layer', 'طبقة سجل TLSv1.3'],
    ['TLSv1.2 Record Layer', 'طبقة سجل TLSv1.2'],
    ['TLSv1.1 Record Layer', 'طبقة سجل TLSv1.1'],
    ['TLSv1 Record Layer', 'طبقة سجل TLSv1'],
    ['Hypertext Transfer Protocol', 'بروتوكول نقل النصوص'],
    ['Domain Name System', 'نظام أسماء النطاقات'],
    ['Internet Control Message Protocol', 'بروتوكول رسائل التحكم'],
    ['Handshake Protocol', 'بروتوكول المصافحة']
  ];
  var HEAD_TAIL = { '(request)': '(طلب)', '(reply)': '(رد)', '(query)': '(استعلام)', '(response)': '(استجابة)' };

  function isAr() { return document.documentElement.lang === 'ar'; }

  function headingRow(t) {
    for (var i = 0; i < HEAD.length; i++) {
      var en = HEAD[i][0];
      if (t.indexOf(en) === 0) {
        var rest = t.slice(en.length);
        Object.keys(HEAD_TAIL).forEach(function (k) { rest = rest.split(k).join(HEAD_TAIL[k]); });
        /* a heading can nest a second protocol name: "TLSv1 Record Layer: Handshake Protocol: Client Hello" */
        HEAD.forEach(function (h) { rest = rest.split(h[0]).join(h[1]); });
        return HEAD[i][1] + rest;
      }
    }
    return null;
  }

  function bitRow(t) {
    var m = /^([01x.\s]+)=\s*([^:]+?)(\s*:\s*[\s\S]*)?$/.exec(t);
    if (!m) { return null; }
    var name = m[2].trim();
    var ar = AR[name];
    if (!ar || ar === name) { return null; }
    return m[1] + '= ' + ar + (m[3] || '');
  }

  /* "Data (32 bytes)", "Supported Groups (2)" - translate the name, keep the count */
  function countRow(t) {
    var m = /^([A-Za-z][A-Za-z0-9 \/()-]*?)(\s*\(\d+\))$/.exec(t);
    if (!m) { return null; }
    var name = m[1].trim();
    var ar = AR[name] || (name === 'Supported Groups' ? 'المجموعات المدعومة' : null) ||
             (name === 'Data' ? 'البيانات' : null);
    if (!ar) { return null; }
    return ar + m[2];
  }

  /* "Cipher Suites (4 suites)" - keep the count, translate the name */
  function suiteRow(t) {
    var m = /^(Cipher Suites) \((\d+) suites?\)$/.exec(t);
    if (!m) { return null; }
    return 'مجموعات التشفير (' + m[2] + ' مجموعات)';
  }

  /* headings that carry their value in the same row: translate the name, keep the tail */
  var PREFIX = { 'File Data': 'بيانات الملف', 'Flags': 'الأعلام', 'Options': 'الخيارات', 'Extension': 'الامتداد' };
  function prefixRow(t) {
    var m = /^([A-Za-z][A-Za-z ]*?)(:\s[\s\S]+)$/.exec(t);
    if (!m) { return null; }
    var ar = PREFIX[m[1]];
    if (!ar) { return null; }
    return ar + m[2];
  }

  function translate(t) {
    if (AR[t]) { return AR[t]; }
    var b = bitRow(t); if (b !== null) { return b; }
    var c = countRow(t); if (c !== null) { return c; }
    var u = suiteRow(t); if (u !== null) { return u; }
    var p = prefixRow(t); if (p !== null) { return p; }
    var h = headingRow(t); if (h !== null) { return h; }
    return null;
  }

  function walk(root) {
    if (!isAr()) { return; }
    var els = root.querySelectorAll ? root.querySelectorAll('#tree .tl') : [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var cur = (el.textContent || '').trim();
      if (!cur) { continue; }
      if (el.getAttribute('data-p75-ar') === cur) { continue; }
      var ar = translate(cur);
      if (ar === null) { continue; }
      el.setAttribute('data-p75', cur);
      el.setAttribute('data-p75-ar', ar);
      el.textContent = ar;
    }
  }

  function boot() {
    var tree = document.getElementById('tree');
    if (!tree) { return; }
    walk(tree);
    if (window.MutationObserver) {
      new MutationObserver(function () { walk(tree); }).observe(tree, { childList: true, subtree: true });
      new MutationObserver(function () { walk(tree); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
