/* TabShark pack88 - DNS sections cut at 64 entries without saying so.
   app.js dns() parses each section with for (i < Math.min(count, 64)), so a message that carries
   more than 64 questions or resource records is drawn with 64 of them and no note: the header row
   says "Answer RRs 70", the Answers node holds 64, and nothing in the tree or the Info line says
   that six are missing. This pack adds that note and marks the section. */
(function () {
  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function' || TS.__p88) return;
  var orig = TS.dissect;
  var CAP = 64;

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

  var PAIRS = [['Questions', /^Queries$/], ['Answer RRs', /^Answers$/], ['Authority RRs', /^Authoritative nameservers$/], ['Additional RRs', /^Additional records$/]];

  function check(p, tree) {
    var root = tree && tree.root; if (!root) return;
    for (var i = 0; i < root.children.length; i++) {
      var dns = root.children[i];
      if (!/^Domain Name System/.test(dns.label)) continue;
      for (var k = 0; k < PAIRS.length; k++) {
        var declared = num(dns, PAIRS[k][0]);
        if (declared === null || declared <= CAP) continue;
        var sec = child(dns, PAIRS[k][1]);
        if (!sec || sec.children.length !== CAP) continue;
        sec.add(t('List check', 'فحص القائمة'),
          t('Only the first ' + iso(CAP) + ' of ' + iso(declared) + ' are listed; the rest are not shown',
            'يُعرض أول ' + iso(CAP) + ' من أصل ' + iso(declared) + ' فقط؛ والباقي غير معروض'),
          sec.start, Math.max(0, sec.end - sec.start), { err: true });
        sec.err = true;
      }
    }
  }

  TS.dissect = function (p, full) {
    var tree = orig.apply(this, arguments);
    try { check(p, tree); } catch (e) { }
    return tree;
  };
  TS.__p88 = true;
  window.__ts88 = { check: check };
})();
