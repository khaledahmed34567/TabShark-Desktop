/* TabShark stream viewer (web + desktop): the selected TCP stream as text or hex dump, one direction or both, with search and match count. */
(function () {
  'use strict';
  function ascii(u8) { var s = ''; for (var i = 0; i < u8.length; i++) { var c = u8[i]; s += (c === 10 || c === 13 || c === 9 || (c >= 32 && c < 127)) ? String.fromCharCode(c) : '.'; } return s; }
  function hexDump(u8) {
    var lines = [], i, j;
    for (i = 0; i < u8.length; i += 16) {
      var h = '', a = ''; for (j = 0; j < 16; j++) { if (i + j < u8.length) { var c = u8[i + j]; h += (c < 16 ? '0' : '') + c.toString(16) + ' '; a += c >= 32 && c < 127 ? String.fromCharCode(c) : '.'; } else h += '   '; if (j === 7) h += ' '; }
      lines.push(('0000000' + i.toString(16)).slice(-8) + '  ' + h + ' |' + a + '|');
    }
    return lines.join('\n');
  }
  /* res = TabSharkExtras.follow result. opts: mode 'text'|'hex', dir 'both'|'c'|'s', q string. Returns segments with match ranges. */
  function build(res, opts) {
    opts = opts || {}; var q = String(opts.q || ''), lq = q.toLowerCase(), out = { segments: [], matches: 0, bytes: { c: 0, s: 0 } };
    (res.chunks || []).forEach(function (ch) {
      if (ch.gap) { if (opts.dir === 'both' || !opts.dir) out.segments.push({ side: 'gap', text: '[missing ' + ch.gap + ' bytes]', marks: [] }); return; }
      if (opts.dir && opts.dir !== 'both' && ch.side !== opts.dir) return;
      var text = opts.mode === 'hex' ? hexDump(ch.bytes) : ascii(ch.bytes), marks = [];
      out.bytes[ch.side] += ch.bytes.length;
      if (lq) { var low = text.toLowerCase(), at = 0, k; while ((k = low.indexOf(lq, at)) >= 0) { marks.push([k, k + lq.length]); at = k + lq.length; } out.matches += marks.length; }
      out.segments.push({ side: ch.side, text: text, marks: marks });
    });
    return out;
  }
  var api = { build: build, hexDump: hexDump, ascii: ascii }; window.TabSharkStreamPlus = api;
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox, EX = window.TabSharkExtras;
  if (!App || !TB || !EX || !EX.follow) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'Stream viewer': 'عارض الجلسة', 'View as': 'العرض', 'Text': 'نص', 'Hex dump': 'تفريغ سداسي عشري', 'Direction': 'الاتجاه', 'Both': 'الاثنان', 'Client to server': 'من العميل إلى الخادم', 'Server to client': 'من الخادم إلى العميل', 'Search in stream': 'ابحث داخل الجلسة', 'View as (text or hex)': 'العرض (text أو hex)', 'Direction (both, c, s)': 'الاتجاه (both أو c أو s)', 'matches': 'نتيجة', 'Select a TCP packet first.': 'حدّد حزمة TCP أولًا.', 'This stream has no data.': 'هذه الجلسة بلا بيانات.' });
  function html(s, mode) {
    var segs = s.segments.map(function (g) {
      var out = '', pos = 0; g.marks.forEach(function (m) { out += esc(g.text.slice(pos, m[0])) + '<mark>' + esc(g.text.slice(m[0], m[1])) + '</mark>'; pos = m[1]; }); out += esc(g.text.slice(pos));
      return '<pre data-side="' + g.side + '" class="' + (g.side === 'c' ? 'cl' : g.side === 's' ? 'sv' : 'gap') + '">' + out + '</pre>';
    }).join('');
    return segs;
  }
  TB.register({ id: 'streamplus', g: 'v', n: 'Stream viewer', form: [
    { id: 'mode', label: 'View as (text or hex)', def: 'text', type: 'text' }, { id: 'dir', label: 'Direction (both, c, s)', def: 'both', type: 'text' }, { id: 'q', label: 'Search in stream', def: '', type: 'text' }], out: function (v) {
    var S = App.state, p = S.packets[S.sel], res = p && p.m && p.m.tcp ? EX.follow(S.packets, p) : null;
    if (!res) return '<p>' + esc(t('Select a TCP packet first.')) + '</p>';
    if (!res.bytes.c && !res.bytes.s) return '<p>' + esc(t('This stream has no data.')) + '</p>';
    var mode = /^h/i.test(String(v.mode || '')) ? 'hex' : 'text', dir = /^c/i.test(String(v.dir || '')) ? 'c' : /^s/i.test(String(v.dir || '')) ? 's' : 'both', b = build(res, { mode: mode, dir: dir, q: v.q });
    return '<p dir="ltr">' + esc(res.key.replace('|', '  <->  ')) + ' &middot; ' + esc(t('Client to server')) + ': ' + res.bytes.c + ' B &middot; ' + esc(t('Server to client')) + ': ' + res.bytes.s + ' B' + (v.q ? ' &middot; <b data-xsp-n="' + b.matches + '">' + b.matches + '</b> ' + esc(t('matches')) : '') + '</p><div class="xstream" dir="ltr">' + html(b, mode) + '</div>';
  } });
})();
