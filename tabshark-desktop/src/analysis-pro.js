/* TabShark analysis tools shared by the web page and the desktop app:
   Expert Info panel, IO graph over time with protocol filter, HTTP object extraction (files from reassembled streams). */
(function () {
  'use strict';
  var bridge = window.tabshark, App = window.TabSharkInternals, TB = window.TabSharkToolbox, EX = window.TabSharkExtras;
  var T3 = {};
  /* ---------- Expert info ---------- */
  var LEVELS = ['Error', 'Warning', 'Note', 'Chat'];
  function expert(P) {
    var items = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp, add = function (lv, grp, msg) { items.push({ level: lv, group: grp, msg: msg, idx: i, no: p.no }); };
      if (m.errKind === 'Malformed') add('Error', 'Malformed', m.info);
      else if (m.retrans) add('Warning', 'Sequence', 'TCP retransmission');
      else if (m.errKind === 'TCP Reset') add('Warning', 'Connection', 'TCP reset');
      else if (m.errKind === 'TLS Alert') add('Warning', 'Security', 'TLS alert');
      else if (m.errKind === 'ICMP') add('Warning', 'ICMP', m.info || 'ICMP error');
      else if (m.errKind && /^HTTP /.test(m.errKind)) add('Warning', 'Response', m.errKind);
      else if (m.errKind && /^DNS /.test(m.errKind)) add('Warning', 'Response', m.errKind);
      else if (m.error) add('Warning', 'Other', m.errKind || 'Problem');
      if (tc && tc.win === 0 && !(tc.flags & 4) && (tc.flags & 16)) add('Warning', 'Window', 'TCP zero window');
      if (m.ttl !== undefined && m.ttl !== null && m.ttl <= 5 && m.ipSrc) add('Note', 'TTL', 'Low TTL (' + m.ttl + ')');
      if (tc && (tc.flags & 2) && !(tc.flags & 16)) add('Chat', 'Connection', 'Connection request (SYN)');
      if (tc && (tc.flags & 1)) add('Chat', 'Connection', 'Connection closing (FIN)');
    });
    var count = {}; LEVELS.forEach(function (l) { count[l] = 0; }); items.forEach(function (x) { count[x.level]++; });
    var order = {}; LEVELS.forEach(function (l, i) { order[l] = i; });
    var groups = {}; items.forEach(function (x) { var k = x.level + '|' + x.group + '|' + x.msg; (groups[k] = groups[k] || { level: x.level, group: x.group, msg: x.msg, items: [] }).items.push(x); });
    var list = Object.keys(groups).map(function (k) { return groups[k]; }).sort(function (a, b) { return order[a.level] - order[b.level] || b.items.length - a.items.length || (a.msg < b.msg ? -1 : 1); });
    return { count: count, total: items.length, groups: list };
  }
  T3.expert = expert;
  /* ---------- IO graph ---------- */
  function ioGraph(P, bin, proto) {
    bin = bin > 0 ? bin : 1; proto = String(proto || '').trim().toUpperCase();
    var sel = P.filter(function (p) { return !proto || String((p.m && p.m.proto) || '').toUpperCase() === proto; });
    if (!P.length) return { bins: [], bin: bin, packets: 0, bytes: 0 };
    var t0 = P[0].rel_t, tEnd = P[P.length - 1].rel_t, n = Math.min(600, Math.max(1, Math.floor((tEnd - t0) / bin) + 1));
    var step = (tEnd - t0) / n > bin ? (tEnd - t0) / n : bin, bins = [], i;
    for (i = 0; i < n; i++) bins.push({ t: t0 + i * step, packets: 0, bytes: 0 });
    sel.forEach(function (p) { var k = Math.min(n - 1, Math.floor((p.rel_t - t0) / step)); bins[k].packets++; bins[k].bytes += p.origLen || p.data.length; });
    return { bins: bins, bin: step, packets: sel.length, bytes: sel.reduce(function (a, p) { return a + (p.origLen || p.data.length); }, 0) };
  }
  T3.ioGraph = ioGraph;
  /* ---------- HTTP objects ---------- */
  function ascii(u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return s; }
  function cat(chs) { var n = 0; chs.forEach(function (c) { n += c.length; }); var o = new Uint8Array(n), p = 0; chs.forEach(function (c) { o.set(c, p); p += c.length; }); return o; }
  function indexOfSeq(u, s, from) { for (var i = from; i + s.length <= u.length; i++) { var j = 0; while (j < s.length && u[i + j] === s.charCodeAt(j)) j++; if (j === s.length) return i; } return -1; }
  function header(h, name) { var m = new RegExp('^' + name + ':[ \\t]*(.*)$', 'im').exec(h); return m ? m[1].trim() : ''; }
  function dechunk(u) {
    var out = [], p = 0;
    for (;;) { var e = indexOfSeq(u, '\r\n', p); if (e < 0) break; var sz = parseInt(ascii(u.subarray(p, e)).split(';')[0], 16); if (!(sz >= 0)) break; if (sz === 0) break; if (e + 2 + sz > u.length) { out.push(u.subarray(e + 2)); break; } out.push(u.subarray(e + 2, e + 2 + sz)); p = e + 2 + sz + 2; }
    return cat(out);
  }
  /* server-to-client bytes (several responses back to back) and client-to-server bytes (requests) */
  function parseHttp(server, client) {
    var reqs = [], p = 0, objs = [];
    var cs = ascii(client), rr = /^(GET|POST|PUT|HEAD|DELETE|OPTIONS|PATCH) (\S+) HTTP\/1\.[01]\r\n([\s\S]*?)\r\n\r\n/gm, mm;
    while ((mm = rr.exec(cs))) reqs.push({ method: mm[1], path: mm[2], host: header(mm[3], 'Host') });
    var k = 0;
    while (p < server.length) {
      var he = indexOfSeq(server, '\r\n\r\n', p); if (he < 0 || ascii(server.subarray(p, p + 5)) !== 'HTTP/') break;
      var head = ascii(server.subarray(p, he)), st = /^HTTP\/1\.[01] (\d{3})/.exec(head); if (!st) break;
      var bs = he + 4, cl = header(head, 'Content-Length'), te = header(head, 'Transfer-Encoding').toLowerCase(), body, next;
      var rq = reqs[k++] || {}, status = Number(st[1]), nobody = rq.method === 'HEAD' || status === 204 || status === 304 || (status >= 100 && status < 200);
      if (nobody) { body = new Uint8Array(0); next = bs; }
      else if (te.indexOf('chunked') >= 0) { body = dechunk(server.subarray(bs)); next = server.length; }
      else if (cl !== '' && /^\d+$/.test(cl)) { var L = Number(cl); body = server.subarray(bs, Math.min(server.length, bs + L)); next = bs + L; }
      else { body = server.subarray(bs); next = server.length; }
      p = next;
      if (!body.length) continue;
      var disp = /filename="?([^";\r\n]+)"?/i.exec(header(head, 'Content-Disposition')), path = String(rq.path || '').split('?')[0], seg = path.split('/').filter(Boolean).pop() || '';
      var name = (disp && disp[1]) || seg || (rq.host ? rq.host : 'object');
      name = name.replace(/[^\w.\- ]+/g, '_').slice(0, 80) || 'object';
      objs.push({ status: status, type: header(head, 'Content-Type').split(';')[0].toLowerCase() || 'unknown', size: body.length, name: name, host: rq.host || '', path: rq.path || '', body: body });
    }
    return objs;
  }
  T3.parseHttp = parseHttp;
  function httpObjects(P) {
    if (!EX || !EX.follow) return [];
    var groups = {}, order = [], out = [];
    P.forEach(function (p) {
      if (!(p.m && p.m.tcp && p.m.ipSrc)) return;
      var a = p.m.ipSrc + ':' + p.m.sp, b = p.m.ipDst + ':' + p.m.dp, key = a < b ? a + '|' + b : b + '|' + a;
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(p);
    });
    /* follow() scans the list it is given for one connection, so give it only that connection's packets. */
    order.forEach(function (key) {
      var g = groups[key], r = EX.follow(g, g[0]); if (!r || !r.bytes.s) return;
      var c = [], s = []; r.chunks.forEach(function (ch) { if (ch.gap) return; (ch.side === 'c' ? c : s).push(ch.bytes); });
      parseHttp(cat(s), cat(c)).forEach(function (o) { o.stream = r.key.replace('|', ' <-> '); out.push(o); });
    });
    return out;
  }
  T3.httpObjects = httpObjects;
  window.TabSharkDesktopTools3 = T3;
  if (!App || !TB) return;
  var esc = TB.esc, t = TB.t, has = function () { return !!(App.state.packets && App.state.packets.length); };
  var needCap = function () { return TB.needCap()(); };
  TB.addAR({
    'Expert info': 'معلومات الخبير', 'Errors': 'أخطاء', 'Warnings': 'تحذيرات', 'Notes': 'ملاحظات', 'Chats': 'أحداث عادية', 'Error': 'خطأ', 'Warning': 'تحذير', 'Note': 'ملاحظة', 'Chat': 'حدث',
    'Level': 'المستوى', 'Group': 'المجموعة', 'Summary': 'الملخص', 'Count': 'العدد', 'First packet': 'أول حزمة', 'Nothing to report.': 'لا يوجد ما يُبلَّغ عنه.', 'Go to first packet': 'اذهب لأول حزمة',
    'IO graph': 'رسم الحركة عبر الزمن', 'Bin size (seconds)': 'طول الفترة (ثوانٍ)', 'Protocol (empty = all)': 'البروتوكول (فارغ = الكل)', 'Packets per interval': 'حزم لكل فترة', 'Peak': 'الذروة', 'Total': 'الإجمالي', 'Bytes': 'البايتات', 'Packets': 'الحزم',
    'HTTP objects': 'ملفات HTTP', 'No HTTP files found in this capture.': 'لا توجد ملفات HTTP في هذا الالتقاط.', 'Save': 'حفظ', 'Save all': 'حفظ الكل', 'File': 'الملف', 'Type': 'النوع', 'Size': 'الحجم', 'Host': 'المضيف', 'Stream': 'الجلسة', 'Saved.': 'تم الحفظ.'
  });
  function save(bytes, name, type) { var url = URL.createObjectURL(new Blob([bytes], { type: type || 'application/octet-stream' })), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); }
  var cache = [];
  TB.register({ id: 'expert', g: 'c', n: 'Expert info', form: [], out: function () {
    if (!has()) return needCap(); var r = expert(App.state.packets);
    var sum = '<p>' + [['Error', 'Errors'], ['Warning', 'Warnings'], ['Note', 'Notes'], ['Chat', 'Chats']].map(function (l) { return '<b>' + r.count[l[0]] + '</b> ' + esc(t(l[1])); }).join(' &middot; ') + '</p>';
    if (!r.total) return sum + '<p>' + esc(t('Nothing to report.')) + '</p>';
    return sum + '<table class="xtable"><thead><tr><th>' + esc(t('Level')) + '</th><th>' + esc(t('Group')) + '</th><th>' + esc(t('Summary')) + '</th><th>' + esc(t('Count')) + '</th><th></th></tr></thead><tbody>' + r.groups.map(function (g) {
      return '<tr><td>' + esc(t(g.level)) + '</td><td>' + esc(g.group) + '</td><td>' + esc(g.msg) + '</td><td class="num">' + g.items.length + '</td><td><button class="btn ghost sm" type="button" data-xd3-go="' + g.items[0].idx + '">' + esc(t('Go to first packet')) + ' #' + g.items[0].no + '</button></td></tr>'; }).join('') + '</tbody></table>';
  } });
  TB.register({ id: 'iograph', g: 'v', n: 'IO graph', form: [{ id: 'bin', label: 'Bin size (seconds)', def: '1', type: 'number' }, { id: 'proto', label: 'Protocol (empty = all)', def: '', type: 'text' }], out: function (v) {
    if (!has()) return needCap(); var g = ioGraph(App.state.packets, Number(v.bin), v.proto), W = 640, H = 200, max = Math.max.apply(null, g.bins.map(function (b) { return b.packets; })) || 1, bw = W / g.bins.length;
    var bars = g.bins.map(function (b, i) { var h = Math.round(b.packets / max * (H - 10)); return '<rect x="' + (i * bw).toFixed(2) + '" y="' + (H - h) + '" width="' + Math.max(1, bw - 1).toFixed(2) + '" height="' + h + '" fill="#60A5FA"/>'; }).join('');
    return '<p>' + esc(t('Packets per interval')) + ' (' + g.bin.toFixed(2) + ' s)</p><svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" dir="ltr" data-xd3-io="' + g.bins.length + '">' + bars + '</svg><p>' + esc(t('Peak')) + ': <b>' + max + '</b> &middot; ' + esc(t('Packets')) + ': <b>' + g.packets + '</b> &middot; ' + esc(t('Bytes')) + ': <b>' + g.bytes + '</b></p>';
  } });
  TB.register({ id: 'httpobjs', g: 'c', n: 'HTTP objects', form: [], out: function () {
    if (!has()) return needCap(); cache = httpObjects(App.state.packets);
    if (!cache.length) return '<p>' + esc(t('No HTTP files found in this capture.')) + '</p>';
    return '<table class="xtable"><thead><tr><th>' + esc(t('File')) + '</th><th>' + esc(t('Type')) + '</th><th>' + esc(t('Size')) + '</th><th>' + esc(t('Host')) + '</th><th></th></tr></thead><tbody>' + cache.map(function (o, i) {
      return '<tr><td dir="ltr">' + esc(o.name) + '</td><td dir="ltr">' + esc(o.type) + '</td><td class="num">' + o.size + '</td><td dir="ltr">' + esc(o.host) + '</td><td><button class="btn ghost sm" type="button" data-xd3-save="' + i + '">' + esc(t('Save')) + '</button></td></tr>'; }).join('') + '</tbody></table>';
  } });
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-xd3-go]'), s = e.target.closest && e.target.closest('[data-xd3-save]');
    if (g) { var idx = Number(g.getAttribute('data-xd3-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); }
    if (s) { var o = cache[Number(s.getAttribute('data-xd3-save'))]; if (o) { save(o.body, o.name, o.type); App.toast(t('Saved.')); } }
  });
})();
