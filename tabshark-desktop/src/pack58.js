/* TabShark pack 58 (web + desktop): save the packets you filtered as a real capture file.
   A reader narrows a capture down to the packets that matter and then has no way to hand those
   packets to anyone: a screenshot of a packet list is not evidence. This writes the packets that
   match the current filter into a standard .pcap on the device, which opens in Wireshark and in
   this app. Nothing is uploaded and the capture already open is not changed. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* the packets the user is looking at: the filtered view when there is one, else everything */
  T.selected = function (st) {
    var P = (st && st.packets) || [];
    if (st && st.view && st.view.length && st.view.length !== P.length) {
      return st.view.map(function (i) { return P[i]; }).filter(Boolean);
    }
    return P.slice();
  };

  /* a classic pcap: one global header, then per packet a 16-byte record and the frame bytes */
  T.buildPcap = function (packets, link) {
    var n = packets.length, total = 24, i;
    for (i = 0; i < n; i++) total += 16 + (packets[i].data ? packets[i].data.length : 0);
    var out = new Uint8Array(total), dv = new DataView(out.buffer), o = 0;
    dv.setUint32(o, 0xa1b2c3d4, false); o += 4;      /* magic, big endian */
    dv.setUint16(o, 2, false); o += 2;               /* version major */
    dv.setUint16(o, 4, false); o += 2;               /* version minor */
    dv.setUint32(o, 0, false); o += 4;               /* thiszone */
    dv.setUint32(o, 0, false); o += 4;               /* sigfigs */
    dv.setUint32(o, 262144, false); o += 4;          /* snaplen */
    dv.setUint32(o, link || 1, false); o += 4;       /* link type: 1 = Ethernet */
    for (i = 0; i < n; i++) {
      var p = packets[i], d = p.data || new Uint8Array(0);
      dv.setUint32(o, p.sec || 0, false); o += 4;
      dv.setUint32(o, p.nsec || 0, false); o += 4;
      dv.setUint32(o, p.capLen || d.length, false); o += 4;
      dv.setUint32(o, p.origLen || d.length, false); o += 4;
      out.set(d, o); o += d.length;
    }
    return out;
  };

  /* the name a reader sees in the field: the capture's own name, no suffix yet */
  T.baseName = function (name) {
    var base = String(name || '').replace(/^.*[\\/]/, '').replace(/\.pcap(?:ng)?$/i, '').replace(/[^\w\u0600-\u06FF .-]/g, '').trim();
    if (!base) base = 'tabshark';
    return base;
  };
  /* and the file that actually gets written: "lab-session" -> "lab-session-filtered-12.pcap".
     It strips a suffix that is already there first, so a name that came from this same function
     can be passed straight back in without ending up as ...-filtered-4-filtered-4.pcap. */
  T.fileName = function (name, count) {
    var base = T.baseName(String(name || '').replace(/-filtered(?:-\d+)?\.pcap$/i, ''));
    return base + '-filtered' + (count ? '-' + count : '') + '.pcap';
  };

  T.summary = function (st) {
    var all = (st && st.packets) || [], sel = T.selected(st);
    return { all: all.length, sel: sel.length, filtered: sel.length !== all.length, link: (all[0] && all[0].link) || 1 };
  };

  T.panel = function () {
    var st = App && App.state, s = T.summary(st);
    if (!s.all) return '<p class="note">' + esc(tr('Open a capture first: this saves packets from the capture you have open.')) + '</p>';
    var h = '<p class="note">' + esc(tr('This writes a real .pcap of the packets that match the filter. It opens in Wireshark and in this app, and it never leaves the device.')) + '</p>';
    h += '<p>' + (s.filtered
      ? esc(tr('The filter is on: {s} of {a} packets will be saved.').split('{s}').join(FSI + s.sel + PDI).split('{a}').join(FSI + s.all + PDI))
      : esc(tr('No filter is on: all {a} packets will be saved.').split('{a}').join(FSI + s.all + PDI))) + '</p>';
    h += '<label class="xfield"><span>' + esc(tr('File name')) + '</span><input data-sv-name type="text" value="' + esc(T.baseName(st.name) + '.pcap') + '" dir="ltr" spellcheck="false" autocomplete="off"></label>';
    h += '<p><button class="btn" type="button" data-sv-save' + (s.sel ? '' : ' disabled') + '>' + esc(tr('Save these packets')) + '</button> <span class="note" data-sv-status></span></p>';
    if (!s.filtered) h += '<p class="note">' + esc(tr('Tip: set a filter first and only the packets you are looking at get saved.')) + '</p>';
    return h;
  };

  window.TabSharkPack58 = T;
  var TB = window.TabSharkToolbox; if (!TB || !App) return;
  TB.addAR({
    'Save the packets you filtered': 'احفظ الحزم التي صفّيتها',
    'Open a capture first: this saves packets from the capture you have open.': 'افتح التقاطًا أولًا: هذه الأداة تحفظ حزمًا من الالتقاط المفتوح.',
    'This writes a real .pcap of the packets that match the filter. It opens in Wireshark and in this app, and it never leaves the device.': 'تكتب هذه الأداة ملف .pcap حقيقيًا للحزم المطابقة للفلتر. يفتحه Wireshark وهذا التطبيق، ولا يغادر الجهاز.',
    'The filter is on: {s} of {a} packets will be saved.': 'الفلتر مفعّل: ستُحفظ {s} حزمة من {a}.',
    'No filter is on: all {a} packets will be saved.': 'لا فلتر مفعّل: ستُحفظ كل الحزم وعددها {a}.',
    'File name': 'اسم الملف', 'Save these packets': 'احفظ هذه الحزم',
    'Tip: set a filter first and only the packets you are looking at get saved.': 'نصيحة: ضع فلترًا أولًا فتُحفظ الحزم التي تنظر إليها فقط.',
    'Saved': 'تم الحفظ', 'Nothing matched, so there is nothing to save.': 'لا شيء مطابق، فلا شيء يُحفظ.'
  });
  TB.register({ id: 'saveview', g: 'h', n: 'Save the packets you filtered', form: [], out: function () { return T.panel(); } });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-sv-save]');
    if (!b) return;
    var main = b.closest('.xtbmain') || document;
    var status = main.querySelector('[data-sv-status]');
    var st = App.state, sel = T.selected(st);
    if (!sel.length) { if (status) status.textContent = tr('Nothing matched, so there is nothing to save.'); return; }
    var nameEl = main.querySelector('[data-sv-name]');
    var name = T.fileName(nameEl ? nameEl.value : st.name, T.summary(st).filtered ? sel.length : 0);
    var bytes = T.buildPcap(sel, (sel[0] && sel[0].link) || 1);
    try {
      var url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.tcpdump.pcap' }));
      var a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      if (status) status.textContent = tr('Saved') + ' ' + name;
    } catch (err) {
      if (status) status.textContent = String((err && err.message) || err);
    }
  });
})();
