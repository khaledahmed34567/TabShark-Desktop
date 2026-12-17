/* TabShark pack89 - HTTP header block read at 8192 bytes without saying so.
   app.js http() builds the header string with lim = Math.min(end, o + 8192). A header block
   longer than 8192 bytes is cut there: every header after the cut is missing from the tree, the
   final line is drawn as a half header with no marker, and the body never gets its File Data row.
   Nothing says the block was cut. This pack adds that note. */
(function () {
  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function' || TS.__p89) return;
  var orig = TS.dissect;
  var CAP = 8192;

  function arabic() {
    if (document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl') return true;
    try { return localStorage.getItem('tabshark.lang') === 'ar' || localStorage.getItem('ts.lang') === 'ar'; } catch (e) { return false; }
  }
  function t(en, ar) { return arabic() ? ar : en; }
  function iso(n) { return '\u2066' + n + '\u2069'; }

  function check(p, tree) {
    var root = tree && tree.root; if (!root) return;
    for (var i = 0; i < root.children.length; i++) {
      var h = root.children[i];
      if (!/^Hypertext Transfer Protocol/.test(h.label)) continue;
      var total = Math.max(0, (h.end || 0) - (h.start || 0));
      if (total <= CAP) continue;
      var last = null, closed = false;
      for (var j = h.children.length - 1; j >= 0; j--) {
        var c = h.children[j];
        if (/^Full request URI$/.test(String(c.label))) continue;
        last = c;
        closed = /\r\n$/.test(String(c.label));
        break;
      }
      if (!last || closed) continue;
      h.add(t('Header block check', 'فحص ترويسة الرسالة'),
        t('Only the first ' + iso(CAP) + ' of ' + iso(total) + ' bytes are read',
          'يُقرأ أول ' + iso(CAP) + ' من أصل ' + iso(total) + ' بايت فقط'),
        h.start, total, { err: true });
      h.err = true;
      if (last) { last.err = true; last.label = String(last.label) + t('  [cut off]', '  [مقطوع]'); }
    }
  }

  TS.dissect = function (p, full) {
    var tree = orig.apply(this, arguments);
    try { check(p, tree); } catch (e) { }
    return tree;
  };
  TS.__p89 = true;
  window.__ts89 = { check: check };
})();
