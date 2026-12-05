/* TabShark pack86 - two IPv4 option decoding faults.
   1 An option with an odd data length is read as a 16-bit value, so the byte after the option is
     shown as part of it: option type 5 with length 3 (one data byte) reads "Data 0x7e00", and the
     0x00 belongs to the padding outside the option.
   2 A Record Route / LSRR / SSRR / Timestamp option whose Pointer points past the end of the option
     is shown without comment, with its address or timestamp slots listed as if the pointer were sane.
   This pack trims the data value to the bytes the option really has and flags a pointer that runs
   past the option. */
(function () {
  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function' || TS.__p86) return;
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

  function fixOption(opt) {
    var len = num(opt, 'Length');
    if (len === null || len < 2) return;
    var data = child(opt, /^Data$/);
    if (data) {
      var raw = String(data.value || '');
      if (raw.indexOf('0x') === 0) {
        var ell = raw.charAt(raw.length - 1) === '\u2026';
        var digits = raw.slice(2, ell ? raw.length - 1 : raw.length);
        var want = (len - 2) * 2;
        if (digits.length > want) {
          data.value = '0x' + digits.slice(0, want) + (ell ? '\u2026' : '');
          data.end = data.start + (len - 2);
        }
      }
    }
    var ptr = num(opt, 'Pointer');
    if (ptr !== null && ptr > len) {
      opt.add(t('Pointer check', 'فحص المؤشر'),
        t('Pointer ' + iso(ptr) + ' is past the end of the option (length ' + iso(len) + ')',
          'المؤشر ' + iso(ptr) + ' بعد نهاية الخيار (الطول ' + iso(len) + ')'),
        opt.start + 2, 1, { err: true });
      opt.err = true;
    }
  }

  function check(p, tree) {
    var root = tree && tree.root; if (!root) return;
    for (var i = 0; i < root.children.length; i++) {
      var ip = root.children[i];
      if (!/^Internet Protocol/.test(ip.label)) continue;
      var opts = child(ip, /^Options/); if (!opts) continue;
      for (var j = 0; j < opts.children.length; j++) {
        var o = opts.children[j];
        if (/^(Option |Record Route|Timestamp|Loose Source Route|Strict Source Route|Router Alert)/.test(o.label)) {
          try { fixOption(o); } catch (e) { }
        }
      }
    }
  }

  TS.dissect = function (p, full) {
    var tree = orig.apply(this, arguments);
    try { check(p, tree); } catch (e) { }
    return tree;
  };
  TS.__p86 = true;
  window.__ts86 = { check: check };
})();
