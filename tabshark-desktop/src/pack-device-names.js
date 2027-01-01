/* TabShark pack 60 (web + desktop): name the devices in a capture.
   "10.0.0.7" means nothing a week later, but "the printer" does. This lets a reader give the
   addresses in the open capture their own names and keeps those names on this device, so the next
   time the same address shows up the name is already there. Names never leave the device, are
   never written into the capture, and a name is only ever a label the reader typed. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var KEY = 'tabshark.devlabels';
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  T.load = function () {
    try { var raw = localStorage.getItem(KEY); var o = raw ? JSON.parse(raw) : {}; return o && typeof o === 'object' ? o : {}; }
    catch (e) { return {}; }
  };
  T.save = function (map) {
    var clean = {}, n = 0;
    Object.keys(map || {}).forEach(function (k) {
      var v = String(map[k] || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (v) { clean[k] = v; n++; }
    });
    try { localStorage.setItem(KEY, JSON.stringify(clean)); } catch (e) { /* storage full or blocked */ }
    return n;
  };

  /* the name of one address, for the packet list: read again at most once a second */
  var seen = null, when = 0;
  T.name = function (ip) { var n = Date.now(); if (!seen || n - when > 1000 || n < when) { seen = T.load(); when = n; } return Object.prototype.hasOwnProperty.call(seen, ip) ? String(seen[ip]) : ''; };

  /* the addresses in this capture, busiest first, each with the name the reader gave it */
  T.hosts = function (packets, dissect, labels) {
    var count = {}, i;
    for (i = 0; i < packets.length; i++) {
      var m = dissect(packets[i], false).m;
      if (m.ipSrc) count[m.ipSrc] = (count[m.ipSrc] || 0) + 1;
      if (m.ipDst) count[m.ipDst] = (count[m.ipDst] || 0) + 1;
    }
    labels = labels || T.load();
    return Object.keys(count).map(function (ip) { return { ip: ip, packets: count[ip], label: labels[ip] || '' }; })
      .sort(function (a, b) { return b.packets - a.packets || (a.ip < b.ip ? -1 : 1); });
  };

  T.render = function (packets, dissect) {
    var rows = T.hosts(packets, dissect), named = rows.filter(function (r) { return r.label; }).length;
    var h = '<p class="note">' + esc(tr('Give an address a name and it stays named on this device. The names are yours only: they are not written into the capture and they are never sent anywhere.')) + '</p>';
    h += '<p>' + FSI + rows.length + PDI + ' ' + esc(tr('addresses in this capture')) + (named ? ', ' + FSI + named + PDI + ' ' + esc(tr('already named')) : '') + '.</p>';
    h += '<table class="xtable"><thead><tr><th>' + esc(tr('Address')) + '</th><th>' + esc(tr('Packets')) + '</th><th>' + esc(tr('Your name for it')) + '</th></tr></thead><tbody>' +
      rows.slice(0, 40).map(function (r) {
        return '<tr><td dir="ltr">' + esc(r.ip) + '</td><td class="num">' + r.packets + '</td><td><label class="xfield"><input data-dl-ip="' + esc(r.ip) + '" type="text" value="' + esc(r.label) + '" dir="auto" spellcheck="false" autocomplete="off" placeholder="' + esc(tr('a name')) + '" aria-label="' + esc(tr('Your name for it')) + '"></label></td></tr>';
      }).join('') + '</tbody></table>';
    if (rows.length > 40) h += '<p class="note">' + esc(tr('Showing the first 40 addresses by packet count.')) + '</p>';
    h += '<p><button class="btn" type="button" data-dl-save>' + esc(tr('Save the names')) + '</button> <span class="note" data-dl-status></span></p>';
    return h;
  };

  T.panel = function () {
    var P = App && App.state && App.state.packets;
    if (!P || !P.length) return '<p class="note">' + esc(tr('Open a capture first: this names the addresses in the capture you have open.')) + '</p>';
    return T.render(P, App.dissect);
  };

  window.TabSharkPack60 = T;
  var TB = window.TabSharkToolbox; if (!TB || !App) return;
  TB.addAR({
    'Name the devices in this capture': 'سمِّ الأجهزة في هذا الالتقاط',
    'Open a capture first: this names the addresses in the capture you have open.': 'افتح التقاطًا أولًا: هذه الأداة تسمّي العناوين في الالتقاط المفتوح.',
    'Give an address a name and it stays named on this device. The names are yours only: they are not written into the capture and they are never sent anywhere.': 'أعطِ العنوان اسمًا فيبقى مسمّى على هذا الجهاز. الأسماء لك وحدك: لا تُكتب في الالتقاط ولا تُرسل إلى أي مكان.',
    'addresses in this capture': 'عنوانًا في هذا الالتقاط', 'already named': 'مسمّاة بالفعل',
    'Address': 'العنوان', 'Packets': 'الحزم', 'Your name for it': 'اسمك لها', 'a name': 'اسم',
    'Save the names': 'احفظ الأسماء', 'Showing the first 40 addresses by packet count.': 'يُعرض أول 40 عنوانًا حسب عدد الحزم.',
    'Saved {n} names.': 'حُفظت {n} أسماء.'
  });
  TB.register({ id: 'devnames', g: 'h', n: 'Name the devices in this capture', form: [], out: function () { return T.panel(); } });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dl-save]');
    if (!b) return;
    var main = b.closest('.xtbmain') || document, map = {};
    Array.prototype.forEach.call(main.querySelectorAll('[data-dl-ip]'), function (inp) {
      if (inp.value && inp.value.trim()) map[inp.getAttribute('data-dl-ip')] = inp.value;
    });
    var n = T.save(map);
    var status = main.querySelector('[data-dl-status]');
    if (status) {
      var arL = String(document.documentElement.lang || '').slice(0, 2) === 'ar', msg;
      if (arL) {
        msg = n === 0 ? 'لم يُحفظ أي اسم.' : (n === 1 ? 'حُفظ اسم واحد.' : (n === 2 ? 'حُفظ اسمان.' : (n <= 10 ? 'حُفظت ' + FSI + n + PDI + ' أسماء.' : 'حُفظ ' + FSI + n + PDI + ' اسمًا.')));
      } else {
        msg = n === 1 ? 'Saved 1 name.' : 'Saved ' + FSI + n + PDI + ' names.';
      }
      status.textContent = msg;
    }
  });
})();
