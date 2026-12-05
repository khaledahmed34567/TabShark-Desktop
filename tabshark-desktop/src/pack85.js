/* TabShark pack85 - a TLS record whose Length field runs past the end of the segment.
   app.js tls() clamps every record to the end of the segment with Math.min(p + 5 + len, end) and
   never compares the two, so a record that declares more bytes than the segment carries is drawn
   as if it were whole: "Length 500" sits beside "Encrypted Application Data 55 bytes" with no
   warning, and the packet's Info line reads "Application Data" as if nothing were missing.
   This pack marks the record and says how many bytes are actually there. */
(function () {
  var TS = window.TabShark;
  if (!TS || typeof TS.dissect !== 'function' || TS.__p85) return;
  var orig = TS.dissect;

  function arabic() {
    if (document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl') return true;
    try { return localStorage.getItem('tabshark.lang') === 'ar' || localStorage.getItem('ts.lang') === 'ar'; } catch (e) { return false; }
  }
  function t(en, ar) { return arabic() ? ar : en; }
  function iso(n) { return '\u2066' + n + '\u2069'; }
  function num(node, label) {
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (c.label === label) { var v = parseInt(String(c.value), 10); return isNaN(v) ? null : v; }
    }
    return null;
  }

  function check(p, tree) {
    var root = tree && tree.root; if (!root) return;
    var worst = null;
    for (var i = 0; i < root.children.length; i++) {
      var rec = root.children[i];
      if (!/Record Layer/.test(rec.label)) continue;
      var declared = num(rec, 'Length');
      if (declared === null) continue;
      var present = rec.end - rec.start - 5;
      if (present < 0) present = 0;
      if (declared <= present) continue;
      var msg = t('Record is cut short: Length ' + iso(declared) + ' but only ' + iso(present) + ' bytes are in this segment',
                  'السجل مبتور: الطول ' + iso(declared) + ' ولكن يوجد ' + iso(present) + ' بايت فقط في هذه القطعة');
      rec.add(t('Length check', 'فحص الطول'), msg, rec.start + 3, 2, { err: true });
      rec.err = true;
      if (!worst || present < worst.present) worst = { declared: declared, present: present };
    }
    if (worst && typeof p.m.info === 'string') {
      var mark = ' [record cut: ' + worst.present + ' of ' + worst.declared + ' bytes]';
      if (p.m.info.indexOf('[record cut:') < 0) { p.m.info += mark; redraw(); }
    }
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
  TS.__p85 = true;
  window.__ts85 = { check: check };
})();
