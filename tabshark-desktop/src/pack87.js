/* TabShark pack87 - IPv4 Timestamp option with bytes left over after the last entry.
   app.js reads timestamp entries in fixed steps (4 bytes for flag 0, 8 bytes for flags 1 and 3) and
   never looks at what remains, so an option whose length is not 4 + n*step shows its entries and
   drops the tail without a word: option length 10 with flag 0 reads "Timestamp 1 = 1234 ms" and the
   two bytes after it disappear. This pack says how many bytes were left over. */
(function () {
  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function' || TS.__p87) return;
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

  function checkOption(o) {
    if (!/^Timestamp/.test(o.label)) return;
    var len = num(o, 'Length'); if (len === null || len < 4) return;
    var flagNode = child(o, /^Flag$/);
    var flag = flagNode ? String(flagNode.value) : '';
    var step = (flag.indexOf('timestamps only') === 0) ? 4 : 8;
    var rest = len - 4;
    var leftover = rest % step;
    if (!leftover) return;
    o.add(t('Length check', 'فحص الطول'),
      t(iso(leftover) + ' bytes left over after the last timestamp entry',
        'بايتات زائدة بعد آخر مدخل طابع زمني: ' + iso(leftover)),
      o.start + 4 + rest - leftover, leftover, { err: true });
    o.err = true;
  }

  function check(p, tree) {
    var root = tree && tree.root; if (!root) return;
    for (var i = 0; i < root.children.length; i++) {
      var ip = root.children[i];
      if (!/^Internet Protocol/.test(ip.label)) continue;
      var opts = child(ip, /^Options/); if (!opts) continue;
      for (var j = 0; j < opts.children.length; j++) { try { checkOption(opts.children[j]); } catch (e) { } }
    }
  }

  TS.dissect = function (p, full) {
    var tree = orig.apply(this, arguments);
    try { check(p, tree); } catch (e) { }
    return tree;
  };
  TS.__p87 = true;
  window.__ts87 = { check: check };
})();
