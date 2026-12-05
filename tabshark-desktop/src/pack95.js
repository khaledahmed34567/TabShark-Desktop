/* TabShark pack95 - the MLDv2 record list stops at the end of the message without saying so.
   app.js reads the record count from the ICMPv6 Multicast Listener Report v2 header and then
   walks that many records. When the message carries fewer records than it declares - a capture
   cut short, or a sender that miscounts - the walk simply stops and the tree shows only the
   records it managed to read, while the count field and the packet-list summary still claim the
   declared number. Nothing marks the packet. This pack counts the records that are fully
   present, adds a check row when they fall short, and corrects the summary line. */
(function () {
  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function' || TS.__p95) return;
  var orig = TS.dissect;

  function arabic() {
    if (document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl') return true;
    try { return localStorage.getItem('tabshark.lang') === 'ar' || localStorage.getItem('ts.lang') === 'ar'; } catch (e) { return false; }
  }
  function t(en, ar) { return arabic() ? ar : en; }
  var lastLabel = '';
  function iso(s) { return '\u2066' + s + '\u2069'; }

  /* the ICMPv6 segment of an Ethernet frame: plain, or behind one 802.1Q tag */
  function icmp6At(d) {
    if (!d || d.length < 14) return -1;
    var p = 12, t = (d[p] << 8) | d[p + 1];
    if (t === 0x8100 || t === 0x88a8) { p += 4; t = (d[p] << 8) | d[p + 1]; }
    if (t !== 0x86dd) return -1;
    var ip = p + 2;
    if (d.length < ip + 40 || d[ip + 6] !== 58) return -1;
    var plen = (d[ip + 4] << 8) | d[ip + 5];
    var end = ip + 40 + plen;
    if (end > d.length) end = d.length;
    return { o: ip + 40, end: end };
  }

  function check(pkt, r) {
    var d = pkt && pkt.data, m = r && r.m;
    if (!d || !m) return;
    var at = icmp6At(d);
    if (!at) return;
    var o = at.o, end = at.end;
    if (end - o < 8 || d[o] !== 143) return;
    var cnt = (d[o + 6] << 8) | d[o + 7];
    var p = o + 8, full = 0, cut = false;
    for (var i = 0; i < cnt; i++) {
      if (p + 20 > end) { cut = true; break; }
      var aux = d[p + 1], ns = (d[p + 2] << 8) | d[p + 3];
      var len = 20 + aux * 4 + ns * 16;
      if (p + len > end) { cut = true; break; }
      full++; p += len;
    }
    if (!cut && full === cnt) return;
    /* the summary line is built in the same pass that has no tree, so correct it first */
    if (typeof m.info === 'string' && /Multicast Listener Report v2/.test(m.info)) {
      m.info += t(' - list truncated, ' + full + ' of ' + cnt + ' present',
        ' - \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u0645\u0628\u062a\u0648\u0631\u0629\u060c ' + iso(full + ' \u0645\u0646 ' + cnt) + ' \u0645\u0648\u062c\u0648\u062f');
    }
    m.err = true;
    var root = r.root;
    if (!root || !root.children) return;
    /* the protocol node itself: among the nodes that start exactly at the ICMPv6 header,
       take the shallowest one, so the check lands beside the fields and not inside the type row */
    var n = null, best = 1e9;
    (function walk(node, depth) {
      var kids = node.children || [];
      for (var k = 0; k < kids.length; k++) {
        var c = kids[k];
        if (!(c.start <= o && o < c.end)) continue;
        if (c.start === o && depth < best) { n = c; best = depth; }
        walk(c, depth + 1);
      }
    })(root, 0);
    if (!n) return;
    n.add(t('Record list check', '\u0641\u062d\u0635 \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0633\u062c\u0644\u0627\u062a'),
      t(cnt + (cnt === 1 ? ' record declared, ' : ' records declared, ') + full + ' present' +
        ' - the list ends early',
        iso(cnt) + ' \u0633\u062c\u0644\u0627\u062a \u0645\u0639\u0644\u0646\u0629\u060c ' + iso(full) +
        ' \u0645\u0648\u062c\u0648\u062f - \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u062a\u0646\u062a\u0647\u064a \u0645\u0628\u0643\u0631\u064b\u0627'),
      o + 6, 2, { err: true });
    n.err = true;
    lastLabel = n.label;
  }

  TS.dissect = function (p, full) {
    var r = orig.apply(this, arguments);
    try { check(p, r); } catch (e) { }
    return r;
  };
  TS.__p95 = true;
  window.__ts95 = { check: check, icmp6At: icmp6At, last: function () { return lastLabel; } };
})();
