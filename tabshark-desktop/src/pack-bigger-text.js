/* TabShark pack 64 (web + desktop): bigger text for reading dense tables.
   A packet table is small type by design, and on a laptop screen, or for anyone reading Arabic at
   the end of a long day, it is smaller than it should be. This gives three sizes - normal, larger,
   largest - applied to the whole app and remembered on this device. It changes nothing about the
   data or the layout logic: it scales what is already drawn. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var KEY = 'tabshark.zoom';
  var LEVELS = [{ id: 'normal', zoom: 1, label: 'Normal size' }, { id: 'large', zoom: 1.15, label: 'Larger' }, { id: 'largest', zoom: 1.3, label: 'Largest' }];
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function byId(id) { return LEVELS.filter(function (l) { return l.id === id; })[0] || LEVELS[0]; }

  T.levels = function () { return LEVELS.map(function (l) { return { id: l.id, zoom: l.zoom, label: l.label }; }); };

  /* the stored level, or normal when nothing is stored or the value is junk */
  T.stored = function () {
    var id;
    try { id = localStorage.getItem(KEY); } catch (e) { return 'normal'; }
    return LEVELS.filter(function (l) { return l.id === id; }).length ? id : 'normal';
  };

  /* apply to the whole document and remember it; returns the level that was applied */
  T.apply = function (id) {
    var l = byId(id);
    try {
      var root = document.documentElement;
      root.style.zoom = l.zoom === 1 ? '' : String(l.zoom);
      localStorage.setItem(KEY, l.id);
    } catch (e) { /* a blocked store still lets the size apply for this session */ }
    return l.id;
  };

  T.render = function () {
    var cur = T.stored();
    var h = '<p class="note">' + esc(tr('Scales the whole app so a dense packet table is easier to read. The choice is remembered on this device.')) + '</p>';
    h += '<p><b>' + esc(tr('Current size')) + ':</b> ' + esc(tr(byId(cur).label)) + '</p>';
    h += '<p>' + LEVELS.map(function (l) {
      return '<button class="btn' + (l.id === cur ? '' : ' ghost') + ' sm" type="button" data-zm="' + l.id + '">' + esc(tr(l.label)) + ' ' + FSI + Math.round(l.zoom * 100) + '%' + PDI + '</button>';
    }).join(' ') + '</p>';
    h += '<p class="note">' + esc(tr('Everything else stays where it is: this only changes how large the same screen is drawn.')) + '</p>';
    return h;
  };

  window.TabSharkPack64 = T;
  T.apply(T.stored());   /* a reader who chose larger text keeps it next time */

  var TB = window.TabSharkToolbox; if (!TB) return;
  TB.addAR({
    'Bigger text': 'نص أكبر',
    'Scales the whole app so a dense packet table is easier to read. The choice is remembered on this device.': 'تكبّر التطبيق كله لتسهيل قراءة جدول الحزم الكثيف. يُحفظ الاختيار على هذا الجهاز.',
    'Current size': 'الحجم الحالي', 'Normal size': 'الحجم العادي', 'Larger': 'أكبر', 'Largest': 'الأكبر',
    'Everything else stays where it is: this only changes how large the same screen is drawn.': 'كل شيء آخر يبقى في مكانه: هذا يغيّر فقط حجم رسم الشاشة نفسها.'
  });
  TB.register({ id: 'bigtext', g: 'h', n: 'Bigger text', form: [], out: function () { return T.render(); } });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-zm]');
    if (!b) return;
    T.apply(b.getAttribute('data-zm'));
    var main = b.closest('.xtbmain') || document;
    var out = main.querySelector('.xtbout');
    if (out) out.innerHTML = T.render();
  });
})();
