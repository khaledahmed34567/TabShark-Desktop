/* TabShark pack84 - UDP length against the IP payload.
   app.js's udp() clamps the datagram to the end of the frame and never compares the UDP Length
   field with the length the IP layer says it carries. Two visible wrong answers follow: a datagram
   whose Length field is shorter than the payload silently loses the bytes after it, and a Length
   field longer than the payload is reported at face value while the payload is quietly truncated.
   This pack adds the missing check as a row on the UDP node and says so in the Info column. */
(function () {
  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function' || TS.__p84) return;
  var orig = TS.dissect;

  function arabic() {
    if (document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl') return true;
    try { return localStorage.getItem('tabshark.lang') === 'ar' || localStorage.getItem('ts.lang') === 'ar'; } catch (e) { return false; }
  }
  function t(en, ar) { return arabic() ? ar : en; }
  function iso(n) { return '\u2066' + n + '\u2069'; }

  function child(node, re) {
    for (var i = 0; i < node.children.length; i++) if (re.test(node.children[i].label)) return node.children[i];
    return null;
  }
  function num(node, label) {
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (c.label === label) { var v = parseInt(String(c.value), 10); return isNaN(v) ? null : v; }
    }
    return null;
  }

  function check(p, tree) {
    var root = tree && tree.root; if (!root) return;
    var udp = child(root, /^User Datagram Protocol/); if (!udp) return;
    var ip = child(root, /^Internet Protocol/); if (!ip) return;
    var udpLen = num(udp, 'Length'); if (udpLen === null || udpLen < 8) return;

    var payload = null;
    var total = num(ip, 'Total Length');
    if (total !== null && typeof udp.start === 'number' && typeof ip.start === 'number') payload = total - (udp.start - ip.start);
    else { var pl = num(ip, 'Payload Length'); if (pl !== null) payload = pl; }
    if (payload === null || payload < 8 || payload === udpLen) return;

    var msg, info;
    if (udpLen > payload) {
      var have = payload - 8;
      msg = t('Length ' + iso(udpLen) + ' is longer than the IP payload (' + iso(payload) + ' bytes); only ' + iso(have) + ' bytes are present',
              'الطول ' + iso(udpLen) + ' أطول من حمولة IP (' + iso(payload) + ' بايت)؛ لا يوجد سوى ' + iso(have) + ' بايت');
      info = ' [len ' + udpLen + ' > payload ' + payload + ']';
    } else {
      var extra = payload - udpLen;
      msg = t(iso(extra) + ' bytes follow the datagram and are not part of it (UDP length ' + iso(udpLen) + ', IP payload ' + iso(payload) + ')',
              iso(extra) + ' بايت بعد الحزمة وليست جزءًا منها (طول UDP ' + iso(udpLen) + '، حمولة IP ' + iso(payload) + ')');
      info = ' [' + extra + ' bytes after datagram]';
    }
    udp.add(t('Length check', 'فحص الطول'), msg, udp.start + 4, 2, { err: true });
    if (typeof p.m.info === 'string' && p.m.info.indexOf(info) < 0) { p.m.info += info; redraw(); }
  }

  /* the packet list is drawn from m.info; one deferred redraw puts the marker in front of the reader */
  var pending = false;
  function redraw() {
    if (pending) return;
    pending = true;
    setTimeout(function () {
      pending = false;
      try { if (window.TabSharkInternals && window.TabSharkInternals.renderRows) window.TabSharkInternals.renderRows(); } catch (e) { }
    }, 40);
  }

  TS.dissect = function (p, full) {
    var tree = orig.apply(this, arguments);
    try { check(p, tree); } catch (e) { /* never break the dissector */ }
    return tree;
  };
  TS.__p84 = true;
  window.__ts84 = { check: check };
})();
