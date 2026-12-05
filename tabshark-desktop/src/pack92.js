/* TabShark pack92 - ICMPv6 neighbour-discovery option list cut without saying so.
   app.js icmp6Opt() walks the option list with while (p + 8 <= end). An option that declares more
   bytes than the message still holds is drawn as if it were complete and the walk just ends; a
   zero-length option ends the walk; bytes left over at the end are dropped. In every case the tree
   shows a short option list and nothing says anything was left out. This pack adds that note. */
(function () {
  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function' || TS.__p92) return;
  var orig = TS.dissect;

  function arabic() {
    if (document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl') return true;
    try { return localStorage.getItem('tabshark.lang') === 'ar' || localStorage.getItem('ts.lang') === 'ar'; } catch (e) { return false; }
  }
  function t(en, ar) { return arabic() ? ar : en; }
  function iso(n) { return '\u2066' + n + '\u2069'; }
  /* Arabic count agreement: 1 and 2 use the singular and dual words, 3 to 10 the plural, 11 and up the singular again */
  function arB(n) {
    if (n === 1) return 'بايت واحد';
    if (n === 2) return 'بايتان';
    if (n >= 3 && n <= 10) return '\u2066' + n + '\u2069 بايتات';
    return '\u2066' + n + '\u2069 بايت';
  }

  function walk(d, p, end) {
    var res = { overrun: null, zero: false, leftover: 0 };
    while (p + 8 <= end) {
      var len = d[p + 1] * 8;
      if (!len) { res.zero = true; return res; }
      if (p + len > end) { res.overrun = { declared: len, left: end - p }; return res; }
      p += len;
    }
    if (p < end) res.leftover = end - p;
    return res;
  }

  function check(pkt, tree) {
    var root = tree && tree.root; if (!root) return;
    var d = pkt && pkt.data; if (!d) return;
    for (var i = 0; i < root.children.length; i++) {
      var n = root.children[i];
      if (!/^Internet Control Message Protocol v6/.test(n.label)) continue;
      var o = n.start, end = n.end;
      if (!(end > o + 8)) continue;
      var type = d[o];
      var p0 = type === 133 ? o + 8 : type === 134 ? o + 16 : (type === 135 || type === 136) ? o + 24 : -1;
      if (p0 < 0 || p0 > end) continue;
      var r = walk(d, p0, end);
      if (r.overrun) {
        n.add(t('Option list check', 'فحص قائمة الخيارات'),
          t('An option declares ' + iso(r.overrun.declared) + ' bytes but only ' + iso(r.overrun.left) + ' are left',
            'أحد الخيارات يعلن ' + arB(r.overrun.declared) + '، والمتبقي ' + arB(r.overrun.left) + ' فقط'),
          p0, Math.max(0, end - p0), { err: true });
        n.err = true;
      } else if (r.zero) {
        n.add(t('Option list check', 'فحص قائمة الخيارات'),
          t('An option has length ' + iso(0) + ', so the rest of the list is not read',
            'أحد الخيارات طوله ⁦0⁩، لذلك لا تُقرأ بقية القائمة'),
          p0, Math.max(0, end - p0), { err: true });
        n.err = true;
      } else if (r.leftover) {
        n.add(t('Option list check', 'فحص قائمة الخيارات'),
          t(iso(r.leftover) + (r.leftover === 1 ? ' byte is' : ' bytes are') + ' left over after the last option and are not shown',
            (r.leftover === 1 ? 'بقي بايت واحد بعد آخر خيار، وهو غير معروض' : r.leftover === 2 ? 'بقي بايتان بعد آخر خيار، وهما غير معروضين' : 'بقيت ' + arB(r.leftover) + ' بعد آخر خيار، وهي غير معروضة')),
          p0, Math.max(0, end - p0), { err: true });
        n.err = true;
      }
    }
  }

  TS.dissect = function (p, full) {
    var tree = orig.apply(this, arguments);
    try { check(p, tree); } catch (e) { }
    return tree;
  };
  TS.__p92 = true;
  window.__ts92 = { check: check, walk: walk };
})();
