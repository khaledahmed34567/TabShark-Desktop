/* TabShark pack73: the file bar chips say what they are (feature 113).
   113 the capture name, format and link type sat in three bare spans, so a screen reader read a
       run of loose values ("test150.pcap pcap us, little-endian, 16.7 KB Ethernet") with no idea
       which was the file name and which the link type. Each chip now carries a spoken label in the
       current language, and the bar itself is named as the capture group.
   No-ops when the file bar is absent. */
(function () {
  'use strict';
  if (window.__ts73) { return; }
  window.__ts73 = true;

  var L = {
    group: ['Capture file', 'ملف الالتقاط'],
    name: ['Capture name: {v}', 'اسم الملف: {v}'],
    format: ['Capture format: {v}', 'صيغة الملف: {v}'],
    link: ['Link type: {v}', 'نوع الوصلة: {v}']
  };
  var MAP = [['fi-name', 'name'], ['fi-format', 'format'], ['fi-link', 'link']];

  function lang() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }
  function tr(k, v) {
    var p = L[k]; if (!p) { return ''; }
    return p[lang() === 'ar' ? 1 : 0].replace('{v}', v == null ? '' : String(v));
  }

  function apply() {
    var bar = document.getElementById('fileinfo');
    if (!bar) { return; }
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', tr('group'));
    MAP.forEach(function (p) {
      var el = document.getElementById(p[0]);
      if (!el) { return; }
      var v = (el.textContent || '').trim();
      if (v) { el.setAttribute('aria-label', tr(p[1], v)); }
      else { el.removeAttribute('aria-label'); }
    });
  }

  function boot() {
    if (!document.getElementById('fileinfo')) { return; }
    apply();
    if (window.MutationObserver) {
      var bar = document.getElementById('fileinfo');
      new MutationObserver(apply).observe(bar, { childList: true, subtree: true, characterData: true });
      new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
