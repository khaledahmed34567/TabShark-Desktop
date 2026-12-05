/* TabShark pack76: Arabic field names for DHCP and SNMP (feature 116).
   116 the last two decoded layers stayed English in the Arabic build. This pack translates their
       field labels and their layer headings. Values are never touched: message types, option values,
       addresses, lease times and community strings stay exactly as the dissector wrote them.
   Tested against two real captures with DHCP Discover/Offer and SNMP v2c GetRequest/Response/GetNext.
   No-ops unless the page language is Arabic. */
(function () {
  'use strict';
  if (window.__ts76) { return; }
  window.__ts76 = true;

  var AR = {
    /* DHCP / BOOTP */
    'Message type': 'نوع الرسالة',
    'Hardware type': 'نوع العتاد',
    'Hardware address length': 'طول عنوان العتاد',
    'Hops': 'عدد القفزات',
    'Transaction ID': 'مُعرِّف المعاملة',
    'Seconds since client started': 'الثواني منذ بدء العميل',
    'Flags': 'الأعلام',
    'Client IP address': 'عنوان IP للعميل',
    'Your (client) IP address': 'عنوان IP الخاص بك (العميل)',
    'Next server IP address': 'عنوان IP للخادم التالي',
    'Relay agent IP address': 'عنوان IP لوكيل التمرير',
    'Client MAC address': 'عنوان MAC للعميل',
    'Magic cookie': 'القيمة السحرية',
    'Options': 'الخيارات',
    'DHCP Message Type': 'نوع رسالة DHCP',
    'Host Name': 'اسم المضيف',
    'Parameter Request List': 'قائمة المعاملات المطلوبة',
    'Client Identifier': 'مُعرِّف العميل',
    'Server Identifier': 'مُعرِّف الخادم',
    'IP Address Lease Time': 'مدة إيجار عنوان IP',
    'Subnet Mask': 'قناع الشبكة الفرعية',
    'Router': 'الموجّه',
    'Domain Name Server': 'خادم أسماء النطاقات',
    'Requested IP Address': 'عنوان IP المطلوب',
    'End': 'النهاية',
    /* SNMP */
    'Version': 'الإصدار',
    'Community': 'سلسلة المجتمع',
    'Community is in clear text': 'سلسلة المجتمع غير مشفّرة',
    'PDU type': 'نوع PDU',
    'Request ID': 'مُعرِّف الطلب'
  };

  /* sentence-shaped values are UI text too: a warning is meant to be read */
  var VALUES = {
    'Anyone who can read this capture can query the device with it':
      'أي شخص يستطيع قراءة هذا الالتقاط يمكنه الاستعلام من الجهاز بهذه السلسلة'
  };

  var CSS = '[lang="ar"] .trow.p76-wrap{height:auto;min-height:24px;white-space:normal;align-items:flex-start;flex-wrap:wrap;padding-bottom:2px}' +
            '[lang="ar"] .trow.p76-wrap .tl{flex:0 0 auto;white-space:normal}' +
            '[lang="ar"] .trow.p76-wrap .tv{flex:1 1 100%;min-width:0;white-space:normal;overflow-wrap:anywhere;margin-left:0}';

  function style() {
    if (document.getElementById('p76-style')) { return; }
    var el = document.createElement('style');
    el.id = 'p76-style';
    el.textContent = CSS;
    (document.head || document.documentElement).appendChild(el);
  }

  var HEAD = [
    ['Dynamic Host Configuration Protocol', 'بروتوكول التهيئة الديناميكية للمضيف'],
    ['Simple Network Management Protocol', 'بروتوكول إدارة الشبكة البسيط']
  ];

  function isAr() { return document.documentElement.lang === 'ar'; }

  function headingRow(t) {
    for (var i = 0; i < HEAD.length; i++) {
      if (t.indexOf(HEAD[i][0]) === 0) { return HEAD[i][1] + t.slice(HEAD[i][0].length); }
    }
    return null;
  }

  function translate(t) {
    if (AR[t]) { return AR[t]; }
    if (VALUES[t]) { return VALUES[t]; }
    return headingRow(t);
  }

  function walk(root) {
    if (!isAr()) { return; }
    var els = root.querySelectorAll ? root.querySelectorAll('#tree .tl, #tree .tv') : [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var cur = (el.textContent || '').trim();
      if (!cur || el.getAttribute('data-p76-ar') === cur) { continue; }
      var isVal = el.className && el.className.indexOf('tv') >= 0;
      var ar = isVal ? (VALUES[cur] || null) : translate(cur);
      if (isVal && ar && ar.length > 40) {
        var row = el.closest ? el.closest('.trow') : null;
        if (row) { row.classList.add('p76-wrap'); }
      }
      if (ar === null) { continue; }
      el.setAttribute('data-p76', cur);
      el.setAttribute('data-p76-ar', ar);
      el.textContent = ar;
    }
  }

  function boot() {
    style();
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
