/* TabShark pack80: four Arabic gaps found in the audit (feature 120).
   1 the retransmission timing row stayed English in the tree: [Time to retransmission]
   2 the Expert Info sentence beside it stayed English
   3 "Data (N bytes)" was never translated: the count rule only matched "Data (N)"
   4 DNS record rows read "example.com: type A, class IN" in English
   Names, record types, classes and every value stay byte-for-byte; the vocabulary around them
   is Arabic, and the Latin values are isolated so they do not scramble the sentence.
   No-ops unless the page language is Arabic. */
(function () {
  'use strict';
  if (window.__ts80) { return; }
  window.__ts80 = true;

  var LRI = '\u2066', PDI = '\u2069';

  var EXACT = {
    '[Time to retransmission]': 'الوقت حتى إعادة الإرسال',
    '[Expert Info (Note/Sequence): This frame is a (suspected) retransmission]':
      '[معلومات متخصصة (ملاحظة/تسلسل): هذه الحزمة إعادة إرسال (مشتبه بها)]'
  };

  var EXPERT = [
    [/^\[Expert Info \(Note\/Sequence\): This frame is a \(suspected\) fast retransmission\]$/,
      '[معلومات متخصصة (ملاحظة/تسلسل): هذه الحزمة إعادة إرسال سريعة (مشتبه بها)]'],
    [/^\[Expert Info \(Note\/Sequence\): This frame is a \(suspected\) spurious retransmission\]$/,
      '[معلومات متخصصة (ملاحظة/تسلسل): هذه الحزمة إعادة إرسال زائفة (مشتبه بها)]'],
    [/^\[Expert Info \(Note\/Sequence\): This frame is a \(suspected\) retransmission\]$/,
      '[معلومات متخصصة (ملاحظة/تسلسل): هذه الحزمة إعادة إرسال (مشتبه بها)]'],
    [/^\[Expert Info \(Warning\/Sequence\): This frame is out of order\]$/,
      '[معلومات متخصصة (تحذير/تسلسل): هذه الحزمة خارج الترتيب]'],
    [/^\[Expert Info \(Note\/Sequence\): This frame is a keep-alive\]$/,
      '[معلومات متخصصة (ملاحظة/تسلسل): هذه الحزمة إبقاء اتصال حيّاً]']
  ];

  /* "Data (42 bytes)" - the count rule only matched "Data (42)", so the bytes form stayed English */
  function dataRow(t) {
    var m = /^Data \((\d+) bytes?\)$/.exec(t);
    if (!m) { return null; }
    return 'البيانات (' + LRI + m[1] + ' بايت' + PDI + ')';
  }

  /* "20 bytes (5)" - the IPv4 header-length row: bytes with the 32-bit word count beside it */
  function bytesCount(t) {
    var m = /^([\d,]+) bytes \((\d+)\)$/.exec(t);
    if (!m) { return null; }
    return LRI + m[1] + ' بايت' + PDI + ' (' + LRI + m[2] + PDI + ')';
  }

  /* "example.com: type A, class IN" and the answer form with a trailing addr */
  function recordRow(t) {
    var m = /^(.+?): type ([A-Za-z0-9]+), class (IN|\d+)(, ([\s\S]+))?$/.exec(t);
    if (!m) { return null; }
    var tail = m[4] || '';
    if (tail) {
      var a = /^, addr ([\s\S]+)$/.exec(tail);
      tail = a ? '، العنوان ' + LRI + a[1] + PDI : tail;
    }
    return m[1] + ': النوع ' + LRI + m[2] + PDI + '، الصنف ' + LRI + m[3] + PDI + tail;
  }

  function one(t) {
    var v = t.trim();
    if (!v) { return null; }
    if (Object.prototype.hasOwnProperty.call(EXACT, v)) { return EXACT[v]; }
    var i;
    for (i = 0; i < EXPERT.length; i++) { var m = EXPERT[i][0].exec(v); if (m) { return EXPERT[i][1]; } }
    var d = dataRow(v); if (d) { return d; }
    var r = recordRow(v); if (r) { return r; }
    return null;
  }

  function isAr() {
    return document.documentElement.lang === 'ar' || document.documentElement.classList.contains('ar');
  }

  /* any byte count with its 32-bit word count beside it, alone or inside a bit row:
     "20 bytes (5)", ".... 0101 = طول الترويسة: 20 bytes (5)" */
  function fixCounts(t) {
    return t.replace(/([\d,]+) bytes \((\d+)\)/g, function (m, a, b) {
      return LRI + a + ' بايت' + PDI + ' (' + LRI + b + PDI + ')';
    });
  }

  function node(n) {
    if (!isAr()) { return; }
    if (n.nodeType !== 3) { return; }
    var p = n.parentElement;
    if (!p || !p.closest) { return; }
    if (p.closest('script, style')) { return; }
    if (!p.closest('#tree')) { return; }
    var v = n.nodeValue;
    if (!v || !v.trim()) { return; }
    var isValue = !!(p.classList && p.classList.contains('tv'));
    var out = isValue ? v.trim() : (one(v.trim()) || v.trim());
    out = fixCounts(out);
    if (out === v.trim()) { return; }
    var lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
    n.nodeValue = lead + out + trail;
  }

  function walk(root) {
    if (!root) { return; }
    if (root.nodeType === 3) { node(root); return; }
    if (root.nodeType !== 1) { return; }
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = w.nextNode())) { list.push(n); }
    for (var i = 0; i < list.length; i++) { node(list[i]); }
  }

  function start() {
    var tree = document.getElementById('tree');
    if (tree) { walk(tree); }
    var mo = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'characterData') { node(m.target); }
        else if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) { walk(m.addedNodes[j]); }
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener('tabshark:lang', function () { var t = document.getElementById('tree'); if (t) { walk(t); } });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start); } else { start(); }
})();
