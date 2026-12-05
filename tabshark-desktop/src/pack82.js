/* TabShark pack82: QUIC and HTTP/3 (feature 120).
   HTTP/3 rides on QUIC, and QUIC keeps its header in the clear: the version, the packet type,
   the connection IDs and the short header's spin bit. The dissector already reads those, but
   five things about it were wrong or missing:
     1 a Version Negotiation packet was listed as "QUIC type 0" and never named as such;
     2 the versions a server offered in that message were not shown at all;
     3 a draft-version packet was listed as "type 0" because only v1 and v2 had a type table;
     4 a Retry packet did not show its token length or its integrity tag;
     5 a random UDP payload whose first byte had the high bit set was claimed as QUIC even when
       its version was nothing QUIC has ever used.
   The pack corrects those in the packet list and the protocol tree, and adds one toolbox tool
   that puts the packets back into connections: one row per connection with its version, the
   packet types seen, whether the handshake completed, and any Retry or version negotiation.
   No key is added to the shared dictionary and no other packet text changes. */
(function () {
  'use strict';
  if (window.__ts82) { return; }
  window.__ts82 = true;

  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function') { return; }

  var TYPE = ['Initial', '0-RTT', 'Handshake', 'Retry'];

  function versionName(v) {
    v = v >>> 0;
    if (v === 1) { return 'QUIC v1'; }
    if (v === 0x6b3343cf) { return 'QUIC v2'; }
    if (((v & 0xffffff00) >>> 0) === 0xff000000) { return 'draft-' + (v & 0xff); }
    return 'version 0x' + ('0000000' + v.toString(16)).slice(-8);
  }
  function knownVersion(v) {
    v = v >>> 0;
    return v === 1 || v === 0x6b3343cf || ((v & 0xffffff00) >>> 0) === 0xff000000;
  }

  /* the packet type a long header carries: v1, v2 and the drafts all use the same four codes */
  function typeName(v, b0) {
    if ((v >>> 0) === 0) { return 'Version Negotiation'; }
    if (!knownVersion(v)) { return 'type ' + ((b0 >> 4) & 3); }
    return TYPE[(b0 >> 4) & 3];
  }

  /* the dissector keeps the QUIC header offset to itself, so the first byte is found again the
     same way it was found the first time: link layer, then IP, then the eight UDP bytes */
  function quicOffset(p) {
    var d = p.data, o, et, guard = 0;
    if (!d || d.length < 28) { return -1; }
    if (p.link === 1) {
      o = 14; et = (d[12] << 8) | d[13];
      while ((et === 0x8100 || et === 0x88a8 || et === 0x9100) && guard++ < 3) { et = (d[o + 2] << 8) | d[o + 3]; o += 4; }
      if (et !== 0x0800 && et !== 0x86dd) { return -1; }
    } else if (p.link === 101 || p.link === 228 || p.link === 12 || p.link === 14 || p.link === 229) {
      o = 0;
    } else { return -1; }
    var v = d[o] >> 4;
    if (v === 4) { o += (d[o] & 15) * 4; }
    else if (v === 6) { o += 40; }
    else { return -1; }
    return o + 8;
  }

  function qvarint(d, o, end) {
    if (o >= end) { return null; }
    var len = 1 << (d[o] >> 6);
    if (o + len > end) { return null; }
    var v = d[o] & 0x3f, i;
    for (i = 1; i < len; i++) { v = v * 256 + d[o + i]; }
    return { v: v, len: len };
  }

  /* the QUIC layer's own labels and flag values in Arabic. Only the QUIC node is touched, so no
     other layer's labels move; protocol identifiers (versions, packet type names, connection IDs)
     stay in their own spelling in both languages, the way TCP flag names do. */
  var LRI = '\u2066', PDI = '\u2069';
  var AR_LABEL = {
    'Header form': 'شكل الترويسة',
    'Fixed bit': 'البت الثابت',
    'Packet type': 'نوع الحزمة',
    'Destination connection ID length': 'طول معرّف اتصال الوجهة',
    'Destination connection ID': 'معرّف اتصال الوجهة',
    'Source connection ID length': 'طول معرّف اتصال المصدر',
    'Source connection ID': 'معرّف اتصال المصدر',
    'Token length': 'طول الرمز',
    'Length': 'الطول',
    'Packet number length': 'طول رقم الحزمة',
    'Spin bit': 'بت الدوران',
    'Key phase': 'طور المفتاح',
    'Retry token length': 'طول رمز إعادة المحاولة',
    'Retry integrity tag': 'بصمة سلامة إعادة المحاولة',
    'Note': 'ملاحظة'
  };
  var AR_VALUE = {
    'Long header (1)': 'ترويسة طويلة (' + LRI + '1' + PDI + ')',
    'Short header (0)': 'ترويسة قصيرة (' + LRI + '0' + PDI + ')',
    'Set': 'مضبوطة',
    'Not set (Version Negotiation)': 'غير مضبوطة (تفاوض إصدار)',
    'Not set (not QUIC)': 'غير مضبوطة (ليست QUIC)',
    'Version Negotiation (0x00000000)': 'تفاوض إصدار (' + LRI + '0x00000000' + PDI + ')',
    'No known QUIC version in this packet - it may not be QUIC at all': 'لا إصدار QUIC معروف في هذه الحزمة، وقد لا تكون QUIC أصلاً'
  };
  function arabic() { return document.documentElement.lang === 'ar'; }
  function arabize(node) {
    var i, c;
    for (i = 0; i < node.children.length; i++) {
      c = node.children[i];
      if (AR_LABEL[c.label]) { c.label = AR_LABEL[c.label]; }
      else if (/^Supported versions \(\d+\)$/.test(c.label)) {
        c.label = 'الإصدارات المدعومة (' + LRI + c.label.replace(/[^0-9]/g, '') + PDI + ')';
      }
      if (AR_VALUE[c.value]) { c.value = AR_VALUE[c.value]; }
      arabize(c);
    }
  }

  function kids(node, label) {
    for (var i = 0; i < node.children.length; i++) { if (node.children[i].label === label) { return node.children[i]; } }
    return null;
  }

  function fixTree(tree, q, d, info) {
    var node = null, i;
    for (i = 0; i < tree.children.length; i++) { if (tree.children[i].label === 'QUIC') { node = tree.children[i]; break; } }
    if (!node) { return; }
    var pt = kids(node, 'Packet type');
    var fixed = kids(node, 'Fixed bit');
    var ver = kids(node, 'Version');
    if (q.vn) {
      node.children = node.children.filter(function (c) { return c.label !== 'Length' && c.label !== 'Packet number length'; });
      if (fixed) { fixed.value = 'Not set (Version Negotiation)'; }
      if (pt) { pt.value = 'Version Negotiation'; }
      if (ver) { ver.value = 'Version Negotiation (0x00000000)'; }
      var last = kids(node, 'Source connection ID') || kids(node, 'Source connection ID length');
      var at = last ? last.end : node.start;
      var n = Math.max(0, Math.floor((node.end - at) / 4));
      var list = node.add('Supported versions (' + n + ')', '', at, node.end - at);
      for (i = 0; i < n; i++) {
        var v = ((d[at + i * 4] << 24) | (d[at + i * 4 + 1] << 16) | (d[at + i * 4 + 2] << 8) | d[at + i * 4 + 3]) >>> 0;
        list.add(versionName(v) + ' (0x' + ('0000000' + v.toString(16)).slice(-8) + ')', '', at + i * 4, 4);
      }
      return;
    }
    if (pt && q.long && pt.value !== q.type) { pt.value = q.type; }
    if (q.draft && q.type !== 'Retry') {
      var sc0 = kids(node, 'Source connection ID') || kids(node, 'Source connection ID length');
      var at0 = sc0 ? sc0.end : node.start;
      node.children = node.children.filter(function (c) { return c.label !== 'Length' && c.label !== 'Packet number length'; });
      if (q.type === 'Initial') {
        var tk = qvarint(d, at0, node.end);
        if (tk) { node.add('Token length', tk.v, at0, tk.len); at0 += tk.len + tk.v; }
      }
      var ln0 = qvarint(d, at0, node.end);
      if (ln0) { node.add('Length', ln0.v, at0, ln0.len); at0 += ln0.len; }
      if (at0 < node.end) { node.add('Packet number length', ((d[at0] & 3) + 1) + ' bytes', at0, 1); }
    }
    if (!knownVersion(q.version)) {
      node.children = node.children.filter(function (c) { return c.label !== 'Length' && c.label !== 'Packet number length'; });
      node.add('Note', 'No known QUIC version in this packet - it may not be QUIC at all', node.start, node.end - node.start);
      return;
    }
    if (q.type === 'Retry') {
      node.children = node.children.filter(function (c) { return c.label !== 'Length' && c.label !== 'Packet number length'; });
      var scid = kids(node, 'Source connection ID') || kids(node, 'Source connection ID length');
      var from = scid ? scid.end : node.start;
      var tokenLen = Math.max(0, (node.end - from) - 16);
      if (tokenLen) { node.add('Retry token length', tokenLen, from, tokenLen); }
      node.add('Retry integrity tag', '16 bytes', node.end - 16, 16);
    }
  }

  /* the correction runs for every packet, tree or no tree: the packet list reads m.info */
  var orig = TS.dissect;
  TS.dissect = function (pkt, tree) {
    var r = orig.apply(this, arguments);
    try {
      var m = r && r.m, q = m && m.quic;
      if (q) {
        q.vn = !!q.long && (q.version >>> 0) === 0;
        q.draft = !!q.long && (((q.version & 0xffffff00) >>> 0) === 0xff000000);
        q.known = q.long ? knownVersion(q.version) : true;
        if (q.long) {
          var off = quicOffset(pkt);
          q.type = typeName(q.version, off >= 0 && off < pkt.data.length ? pkt.data[off] : 0);
        }
        if (q.long && !q.known && !q.vn) {
          m.info = 'QUIC? ' + versionName(q.version) + ' (no known QUIC version), DCID ' + (q.dcid || '-');
        } else if (q.vn) {
          m.info = 'QUIC Version Negotiation, DCID ' + (q.dcid || '-') + (q.scid ? ', SCID ' + q.scid : '');
        } else if (q.type) {
          m.info = 'QUIC ' + q.type + ', ' + versionName(q.version) + ', DCID ' + (q.dcid || '-') + (q.scid ? ', SCID ' + q.scid : '');
        }
        if (tree) {
          fixTree(r.root, q, pkt.data, m.info);
          if (arabic()) {
            for (var i = 0; i < r.root.children.length; i++) {
              if (r.root.children[i].label === 'QUIC') { arabize(r.root.children[i]); break; }
            }
          }
        }
      }
    } catch (e) { /* a packet the fix cannot read keeps the dissector's own text */ }
    return r;
  };

  /* ------------------------------- toolbox tool ------------------------------ */
  var KIT = window.TabSharkKit, TB = window.TabSharkToolbox;
  if (!KIT || !TB) { return; }
  var t = TB.t;

  function flowKey(m) {
    var a = (m.ipSrc || '?') + ':' + (m.sp === undefined ? '' : m.sp);
    var b = (m.ipDst || '?') + ':' + (m.dp === undefined ? '' : m.dp);
    return a < b ? a + '|' + b : b + '|' + a;
  }

  var T = {};
  T.quic = function (P) {
    var flows = {}, order = [], odd = 0, i, p, m, q, e;
    for (i = 0; i < P.length; i++) {
      p = P[i]; m = p.m || {}; q = m.quic;
      if (!q) { continue; }
      if (q.long && !q.vn && !q.known) { odd++; continue; }
      var key = flowKey(m);
      e = flows[key];
      if (!e) {
        e = flows[key] = { key: key, client: null, server: null, versions: [], types: {}, packets: 0, first: i, retry: false, vn: false, token: false };
        order.push(e);
      }
      e.packets++;
      if (!e.client) {
        /* the first packet of a connection comes from the client unless it is a server reply */
        var serverFirst = (m.sp === 443 || m.dp !== 443 && m.sp > m.dp);
        e.client = serverFirst ? { ip: m.ipDst, port: m.dp } : { ip: m.ipSrc, port: m.sp };
        e.server = serverFirst ? { ip: m.ipSrc, port: m.sp } : { ip: m.ipDst, port: m.dp };
      }
      var ty = q.vn ? 'Version Negotiation' : (q.long ? q.type : '1-RTT');
      e.types[ty] = (e.types[ty] || 0) + 1;
      if (ty === 'Retry') { e.retry = true; }
      if (ty === 'Version Negotiation') { e.vn = true; }
      if (ty === 'Initial' && q.tokenLen) { e.token = true; }
      if (q.long && q.version && !q.vn) {
        var vn = versionName(q.version);
        if (e.versions.indexOf(vn) < 0) { e.versions.push(vn); }
      }
    }

    var rows = order.map(function (c) {
      var seen = Object.keys(c.types);
      var order2 = ['Initial', '0-RTT', 'Handshake', 'Retry', 'Version Negotiation', '1-RTT'];
      seen.sort(function (a, b) { return order2.indexOf(a) - order2.indexOf(b); });
      var state;
      if (c.types['1-RTT'] && c.types.Handshake) { state = 'established'; }
      else if (c.types.Handshake) { state = 'handshake in progress'; }
      else if (c.types['1-RTT']) { state = 'already running'; }
      else if (c.retry) { state = 'retried, no handshake'; }
      else { state = 'no handshake'; }
      var notes = [];
      if (c.retry) { notes.push('Retry'); }
      if (c.vn) { notes.push('Version Negotiation'); }
      if (c.token) { notes.push('token in Initial'); }
      var at = c.first;
      return {
        c: [c.client.ip + ':' + c.client.port + ' \u2192 ' + c.server.ip + ':' + c.server.port,
            c.versions.length ? c.versions.join(', ') : '\u2014',
            c.packets, seen.join(', '), state, notes.length ? notes.join(', ') : '\u2014'],
        idx: at, no: P[at] ? P[at].no : 0
      };
    });
    var established = rows.filter(function (r) { return r.c[4] === 'established'; }).length;
    var sum = [['QUIC connections', rows.length], ['Handshake completed', established]];
    if (odd) { sum.push(['Packets that only looked like QUIC', odd]); }
    return {
      rows: rows,
      sum: sum,
      emptyNote: 'No QUIC packet in this capture.'
    };
  };

  window.TabSharkPack82 = T;

  KIT.define({
    id: 'p82quic',
    n: 'QUIC and HTTP/3',
    ar: '\u2066QUIC\u2069 و\u2066HTTP/3\u2069',
    cols: ['Connection', 'Version', 'Packets', 'Packet types', 'Handshake', 'Notes'],
    desc: 'HTTP/3 runs on QUIC, and a QUIC header is not encrypted: the version, the packet type and the connection IDs are readable. One row per connection, with the version it settled on, the packet types seen, whether 1-RTT data followed the handshake, and any Retry or version negotiation.',
    descAr: 'يعمل HTTP/3 فوق QUIC، وترويسة QUIC غير مشفرة: الإصدار ونوع الحزمة ومعرّفات الاتصال كلها مقروءة. صف لكل اتصال، مع الإصدار الذي استقر عليه، وأنواع الحزم التي ظهرت، وهل تبع بيانات 1-RTT المصافحة، وأي إعادة محاولة أو تفاوض إصدار.',
    tr: {
      'Connection': 'الاتصال',
      'Version': 'الإصدار',
      'Packets': 'الحزم',
      'Packet types': 'أنواع الحزم',
      'Handshake': 'المصافحة',
      'Notes': 'ملاحظات',
      'established': 'مكتملة',
      'handshake in progress': 'جارية',
      'already running': 'قائمة قبل بدء الالتقاط',
      'retried, no handshake': 'أُعيدت المحاولة، بلا مصافحة',
      'no handshake': 'لا مصافحة',
      'Retry': 'إعادة محاولة',
      'Version Negotiation': 'تفاوض إصدار',
      'token in Initial': 'رمز في حزمة البداية',
      'Retry, Version Negotiation': 'إعادة محاولة، تفاوض إصدار',
      'Retry, token in Initial': 'إعادة محاولة، رمز في حزمة البداية',
      'Version Negotiation, token in Initial': 'تفاوض إصدار، رمز في حزمة البداية',
      'Retry, Version Negotiation, token in Initial': 'إعادة محاولة، تفاوض إصدار، رمز في حزمة البداية',
      'QUIC connections': 'اتصالات QUIC',
      'Handshake completed': 'مصافحة مكتملة',
      'Packets that only looked like QUIC': 'حزم بدت كأنها QUIC فقط',
      'No QUIC packet in this capture.': 'لا حزمة QUIC في هذا الالتقاط.'
    },
    fn: T.quic
  });
})();
