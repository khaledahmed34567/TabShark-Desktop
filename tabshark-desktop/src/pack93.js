/* TabShark pack93 - ARP addresses read at fixed 6/4 offsets whatever the header says.
   app.js arp() reads the sender and target addresses at the Ethernet/IPv4 offsets (6-byte
   hardware, 4-byte protocol) and prints the Hardware size and Protocol size fields it just
   ignored. An ARP that declares any other sizes - a token ring or ATM hardware address, a
   non-IPv4 protocol address - is drawn with wrong addresses and a wrong summary line, with
   nothing saying so. This pack reads the addresses at the declared sizes and marks the row. */
(function () {
  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function' || TS.__p93) return;
  var orig = TS.dissect;

  function arabic() {
    if (document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl') return true;
    try { return localStorage.getItem('tabshark.lang') === 'ar' || localStorage.getItem('ts.lang') === 'ar'; } catch (e) { return false; }
  }
  function t(en, ar) { return arabic() ? ar : en; }
  function hw(bytes) {
    var out = [];
    for (var i = 0; i < bytes.length; i++) out.push((bytes[i] < 16 ? '0' : '') + bytes[i].toString(16));
    return out.join(':');
  }
  function pr(bytes) {
    if (bytes.length === 4) return bytes[0] + '.' + bytes[1] + '.' + bytes[2] + '.' + bytes[3];
    var out = [];
    for (var i = 0; i < bytes.length; i++) out.push((bytes[i] < 16 ? '0' : '') + bytes[i].toString(16));
    return out.join(':');
  }
  function slice(d, p, n) { var a = []; for (var i = 0; i < n && p + i < d.length; i++) a.push(d[p + i]); return a; }

  function check(pkt, tree, m) {
    var d = pkt && pkt.data; if (!d || !m) return;
    var root = tree && tree.root;
    var o = -1;
    if (root) {
      for (var i = 0; i < root.children.length; i++) {
        if (/^Address Resolution Protocol/.test(root.children[i].label)) { o = root.children[i].start; break; }
      }
    }
    if (o < 0 && d.length >= 14 && d[12] === 0x08 && d[13] === 0x06) o = 14;
    if (o < 0 || o + 8 > d.length) return;
    var hlen = d[o + 4], plen = d[o + 5];
    if (hlen === 6 && plen === 4) return;
    if (!hlen || !plen || o + 8 + 2 * hlen + 2 * plen > d.length) return;
    var sha = hw(slice(d, o + 8, hlen)), spa = pr(slice(d, o + 8 + hlen, plen));
    var tha = hw(slice(d, o + 8 + hlen + plen, hlen)), tpa = pr(slice(d, o + 8 + 2 * hlen + plen, plen));
    var op = (d[o + 6] << 8) | d[o + 7];
    m.arp = m.arp || {};
    m.arp.sha = sha; m.arp.spa = spa; m.arp.tha = tha; m.arp.tpa = tpa;
    if (op === 1) m.info = spa === tpa
      ? t('Gratuitous ARP for ', 'ARP مجاني لـ ') + tpa + t(' (Request)', ' (طلب)')
      : t('Who has ', 'من يملك ') + tpa + t('? Tell ', '؟ أخبر ') + spa;
    else if (op === 2) m.info = spa === tpa
      ? t('Gratuitous ARP: ', 'ARP مجاني: ') + spa + t(' announces itself at ', ' يعلن نفسه عند ') + sha
      : spa + t(' is at ', ' موجود على ') + sha;
    if (!root) return;
    var n = null;
    for (var j = 0; j < root.children.length; j++) if (/^Address Resolution Protocol/.test(root.children[j].label)) { n = root.children[j]; break; }
    if (!n) return;
    n.add(t('Address sizes', 'أحجام العناوين'),
      t('Hardware size ' + hlen + ', protocol size ' + plen + ': the addresses below are read at these sizes, not at the usual 6 and 4',
        'حجم العتاد ' + hlen + ' وحجم البروتوكول ' + plen + ': العناوين أدناه مقروءة بهذين الحجمين، لا بالحجمين المعتادين 6 و4'),
      o + 4, 2, { err: true });
    n.add(t('Sender address (by declared size)', 'عنوان المرسل (بالحجم المعلن)'), sha + ' / ' + spa, o + 8, hlen + plen);
    n.add(t('Target address (by declared size)', 'عنوان الهدف (بالحجم المعلن)'), tha + ' / ' + tpa, o + 8 + 2 * hlen + plen, hlen + plen);
    n.err = true;
  }

  TS.dissect = function (p, full) {
    var r = orig.apply(this, arguments);
    try { check(p, r, r && r.m); } catch (e) { }
    return r;
  };
  TS.__p93 = true;
  window.__ts93 = { check: check };
})();
