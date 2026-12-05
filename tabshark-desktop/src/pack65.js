/* TabShark pack 65 (web + desktop): one-way conversations - nobody answered.
   A capture full of "why did nothing load?" usually contains conversations where the client talked
   and the far end never sent a single packet back. That is a different fault from a slow answer or a
   reset, and it is invisible in a list of conversations sorted by bytes. This finds them and ranks
   them by how much the client sent into the silence. Read-only. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function fill(tpl, vals) { var x = tr(tpl); Object.keys(vals || {}).forEach(function (k) { x = x.split('{' + k + '}').join(FSI + vals[k] + PDI); }); return x; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function isAR() { return String(document.documentElement.lang || '').slice(0, 2) === 'ar'; }
  function cntLine(n, en1, enN, ar1, arFew, arMany) {
    if (isAR()) return fill(n === 1 ? ar1 : (n <= 10 ? arFew : arMany), { n: n });
    return fill(n === 1 ? en1 : enN, { n: n });
  }
  function ts(p) { var t = p.rel_t != null ? p.rel_t : (p.ts != null ? p.ts : (p.time != null ? p.time : 0)); return Number(t) || 0; }
  function bytes(p) { var n = p.len != null ? p.len : (p.origLen != null ? p.origLen : (p.caplen != null ? p.caplen : 0)); return Number(n) || 0; }
  function endp(ip, port) { return String(ip || '?') + (port != null && port !== '' ? ':' + port : ''); }

  /* every conversation in the capture, with what each direction carried */
  T.scan = function (packets, dissect) {
    var convs = {}, order = [], i, p, m, key;
    for (i = 0; i < packets.length; i++) {
      p = packets[i]; m = dissect(p, false).m;
      if (!m || !m.ipSrc || !m.ipDst) continue;
      var a = endp(m.ipSrc, m.sp), b = endp(m.ipDst, m.dp);
      var fwd = a <= b;
      key = fwd ? a + '|' + b : b + '|' + a;
      if (!convs[key]) { convs[key] = { a: fwd ? a : b, b: fwd ? b : a, af: 0, bf: 0, ab: 0, bb: 0, t0: null, t1: 0, proto: m.proto || '' }; order.push(key); }
      var c = convs[key];
      if (fwd) { c.af++; c.ab += bytes(p); } else { c.bf++; c.bb += bytes(p); }
      var t = ts(p); if (c.t0 === null || (t && t < c.t0)) c.t0 = t; if (t > c.t1) c.t1 = t;
    }
    return order.map(function (k) { return convs[k]; });
  };

  /* the ones where one side sent and the other never answered at all */
  T.oneway = function (packets, dissect) {
    var all = T.scan(packets, dissect), out = [];
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (!c.af || !c.bf) {
        var talker = c.af ? c.a : c.b, silent = c.af ? c.b : c.a;
        out.push({ talker: talker, silent: silent, packets: c.af ? c.af : c.bf, bytes: c.af ? c.ab : c.bb,
                   seconds: c.t1 > c.t0 ? c.t1 - c.t0 : 0, proto: c.proto });
      }
    }
    out.sort(function (x, y) { return (y.bytes - x.bytes) || (y.packets - x.packets); });
    return out;
  };

  T.render = function () {
    var st = App.state || {}, packs = st.packets || [];
    if (!packs.length) return '<p class="note">' + esc(tr('Open a capture first.')) + '</p>';
    var rows = T.oneway(packs, App.dissect);
    var h = '<p class="note">' + esc(tr('Conversations where one side sent packets and the other never sent a single one back. A slow answer is not this: here nothing came back at all.')) + '</p>';
    if (!rows.length) {
      h += '<p><b>' + esc(tr('Every conversation in this capture got an answer.')) + '</b></p>';
      h += '<p class="note">' + esc(cntLine(T.scan(packs, App.dissect).length, '{n} conversation checked.', '{n} conversations checked.', 'تم فحص محادثة واحدة.', 'تم فحص {n} محادثات.', 'تم فحص {n} محادثة.')) + '</p>';
      return h;
    }
    h += '<p><b>' + esc(cntLine(rows.length, '{n} conversation got no answer at all.', '{n} conversations got no answer at all.', 'محادثة واحدة لم تحصل على أي رد.', '{n} محادثات لم تحصل على أي رد.', '{n} محادثة لم تحصل على أي رد.')) + '</b></p>';
    h += '<table class="xtable"><tr><th>' + esc(tr('Sent by')) + '</th><th>' + esc(tr('Nobody answered')) + '</th><th>' + esc(tr('Packets')) + '</th><th>' + esc(tr('Bytes')) + '</th><th>' + esc(tr('Waited')) + '</th><th></th></tr>';
    rows.slice(0, 40).forEach(function (r) {
      h += '<tr><td class="mono">' + FSI + esc(r.talker) + PDI + '</td><td class="mono">' + FSI + esc(r.silent) + PDI + '</td><td>' + FSI + r.packets + PDI + '</td><td>' + FSI + r.bytes + PDI + '</td><td>' + FSI + Math.round(r.seconds * 1000) / 1000 + ' s' + PDI + '</td>' +
           '<td><button class="btn ghost sm" type="button" data-oa="' + esc(r.talker) + '|' + esc(r.silent) + '">' + esc(tr('Show only this')) + '</button></td></tr>';
    });
    h += '</table>';
    if (rows.length > 40) h += '<p class="note">' + esc(fill('Showing the {n} heaviest of {total}.', { n: 40, total: rows.length })) + '</p>';
    h += '<p class="note">' + esc(tr('A silent far end is usually a firewall dropping the traffic, a wrong address, or a server that is gone. Compare with the conversation that does answer on the same host.')) + '</p>';
    return h;
  };

  window.TabSharkPack65 = T;

  var TB = window.TabSharkToolbox; if (!TB) return;
  TB.addAR({
    'One-way conversations': 'محادثات بلا رد',
    'Conversations where one side sent packets and the other never sent a single one back. A slow answer is not this: here nothing came back at all.': 'محادثات أرسل فيها طرف حزماً ولم يُرسل الطرف الآخر حزمة واحدة. الرد البطيء ليس هذا: هنا لم يرجع أي شيء إطلاقاً.',
    'Every conversation in this capture got an answer.': 'كل محادثة في هذا الملف حصلت على رد.',
    '{n} conversations checked.': 'تم فحص {n} محادثة.',
    '{n} conversations got no answer at all.': '{n} محادثة لم تحصل على أي رد.',
    'Sent by': 'أرسلها', 'Nobody answered': 'لم يرد', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Waited': 'مدة الانتظار',
    'Show only this': 'اعرض هذه فقط',
    'Showing the {n} heaviest of {total}.': 'يُعرض أثقل {n} من {total}.',
    'A silent far end is usually a firewall dropping the traffic, a wrong address, or a server that is gone. Compare with the conversation that does answer on the same host.': 'الطرف الصامت عادةً جدار ناري يُسقط الحركة، أو عنوان خطأ، أو خادم لم يعد موجوداً. قارن مع محادثة ترد على نفس المضيف.'
  });
  TB.register({ id: 'noanswer', g: 'h', n: 'One-way conversations', form: [], out: function () { return T.render(); } });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-oa]');
    if (!b) return;
    var parts = b.getAttribute('data-oa').split('|');
    var ipA = parts[0].split(':')[0], ipB = parts[1].split(':')[0];
    try { App.setFilter('ip.addr == ' + ipA + ' && ip.addr == ' + ipB); } catch (err) {}
    var main = b.closest('.xtbmain') || document;
    var out = main.querySelector('.xtbout');
    if (out) out.insertAdjacentHTML('afterbegin', '<p class="note">' + esc(fill('Filter set to {f}', { f: ipA + ' / ' + ipB })) + '</p>');
  });
})();
