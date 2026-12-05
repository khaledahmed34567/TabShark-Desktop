/* TabShark Toolbox, part 2: tools for the selected packet, notes, session helpers and a glossary.
   Registers itself into the Toolbox. Everything runs on the device. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox;
  if (!App || !TB) return;
  var A = TB.A, esc = TB.esc, t = TB.t, pk = function () { return App.state.packets || []; };
  var ar = function () { try { return localStorage.getItem('tabshark.lang') === 'ar'; } catch (e) { return false; } };
  var L = function (en, arb) { return ar() ? arb : en; };
  TB.addAR({
    'Selected packet': 'الحزمة المحددة', 'Session and notes': 'الجلسة والملاحظات',
    'Copy packet as': 'نسخ الحزمة بصيغة', 'Byte inspector': 'فاحص البايتات', 'Packet note': 'ملاحظة على الحزمة', 'All my notes': 'كل ملاحظاتي',
    'Explain this packet': 'اشرح هذه الحزمة', 'Compare two packets': 'قارن حزمتين', 'Same conversation': 'نفس المحادثة', 'IPv4 header checksum': 'مجموع تحقق ترويسة IPv4',
    'Text inside this packet': 'النصوص داخل الحزمة', 'Randomness of this packet': 'عشوائية الحزمة', 'Traceroute path': 'مسار تتبع الطريق', 'Recent filters': 'الفلاتر الأخيرة',
    'Text found in the capture': 'النصوص الموجودة في الالتقاط', 'URLs and emails': 'الروابط والبريد', 'Capture health': 'سلامة الالتقاط', 'Glossary': 'قاموس المصطلحات',
    'Copy analysis as text': 'نسخ التحليل كنص', 'Duplicate packets': 'الحزم المكررة', 'Unencrypted traffic': 'حركة غير مشفرة', 'Biggest TCP streams': 'أكبر تدفقات TCP',
    'Select a packet first, then open this tool.': 'اختر حزمة أولاً ثم افتح هذه الأداة.', 'Format': 'الصيغة', 'Offset': 'الإزاحة', 'Length': 'الطول', 'Your note': 'ملاحظتك',
    'DNS failures': 'إخفاقات DNS', 'Problems': 'مشاكل', 'Hosts only': 'الأجهزة فقط', 'Different bytes': 'بايتات مختلفة', 'Same data': 'نفس البيانات', 'Stored value': 'القيمة المخزنة', 'Header size': 'حجم الترويسة', 'Result': 'النتيجة', 'Looks like': 'يبدو أنه', 'Payload': 'الحمولة', 'Bytes left after': 'بايتات متبقية', 'Hex': 'Hex', 'Text': 'نص', 'Shortest text to show': 'أقصر نص للعرض', 'Same as': 'مطابقة لـ', 'Saved on this device only.': 'محفوظة على هذا الجهاز فقط.', 'No notes yet.': 'لا توجد ملاحظات بعد.', 'Packet number': 'رقم الحزمة', 'Search': 'بحث', 'Term': 'المصطلح'
  });
  function sel() { var s = App.state; if (s.sel < 0 || s.view[s.sel] == null) return null; return s.packets[s.view[s.sel]] || null; }
  function needSel(fn) { return function (v) { var p = sel(); if (!p) return '<p class="note">' + esc(t('Select a packet first, then open this tool.')) + '</p>'; return fn(p, v || {}); }; }
  function needCap(fn) { return function (v) { if (!pk().length) return TB.needCap(fn)(); return fn(pk(), v || {}); }; }
  var hex2 = function (n) { return (n < 16 ? '0' : '') + n.toString(16); };
  function bytesOf(p) { return Array.prototype.slice.call(p.data); }

  /* ----- packet formats ----- */
  function b64(arr) { var s = ''; arr.forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s); }
  function formatPacket(p, fmt) {
    var a = bytesOf(p);
    if (fmt === 'hex stream') return a.map(hex2).join('');
    if (fmt === 'hex dump') { var out = []; for (var i = 0; i < a.length; i += 16) { var row = a.slice(i, i + 16); out.push(i.toString(16).padStart(4, '0') + '  ' + row.map(hex2).join(' ').padEnd(47) + '  ' + row.map(function (c) { return c >= 32 && c < 127 ? String.fromCharCode(c) : '.'; }).join('')); } return out.join('\n'); }
    if (fmt === 'C array') return 'unsigned char packet[' + a.length + '] = {\n' + a.map(function (b, i) { return (i % 12 === 0 ? '  ' : '') + '0x' + hex2(b) + (i < a.length - 1 ? ',' : '') + (i % 12 === 11 || i === a.length - 1 ? '\n' : ' '); }).join('') + '};';
    if (fmt === 'Python bytes') return 'packet = bytes.fromhex("' + a.map(hex2).join('') + '")';
    if (fmt === 'Base64') return b64(a);
    if (fmt === 'JSON summary') return JSON.stringify({ number: p.no, time: p.rel_t, length: p.origLen, captured: p.capLen, protocol: p.m.proto, source: p.m.ipSrc || p.m.ethSrc, destination: p.m.ipDst || p.m.ethDst, srcPort: p.m.sp || undefined, dstPort: p.m.dp || undefined, info: p.m.info }, null, 2);
    return '';
  }
  /* ----- byte inspector ----- */
  function inspect(p, off, len) {
    var d = p.data; off = Math.max(0, Math.floor(off) || 0); len = Math.max(1, Math.min(8, Math.floor(len) || 1));
    if (off >= d.length) return null; var b = Array.prototype.slice.call(d, off, off + len), be = 0, le = 0, i;
    for (i = 0; i < b.length; i++) { be = be * 256 + b[i]; le += b[i] * Math.pow(256, i); }
    return { hex: b.map(hex2).join(' '), bin: b.map(function (x) { return x.toString(2).padStart(8, '0'); }).join(' '), be: be, le: le, ascii: b.map(function (c) { return c >= 32 && c < 127 ? String.fromCharCode(c) : '.'; }).join(''), count: b.length, left: d.length - off - b.length };
  }
  /* ----- IPv4 checksum verify ----- */
  function ipChecksum(p) {
    var d = p.data; if (d.length < 34 || d[12] !== 8 || d[13] !== 0) return null; var ihl = (d[14] & 15) * 4; if (ihl < 20 || 14 + ihl > d.length) return null;
    var sum = 0; for (var i = 14; i < 14 + ihl; i += 2) sum += (d[i] << 8) | d[i + 1];
    while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
    var stored = (d[24] << 8) | d[25], zeroed = sum - stored; if (zeroed < 0) { zeroed += 0xffff; }
    return { valid: sum === 0xffff, stored: '0x' + stored.toString(16).padStart(4, '0'), headerBytes: ihl };
  }
  /* ----- strings and entropy ----- */
  function strings(d, min) { var out = [], cur = ''; for (var i = 0; i <= d.length; i++) { var c = d[i]; if (c >= 32 && c < 127) cur += String.fromCharCode(c); else { if (cur.length >= min) out.push(cur); cur = ''; } } return out; }
  function entropy(d) { if (!d.length) return 0; var c = new Array(256).fill(0), i; for (i = 0; i < d.length; i++) c[d[i]]++; var h = 0; c.forEach(function (n) { if (n) { var p = n / d.length; h -= p * Math.log2(p); } }); return h; }
  function payloadOf(p) { var m = p.m; if (m.tcp && m.tcp.ps != null) return p.data.subarray(m.tcp.ps, m.tcp.pe); return p.data.subarray(Math.min(p.data.length, 42)); }
  /* ----- explain ----- */
  function explain(p) {
    var m = p.m, out = [], f = m.flags | 0, svc = TB.PORTS[m.dp] || TB.PORTS[m.sp] || '';
    var who = m.ipSrc ? m.ipSrc + (m.sp ? ':' + m.sp : '') + ' \u2192 ' + m.ipDst + (m.dp ? ':' + m.dp : '') : (m.ethSrc + ' \u2192 ' + m.ethDst);
    out.push(L('Packet ' + p.no + ' travels ' + who + ' and is ' + p.origLen + ' bytes long.', 'الحزمة ' + p.no + ' تنتقل من ' + who + ' وحجمها ' + p.origLen + ' بايت.'));
    if (m.tcp) {
      if ((f & 2) && !(f & 16)) out.push(L('It is a SYN: the sender asks to open a new TCP connection' + (svc ? ' to ' + svc : '') + '.', 'هذه SYN: المرسل يطلب فتح اتصال TCP جديد' + (svc ? ' إلى ' + svc : '') + '.'));
      else if ((f & 2) && (f & 16)) out.push(L('It is a SYN+ACK: the server accepts the connection request.', 'هذه SYN+ACK: الخادم يقبل طلب الاتصال.'));
      else if (f & 4) out.push(L('It is a RST: the connection is refused or cut off immediately. A reset to a SYN usually means the port is closed.', 'هذه RST: الاتصال مرفوض أو مقطوع فوراً. الرد بـ RST على SYN يعني غالباً أن المنفذ مغلق.'));
      else if (f & 1) out.push(L('It has FIN: this side is finished sending and is closing the connection politely.', 'فيها FIN: هذا الطرف أنهى الإرسال ويغلق الاتصال بهدوء.'));
      else if (m.tcp.len > 0) out.push(L('It carries ' + m.tcp.len + ' bytes of data' + (f & 8 ? ' and asks the receiver to pass them on right away (PSH)' : '') + '.', 'تحمل ' + m.tcp.len + ' بايت من البيانات' + (f & 8 ? ' وتطلب من المستقبل تسليمها فوراً (PSH)' : '') + '.'));
      else out.push(L('It carries no data. It only confirms (ACK) what was received.', 'لا تحمل بيانات. فقط تؤكد (ACK) استلام ما وصل.'));
      if (m.retrans) out.push(L('This looks like a retransmission: the same data was sent again, usually because no acknowledgement arrived.', 'تبدو إعادة إرسال: نفس البيانات أُرسلت مجدداً، غالباً لأن التأكيد لم يصل.'));
      if (m.tcp.win === 0 && !(f & 4)) out.push(L('Window size is 0: the receiver asks the sender to stop for now.', 'حجم النافذة 0: المستقبل يطلب من المرسل التوقف مؤقتاً.'));
    }
    if (m.dns) out.push(m.dns.qr ? L('This is a DNS reply for ' + (m.dnsNames[0] || 'a name') + ' (' + (m.dns.rcn || 'ok') + ').', 'هذا رد DNS على ' + (m.dnsNames[0] || 'اسم') + ' (' + (m.dns.rcn || 'ok') + ').') : L('This is a DNS question: "what is the address of ' + (m.dnsNames[0] || 'a name') + '?"', 'هذا سؤال DNS: "ما عنوان ' + (m.dnsNames[0] || 'اسم') + '؟"'));
    if (m.method) out.push(L('It is an unencrypted HTTP request: ' + m.method + ' to ' + (m.host || m.ipDst) + '. Anyone on the path can read it.', 'هذا طلب HTTP غير مشفر: ' + m.method + ' إلى ' + (m.host || m.ipDst) + '. أي شخص على الطريق يستطيع قراءته.'));
    if (m.status) out.push(L('It is an HTTP response with status ' + m.status + '.', 'هذا رد HTTP بحالة ' + m.status + '.'));
    if (m.sni) out.push(L('It is the start of a TLS (encrypted) connection to ' + m.sni + '.', 'هذه بداية اتصال TLS (مشفر) مع ' + m.sni + '.'));
    if (m.l4 === 'icmp') out.push(L('It is an ICMP message: ' + (m.info || '') + '. ICMP carries network status and errors, such as ping.', 'هذه رسالة ICMP: ' + (m.info || '') + '. تحمل ICMP حالة الشبكة والأخطاء مثل ping.'));
    if (m.proto === 'ARP') out.push(L('ARP maps an IP address to a MAC address on the local network: ' + (m.info || ''), 'يربط ARP عنوان IP بعنوان MAC في الشبكة المحلية: ' + (m.info || '')));
    if (m.error) out.push(L('TabShark flagged a problem in this packet: ' + (m.errKind || 'malformed') + '.', 'وضع TabShark علامة مشكلة في هذه الحزمة: ' + (m.errKind || 'تالفة') + '.'));
    if (m.ttl) { var h = TB.hops(m.ttl); if (h) out.push(L('TTL ' + m.ttl + ' suggests it started at ' + h.start + ' (' + h.os + ') and passed about ' + h.hops + ' routers.', 'قيمة TTL ' + m.ttl + ' تشير أنها بدأت من ' + h.start + ' (' + h.os + ') ومرت بحوالي ' + h.hops + ' موجّه.')); }
    return out;
  }
  /* ----- notes ----- */
  var NK = 'tabshark.notes';
  function notesAll() { try { return JSON.parse(localStorage.getItem(NK)) || {}; } catch (e) { return {}; } }
  function noteFile() { return App.state.name || 'capture'; }
  function getNote(no) { return (notesAll()[noteFile()] || {})[no] || ''; }
  function setNote(no, text) { var all = notesAll(), f = all[noteFile()] || (all[noteFile()] = {}); if (text.trim()) f[no] = text; else delete f[no]; try { localStorage.setItem(NK, JSON.stringify(all)); } catch (e) { /* storage full or blocked */ } }
  /* ----- traceroute ----- */
  function traceroute(P) {
    var hopsList = [], seen = {};
    P.forEach(function (p) { var m = p.m; if (m.l4 !== 'icmp' || !/time[- ]exceeded/i.test(m.info || '') || !m.ipSrc) return; if (!seen[m.ipSrc]) { seen[m.ipSrc] = 1; hopsList.push({ ip: m.ipSrc, no: p.no, ttl: m.ttl }); } });
    return hopsList;
  }
  /* ----- extract ----- */
  function findUrls(P) {
    var res = {}, order = [];
    P.forEach(function (p) { if (!p.data || p.data.length < 20) return; var s = ''; var d = p.data; for (var i = 0; i < d.length; i++) s += d[i] >= 32 && d[i] < 127 ? String.fromCharCode(d[i]) : ' ';
      (s.match(/https?:\/\/[^\s"'<>]{4,120}/gi) || []).concat(s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).forEach(function (u) { if (!res[u]) { res[u] = p.no; order.push(u); } }); });
    return order.map(function (u) { return { v: u, no: res[u] }; });
  }
  function allStrings(P, min) { var c = TB.counter(), first = {}; P.forEach(function (p) { strings(payloadOf(p), min).forEach(function (s) { c.add(s, 1); if (!first[s]) first[s] = p.no; }); }); return c.list().map(function (x) { return { s: x.k, n: x.n, no: first[x.k] }; }); }
  var PLAIN = { 21: 'FTP (passwords in clear)', 23: 'Telnet (everything in clear)', 25: 'SMTP (mail, often clear)', 80: 'HTTP (web, clear)', 110: 'POP3 (mail passwords in clear)', 143: 'IMAP (mail, often clear)', 161: 'SNMP v1/v2 (community string in clear)', 389: 'LDAP (directory, often clear)', 514: 'Syslog (logs in clear)', 69: 'TFTP (files in clear)', 1883: 'MQTT (IoT messages, often clear)' };
  function plainTraffic(P) { var c = TB.counter(); P.forEach(function (p) { var m = p.m; if (!m.tcp && m.l4 !== 'udp') return; var port = PLAIN[m.dp] ? m.dp : PLAIN[m.sp] ? m.sp : 0; if (port) c.add(port, 1); }); return c.list().map(function (x) { return { port: x.k, n: x.n, what: PLAIN[x.k] }; }); }
  function health(P) {
    var tcp = P.filter(function (p) { return p.m.tcp; }).length || 1, ret = P.filter(function (p) { return p.m.retrans; }).length, rst = P.filter(function (p) { return p.m.tcp && (p.m.flags & 4); }).length, err = P.filter(function (p) { return p.m.error; }).length;
    var N = window.TabSharkNetwork, d = N ? N.dnsInsights(P) : { queries: 0, unanswered: [], failed: 0 };
    var score = 100 - Math.min(35, ret / tcp * 300) - Math.min(25, rst / tcp * 200) - Math.min(25, err / P.length * 400) - Math.min(15, d.queries ? (d.unanswered.length + d.failed) / d.queries * 60 : 0);
    score = Math.max(0, Math.round(score));
    return { score: score, verdict: score >= 90 ? 'Healthy' : score >= 70 ? 'Some issues' : 'Needs attention', retrans: ret, resets: rst, errors: err, dnsBad: d.unanswered.length + d.failed, tcp: tcp };
  }
  function dupes(P) { var seen = {}, out = []; P.forEach(function (p) { if (p.data.length < 20) return; var k = p.data.length + ':' + Array.prototype.join.call(p.data, ','); if (seen[k]) out.push({ no: p.no, of: seen[k] }); else seen[k] = p.no; }); return out; }
  function streams(P) { var o = {}; P.forEach(function (p) { var m = p.m; if (!m.tcp || !m.ipSrc) return; var a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp, k = a < b ? a + ' <-> ' + b : b + ' <-> ' + a; var e = o[k] || (o[k] = { k: k, bytes: 0, packets: 0, no: p.no, a: m.ipSrc, sp: m.sp, b: m.ipDst, dp: m.dp }); e.bytes += m.tcp.len || 0; e.packets++; }); return Object.keys(o).map(function (k) { return o[k]; }).sort(function (x, y) { return y.bytes - x.bytes; }); }
  function analysisText(P) {
    var o = TB.overview(P), lines = ['TabShark analysis: ' + (App.state.name || 'capture'), 'Packets: ' + o.packets + ', bytes: ' + o.bytes + ', duration: ' + o.duration.toFixed(2) + ' s, hosts: ' + o.hosts, '', 'Protocols:'];
    TB.protoBreakdown(P).slice(0, 8).forEach(function (r) { lines.push('- ' + r.k + ': ' + r.n); });
    lines.push('', 'Top conversations:'); TB.conversations(P).slice(0, 5).forEach(function (c) { lines.push('- ' + c.k + ': ' + c.packets + ' packets, ' + c.bytes + ' bytes'); });
    var h = health(P); lines.push('', 'Health: ' + h.score + '/100 (' + h.verdict + '), retransmissions ' + h.retrans + ', resets ' + h.resets + ', problems ' + h.errors);
    return lines.join('\n');
  }
  var GLOSS = [['ACK', 'Acknowledgement. Confirms data arrived.'], ['ARP', 'Finds the MAC address that belongs to an IP address on the local network.'], ['Broadcast', 'A packet sent to every device on the local network.'], ['CIDR', 'Network notation like 10.0.0.0/24. The number is how many bits are the network part.'], ['DHCP', 'Gives a device its IP address when it joins a network.'], ['DNS', 'Turns names such as example.com into IP addresses.'], ['Ethernet frame', 'The outer envelope for a packet on a local network. It has MAC addresses.'], ['FIN', 'TCP flag that closes a connection politely.'], ['Gateway', 'The router that sends traffic out of your local network.'], ['HTTP', 'The web protocol. Not encrypted. HTTPS is HTTP inside TLS.'], ['ICMP', 'Network status and error messages. Ping uses it.'], ['IP address', 'The number that identifies a device on a network.'], ['MAC address', 'The hardware address of a network card. Used on the local network.'], ['MSS', 'Largest TCP payload one packet can carry. It depends on the MTU.'], ['MTU', 'Largest packet a link carries. Ethernet is usually 1500 bytes.'], ['NAT', 'Lets many devices share one public IP address.'], ['Packet', 'A small chunk of data sent over a network.'], ['PSH', 'TCP flag asking the receiver to deliver data to the application now.'], ['RST', 'TCP flag that aborts a connection.'], ['RTT', 'Round trip time. How long a message and its answer take.'], ['SNI', 'The server name a client sends at the start of TLS.'], ['SYN', 'TCP flag that opens a connection.'], ['TCP', 'Reliable, ordered delivery. Used by the web, email and files.'], ['TLS', 'Encryption used by HTTPS and many other protocols.'], ['TTL', 'A counter that drops each time a router forwards the packet. Stops endless loops.'], ['UDP', 'Fast delivery with no guarantees. Used by DNS, video calls and games.'], ['VLAN', 'A virtual network split inside one physical network.'], ['Window size', 'How much data the receiver can accept before it must acknowledge.']];
  var GL_AR = { ACK: 'تأكيد. يثبت وصول البيانات.', ARP: 'يعثر على عنوان MAC الخاص بعنوان IP في الشبكة المحلية.', Broadcast: 'حزمة تُرسل إلى كل الأجهزة في الشبكة المحلية.', CIDR: 'صيغة مثل 10.0.0.0/24. الرقم هو عدد بتات جزء الشبكة.', DHCP: 'يعطي الجهاز عنوان IP عند انضمامه للشبكة.', DNS: 'يحوّل أسماء مثل example.com إلى عناوين IP.', 'Ethernet frame': 'الغلاف الخارجي للحزمة في الشبكة المحلية. فيه عناوين MAC.', FIN: 'علم TCP لإغلاق الاتصال بهدوء.', Gateway: 'الموجّه الذي يخرج الحركة من شبكتك المحلية.', HTTP: 'بروتوكول الويب. غير مشفر. HTTPS هو HTTP داخل TLS.', ICMP: 'رسائل حالة وأخطاء الشبكة. يستخدمها ping.', 'IP address': 'الرقم الذي يعرّف الجهاز في الشبكة.', 'MAC address': 'عنوان بطاقة الشبكة. يُستخدم في الشبكة المحلية.', MSS: 'أكبر حمولة TCP تحملها حزمة واحدة. تعتمد على MTU.', MTU: 'أكبر حزمة يحملها الرابط. في Ethernet عادة 1500 بايت.', NAT: 'يسمح لأجهزة كثيرة بمشاركة عنوان IP عام واحد.', Packet: 'قطعة صغيرة من البيانات تُرسل عبر الشبكة.', PSH: 'علم TCP يطلب تسليم البيانات للتطبيق الآن.', RST: 'علم TCP يقطع الاتصال فوراً.', RTT: 'زمن الذهاب والعودة. المدة التي تستغرقها الرسالة وردها.', SNI: 'اسم الخادم الذي يرسله العميل في بداية TLS.', SYN: 'علم TCP لفتح اتصال.', TCP: 'تسليم موثوق ومرتب. يستخدمه الويب والبريد والملفات.', TLS: 'التشفير المستخدم في HTTPS وبروتوكولات كثيرة.', TTL: 'عداد ينقص عند كل موجّه. يمنع الدوران اللانهائي.', UDP: 'تسليم سريع بلا ضمانات. يستخدمه DNS ومكالمات الفيديو والألعاب.', VLAN: 'شبكة افتراضية منفصلة داخل شبكة فعلية واحدة.', 'Window size': 'كمية البيانات التي يقبلها المستقبل قبل أن يؤكد.' };

  var R = TB.register;
  R({ id: 'copyas', g: 'p', n: 'Copy packet as', form: [{ id: 'fmt', label: 'Format', def: 'hex stream', type: 'select', opts: ['hex stream', 'hex dump', 'C array', 'Python bytes', 'Base64', 'JSON summary'] }], out: needSel(function (p, v) { var s = formatPacket(p, v.fmt || 'hex stream'); return '<p>' + A.cbtn(s) + '</p><pre dir="ltr">' + esc(s) + '</pre>'; }) });
  R({ id: 'bytes', g: 'p', n: 'Byte inspector', form: [{ id: 'off', label: 'Offset', def: '0', type: 'number' }, { id: 'len', label: 'Length', def: '4', type: 'number' }], out: needSel(function (p, v) { var r = inspect(p, Number(v.off), Number(v.len)); if (!r) return '<p class="note">Offset is past the end of the packet (' + p.data.length + ' bytes).</p>'; return A.table(['Name', 'Value'], [['Hex', A.mono(r.hex)], ['Binary', A.mono(r.bin)], ['Number (big endian)', A.mono(r.be)], ['Number (little endian)', A.mono(r.le)], ['Text', A.mono(r.ascii)], [t('Bytes left after'), r.left]]); }) });
  R({ id: 'note', g: 'p', n: 'Packet note', form: [{ id: 'note', label: 'Your note', def: function () { var p = sel(); return p ? getNote(p.no) : ''; }, type: 'textarea' }], out: needSel(function (p, v) { if (typeof v.note === 'string') setNote(p.no, v.note); return '<p class="note">' + esc(t('Packet number')) + ' ' + p.no + '. ' + esc(t('Saved on this device only.')) + '</p>'; }) });
  R({ id: 'explain', g: 'p', n: 'Explain this packet', out: needSel(function (p) { return '<ul class="xlist">' + explain(p).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; }) });
  R({ id: 'compare', g: 'p', n: 'Compare two packets', form: [{ id: 'a', label: 'Packet number', def: function () { var p = sel(); return p ? p.no : '1'; }, type: 'number' }, { id: 'b', label: 'Packet number', def: '2', type: 'number' }], out: needCap(function (P, v) { var a = P.filter(function (p) { return p.no === Number(v.a); })[0], b = P.filter(function (p) { return p.no === Number(v.b); })[0]; if (!a || !b) return '<p class="note">' + esc(L('One of the packet numbers does not exist.', 'أحد أرقام الحزم غير موجود.')) + '</p>'; var n = Math.max(a.data.length, b.data.length), diff = []; for (var i = 0; i < n; i++) if (a.data[i] !== b.data[i]) diff.push(i); return A.table(['Name', 'Value'], [['Length', a.origLen + ' / ' + b.origLen], ['Different bytes', diff.length + ' of ' + n], ['First difference at offset', diff.length ? diff[0] : '-'], ['Same data', diff.length ? 'No' : 'Yes']]) + '<p>' + A.jbtn(a.no) + ' ' + A.jbtn(b.no) + '</p>'; }) });
  R({ id: 'sameconv', g: 'p', n: 'Same conversation', out: needSel(function (p) { var m = p.m; if (!m.ipSrc) return '<p class="note">This packet has no IP addresses.</p>'; var f = 'ip.addr == ' + m.ipSrc + ' && ip.addr == ' + m.ipDst + (m.tcp ? ' && tcp.port == ' + m.sp + ' && tcp.port == ' + m.dp : m.l4 === 'udp' ? ' && udp.port == ' + m.sp + ' && udp.port == ' + m.dp : ''); return '<p>' + A.mono(f) + '</p><p>' + A.fbtn(f, 'Apply filter') + ' ' + A.fbtn('ip.addr == ' + m.ipSrc + ' && ip.addr == ' + m.ipDst, 'Hosts only') + '</p>'; }) });
  R({ id: 'ipsum', g: 'p', n: 'IPv4 header checksum', out: needSel(function (p) { var r = ipChecksum(p); if (!r) return '<p class="note">This packet has no plain IPv4 header to check.</p>'; return A.cards([['Result', r.valid ? 'Correct' : 'Wrong'], ['Stored value', r.stored], ['Header size', r.headerBytes + ' B']]) + (r.valid ? '' : '<p class="note">' + esc(L('Captures taken on the sending machine often show wrong checksums because the network card fills them in later.', 'الالتقاطات المأخوذة على الجهاز المرسل تُظهر غالباً مجاميع خاطئة لأن بطاقة الشبكة تملؤها لاحقاً.')) + '</p>'); }) });
  R({ id: 'pstrings', g: 'p', n: 'Text inside this packet', out: needSel(function (p) { var s = strings(payloadOf(p), 4); if (!s.length) return A.none(); return '<pre dir="ltr">' + esc(s.join('\n')) + '</pre><p>' + A.cbtn(s.join('\n')) + '</p>'; }) });
  R({ id: 'entropy', g: 'p', n: 'Randomness of this packet', out: needSel(function (p) { var d = payloadOf(p); if (d.length < 16) return '<p class="note">' + esc(L('Too little data to measure.', 'بيانات قليلة جداً للقياس.')) + '</p>'; var e = entropy(d); return A.cards([['Entropy (0 to 8)', e.toFixed(2)], ['Looks like', e > 7.2 ? L('Encrypted or compressed', 'مشفّر أو مضغوط') : e > 5 ? L('Mixed binary data', 'بيانات ثنائية مختلطة') : L('Plain text or structured data', 'نص عادي أو بيانات منظمة')], ['Payload', d.length + ' B']]); }) });
  R({ id: 'trace', g: 's', n: 'Traceroute path', out: needCap(function (P) { var r = traceroute(P); if (!r.length) return '<p class="note">' + esc(L('No ICMP "time exceeded" replies. Run a traceroute while capturing to see the path.', 'لا توجد ردود ICMP "time exceeded". شغّل traceroute أثناء الالتقاط لرؤية المسار.')) + '</p>'; return A.table(['Host', 'Packet'], r.map(function (x, i) { return [(i + 1) + '. ' + A.mono(x.ip), A.jbtn(x.no)]; })); }) });
  R({ id: 'allnotes', g: 's', n: 'All my notes', out: function () { var n = notesAll()[noteFile()] || {}, k = Object.keys(n); if (!k.length) return '<p class="note">' + esc(t('No notes yet.')) + '</p>'; return A.table(['Packet', 'Your note'], k.sort(function (a, b) { return a - b; }).map(function (no) { return [A.jbtn(no), esc(n[no])]; })) + '<p>' + A.cbtn(k.map(function (no) { return '#' + no + ': ' + n[no]; }).join('\n')) + '</p>'; } });
  R({ id: 'recent', g: 's', n: 'Recent filters', out: function () { var r = []; try { r = JSON.parse(localStorage.getItem('tabshark.recentfilters')) || []; } catch (e) { r = []; } if (!r.length) return '<p class="note">' + esc(L('Filters you type will appear here.', 'الفلاتر التي تكتبها ستظهر هنا.')) + '</p>'; return A.table(['Filter', ''], r.map(function (f) { return [A.mono(f), A.fbtn(f, 'Apply filter')]; })); } });
  R({ id: 'allstrings', g: 's', n: 'Text found in the capture', form: [{ id: 'min', label: 'Shortest text to show', def: '8', type: 'number' }], out: needCap(function (P, v) { var r = allStrings(P, Math.max(3, Number(v.min) || 8)).slice(0, 40); if (!r.length) return A.none(); return A.table(['Value', 'Count', 'Packet'], r.map(function (x) { return [A.mono(x.s.slice(0, 80)), x.n, A.jbtn(x.no)]; })); }) });
  R({ id: 'urls2', g: 's', n: 'URLs and emails', out: needCap(function (P) { var r = findUrls(P).slice(0, 50); if (!r.length) return A.none(); return A.table(['Value', 'Packet'], r.map(function (x) { return [A.mono(x.v), A.jbtn(x.no)]; })); }) });
  R({ id: 'health', g: 's', n: 'Capture health', out: needCap(function (P) { var h = health(P); var col = h.score >= 90 ? '#16a34a' : h.score >= 70 ? '#d97706' : '#dc2626'; return '<p><span class="xbadge" style="background:' + col + ';color:#fff">' + h.score + ' / 100 ' + esc(L(h.verdict, { Healthy: 'سليم', 'Some issues': 'فيه مشاكل', 'Needs attention': 'يحتاج انتباه' }[h.verdict])) + '</span></p>' + A.cards([['Retransmissions', h.retrans], ['TCP resets', h.resets], ['Problems', h.errors], ['DNS failures', h.dnsBad]]); }) });
  R({ id: 'copyanalysis', g: 's', n: 'Copy analysis as text', out: needCap(function (P) { var s = analysisText(P); return '<p>' + A.cbtn(s) + '</p><pre dir="ltr">' + esc(s) + '</pre>'; }) });
  R({ id: 'dupes', g: 's', n: 'Duplicate packets', out: needCap(function (P) { var r = dupes(P); if (!r.length) return '<p class="note">' + esc(L('No identical packets.', 'لا توجد حزم متطابقة.')) + '</p>'; return A.table(['Packet', 'Same as'], r.slice(0, 50).map(function (x) { return [A.jbtn(x.no), A.jbtn(x.of)]; })); }) });
  R({ id: 'plain', g: 's', n: 'Unencrypted traffic', out: needCap(function (P) { var r = plainTraffic(P); if (!r.length) return '<p class="note">' + esc(L('No well-known unencrypted ports seen.', 'لم تُرصد منافذ معروفة غير مشفرة.')) + '</p>'; return A.table(['Port', 'Packets', 'Meaning', ''], r.map(function (x) { return [A.mono(x.port), x.n, esc(x.what), A.fbtn('tcp.port == ' + x.port + ' || udp.port == ' + x.port)]; })); }) });
  R({ id: 'streams', g: 's', n: 'Biggest TCP streams', out: needCap(function (P) { var r = streams(P).slice(0, 10); if (!r.length) return A.none(); return A.table(['Host', 'Bytes', 'Packets', ''], r.map(function (x) { return [A.mono(x.k), TB.fmtBytes(x.bytes), x.packets, A.fbtn('ip.addr == ' + x.a + ' && ip.addr == ' + x.b + ' && tcp.port == ' + x.sp + ' && tcp.port == ' + x.dp)]; })); }) });
  R({ id: 'glossary', g: 'k', n: 'Glossary', form: [{ id: 'q', label: 'Search', def: '', type: 'text' }], out: function (v) { var q = String(v.q || '').trim().toLowerCase(), r = GLOSS.filter(function (g) { return !q || g[0].toLowerCase().indexOf(q) >= 0 || g[1].toLowerCase().indexOf(q) >= 0 || (GL_AR[g[0]] || '').indexOf(q) >= 0; }); if (!r.length) return A.none(); return A.table(['Term', 'Meaning'], r.map(function (g) { return ['<b>' + esc(g[0]) + '</b>', esc(ar() && GL_AR[g[0]] ? GL_AR[g[0]] : g[1])]; })); } });

  /* remember filters the user applies */
  (function () {
    var f = document.getElementById('filter'); if (!f) return;
    function save() { var v = f.value.trim(); if (!v || App.state.filterText !== v) return; var r = []; try { r = JSON.parse(localStorage.getItem('tabshark.recentfilters')) || []; } catch (e) { r = []; } r = [v].concat(r.filter(function (x) { return x !== v; })).slice(0, 12); try { localStorage.setItem('tabshark.recentfilters', JSON.stringify(r)); } catch (e) { /* blocked */ } }
    f.addEventListener('keydown', function (e) { if (e.key === 'Enter') setTimeout(save, 0); });
    f.addEventListener('blur', function () { setTimeout(save, 0); });
  })();
  TB.more = { formatPacket: formatPacket, inspect: inspect, ipChecksum: ipChecksum, strings: strings, entropy: entropy, explain: explain, traceroute: traceroute, findUrls: findUrls, allStrings: allStrings, plainTraffic: plainTraffic, health: health, dupes: dupes, streams: streams, analysisText: analysisText, getNote: getNote, setNote: setNote };
})();
