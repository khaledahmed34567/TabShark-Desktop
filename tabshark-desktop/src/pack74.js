/* TabShark pack74: Arabic field names for ARP, IPv4, TCP and UDP (feature 114).
   114 the Arabic build translated the frame rows and Ethernet's four fields, but every field in the
       ARP, IPv4, TCP and UDP layers stayed English. This pack adds a field dictionary for those four
       layers: the label is translated, the value is never touched, addresses and ports keep their
       order, and bit-field rows keep their bit pattern and their value.
   No-ops unless the page language is Arabic. */
(function () {
  'use strict';
  if (window.__ts74) { return; }
  window.__ts74 = true;

  var AR = {
    /* Address Resolution Protocol */
    'Hardware type': 'نوع العتاد',
    'Hardware size': 'حجم العتاد',
    'Protocol type': 'نوع البروتوكول',
    'Protocol size': 'حجم البروتوكول',
    'Opcode': 'رمز العملية',
    'Sender MAC address': 'عنوان MAC للمرسل',
    'Sender IP address': 'عنوان IP للمرسل',
    'Target MAC address': 'عنوان MAC للهدف',
    'Target IP address': 'عنوان IP للهدف',
    /* IPv4 */
    'Version': 'الإصدار',
    'Header Length': 'طول الترويسة',
    'Differentiated Services Field': 'حقل الخدمات المتمايزة',
    'Total Length': 'الطول الكلي',
    'Identification': 'المُعرِّف',
    'Flags': 'الأعلام',
    'Reserved bit': 'البت المحجوز',
    "Don't fragment": 'لا تُجزَّأ',
    'More fragments': 'أجزاء أخرى',
    'Fragment Offset': 'إزاحة التجزئة',
    'Time to Live': 'زمن البقاء',
    'Time to live': 'زمن البقاء',
    'Protocol': 'البروتوكول',
    'Header Checksum': 'تدقيق الترويسة',
    'Source Address': 'عنوان المصدر',
    'Destination Address': 'عنوان الوجهة',
    /* TCP */
    'Source Port': 'منفذ المصدر',
    'Destination Port': 'منفذ الوجهة',
    'Sequence Number': 'رقم التسلسل',
    'Sequence Number (raw)': 'رقم التسلسل (خام)',
    'Acknowledgment Number': 'رقم الإقرار',
    'Acknowledgment number (raw)': 'رقم الإقرار (خام)',
    'TCP Segment Len': 'طول مقطع TCP',
    'Window': 'النافذة',
    'Checksum': 'التدقيق',
    'Urgent Pointer': 'مؤشر العاجل',
    'Syn': 'Syn',
    'Fin': 'Fin',
    'Reset': 'Reset',
    'Push': 'Push',
    'Acknowledgment': 'الإقرار',
    'Urgent': 'العاجل',
    'ECN-Echo': 'ECN-Echo',
    'Congestion Window Reduced': 'تقليل نافذة الازدحام',
    'Accurate ECN': 'ECN الدقيق',
    'Reserved': 'محجوز',
    /* UDP */
    'Length': 'الطول'
  };

  var OPT = {
    'Maximum segment size': 'أقصى حجم للمقطع',
    'No-Operation (NOP)': 'لا عملية (NOP)',
    'SACK permitted': 'SACK مسموح',
    'Timestamps': 'الطوابع الزمنية',
    'Window scale': 'مقياس النافذة'
  };

  function isAr() { return document.documentElement.lang === 'ar'; }

  /* "0100 .... = Version: 4" -> keep bits, translate the name, keep the value */
  function bitRow(t) {
    var m = /^([01x.\s]+)=\s*([^:]+?)(\s*:\s*[\s\S]*)?$/.exec(t);
    if (!m) { return null; }
    var name = m[2].trim();
    var ar = AR[name];
    if (!ar) { return null; }
    if (ar === name) { return null; }
    return m[1] + '= ' + ar + (m[3] || '');
  }

  function payloadRow(t) {
    var m = /^(TCP|UDP) payload(?: \((\d+) bytes?\))?$/.exec(t);
    if (!m) { return null; }
    return 'حمولة ' + m[1] + (m[2] ? ' (' + m[2] + ' بايت)' : '');
  }

  function optRow(t) {
    var m = /^TCP Option - (.+)$/.exec(t);
    if (!m) { return null; }
    var rest = m[1];
    var head = rest.split(':')[0].trim();
    var tail = rest.slice(head.length);
    var ar = OPT[head];
    return 'خيار TCP - ' + (ar || head) + tail;
  }


  /* layer headings: translate the protocol name, keep every value after it */
  var HEAD = [
    ['Internet Protocol Version 4', 'بروتوكول الإنترنت الإصدار 4'],
    ['Internet Protocol Version 6', 'بروتوكول الإنترنت الإصدار 6'],
    ['Transmission Control Protocol', 'بروتوكول التحكم بالإرسال'],
    ['User Datagram Protocol', 'بروتوكول بيانات المستخدم'],
    ['Address Resolution Protocol', 'بروتوكول تحليل العناوين'],
    ['Internet Control Message Protocol', 'بروتوكول رسائل التحكم'],
    ['Domain Name System', 'نظام أسماء النطاقات'],
    ['Hypertext Transfer Protocol', 'بروتوكول نقل النصوص'],
    ['Ethernet II', 'إيثرنت \u2068II\u2069'],
    ['Internet Group Management Protocol', 'بروتوكول إدارة مجموعات الإنترنت']
  ];
  var HEAD_TAIL = { '(request)': '(طلب)', '(reply)': '(رد)', '(query)': '(استعلام)', '(response)': '(استجابة)' };

  function headingRow(t) {
    for (var i = 0; i < HEAD.length; i++) {
      var en = HEAD[i][0];
      if (t.indexOf(en) === 0) {
        var rest = t.slice(en.length);
        Object.keys(HEAD_TAIL).forEach(function (k) {
          rest = rest.split(k).join(HEAD_TAIL[k]);
        });
        /* the Src/Dst tail is Latin: isolate it so the Arabic name stays visible and the values keep their order */
        return HEAD[i][1] + '\u2068' + rest + '\u2069';
      }
    }
    return null;
  }

  function translate(t) {
    if (AR[t]) { return AR[t]; }
    var b = bitRow(t); if (b !== null) { return b; }
    var p = payloadRow(t); if (p !== null) { return p; }
    var o = optRow(t); if (o !== null) { return o; }
    var h = headingRow(t); if (h !== null) { return h; }
    return null;
  }

  function walk(root) {
    if (!isAr()) { return; }
    var els = root.querySelectorAll ? root.querySelectorAll('#tree .tl') : [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var raw = el.getAttribute('data-p74');
      var cur = (el.textContent || '').trim();
      if (raw !== null && cur === el.getAttribute('data-p74-ar')) { continue; }
      var ar = translate(cur);
      if (ar === null) { continue; }
      el.setAttribute('data-p74', cur);
      el.setAttribute('data-p74-ar', ar);
      el.textContent = ar;
    }
  }

  function boot() {
    var tree = document.getElementById('tree');
    if (!tree) { return; }
    walk(tree);
    if (window.MutationObserver) {
      new MutationObserver(function (ms) {
        if (!isAr()) { return; }
        for (var i = 0; i < ms.length; i++) {
          var t = ms[i].target;
          if (ms[i].type === 'childList' && t && t.closest && t.closest('#tree')) { walk(tree); return; }
        }
        walk(tree);
      }).observe(tree, { childList: true, subtree: true });
      new MutationObserver(function () { walk(tree); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
