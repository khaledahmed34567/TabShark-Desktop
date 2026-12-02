/* TabShark pack 44 (web + desktop): one entry per tool in the toolbox.
   Tools are registered by many packs, and two packs that name the same thing put the same title
   in the list twice. A reader sees the list, not the packs, so a repeated title reads as a broken
   toolbox. This runs after the packs, keeps the newest registration of each title and each id,
   and keeps later registrations honest by replacing a same-title entry instead of adding one. */
(function () {
  'use strict';
  var TB = window.TabSharkToolbox; if (!TB || !TB.tools) return;
  function key(x) { return String((x && x.n) || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function dedupe(list) {
    var seenName = {}, seenId = {}, removed = 0;
    for (var i = list.length - 1; i >= 0; i--) {
      var x = list[i], k = key(x), id = x && x.id;
      if ((k && seenName[k]) || (id && seenId[id])) { list.splice(i, 1); removed++; continue; }
      if (k) seenName[k] = 1;
      if (id) seenId[id] = 1;
    }
    return removed;
  }
  var removed = dedupe(TB.tools);
  var add = TB.register;
  TB.register = function (x) {
    var list = TB.tools, k = key(x);
    for (var i = list.length - 1; i >= 0; i--) {
      var y = list[i];
      if ((x && x.id && y && y.id === x.id) || (k && key(y) === k)) list.splice(i, 1);
    }
    return add(x);
  };
  window.TabSharkPackDedupe = { dedupe: dedupe, removed: removed };
})();
