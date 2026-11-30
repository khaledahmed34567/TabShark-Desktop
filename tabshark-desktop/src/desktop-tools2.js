'use strict';
/* TabShark desktop-only tools, batch 2. Loaded by the desktop app only. All of it runs on this device from the packets already decoded.
   Tools: packet size histogram, conversations / DNS / server-name / statistics CSV exports, MAC vendor lookup, zoom (Ctrl +, Ctrl -, Ctrl 0). */
(function () {
  var bridge = window.tabshark, App = window.TabSharkInternals, TB = window.TabSharkToolbox;
  if (!bridge || !App || !TB) return;
  var esc = TB.esc, t = TB.t, $ = function (id) { return document.getElementById(id); };
  var has = function () { return !!(App.state.packets && App.state.packets.length); };
  var needCap = function () { return TB.needCap()(); };
  TB.addAR({
    'Packet size histogram': 'توزيع أحجام الحزم', 'Conversations CSV': 'تصدير المحادثات CSV', 'DNS queries CSV': 'تصدير استعلامات DNS', 'Server names CSV': 'تصدير أسماء الخوادم CSV', 'Statistics CSV': 'تصدير الإحصاءات CSV',
    'Capture health check': 'فحص سلامة الالتقاط', 'Ports lookup': 'البحث عن المنافذ', 'MAC vendor lookup': 'البحث عن مُصنّع MAC', 'Bookmarks and notes': 'العلامات والملاحظات', 'Glossary': 'المسرد',
    'Download CSV': 'تنزيل CSV', 'Nothing to export in this capture.': 'لا يوجد ما يُصدَّر في هذا الالتقاط.', 'Exported.': 'تم التصدير.', 'Bytes': 'البايتات', 'Packets': 'الحزم',
    'Health score': 'درجة السلامة', 'Packets with errors': 'حزم بها أخطاء', 'Retransmissions': 'إعادات الإرسال', 'TCP resets': 'إعادات ضبط TCP', 'Low TTL (5 or less)': 'TTL منخفض (5 أو أقل)', 'No problems found.': 'لم تُوجد مشاكل.', 'Looks healthy': 'سليم', 'Needs attention': 'يحتاج انتباهًا', 'Poor': 'سيئ',
    'Port number': 'رقم المنفذ', 'Port': 'المنفذ', 'Unknown port.': 'منفذ غير معروف.', 'Enter a port from 0 to 65535.': 'أدخل منفذًا من 0 إلى 65535.', 'Usually used for': 'يُستخدم عادةً لـ',
    'MAC address': 'عنوان MAC', 'Vendor': 'المُصنّع', 'Unknown vendor in the built-in list.': 'مُصنّع غير موجود في القائمة المضمنة.', 'Enter a MAC address like 00:1A:2B:3C:4D:5E.': 'أدخل عنوان MAC مثل 00:1A:2B:3C:4D:5E.', 'Locally administered (random or virtual) address.': 'عنوان محلي (عشوائي أو افتراضي).',
    'Note': 'ملاحظة', 'Add bookmark to the selected packet': 'أضف علامة للحزمة المحددة', 'Select a packet first.': 'حدّد حزمة أولًا.', 'No bookmarks yet.': 'لا توجد علامات بعد.', 'Go': 'اذهب', 'Delete': 'حذف', 'Packet': 'الحزمة', 'Saved.': 'تم الحفظ.',
    'Search the glossary': 'ابحث في المسرد', 'No matching term.': 'لا يوجد مصطلح مطابق.', 'Zoom': 'التكبير', 'Server names': 'أسماء الخوادم', 'Count': 'العدد'
  });
  function save(text, name, type) { var url = URL.createObjectURL(new Blob([text], { type: type || 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); }
  function csvCell(v) { var s = String(v === undefined || v === null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  var toCsv = function (rows) { return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'; };
  var base = function () { return (App.state.name || 'capture').replace(/\.[^.]+$/, '').replace(/[^\w.\- ]+/g, '_'); };

  /* ---- pure analysis ---- */
  var BINS = [[0, 63], [64, 127], [128, 255], [256, 511], [512, 1023], [1024, 1514], [1515, 1e9]];
  function histogram(P) { var h = BINS.map(function (b) { return { lo: b[0], hi: b[1], n: 0, bytes: 0 }; }); P.forEach(function (p) { var L = p.origLen || 0; for (var i = 0; i < BINS.length; i++) if (L >= BINS[i][0] && L <= BINS[i][1]) { h[i].n++; h[i].bytes += L; break; } }); return h; }
  function conversations(P) {
    var M = {}; P.forEach(function (p) { var m = p.m || {}; if (!m.ipSrc || !m.ipDst) return; var l4 = m.l4 || m.proto || '', a = m.ipSrc + ':' + (m.sp || ''), b = m.ipDst + ':' + (m.dp || ''), fwd = a <= b, k = l4 + '|' + (fwd ? a + '|' + b : b + '|' + a);
      var c = M[k] || (M[k] = { proto: String(l4).toUpperCase(), a: fwd ? m.ipSrc : m.ipDst, ap: fwd ? m.sp : m.dp, b: fwd ? m.ipDst : m.ipSrc, bp: fwd ? m.dp : m.sp, packets: 0, bytes: 0, first: p.rel_t || 0, last: p.rel_t || 0 });
      c.packets++; c.bytes += p.origLen || 0; c.last = Math.max(c.last, p.rel_t || 0); });
    return Object.keys(M).map(function (k) { return M[k]; }).sort(function (x, y) { return y.bytes - x.bytes; });
  }
  function dnsRows(P) { var rows = []; P.forEach(function (p) { var m = p.m || {}; (m.dnsNames || []).forEach(function (n) { rows.push([p.no, (p.rel_t || 0).toFixed(6), m.src, m.dst, n, m.info || '']); }); }); return rows; }
  function serverNames(P) { var M = {}; P.forEach(function (p) { var s = p.m && p.m.sni; if (s) M[s] = (M[s] || 0) + 1; }); return Object.keys(M).map(function (k) { return { name: k, n: M[k] }; }).sort(function (a, b) { return b.n - a.n || (a.name < b.name ? -1 : 1); }); }
  function stats(P) { var M = {}; P.forEach(function (p) { var k = (p.m && p.m.proto) || '?'; var c = M[k] || (M[k] = { proto: k, packets: 0, bytes: 0 }); c.packets++; c.bytes += p.origLen || 0; }); return Object.keys(M).map(function (k) { return M[k]; }).sort(function (a, b) { return b.packets - a.packets; }); }
  var OUI = { '000C29': 'VMware', '005056': 'VMware', '080027': 'VirtualBox', '525400': 'QEMU / KVM', '00155D': 'Microsoft Hyper-V', '001A11': 'Google', '3C22FB': 'Apple', 'A4D18C': 'Apple', 'F0189 8': 'Apple', 'B827EB': 'Raspberry Pi', 'DCA632': 'Raspberry Pi', 'E45F01': 'Raspberry Pi', '001B63': 'Apple', '0050F2': 'Microsoft', '000D3A': 'Microsoft', '00E04C': 'Realtek', '001E58': 'D-Link', '0014BF': 'Cisco-Linksys', '0000 0C': 'Cisco', '00000C': 'Cisco', '001560': 'Hewlett-Packard', '3C5282': 'Hewlett-Packard', '001C23': 'Dell', 'F8BC12': 'Dell', '00188B': 'Dell', '3497F6': 'ASUSTek', '1C872C': 'ASUSTek', 'FCECDA': 'Ubiquiti', '24A43C': 'Ubiquiti', '001018': 'Broadcom', '00D0C9': 'Advanced Micro Devices', '0090A9': 'Western Digital', '8C8590': 'Apple', 'A4C361': 'Apple', '30B5C2': 'TP-Link', 'F4F26D': 'TP-Link', '50C7BF': 'TP-Link', 'ACBC32': 'Apple', '2CF0A2': 'Apple', 'FC3FDB': 'Hewlett-Packard', '9C5C8E': 'ASUSTek', '7CD1C3': 'Apple', '0017F2': 'Apple', 'A4B1C1': 'Intel', '3C970E': 'Intel', '001B21': 'Intel', '00AA00': 'Intel', 'A0369F': 'Intel', 'FFFFFF': 'Broadcast' };
  Object.keys(OUI).forEach(function (k) { if (/\s/.test(k)) { OUI[k.replace(/\s/g, '')] = OUI[k]; delete OUI[k]; } });
  function vendor(mac) { var h = String(mac || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase(); if (h.length < 6) return null; var first = parseInt(h.slice(0, 2), 16), local = !!(first & 2); return { prefix: h.slice(0, 6), vendor: OUI[h.slice(0, 6)] || '', local: local, full: h.length >= 12 }; }
  var kb = function (n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; };
  var tbl = function (head, rows) { return '<table class="xtbl"><thead><tr>' + head.map(function (h) { return '<th>' + esc(t(h)) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td dir="auto">' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>'; };
  var dl = function (kind) { return '<p><button class="btn primary" type="button" data-xd2-dl="' + kind + '">' + esc(t('Download CSV')) + '</button></p>'; };

  TB.register({ id: 'sizehist', g: 'c', n: 'Packet size histogram', form: [], out: function () {
    if (!has()) return needCap(); var h = histogram(App.state.packets), max = Math.max.apply(null, h.map(function (x) { return x.n; })) || 1;
    return h.map(function (x) { return '<div class="xtk-row" dir="ltr"><span class="xtk-ip">' + x.lo + (x.hi > 1e8 ? '+' : '-' + x.hi) + ' B</span><span class="xtk-bars"><span class="xtk-s" style="display:block;height:10px;border-radius:5px;background:var(--accent);width:' + (x.n / max * 100).toFixed(1) + '%"></span></span><span class="xtk-n">' + x.n + '</span></div>'; }).join('');
  } });
  TB.register({ id: 'csvconv', g: 's', n: 'Conversations CSV', form: [], out: function () { if (!has()) return needCap(); var c = conversations(App.state.packets); return c.length ? tbl(['Packet', 'Packets', 'Bytes'], c.slice(0, 8).map(function (x) { return ['<span dir="ltr">' + esc(x.proto + ' ' + x.a + ':' + x.ap + ' - ' + x.b + ':' + x.bp) + '</span>', x.packets, kb(x.bytes)]; })) + dl('conv') : '<p class="note">' + esc(t('Nothing to export in this capture.')) + '</p>'; } });
  TB.register({ id: 'csvdns', g: 's', n: 'DNS queries CSV', form: [], out: function () { if (!has()) return needCap(); var r = dnsRows(App.state.packets); return r.length ? '<p>' + r.length + '</p>' + dl('dns') : '<p class="note">' + esc(t('Nothing to export in this capture.')) + '</p>'; } });
  TB.register({ id: 'snilist', g: 's', n: 'Server names CSV', form: [], out: function () { if (!has()) return needCap(); var r = serverNames(App.state.packets); return r.length ? tbl(['Server names', 'Count'], r.slice(0, 15).map(function (x) { return ['<span dir="ltr">' + esc(x.name) + '</span>', x.n]; })) + dl('sni') : '<p class="note">' + esc(t('Nothing to export in this capture.')) + '</p>'; } });
  TB.register({ id: 'csvstats', g: 's', n: 'Statistics CSV', form: [], out: function () { if (!has()) return needCap(); var r = stats(App.state.packets); return tbl(['Packet', 'Packets', 'Bytes'], r.slice(0, 12).map(function (x) { return [esc(x.proto), x.packets, kb(x.bytes)]; })) + dl('stats'); } });
  TB.register({ id: 'macvendor', g: 'k', n: 'MAC vendor lookup', form: [{ id: 'm', label: 'MAC address', def: '3C:22:FB:7A:10:5E', type: 'text' }], out: function (v) { var r = vendor(v.m); if (!r) return '<p class="note">' + esc(t('Enter a MAC address like 00:1A:2B:3C:4D:5E.')) + '</p>'; return '<p dir="ltr"><b>' + esc(r.prefix) + '</b></p><p>' + (r.vendor ? esc(t('Vendor')) + ': <b dir="ltr">' + esc(r.vendor) + '</b>' : esc(t('Unknown vendor in the built-in list.'))) + '</p>' + (r.local ? '<p class="note">' + esc(t('Locally administered (random or virtual) address.')) + '</p>' : ''); } });
  function isAr() { return document.documentElement.classList.contains('ar') || document.documentElement.lang === 'ar'; }
  document.addEventListener('click', function (e) {
    var d = e.target.closest && e.target.closest('[data-xd2-dl]');
    if (d) { var P = App.state.packets, k = d.getAttribute('data-xd2-dl');
      if (k === 'conv') save(toCsv([['Protocol', 'Address A', 'Port A', 'Address B', 'Port B', 'Packets', 'Bytes', 'First (s)', 'Last (s)']].concat(conversations(P).map(function (c) { return [c.proto, c.a, c.ap, c.b, c.bp, c.packets, c.bytes, c.first.toFixed(6), c.last.toFixed(6)]; }))), base() + '-conversations.csv');
      else if (k === 'dns') save(toCsv([['No.', 'Time', 'Source', 'Destination', 'Name', 'Info']].concat(dnsRows(P))), base() + '-dns.csv');
      else if (k === 'sni') save(toCsv([['Server name', 'Packets']].concat(serverNames(P).map(function (x) { return [x.name, x.n]; }))), base() + '-server-names.csv');
      else if (k === 'stats') save(toCsv([['Protocol', 'Packets', 'Bytes']].concat(stats(P).map(function (x) { return [x.proto, x.packets, x.bytes]; }))), base() + '-statistics.csv');
      App.toast(t('Exported.')); }
  });

  /* ---- pcap export: the current view, or the conversation of the selected packet. Classic pcap, microsecond timestamps. ---- */
  function writePcap(packets, idxs, linkType) {
    var n = 24, i; idxs.forEach(function (k) { n += 16 + packets[k].data.length; });
    var out = new Uint8Array(n), dv = new DataView(out.buffer), o = 24;
    dv.setUint32(0, 0xa1b2c3d4, true); dv.setUint16(4, 2, true); dv.setUint16(6, 4, true); dv.setUint32(16, 262144, true); dv.setUint32(20, linkType >>> 0, true);
    idxs.forEach(function (k) { var p = packets[k], us = Math.floor((p.nsec || 0) / 1000); dv.setUint32(o, p.sec >>> 0, true); dv.setUint32(o + 4, us, true); dv.setUint32(o + 8, p.data.length, true); dv.setUint32(o + 12, Math.max(p.origLen || 0, p.data.length), true); out.set(p.data, o + 16); o += 16 + p.data.length; });
    return out;
  }
  function convIndexes(P, sel) {
    var m = P[sel] && P[sel].m; if (!m || !m.ipSrc || !m.ipDst) return [];
    var key = function (q) { var a = q.ipSrc + ':' + (q.sp || ''), b = q.ipDst + ':' + (q.dp || ''); return (q.l4 || q.proto) + '|' + (a <= b ? a + '|' + b : b + '|' + a); }, k0 = key(m), r = [];
    P.forEach(function (p, i) { if (p.m && p.m.ipSrc && p.m.ipDst && key(p.m) === k0) r.push(i); }); return r;
  }
  var isProblem = function (p) { var m = p.m || {}; return !!(m.error || m.retrans || (m.tcp && (m.tcp.flags & 4))); };
  function nextProblem(P, view, fromVi, dir) {
    var n = view.length, i; for (i = 1; i <= n; i++) { var vi = ((fromVi + dir * i) % n + n) % n; if (isProblem(P[view[vi]])) return vi; } return -1;
  }
  function exportPcap(kind) {
    var S = App.state; if (!has()) return;
    var idx = kind === 'conv' ? convIndexes(S.packets, S.sel) : S.view.slice();
    if (!idx.length) { App.toast(t(kind === 'conv' ? 'Select a packet from an IP conversation first.' : 'Nothing to export in this capture.'), true); return; }
    var bytes = writePcap(S.packets, idx, (S.cap && S.cap.linkType) || 1);
    save(bytes, base() + (kind === 'conv' ? '-conversation' : '-view') + '.pcap', 'application/vnd.tcpdump.pcap'); App.toast(t('Exported.') + ' ' + idx.length);
  }
  function jumpProblem(dir) {
    var S = App.state; if (!has()) return; var cur = S.sel >= 0 ? S.view.indexOf(S.sel) : -1, vi = nextProblem(S.packets, S.view, cur < 0 ? (dir > 0 ? -1 : 0) : cur, dir);
    if (vi < 0) App.toast(t('No problem packets in this view.')); else App.selectView(vi, true);
  }
  TB.addAR({ 'Export view as pcap': 'تصدير العرض كملف pcap', 'Export this conversation as pcap': 'تصدير هذه المحادثة كملف pcap', 'Select a packet from an IP conversation first.': 'حدّد حزمة من محادثة IP أولًا.', 'No problem packets in this view.': 'لا توجد حزم بها مشاكل في هذا العرض.', 'Save the packets in the current view, or only the selected packet\'s conversation, as a new capture file. Nothing leaves your device.': 'احفظ الحزم في العرض الحالي، أو محادثة الحزمة المحددة فقط، كملف التقاط جديد. لا يغادر شيء جهازك.', 'Next problem packet (F8)': 'الحزمة التالية بها مشكلة (F8)', 'Previous problem packet (Shift+F8)': 'الحزمة السابقة بها مشكلة (Shift+F8)' });
  TB.register({ id: 'pcapout', g: 'c', n: 'Export view as pcap', form: [], out: function () {
    if (!has()) return needCap();
    return '<p>' + esc(t('Save the packets in the current view, or only the selected packet\'s conversation, as a new capture file. Nothing leaves your device.')) + '</p><p><button class="btn primary" type="button" data-xd2-pcap="view">' + esc(t('Export view as pcap')) + '</button> <button class="btn" type="button" data-xd2-pcap="conv">' + esc(t('Export this conversation as pcap')) + '</button></p><p><button class="btn ghost sm" type="button" data-xd2-prob="1">' + esc(t('Next problem packet (F8)')) + '</button> <button class="btn ghost sm" type="button" data-xd2-prob="-1">' + esc(t('Previous problem packet (Shift+F8)')) + '</button></p>';
  } });
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-xd2-pcap]'); if (b) exportPcap(b.getAttribute('data-xd2-pcap')); var j = e.target.closest && e.target.closest('[data-xd2-prob]'); if (j) jumpProblem(Number(j.getAttribute('data-xd2-prob'))); });
  document.addEventListener('keydown', function (e) { if (e.key === 'F8' && !e.ctrlKey && !e.altKey) { e.preventDefault(); jumpProblem(e.shiftKey ? -1 : 1); } });
  /* zoom */
  var Z = 'tabshark.zoom'; function zoomSet(z) { z = Math.max(0.7, Math.min(1.6, Math.round(z * 10) / 10)); document.documentElement.style.zoom = String(z); try { localStorage.setItem(Z, String(z)); } catch (e) { /* none */ } return z; }
  var z0 = 1; try { z0 = Number(localStorage.getItem(Z)) || 1; } catch (e) { z0 = 1; } if (z0 !== 1) zoomSet(z0);
  document.addEventListener('keydown', function (e) { if (!(e.ctrlKey || e.metaKey) || e.altKey) return; var cur = Number(document.documentElement.style.zoom) || 1;
    if (e.key === '=' || e.key === '+') { e.preventDefault(); zoomSet(cur + 0.1); } else if (e.key === '-') { e.preventDefault(); zoomSet(cur - 0.1); } else if (e.key === '0') { e.preventDefault(); zoomSet(1); } });
  window.TabSharkDesktopTools2 = { histogram: histogram, conversations: conversations, dnsRows: dnsRows, serverNames: serverNames, stats: stats, vendor: vendor, toCsv: toCsv, zoomSet: zoomSet, writePcap: writePcap, convIndexes: convIndexes, nextProblem: nextProblem, exportPcap: exportPcap, jumpProblem: jumpProblem };
})();
