/* TabShark pack77: the SNMP layer decodes its variable bindings (feature 117).
   117 the SNMP layer stopped at version, community, PDU type and request ID, so the object
       identifiers and values an SNMP packet exists to carry were only visible in the hex pane.
       This pack parses the BER inside the SNMP message and adds the error status, the error index
       and one row per variable binding - object identifier and decoded value - to the tree.
   Values are decoded, never invented: an unreadable value shows as hex. No-ops when no SNMP. */
(function () {
  'use strict';
  if (window.__ts77) { return; }
  window.__ts77 = true;

  var AR = {
    'Error status': 'حالة الخطأ',
    'Error index': 'مؤشر الخطأ'
  };
  var AR_PREFIX = [
    [/^Variable bindings \((\d+)\)$/, 'المتغيرات المرتبطة ($1)'],
    [/^Object identifier: (.+)$/, 'مُعرِّف الكائن: $1'],
    [/^Value( \(.*\))?$/, 'القيمة$1']
  ];

  function isAr() { return document.documentElement.lang === 'ar'; }

  /* ---- BER ---- */
  function tlv(d, p, end) {
    if (p + 2 > end) { return null; }
    var tag = d[p], l = d[p + 1], hdr = 2;
    if (l & 0x80) {
      var n = l & 0x7f;
      if (n === 0 || n > 4 || p + 2 + n > end) { return null; }
      l = 0;
      for (var i = 0; i < n; i++) { l = (l << 8) | d[p + 2 + i]; }
      hdr = 2 + n;
    }
    if (p + hdr + l > end) { return null; }
    return { tag: tag, start: p, vstart: p + hdr, vend: p + hdr + l, next: p + hdr + l };
  }
  function intOf(d, t) {
    var v = 0, neg = d[t.vstart] & 0x80;
    for (var i = t.vstart; i < t.vend; i++) { v = (v * 256) + d[i]; }
    if (neg) { v -= Math.pow(256, t.vend - t.vstart); }
    return v;
  }
  function strOf(d, t) {
    var s = '';
    for (var i = t.vstart; i < t.vend; i++) { s += String.fromCharCode(d[i]); }
    return s;
  }
  function printable(s) { return s.length > 0 && /^[\x20-\x7e]*$/.test(s); }
  function hexOf(d, t) {
    var o = [];
    for (var i = t.vstart; i < t.vend; i++) { o.push((d[i] < 16 ? '0' : '') + d[i].toString(16)); }
    return o.join(' ');
  }
  function oidOf(d, t) {
    if (t.vend <= t.vstart) { return ''; }
    var parts = [Math.floor(d[t.vstart] / 40), d[t.vstart] % 40], v = 0;
    for (var i = t.vstart + 1; i < t.vend; i++) {
      v = (v << 7) | (d[i] & 0x7f);
      if (!(d[i] & 0x80)) { parts.push(v); v = 0; }
    }
    return parts.join('.');
  }
  var TICKS = function (n) {
    var s = Math.floor(n / 100), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    return n + ' (' + (d ? d + 'd ' : '') + h + 'h ' + m + 'm ' + (s % 60) + 's)';
  };
  function valueOf(d, t) {
    switch (t.tag) {
      case 0x02: return String(intOf(d, t));
      case 0x04: { var s = strOf(d, t); return printable(s) ? s : hexOf(d, t); }
      case 0x05: return 'NULL';
      case 0x06: return oidOf(d, t);
      case 0x40: return [d[t.vstart], d[t.vstart + 1], d[t.vstart + 2], d[t.vstart + 3]].join('.');
      case 0x41: case 0x42: case 0x46: return String(intOf(d, t));
      case 0x43: return TICKS(intOf(d, t));
      default: return hexOf(d, t);
    }
  }

  var PDUS = { 0xa0: 'GetRequest', 0xa1: 'GetNextRequest', 0xa2: 'Response', 0xa3: 'SetRequest',
               0xa4: 'Trap', 0xa5: 'GetBulkRequest', 0xa6: 'InformRequest', 0xa7: 'Trapv2', 0xa8: 'Report' };

  function findSnmp(node) {
    if (!node || !node.children) { return null; }
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (c.label && c.label.indexOf('Simple Network Management Protocol') === 0) { return c; }
      var f = findSnmp(c);
      if (f) { return f; }
    }
    return null;
  }

  /* Another dissector may already decode the varbind list - the desktop build does. If the SNMP
     layer already carries varbind rows, stand down instead of adding the list a second time. */
  /* the desktop build labels the group "Variable bindings (3)" and gives each binding as the bare
     object identifier, so the primary test is a case-insensitive prefix match on that label */
  var VB_PREFIX = /^\s*variable\s+bindings/i;
  var VB_LIKE = /variable[- ]?bind|object (identifier|id|name)|varbind/i;

  function alreadyDecoded(sn) {
    if (!sn || !sn.children) { return false; }
    for (var i = 0; i < sn.children.length; i++) {
      var l = sn.children[i].label || '';
      if (VB_PREFIX.test(l) || VB_LIKE.test(l)) { return true; }
      if (sn.children[i].children && sn.children[i].children.length) {
        for (var j = 0; j < sn.children[i].children.length; j++) {
          if (VB_LIKE.test(sn.children[i].children[j].label || '')) { return true; }
        }
      }
    }
    return false;
  }

  function enrich(pkt, res) {
    if (!res || !res.m || !res.m.snmp || !res.root || !pkt || !pkt.data) { return; }
    var d = pkt.data, sn = findSnmp(res.root);
    if (!sn) { return; }
    if (alreadyDecoded(sn)) { window.__ts77StoodDown = true; return; }
    window.__ts77StoodDown = false;
    var seq = tlv(d, sn.start, sn.end);
    if (!seq || seq.tag !== 0x30) { return; }
    var ver = tlv(d, seq.vstart, seq.vend);
    if (!ver) { return; }
    var com = tlv(d, ver.next, seq.vend);
    if (!com || com.tag !== 0x04) { return; }   /* v3: no readable community, leave it alone */
    var pdu = tlv(d, com.next, seq.vend);
    if (!pdu) { return; }
    var rid = tlv(d, pdu.vstart, pdu.vend);
    if (!rid) { return; }
    var err = tlv(d, rid.next, pdu.vend), idx = err ? tlv(d, err.next, pdu.vend) : null;
    var vbl = idx ? tlv(d, idx.next, pdu.vend) : null;
    if (err && err.tag === 0x02) {
      sn.add('Error status', String(intOf(d, err)), err.start, err.vend - err.start);
    }
    if (idx && idx.tag === 0x02) {
      sn.add('Error index', String(intOf(d, idx)), idx.start, idx.vend - idx.start);
    }
    if (!vbl || vbl.tag !== 0x30) { return; }
    var rows = [], p = vbl.vstart;
    while (p < vbl.vend) {
      var vb = tlv(d, p, vbl.vend);
      if (!vb) { break; }
      p = vb.next;
      if (vb.tag !== 0x30) { continue; }
      var o = tlv(d, vb.vstart, vb.vend);
      if (!o) { continue; }
      var val = tlv(d, o.next, vb.vend);
      rows.push({ oid: oidOf(d, o), val: val ? valueOf(d, val) : '', start: vb.start, len: vb.vend - vb.start });
    }
    if (!rows.length) { return; }
    var box = sn.add('Variable bindings (' + rows.length + ')', '', vbl.start, vbl.vend - vbl.start);
    for (var k = 0; k < rows.length; k++) {
      var r = box.add('Object identifier: ' + rows[k].oid, rows[k].val, rows[k].start, rows[k].len);
      r.snmpVb = true;
    }
  }

  /* test hook: lets the test drive the stand-down path with a tree that already has varbind rows */
  window.__ts77Enrich = enrich;

  function install() {
    var T = window.TabShark;
    if (!T || !T.dissect || T.dissect.__p77) { return; }
    var orig = T.dissect;
    var wrapped = function (pkt, tree) {
      var res = orig.apply(this, arguments);
      try { if (tree) { enrich(pkt, res); } } catch (e) { /* a broken SNMP message must not break the tree */ }
      return res;
    };
    wrapped.__p77 = true;
    T.dissect = wrapped;
  }

  /* ---- Arabic labels for the new rows ---- */
  function arText(t) {
    if (AR[t]) { return AR[t]; }
    for (var i = 0; i < AR_PREFIX.length; i++) {
      var m = t.match(AR_PREFIX[i][0]);
      if (m) {
        var out = AR_PREFIX[i][1];
        for (var k = 1; k < m.length; k++) { out = out.replace('$' + k, m[k]); }
        return out;
      }
    }
    return null;
  }

  function walk() {
    if (!isAr()) { return; }
    var els = document.querySelectorAll('#tree .tl');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var cur = (el.textContent || '').trim();
      if (!cur || el.getAttribute('data-p77-ar') === cur) { continue; }
      var ar = arText(cur);
      if (ar === null) { continue; }
      el.setAttribute('data-p77', cur);
      el.setAttribute('data-p77-ar', ar);
      el.textContent = ar;
    }
  }

  function boot() {
    install();
    var tree = document.getElementById('tree');
    if (!tree) { return; }
    walk();
    if (window.MutationObserver) {
      new MutationObserver(function () { walk(); }).observe(tree, { childList: true, subtree: true });
      new MutationObserver(function () { walk(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
