/* TabShark pack72: the hex pane says which bytes are selected (feature 112).
   112 the selected bytes only ever existed as a CSS class, so a screen reader heard nothing when a
       field was picked. Now the hex pane has a name, and a polite live region reads the selected
       range - offset, length and the bytes themselves - in the current language, every time the
       selection changes from the tree or from a byte click.
   No-ops when the hex pane is absent. */
(function () {
  'use strict';
  if (window.__ts72) { return; }
  window.__ts72 = true;

  var L = {
    pane: ['Hex and ASCII bytes', 'بايتات العرض السداسي عشري'],
    sel: ['Selected bytes: offset {a} to {b}, {n} bytes: {hex}',
          'البايتات المحددة: من الإزاحة {a} إلى {b}، {n} بايت: {hex}'],
    one: ['Selected byte: offset {a}, {hex}', 'البايت المحدد: الإزاحة {a}، {hex}'],
    none: ['No bytes selected', 'لا بايتات محددة']
  };
  var CSS = '.p72-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}';

  function lang() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }
  function tr(k, a) {
    var p = L[k]; if (!p) { return ''; }
    var s = p[lang() === 'ar' ? 1 : 0];
    if (a) { Object.keys(a).forEach(function (x) { s = s.replace('{' + x + '}', a[x]); }); }
    return s;
  }
  function hexEl() { return document.getElementById('hex'); }
  function state() { return window.TabSharkInternals && window.TabSharkInternals.state; }

  function style() {
    if (document.getElementById('p72-style')) { return; }
    var s = document.createElement('style');
    s.id = 'p72-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function live() {
    var el = document.getElementById('p72-live');
    if (!el) {
      el = document.createElement('div');
      el.id = 'p72-live';
      el.className = 'p72-sr';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-atomic', 'true');
      var h = hexEl();
      if (h && h.parentElement) { h.parentElement.appendChild(el); }
      else { document.body.appendChild(el); }
    }
    return el;
  }

  function namePane() {
    var h = hexEl();
    if (!h) { return; }
    var want = tr('pane');
    if (h.getAttribute('aria-label') !== want) { h.setAttribute('aria-label', want); }
    if (h.getAttribute('role') !== 'group') { h.setAttribute('role', 'group'); }
  }

  function describe() {
    var st = state();
    if (!st || st.sel < 0) { return tr('none'); }
    var r = st.range && st.range.sel;
    if (!r || r[1] <= r[0]) { return tr('none'); }
    var p = st.packets[st.sel];
    if (!p || !p.data) { return tr('none'); }
    var a = r[0], b = Math.min(r[1], p.data.length);
    var bytes = [];
    for (var i = a; i < b && i < a + 32; i++) {
      bytes.push((p.data[i] < 16 ? '0' : '') + p.data[i].toString(16));
    }
    var more = (b - a) > 32 ? ' ...' : '';
    if (b - a === 1) { return tr('one', { a: a, hex: bytes.join(' ') }); }
    var cntN = b - a;
    if (lang() === 'ar' && cntN <= 10) {
      return 'البايتات المحددة: من الإزاحة ' + a + ' إلى ' + (b - 1) + '، ' + (cntN === 2 ? 'بايتان' : cntN + ' بايتات') + ': ' + bytes.join(' ') + more;
    }
    return tr('sel', { a: a, b: b - 1, n: cntN, hex: bytes.join(' ') + more });
  }

  function say(msg) {
    var el = live();
    if (el.textContent === msg) { return; }
    el.textContent = '';
    setTimeout(function () { el.textContent = msg; }, 40);
  }

  var pending = false;
  function schedule() {
    if (pending) { return; }
    pending = true;
    requestAnimationFrame(function () {
      pending = false;
      namePane();
      say(describe());
    });
  }

  function boot() {
    style();
    var h = hexEl();
    if (!h) { return; }
    namePane();
    live();
    if (window.MutationObserver) {
      new MutationObserver(schedule).observe(h, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    if (window.MutationObserver) {
      new MutationObserver(function () { namePane(); schedule(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
    h.addEventListener('click', schedule, true);
    h.addEventListener('mouseleave', schedule, true);
    document.addEventListener('keyup', schedule, true);
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
