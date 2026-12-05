/* TabShark pack67: the Arabic build covers the toolbar, the protocol tree and the status bar (feature 111).
   111 an Arabic map for the labels that stayed English: the second toolbar row, the top bar items
       the earlier passes missed, the protocol tree's detail labels with their byte and bit units,
       the layer summary lines, Copy hex and the field segment in the status bar.
       Protocol names, addresses, ports and field values stay exactly as they are.
   The map is applied as soon as an element exists, so the strings are Arabic on the first paint
   instead of appearing after a delay. No-ops unless the page language is Arabic. */
(function () {
  'use strict';
  if (window.__ts67) { return; }
  window.__ts67 = true;

  var AR = {
    /* top bar and second toolbar row */
    'Open capture': 'فتح ملف التقاط',
    'Load Sample Capture': 'تحميل ملف تجريبي',
    'Share': 'مشاركة',
    'Security report': 'تقرير الأمان',
    'Findings': 'النتائج',
    'PDF report': 'تقرير PDF',
    'Close': 'إغلاق',
    'Direct download for Windows': 'تحميل مباشر للويندوز',
    'Home': 'الرئيسية',
    'Contact the team': 'تواصل مع الفريق',
    'How to use': 'طريقة الاستخدام',
    'Features': 'المزايا',
    'See every feature': 'شاهد كل المزايا',
    'Saved filters': 'الفلاتر المحفوظة',
    'Time: relative': 'الوقت: نسبي',
    'Time: delta': 'الوقت: الفرق',
    'Time: UTC': 'الوقت: UTC',
    'Statistics': 'إحصائيات',
    'Follow stream': 'تتبع الجلسة',
    'Export CSV': 'تصدير CSV',
    'Save as pcap': 'حفظ كملف pcap',
    'Go to packet': 'اذهب إلى حزمة',
    'Mark': 'علّم',
    'Next mark': 'العلامة التالية',
    'Problems list': 'قائمة المشاكل',
    'Insights': 'تحليلات',
    'Toolbox': 'الأدوات',
    'Account': 'الحساب',
    'Clear filters': 'مسح عوامل التصفية',
    'Expand all': 'توسيع الكل',
    'Collapse all': 'طي الكل',
    'Copy hex': 'نسخ السداسي',
    /* protocol tree detail labels */
    'Arrival Time': 'وقت الوصول',
    'Epoch Time': 'وقت الإيبوك',
    'Time since first packet': 'الوقت منذ أول حزمة',
    'Frame Number': 'رقم الإطار',
    'Frame Length': 'طول الإطار',
    'Capture Length': 'الطول الملتقط',
    'Protocols in frame': 'البروتوكولات داخل الإطار',
    'Source': 'المصدر',
    'Destination': 'الوجهة',
    'Type': 'النوع'
  };

  var PATTERNS = [
    [/^Frame (\d+): ([\d,]+) bytes on wire \(([\d,]+) bits\), ([\d,]+) bytes captured \(([\d,]+) bits\)$/,
      'الإطار $1: $2 بايت على السلك، $3 بت؛ $4 بايت ملتقطة، $5 بت'],
    [/^([\d,]+) bytes \((\d[\d,]*) bits\)$/, '$1 بايت، $2 بت'],
    [/^([\d,.]+) seconds$/, '$1 ثانية'],
    [/^([\d,]+) bytes?$/, '$1 بايت'],
    [/^([\d,]+) byte$/, '$1 بايت'],
    [/^offset (\d+)-(\d+)$/, 'الإزاحة من $1 إلى $2'],
    [/^offset (\d+)$/, 'الإزاحة $1']
  ];

  var ROOTS = '#topbar, #xbtns, #tree, #statusbar, #pane-hex .pane-head, .xbtns';
  /* value cells are set in a monospace stack for hex and numbers; monospace fonts tear Arabic
     shaping apart, so an Arabic value gets an Arabic font instead of the mono one */
  var CSS = '[lang="ar"] .p67-arv{font-family:"Segoe UI","Noto Naskh Arabic","Noto Sans Arabic",Tahoma,Arial,sans-serif;font-size:12.5px;letter-spacing:0}';
  var ARABIC = /[\u0600-\u06FF]/;

  function style() {
    if (document.getElementById('p67-style')) { return; }
    var el = document.createElement('style');
    el.id = 'p67-style';
    el.textContent = CSS;
    (document.head || document.documentElement).appendChild(el);
  }

  function markArabic(n) {
    var p = n.parentNode;
    if (p && p.nodeType === 1 && p.className && String(p.className).indexOf('tv') >= 0 && ARABIC.test(n.nodeValue)) {
      p.classList.add('p67-arv');
    }
  }

  function lang() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }

  function one(v) {
    var t = v.trim();
    if (!t) { return null; }
    if (Object.prototype.hasOwnProperty.call(AR, t)) { return AR[t]; }
    for (var i = 0; i < PATTERNS.length; i++) {
      var m = t.match(PATTERNS[i][0]);
      if (m) {
        var out = PATTERNS[i][1];
        for (var k = 1; k < m.length; k++) { out = out.replace('$' + k, m[k]); }
        return out;
      }
    }
    if (t.indexOf('  |  ') >= 0) {
      var parts = t.split('  |  '), changed = false, res = [];
      for (var j = 0; j < parts.length; j++) {
        var r = one(parts[j]);
        if (r) { changed = true; res.push(r); } else { res.push(parts[j]); }
      }
      return changed ? res.join('  |  ') : null;
    }
    return null;
  }

  function fixTextNode(n) {
    var v = n.nodeValue;
    if (!v) { return; }
    var r = one(v);
    if (r === null || r === v.trim()) { return; }
    var lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
    n.nodeValue = lead + r + trail;
    markArabic(n);
  }

  function walk(root) {
    if (!root) { return; }
    if (root.nodeType === 3) { fixTextNode(root); return; }
    if (root.nodeType !== 1) { return; }
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = w.nextNode())) { list.push(n); }
    for (var i = 0; i < list.length; i++) { fixTextNode(list[i]); }
  }

  function pass() {
    if (lang() !== 'ar') { return; }
    var roots = document.querySelectorAll(ROOTS);
    for (var i = 0; i < roots.length; i++) { walk(roots[i]); }
  }

  function observe() {
    if (!window.MutationObserver) { return; }
    var obs = new MutationObserver(function (list) {
      if (lang() !== 'ar') { return; }
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'characterData') { fixTextNode(m.target); }
        else if (m.type === 'childList') {
          var parent = m.target && m.target.nodeType === 1 ? m.target : null;
          for (var j = 0; j < m.addedNodes.length; j++) {
            var a = m.addedNodes[j];
            if (a.nodeType === 3) {
              /* setting textContent replaces the text node, so the new node is a text node */
              if (parent && parent.closest && parent.closest(ROOTS)) { fixTextNode(a); }
            } else if (a.nodeType === 1 && a.closest && a.closest(ROOTS)) { walk(a); }
            else if (a.nodeType === 1 && a.matches && a.matches(ROOTS)) { walk(a); }
          }
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function boot() {
    style();
    pass();
    observe();
    /* the second toolbar row is built after load: catch it once more when it lands */
    setTimeout(pass, 300);
    setTimeout(pass, 1200);
    if (window.MutationObserver) {
      new MutationObserver(function () {
        if (document.documentElement.lang === 'ar') { pass(); }
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
    }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
