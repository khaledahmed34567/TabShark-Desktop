/* TabShark pack78: the packet list Info column reads Arabic (feature 118).
   118 the Info column is the one place where every row was English in the Arabic build - the text
       a person scans before opening a packet. This pack rewrites it into Arabic for the protocols
       whose info line is a sentence (ARP, DNS, ICMP, and the annotations the dissector adds), and
       leaves every value exactly as it was: addresses, ports, flags, ids, sequence numbers and the
       protocol token itself (ARP, DNS, ICMP, TCP, HTTP, DHCP, SNMP) stay byte-identical.
   The packet list is virtual - rows are rebuilt on scroll - so this rewrites each row as it appears.
   Filtering and Find match the packet metadata, not this text, so they are unaffected.
   No-ops unless the page language is Arabic. */
(function () {
  'use strict';
  if (window.__ts78) { return; }
  window.__ts78 = true;

  /* whole-line rules: the capture of each group is a value and is copied through untouched */
  var RULES = [
    [/^Who has (.+?)\? Tell (.+)$/, 'من يملك $1؟ أخبر $2'],
    [/^Gratuitous ARP for (.+?) \(Request\)$/, 'ARP تلقائي للعنوان $1 (طلب)'],
    [/^Gratuitous ARP: (.+?) announces itself at (.+)$/, 'ARP تلقائي: $1 يعلن نفسه على $2'],
    [/^(.+?) is at (.+)$/, '$1 على $2'],
    [/^ARP opcode (\d+)$/, 'رمز عملية ARP $1'],
    [/^Standard query response (0x[0-9a-fA-F]+) (.*)$/, 'استجابة استعلام $1 $2'],
    [/^Standard query (0x[0-9a-fA-F]+) (.*)$/, 'استعلام $1 $2'],
    [/^Echo \(ping\) request\s+id=(.+?), seq=(.+?), ttl=(.+)$/, 'طلب صدى (ping)  id=$1، seq=$2، ttl=$3'],
    [/^Echo \(ping\) reply\s+id=(.+?), seq=(.+?), ttl=(.+)$/, 'رد صدى (ping)  id=$1، seq=$2، ttl=$3'],
    [/^Redirect to (\S+) \((.+)\)$/, 'إعادة توجيه إلى $1 ($2)'],
    [/^Ethertype (0x[0-9a-fA-F]+), (\d+) bytes of payload$/, 'نوع الإيثرنت $1، $2 بايت من الحمولة'],
    [/^IEEE 802\.3 frame, length (\d+)$/, 'إطار IEEE 802.3، الطول $1'],
    [/^Unsupported link type (\d+)$/, 'نوع وصلة غير مدعوم $1'],
    [/^Fragmented IP protocol \(proto=(.+?), off=(.+?), ID=(.+?)\)$/, 'بروتوكول IP مجزأ (proto=$1، off=$2، ID=$3)'],
    [/^Fragmented IPv6 protocol \(off=(.+?)\)$/, 'بروتوكول IPv6 مجزأ (off=$1)'],
    [/^\[Malformed Packet: (.+?)\]$/, '[حزمة تالفة: $1]']
  ];

  /* phrases that can appear inside a line */
  var PHRASES = [
    ['No such name', 'لا يوجد هذا الاسم'],
    ['[TCP Retransmission]', '[إعادة إرسال TCP]'],
    ['[TCP Fast Retransmission]', '[إعادة إرسال TCP سريعة]'],
    ['[TCP Out-Of-Order]', '[TCP خارج الترتيب]'],
    ['[TCP Previous segment not captured]', '[المقطع السابق غير ملتقط]'],
    ['[TCP Keep-Alive]', '[TCP إبقاء الاتصال]'],
    ['[TCP Dup ACK ', '[TCP إقرار مكرر '],
    ['[TCP ZeroWindow]', '[TCP نافذة صفرية]'],
    ['[Packet size limited during capture]', '[حجم الحزمة محدود أثناء الالتقاط]'],
    ['[IPv4 options: ', '[خيارات IPv4: ']
  ];

  function isAr() { return document.documentElement.lang === 'ar'; }

  /* a Latin token inside an Arabic sentence gets reordered by bidi unless it is isolated */
  function iso(v) { return '\u2066' + v + '\u2069'; }

  function translate(t) {
    if (!t) { return null; }
    var out = t, changed = false;
    for (var i = 0; i < PHRASES.length; i++) {
      if (out.indexOf(PHRASES[i][0]) >= 0) { out = out.split(PHRASES[i][0]).join(PHRASES[i][1]); changed = true; }
    }
    for (var j = 0; j < RULES.length; j++) {
      var m = out.match(RULES[j][0]);
      if (m) {
        var s = RULES[j][1];
        for (var k = 1; k < m.length; k++) { s = s.split('$' + k).join(iso(m[k])); }
        return s;
      }
    }
    return changed ? out : null;
  }

  function setText(cell, text) {
    var nodes = cell.childNodes;
    for (var i = nodes.length - 1; i >= 0; i--) {
      if (nodes[i].nodeType === 3) { nodes[i].nodeValue = text; return true; }
    }
    return false;
  }

  function rowText(cell) {
    var s = '';
    for (var i = 0; i < cell.childNodes.length; i++) {
      if (cell.childNodes[i].nodeType === 3) { s += cell.childNodes[i].nodeValue; }
    }
    return s;
  }

  function fixRow(row) {
    var cell = row.querySelector('.c-info');
    if (!cell) { return; }
    if (!isAr()) {
      var en = row.getAttribute('data-p78en');
      if (en !== null) { setText(cell, en); row.removeAttribute('data-p78en'); cell.removeAttribute('title'); }
      return;
    }
    var cur = rowText(cell);
    if (!cur) { return; }
    if (row.getAttribute('data-p78ar') === cur) { return; }
    var ar = translate(cur);
    if (ar === null) { return; }
    row.setAttribute('data-p78en', cur);
    row.setAttribute('data-p78ar', ar);
    if (setText(cell, ar)) { cell.setAttribute('title', ar); }
  }

  function fixAll() {
    var vrows = document.getElementById('vrows');
    if (!vrows) { return; }
    var rows = vrows.querySelectorAll('.row');
    for (var i = 0; i < rows.length; i++) { fixRow(rows[i]); }
  }

  function boot() {
    var vrows = document.getElementById('vrows');
    if (!vrows) { return; }
    fixAll();
    if (window.MutationObserver) {
      /* the list is virtual: every scroll rebuilds the visible rows */
      new MutationObserver(function (ms) {
        for (var i = 0; i < ms.length; i++) {
          var added = ms[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var a = added[j];
            if (a.nodeType === 1 && a.classList && a.classList.contains('row')) { fixRow(a); }
          }
        }
      }).observe(vrows, { childList: true });
      new MutationObserver(function () { fixAll(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
