/* TabShark desktop: connects the page to the native shell.
   Does nothing in a normal browser (window.tabshark is only set by preload.js). */
(function () {
  'use strict';
  var bridge = window.tabshark, app = window.TabSharkApp;
  if (!bridge || !app) return;
  document.documentElement.classList.add('desktop');

  function toArrayBuffer(u8) { return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); }

  /* a capture opened from the OS, the dialog, a double-click or the command line */
  bridge.onFileOpened(function (p) { app.loadBuffer(toArrayBuffer(p.data), p.name); });

  /* replace the browser file picker with the native dialog */
  ['btn-open', 'drop-target'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', function (e) { e.preventDefault(); e.stopImmediatePropagation(); bridge.openFile(); }, true);
  });
  var drop = document.getElementById('drop-target');
  if (drop) drop.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); bridge.openFile(); }
  }, true);

  /* application menu */
  bridge.onMenu(function (action) {
    if (action === 'sample') app.loadSample();
    else if (action === 'close') app.closeCapture();
    else if (action === 'help') { var b = document.getElementById('btn-help'); if (b) b.click(); }
  });

  /* window title follows the open file */
  var name = document.getElementById('fi-name'), info = document.getElementById('fileinfo');
  function updateTitle() {
    document.title = (!info || info.hidden || !name.textContent) ? 'TabShark' : 'TabShark - ' + name.textContent;
  }
  if (name && info) {
    var mo = new MutationObserver(updateTitle);
    mo.observe(name, { childList: true, characterData: true, subtree: true });
    mo.observe(info, { attributes: true, attributeFilter: ['hidden'] });
  }
})();

/* v3.3: page text cannot be selected, copied, cut, dragged or opened in a context menu; form fields stay usable. */
(function () {
  function isField(el) { while (el && el.nodeType === 1) { var n = el.tagName; if (n === 'INPUT' || n === 'TEXTAREA' || n === 'SELECT' || el.isContentEditable) return true; el = el.parentNode; } return false; }
  ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (!isField(e.target)) e.preventDefault(); }, true); });
})();
