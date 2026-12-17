/* TabShark pack 61 (web + desktop): what else was happening around a packet.
   A packet is never the whole story: the question after "what is this" is "what else was going on
   at that moment", and the packet list only ever shows one view at a time. This takes a packet and
   a window in seconds and lists every packet inside that window across every conversation, with
   how far each one is from the chosen packet, so the reader can see the neighbourhood. Nothing is
   changed, nothing is uploaded, and the chosen packet is marked rather than hidden. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var STATE = { no: 0, win: 2 };
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function ms(v) { return Math.round(v * 1000); }

  /* the packets inside the window, in time order, each with its distance from the chosen one */
  T.around = function (packets, no, win) {
    var i, at = -1;
    for (i = 0; i < packets.length; i++) if (packets[i].no === no) { at = i; break; }
    if (at < 0) return null;
    var centre = packets[at], t0 = centre.rel_t || 0, rows = [], before = 0, after = 0;
    for (i = 0; i < packets.length; i++) {
      var p = packets[i], d = (p.rel_t || 0) - t0;
      if (d < -win || d > win) continue;
      if (d < 0) before++; else if (d > 0) after++;
      rows.push({ no: p.no, d: d, centre: p.no === no, p: p });
    }
    return { centre: centre, rows: rows, before: before, after: after, win: win, at: at };
  };

  T.render = function (packets, no, win) {
    var r = T.around(packets, no, win);
    var h = '<p class="note">' + esc(tr('Lists every packet within the chosen number of seconds of one packet, across every conversation, so you can see what else was going on at that moment.')) + '</p>';
    h += '<p><label class="xfield"><span>' + esc(tr('Packet number')) + '</span><input data-ar-no type="number" min="1" value="' + (no || '') + '" dir="ltr"></label> ' +
      '<label class="xfield"><span>' + esc(tr('Seconds either side')) + '</span><input data-ar-win type="number" min="1" max="60" value="' + win + '" dir="ltr"></label></p>';
    h += '<p><button class="btn" type="button" data-ar-show>' + esc(tr('Show what was happening')) + '</button> <span class="note" data-ar-status></span></p>';
    if (!r) {
      if (no) h += '<p class="note">' + esc(tr('There is no packet with that number in this capture.')) + '</p>';
      return h;
    }
    h += '<p><b>' + FSI + r.rows.length + PDI + ' ' + esc(tr('packets within')) + ' ' + FSI + win + PDI + ' ' + esc(tr('s')) + '</b> &middot; ' +
      FSI + r.before + PDI + ' ' + esc(tr('before')) + ', ' + FSI + r.after + PDI + ' ' + esc(tr('after')) + '.</p>';
    h += '<table class="xtable"><thead><tr><th>' + esc(tr('Packet')) + '</th><th>' + esc(tr('From')) + '</th><th>' + esc(tr('To')) + '</th><th>' + esc(tr('Distance')) + '</th><th>' + esc(tr('Info')) + '</th></tr></thead><tbody>';
    h += r.rows.slice(0, 60).map(function (x) {
      var m = App.dissect(x.p, false).m;
      var dist = x.centre ? esc(tr('this one')) : (x.d < 0 ? '-' : '+') + ms(Math.abs(x.d)) + ' ms';
      return '<tr' + (x.centre ? ' class="on"' : '') + '><td><button class="btn ghost sm" type="button" data-no="' + x.no + '">#' + x.no + '</button></td>' +
        '<td dir="ltr">' + esc(m.ipSrc || m.ethSrc || '') + '</td><td dir="ltr">' + esc(m.ipDst || m.ethDst || '') + '</td>' +
        '<td class="num"' + (x.centre ? '' : ' dir="ltr"') + '>' + dist + '</td><td dir="ltr">' + esc(m.info || '') + '</td></tr>';
    }).join('') + '</tbody></table>';
    if (r.rows.length > 60) h += '<p class="note">' + esc(tr('Showing the first 60 packets in the window.')) + '</p>';
    var lo = Math.max(0, (r.centre.rel_t || 0) - win), hi = (r.centre.rel_t || 0) + win;
    h += '<p><button class="btn ghost sm" type="button" data-f="' + esc('frame.time_relative >= ' + lo.toFixed(3) + ' && frame.time_relative <= ' + hi.toFixed(3)) + '">' + esc(tr('Narrow the list to this window')) + '</button></p>';
    return h;
  };

  T.panel = function () {
    var st = App && App.state, P = st && st.packets;
    if (!P || !P.length) return '<p class="note">' + esc(tr('Open a capture first: this looks around a packet in the capture you have open.')) + '</p>';
    if (!STATE.no) {
      var sel = st.sel >= 0 && P[st.sel] ? P[st.sel].no : (P[0] && P[0].no) || 0;
      STATE.no = sel;
    }
    return T.render(P, STATE.no, STATE.win);
  };

  window.TabSharkPack61 = T;
  var TB = window.TabSharkToolbox; if (!TB || !App) return;
  TB.addAR({
    'What else was happening around a packet': 'ماذا كان يحدث حول حزمة',
    'Open a capture first: this looks around a packet in the capture you have open.': 'افتح التقاطًا أولًا: هذه الأداة تنظر حول حزمة في الالتقاط المفتوح.',
    'Lists every packet within the chosen number of seconds of one packet, across every conversation, so you can see what else was going on at that moment.': 'تسرد كل حزمة داخل عدد الثواني المختار حول حزمة واحدة، في كل المحادثات، لترى ما كان يجري في تلك اللحظة.',
    'Packet number': 'رقم الحزمة', 'Seconds either side': 'ثوانٍ قبل وبعد', 'Show what was happening': 'أظهر ما كان يحدث',
    'There is no packet with that number in this capture.': 'لا حزمة بهذا الرقم في هذا الالتقاط.',
    'packets within': 'حزمة داخل', 's': 'ث', 'before': 'قبل', 'after': 'بعد',
    'Packet': 'الحزمة', 'From': 'من', 'To': 'إلى', 'Distance': 'المسافة', 'Info': 'المعلومة',
    'this one': 'هذه الحزمة', 'Showing the first 60 packets in the window.': 'يُعرض أول 60 حزمة في النافذة.',
    'Narrow the list to this window': 'ضيِّق القائمة على هذه النافذة'
  });
  TB.register({ id: 'around', g: 'h', n: 'What else was happening around a packet', form: [], out: function () { return T.panel(); } });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ar-show]');
    if (!b) return;
    var main = b.closest('.xtbmain') || document;
    var noEl = main.querySelector('[data-ar-no]'), winEl = main.querySelector('[data-ar-win]');
    STATE.no = Math.max(1, parseInt(noEl && noEl.value, 10) || 0);
    STATE.win = Math.min(60, Math.max(1, parseInt(winEl && winEl.value, 10) || 2));
    var out = main.querySelector('.xtbout');
    if (out) out.innerHTML = T.panel();
  });
})();
