/* TabShark Toolbox: one button, many small interactive tools.
   "Capture" tools read the packets already decoded on this device. "Calculators" need no capture.
   Nothing leaves the device. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var lang = function () { try { return localStorage.getItem('tabshark.lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var AR = {
    'Toolbox': 'الأدوات', 'Search tools': 'ابحث في الأدوات', 'Capture tools': 'أدوات الالتقاط', 'Calculators and lookups': 'حاسبات وجداول مرجعية',
    'Open a capture first to use this tool.': 'افتح ملف التقاط أولاً لاستخدام هذه الأداة.', 'Nothing found.': 'لا توجد نتائج.',
    'Copy': 'نسخ', 'Copied': 'تم النسخ', 'Show': 'اعرض', 'Filter': 'فلتر', 'Go': 'اذهب', 'Apply filter': 'طبّق الفلتر',
    'Capture overview': 'نظرة عامة على الالتقاط', 'Protocol breakdown': 'توزيع البروتوكولات', 'Top ports': 'أكثر المنافذ', 'Conversations': 'المحادثات',
    'Traffic timeline': 'خط زمني للحركة', 'Peak throughput': 'ذروة الحركة', 'Largest silences': 'أكبر فترات الصمت', 'TTL values': 'قيم TTL',
    'Device inventory (IP and MAC)': 'قائمة الأجهزة (IP وMAC)', 'IP with several MACs': 'IP بعدة عناوين MAC', 'TLS server names': 'أسماء خوادم TLS',
    'HTTP hosts': 'مضيفو HTTP', 'DNS names asked': 'أسماء DNS المطلوبة', 'Port scan check': 'كشف مسح المنافذ', 'Connections with no reply': 'اتصالات بدون رد',
    'Retransmissions': 'إعادة الإرسال', 'TCP resets': 'إعادات ضبط TCP', 'Broadcast and multicast': 'البث والبث المتعدد', 'Longest connections': 'أطول الاتصالات',
    'Zero window events': 'أحداث نافذة صفر', 'Search packet contents': 'بحث في محتوى الحزم', 'Time range filter': 'فلتر المدى الزمني', 'Filter builder': 'منشئ الفلاتر',
    'Busiest hosts by connections': 'أكثر الأجهزة اتصالات', 'Largest packets': 'أكبر الحزم', 'IPv4 and IPv6': 'IPv4 وIPv6', 'TCP flags seen': 'أعلام TCP',
    'ICMP messages': 'رسائل ICMP', 'Subnet calculator': 'حاسبة الشبكات الفرعية', 'IP converter': 'محوّل عناوين IP', 'IPv6 expand and shorten': 'توسيع واختصار IPv6',
    'Port lookup': 'بحث المنافذ', 'Text decoder': 'فك ترميز النصوص', 'Internet checksum': 'مجموع التحقق', 'MAC address formats': 'صيغ عنوان MAC',
    'Transfer time': 'زمن النقل', 'TCP flags decoder': 'فك أعلام TCP', 'DNS record types': 'أنواع سجلات DNS', 'HTTP status codes': 'رموز حالة HTTP',
    'ICMP types': 'أنواع ICMP', 'Protocol numbers': 'أرقام البروتوكولات', 'Time converter': 'محوّل الوقت', 'Filter examples': 'أمثلة فلاتر',
    'MTU and MSS': 'MTU وMSS', 'TTL to hops': 'TTL إلى قفزات', 'Number bases': 'الأنظمة العددية', 'Speed units': 'وحدات السرعة', 'Address in network?': 'هل العنوان داخل الشبكة؟',
    'Packets': 'الحزم', 'Bytes': 'البايتات', 'Count': 'العدد', 'Host': 'الجهاز', 'Port': 'المنفذ', 'Value': 'القيمة', 'Packet': 'حزمة', 'Duration': 'المدة', 'Protocol': 'البروتوكول',
    'Capture start and end': 'بداية ونهاية الالتقاط',
    'Smallest packets': 'أصغر الحزم',
    'HTTP requests': 'طلبات HTTP',
    'TCP window sizes': 'أحجام نافذة TCP',
    'First packet': 'أول حزمة',
    'Last packet': 'آخر حزمة',
    'Smallest': 'الأصغر',
    'Largest': 'الأكبر',
    'Average packet': 'متوسط الحزمة',
    'Average speed': 'متوسط السرعة',
    'Request': 'الطلب',
    'Input': 'المدخل', 'Result': 'النتيجة', 'Name': 'الاسم', 'Meaning': 'المعنى', 'None found.': 'لم يُعثر على شيء.',
    /* the six toolbox group headings, so the sidebar reads as one language */
    'Recently used': 'المستخدمة حديثًا',
    'Threat hunting': 'كشف التهديدات', 'Visual tools': 'أدوات بصرية', 'Capture tools': 'أدوات الالتقاط',
    'Selected packet': 'الحزمة المختارة', 'Session and notes': 'الجلسة والملاحظات', 'Calculators and lookups': 'حاسبات وبحث'
  };
  var t = function (s) { return lang() === 'ar' && AR[s] ? AR[s] : s; };
  var fmtBytes = function (n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };
  var fmtT = function (s) { return s < 1 ? (s * 1000).toFixed(1) + ' ms' : s < 120 ? s.toFixed(2) + ' s' : (s / 60).toFixed(1) + ' min'; };
  var pk = function () { return App.state.packets || []; };

  /* ---------- reference tables ---------- */
  var PORTS = { 20: 'FTP data', 21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS', 67: 'DHCP server', 68: 'DHCP client', 69: 'TFTP', 80: 'HTTP', 110: 'POP3', 123: 'NTP', 137: 'NetBIOS name', 138: 'NetBIOS datagram', 139: 'NetBIOS session', 143: 'IMAP', 161: 'SNMP', 162: 'SNMP trap', 389: 'LDAP', 443: 'HTTPS', 445: 'SMB', 465: 'SMTPS', 514: 'Syslog', 587: 'SMTP submission', 636: 'LDAPS', 993: 'IMAPS', 995: 'POP3S', 1433: 'SQL Server', 1521: 'Oracle', 1723: 'PPTP', 1883: 'MQTT', 1900: 'SSDP', 3306: 'MySQL', 3389: 'RDP', 5060: 'SIP', 5353: 'mDNS', 5432: 'PostgreSQL', 5900: 'VNC', 6379: 'Redis', 8080: 'HTTP alternate', 8443: 'HTTPS alternate', 27017: 'MongoDB' };
  var DNS_TYPES = { 1: ['A', 'IPv4 address'], 2: ['NS', 'Name server'], 5: ['CNAME', 'Alias to another name'], 6: ['SOA', 'Start of authority'], 12: ['PTR', 'Reverse lookup'], 15: ['MX', 'Mail server'], 16: ['TXT', 'Text record'], 28: ['AAAA', 'IPv6 address'], 33: ['SRV', 'Service location'], 43: ['DS', 'Delegation signer'], 46: ['RRSIG', 'DNSSEC signature'], 48: ['DNSKEY', 'DNSSEC key'], 65: ['HTTPS', 'HTTPS service binding'], 255: ['ANY', 'Any record'] };
  var HTTP_CODES = { 100: 'Continue', 101: 'Switching Protocols', 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 206: 'Partial Content', 301: 'Moved Permanently', 302: 'Found (temporary redirect)', 303: 'See Other', 304: 'Not Modified', 307: 'Temporary Redirect', 308: 'Permanent Redirect', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 408: 'Request Timeout', 409: 'Conflict', 410: 'Gone', 413: 'Payload Too Large', 418: "I'm a teapot", 429: 'Too Many Requests', 500: 'Internal Server Error', 501: 'Not Implemented', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout' };
  var ICMP_TYPES = { 0: 'Echo reply (ping answer)', 3: 'Destination unreachable', 4: 'Source quench (obsolete)', 5: 'Redirect', 8: 'Echo request (ping)', 9: 'Router advertisement', 10: 'Router solicitation', 11: 'Time exceeded (traceroute)', 12: 'Parameter problem', 13: 'Timestamp request', 14: 'Timestamp reply' };
  var IP_PROTOS = { 1: 'ICMP', 2: 'IGMP', 4: 'IP-in-IP', 6: 'TCP', 17: 'UDP', 41: 'IPv6 encapsulation', 47: 'GRE', 50: 'ESP (IPsec)', 51: 'AH (IPsec)', 58: 'ICMPv6', 89: 'OSPF', 132: 'SCTP', '0x0800': 'IPv4', '0x0806': 'ARP', '0x86dd': 'IPv6', '0x8100': '802.1Q VLAN', '0x88cc': 'LLDP' };
  var FLAG_NAMES = [[1, 'FIN'], [2, 'SYN'], [4, 'RST'], [8, 'PSH'], [16, 'ACK'], [32, 'URG'], [64, 'ECE'], [128, 'CWR']];
  var EXAMPLES = [['tcp.port == 443', 'All HTTPS traffic'], ['ip.addr == 192.168.1.1', 'Anything to or from one host'], ['tcp.flags.syn && !tcp.flags.ack', 'New connection attempts'], ['tcp.flags.rst', 'Resets'], ['tcp.analysis.retransmission', 'Retransmissions'], ['dns', 'All DNS'], ['http.request.method == "POST"', 'HTTP POST requests'], ['frame.len > 1000', 'Big packets'], ['error', 'Packets with problems'], ['!arp && !dns', 'Hide ARP and DNS']];

  /* ---------- pure helpers (calculators) ---------- */
  function ip4(s) { var m = /^\s*(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*$/.exec(s); if (!m) return null; var p = m.slice(1).map(Number); if (p.some(function (x) { return x > 255; })) return null; return ((p[0] * 16777216) + (p[1] << 16) + (p[2] << 8) + p[3]) >>> 0; }
  function ip4s(n) { return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); }
  function subnet(text) {
    var m = /^\s*([\d.]+)\s*\/\s*(\d{1,2})\s*$/.exec(text); if (!m) return null;
    var a = ip4(m[1]), bits = Number(m[2]); if (a === null || bits > 32) return null;
    var mask = bits === 0 ? 0 : (0xFFFFFFFF << (32 - bits)) >>> 0, net = (a & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
    var total = Math.pow(2, 32 - bits), hosts = bits >= 31 ? (bits === 31 ? 2 : 1) : total - 2;
    return { network: ip4s(net), broadcast: ip4s(bc), mask: ip4s(mask), wildcard: ip4s((~mask) >>> 0), first: bits >= 31 ? ip4s(net) : ip4s(net + 1), last: bits >= 31 ? ip4s(bc) : ip4s(bc - 1), hosts: hosts, total: total, bits: bits };
  }
  function ipConvert(s) {
    var n = ip4(s); if (n === null) { var d = /^\s*(0x[0-9a-f]+|\d+)\s*$/i.exec(s); if (!d) return null; n = Number(d[1]); if (!(n >= 0 && n <= 4294967295)) return null; }
    return { dotted: ip4s(n), decimal: String(n), hex: '0x' + n.toString(16).padStart(8, '0'), binary: ip4s(n).split('.').map(function (x) { return Number(x).toString(2).padStart(8, '0'); }.bind(null)).join('.') };
  }
  function ip6expand(s) {
    s = s.trim().toLowerCase(); if (!/^[0-9a-f:]+$/.test(s) || (s.match(/::/g) || []).length > 1) return null;
    var parts, i;
    if (s.indexOf('::') >= 0) { var ab = s.split('::'), a = ab[0] ? ab[0].split(':') : [], b = ab[1] ? ab[1].split(':') : []; if (a.length + b.length > 7) return null; parts = a.concat(new Array(8 - a.length - b.length).fill('0'), b); }
    else parts = s.split(':');
    if (parts.length !== 8) return null;
    for (i = 0; i < 8; i++) if (!/^[0-9a-f]{1,4}$/.test(parts[i])) return null;
    return parts.map(function (x) { return x.padStart(4, '0'); });
  }
  function ip6short(parts) {
    var p = parts.map(function (x) { return x.replace(/^0+(?=.)/, ''); }), best = -1, bl = 0, i = 0;
    while (i < 8) { if (p[i] === '0') { var j = i; while (j < 8 && p[j] === '0') j++; if (j - i > bl && j - i > 1) { best = i; bl = j - i; } i = j; } else i++; }
    if (best < 0) return p.join(':');
    return p.slice(0, best).join(':') + '::' + p.slice(best + bl).join(':');
  }
  function decodeText(s) {
    var out = {};
    var hexClean = s.replace(/[\s:]|0x/gi, '');
    if (/^[0-9a-f]+$/i.test(hexClean) && hexClean.length % 2 === 0 && hexClean.length) { var b = hexClean.match(/../g).map(function (x) { return parseInt(x, 16); }); out['From hex'] = b.map(function (c) { return c >= 32 && c < 127 ? String.fromCharCode(c) : '.'; }).join(''); }
    try { if (/^[A-Za-z0-9+/=\s]+$/.test(s) && s.trim().length % 4 === 0) { var bin = atob(s.trim()); out['From Base64'] = bin.split('').map(function (ch) { var c = ch.charCodeAt(0); return c >= 32 && c < 127 ? ch : '.'; }).join(''); } } catch (e) { /* not base64 */ }
    try { if (/%[0-9a-f]{2}|\+/i.test(s)) out['From URL encoding'] = decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { /* bad url encoding */ }
    out['To hex'] = Array.prototype.map.call(unescape(encodeURIComponent(s)), function (c) { return c.charCodeAt(0).toString(16).padStart(2, '0'); }).join(' ');
    try { out['To Base64'] = btoa(unescape(encodeURIComponent(s))); } catch (e) { /* skip */ }
    out['To URL encoding'] = encodeURIComponent(s);
    return out;
  }
  function checksum(hex) {
    var h = hex.replace(/[\s:]|0x/gi, ''); if (!/^[0-9a-f]*$/i.test(h) || !h.length) return null;
    if (h.length % 2) h += '0';
    var sum = 0; for (var i = 0; i < h.length; i += 4) sum += parseInt(h.substr(i, 4).padEnd(4, '0'), 16);
    while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
    return { sum: '0x' + sum.toString(16).padStart(4, '0'), checksum: '0x' + ((~sum) & 0xffff).toString(16).padStart(4, '0') };
  }
  function macFormats(s) {
    var h = s.replace(/[^0-9a-f]/gi, '').toLowerCase(); if (h.length !== 12) return null;
    var pr = h.match(/../g), first = parseInt(pr[0], 16);
    return { colon: pr.join(':'), dash: pr.join('-').toUpperCase(), cisco: h.match(/..../g).join('.'), plain: h.toUpperCase(),
      kind: (first & 1 ? 'Multicast' : 'Unicast') + (first & 2 ? ', locally administered (often random or virtual)' : ', globally unique') };
  }
  var UNIT = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1048576, GiB: 1073741824 };
  var RATE = { 'bps': 1, 'Kbps': 1e3, 'Mbps': 1e6, 'Gbps': 1e9 };
  function transfer(size, su, speed, ru) { var bits = size * UNIT[su] * 8, bps = speed * RATE[ru]; if (!(bps > 0) || !(bits >= 0)) return null; return bits / bps; }
  function flagsDecode(v) { var n = typeof v === 'string' ? parseInt(v, /^0x/i.test(v) ? 16 : 10) : v; if (!(n >= 0 && n < 512)) return null; return FLAG_NAMES.filter(function (f) { return n & f[0]; }).map(function (f) { return f[1]; }); }
  function epoch(s) {
    s = s.trim(); var d;
    if (/^\d{9,13}(\.\d+)?$/.test(s)) { var n = Number(s); d = new Date(n > 1e11 ? n : n * 1000); } else { d = new Date(s); }
    if (isNaN(d.getTime())) return null;
    return { utc: d.toISOString(), seconds: String(Math.floor(d.getTime() / 1000)), millis: String(d.getTime()) };
  }
  function hops(ttl) { ttl = Number(ttl); if (!(ttl >= 1 && ttl <= 255)) return null; var starts = [32, 64, 128, 255], st = starts.filter(function (x) { return x >= ttl; })[0]; var os = { 64: 'Linux, macOS, Android, iOS', 128: 'Windows', 255: 'Network equipment, some Unix', 32: 'Old systems' }; return { start: st, hops: st - ttl, os: os[st] }; }
  function baseConv(s, from) { var n = parseInt(String(s).replace(/^0x|^0b|\s/gi, ''), from); if (isNaN(n) || n < 0) return null; return { dec: n.toString(10), hex: '0x' + n.toString(16), bin: n.toString(2), oct: n.toString(8) }; }
  function inNet(ip, cidr) { var s = subnet(cidr), a = ip4(ip); if (!s || a === null) return null; var net = ip4(s.network), bc = ip4(s.broadcast); return a >= net && a <= bc; }
  function mtu(mtuV, ipv6, opts) { var ip = ipv6 ? 40 : 20; return { mss: mtuV - ip - 20 - (opts || 0), ipHeader: ip, frame: mtuV + 14 }; }

  /* ---------- capture analysis ---------- */
  function counter() { var o = {}; return { add: function (k, n) { o[k] = (o[k] || 0) + (n || 1); }, list: function () { return Object.keys(o).map(function (k) { return { k: k, n: o[k] }; }).sort(function (a, b) { return b.n - a.n || (a.k < b.k ? -1 : 1); }); } }; }
  function protoFilter(k) { k = String(k).toLowerCase(); if (/^tls|^ssl/.test(k)) return 'tls'; if (k === 'icmpv6') return 'icmpv6'; return k.replace(/[^a-z0-9.]/g, ''); }
  function overview(P) {
    if (!P.length) return null;
    var bytes = 0, mn = Infinity, mx = 0, hostsSet = {}, dur = P[P.length - 1].rel_t - P[0].rel_t;
    P.forEach(function (p) { bytes += p.origLen; if (p.origLen < mn) mn = p.origLen; if (p.origLen > mx) mx = p.origLen; if (p.m.ipSrc) { hostsSet[p.m.ipSrc] = 1; hostsSet[p.m.ipDst] = 1; } });
    return { packets: P.length, bytes: bytes, duration: dur, hosts: Object.keys(hostsSet).length, avg: Math.round(bytes / P.length), min: mn, max: mx, pps: dur > 0 ? P.length / dur : 0, bps: dur > 0 ? bytes * 8 / dur : 0, errors: P.filter(function (p) { return p.m.error; }).length };
  }
  function protoBreakdown(P) { var c = counter(); P.forEach(function (p) { c.add(p.m.proto || 'Other', 1); }); return c.list(); }
  function topPorts(P) { var c = counter(); P.forEach(function (p) { var m = p.m; if (!m.tcp && m.l4 !== 'udp') return; var port = m.dp; var k = (m.tcp ? 'TCP ' : 'UDP ') + (m.sp < m.dp && m.sp < 1024 ? m.sp : port); c.add(k, 1); }); return c.list().map(function (x) { var n = Number(x.k.split(' ')[1]); return { k: x.k, n: x.n, name: PORTS[n] || '' }; }); }
  function conversations(P) {
    var o = {};
    P.forEach(function (p) {
      var m = p.m; if (!m.ipSrc) return; var a = m.ipSrc, b = m.ipDst; var key = a < b ? a + ' <-> ' + b : b + ' <-> ' + a;
      var c = o[key] || (o[key] = { k: key, a: a < b ? a : b, b: a < b ? b : a, packets: 0, bytes: 0, first: p.rel_t, last: p.rel_t });
      c.packets++; c.bytes += p.origLen; c.last = p.rel_t;
    });
    return Object.keys(o).map(function (k) { return o[k]; }).sort(function (x, y) { return y.bytes - x.bytes; });
  }
  function timeline(P, bins) {
    if (!P.length) return []; bins = bins || 40; var t0 = P[0].rel_t, span = Math.max(P[P.length - 1].rel_t - t0, 1e-6), out = []; for (var i = 0; i < bins; i++) out.push({ start: t0 + span * i / bins, packets: 0, bytes: 0 });
    P.forEach(function (p) { var i = Math.min(bins - 1, Math.floor((p.rel_t - t0) / span * bins)); out[i].packets++; out[i].bytes += p.origLen; });
    return out;
  }
  function peak(P) { var s = {}, best = null; P.forEach(function (p) { var k = Math.floor(p.rel_t); var e = s[k] || (s[k] = { sec: k, bytes: 0, packets: 0 }); e.bytes += p.origLen; e.packets++; }); Object.keys(s).forEach(function (k) { if (!best || s[k].bytes > best.bytes) best = s[k]; }); return best; }
  function gaps(P, n) { var g = []; for (var i = 1; i < P.length; i++) g.push({ after: P[i - 1].no, before: P[i].no, gap: P[i].rel_t - P[i - 1].rel_t }); return g.sort(function (a, b) { return b.gap - a.gap; }).slice(0, n || 10); }
  function ttls(P) { var c = counter(); P.forEach(function (p) { if (p.m.ttl) c.add(p.m.ttl, 1); }); return c.list(); }
  function inventory(P) { var o = {}; P.forEach(function (p) { var m = p.m; if (m.ipSrc && m.ethSrc) { var e = o[m.ipSrc] || (o[m.ipSrc] = { ip: m.ipSrc, macs: {}, packets: 0 }); e.macs[m.ethSrc] = 1; e.packets++; } }); return Object.keys(o).map(function (k) { return { ip: k, macs: Object.keys(o[k].macs), packets: o[k].packets }; }).sort(function (a, b) { return b.packets - a.packets; }); }
  function sniList(P) { var c = counter(); P.forEach(function (p) { if (p.m.sni) c.add(p.m.sni, 1); }); return c.list(); }
  function httpHosts(P) { var c = counter(); P.forEach(function (p) { if (p.m.method && p.m.host && !p.m.retrans) c.add(p.m.host, 1); }); return c.list(); }
  function dnsNames(P) { var c = counter(); P.forEach(function (p) { if (p.m.dns && !p.m.dns.qr && p.m.dnsNames[0]) c.add(p.m.dnsNames[0], 1); }); return c.list(); }
  function portScans(P, min) {
    var o = {}; min = min || 10;
    P.forEach(function (p) { var m = p.m; if (!m.tcp || !m.ipSrc) return; if ((m.flags & 2) && !(m.flags & 16)) { var s = o[m.ipSrc] || (o[m.ipSrc] = { ip: m.ipSrc, ports: {}, targets: {}, first: p.no }); s.ports[m.dp] = 1; s.targets[m.ipDst] = 1; } });
    return Object.keys(o).map(function (k) { return { ip: k, ports: Object.keys(o[k].ports).length, targets: Object.keys(o[k].targets).length, first: o[k].first }; }).filter(function (x) { return x.ports >= min; }).sort(function (a, b) { return b.ports - a.ports; });
  }
  function halfOpen(P) {
    var open = {}, order = [];
    P.forEach(function (p) { var m = p.m; if (!m.tcp || !m.ipSrc) return; var f = m.flags, fwd = m.ipSrc + ':' + m.sp + '>' + m.ipDst + ':' + m.dp, rev = m.ipDst + ':' + m.dp + '>' + m.ipSrc + ':' + m.sp;
      if ((f & 2) && !(f & 16)) { if (!open[fwd]) { open[fwd] = p.no; order.push(fwd); } } else if ((f & 2) && (f & 16)) delete open[rev]; else if (f & 4) delete open[rev]; });
    return order.filter(function (k) { return open[k]; }).map(function (k) { return { conn: k.replace('>', ' -> '), no: open[k] }; });
  }
  function pktList(P, fn, n) { var r = []; for (var i = 0; i < P.length && r.length < (n || 200); i++) if (fn(P[i])) r.push({ no: P[i].no, info: P[i].m.info || '', t: P[i].rel_t }); return r; }
  function bcast(P) { var c = counter(); P.forEach(function (p) { var d = p.m.ethDst; if (d && (d === 'ff:ff:ff:ff:ff:ff' || /^(01:00:5e|33:33)/i.test(d))) c.add(d === 'ff:ff:ff:ff:ff:ff' ? 'Broadcast ' + d : 'Multicast ' + d, 1); }); return c.list(); }
  function longConns(P) {
    var o = {}; P.forEach(function (p) { var m = p.m; if (!m.tcp || !m.ipSrc) return; var a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp, k = a < b ? a + ' <-> ' + b : b + ' <-> ' + a; var c = o[k] || (o[k] = { k: k, first: p.rel_t, last: p.rel_t, no: p.no, packets: 0 }); c.last = p.rel_t; c.packets++; });
    return Object.keys(o).map(function (k) { var c = o[k]; return { k: k, dur: c.last - c.first, packets: c.packets, no: c.no }; }).sort(function (a, b) { return b.dur - a.dur; });
  }
  function searchPackets(P, q, mode) {
    q = String(q); if (!q) return [];
    var needle;
    if (mode === 'hex') { var h = q.replace(/[\s:]|0x/gi, '').toLowerCase(); if (!/^[0-9a-f]+$/.test(h) || h.length % 2) return null; needle = h.match(/../g).map(function (x) { return parseInt(x, 16); }); }
    else needle = Array.prototype.map.call(q, function (c) { return c.charCodeAt(0) & 255; });
    var res = [];
    for (var i = 0; i < P.length && res.length < 200; i++) {
      var d = P[i].data, hit = -1;
      for (var j = 0; j + needle.length <= d.length && hit < 0; j++) { var k = 0; while (k < needle.length) { var a = d[j + k], b = needle[k]; if (mode !== 'hex' && a >= 65 && a <= 90) a += 32; if (mode !== 'hex' && b >= 65 && b <= 90) b += 32; if (a !== b) break; k++; } if (k === needle.length) hit = j; }
      if (hit >= 0) res.push({ no: P[i].no, offset: hit, info: P[i].m.info || '' });
    }
    return res;
  }
  function byConnections(P) { var o = {}; P.forEach(function (p) { var m = p.m; if (!m.tcp || !m.ipSrc) return; if ((m.flags & 2) && !(m.flags & 16)) { var e = o[m.ipSrc] || (o[m.ipSrc] = { n: 0, s: {} }); e.n++; e.s[m.ipDst + ':' + m.dp] = 1; } }); return Object.keys(o).map(function (k) { return { ip: k, conns: o[k].n, targets: Object.keys(o[k].s).length }; }).sort(function (a, b) { return b.conns - a.conns; }); }
  function largest(P, n) { return P.slice().sort(function (a, b) { return b.origLen - a.origLen; }).slice(0, n || 10).map(function (p) { return { no: p.no, len: p.origLen, info: p.m.info || '' }; }); }
  function ipVersions(P) { var v4 = 0, v6 = 0, other = 0; P.forEach(function (p) { if (p.m.ipv === 4) v4++; else if (p.m.ipv === 6) v6++; else other++; }); return { v4: v4, v6: v6, other: other }; }
  function flagCounts(P) { var c = counter(); P.forEach(function (p) { if (!p.m.tcp) return; var n = flagsDecode(p.m.flags); c.add(n.length ? n.join('+') : 'none', 1); }); return c.list(); }
  function icmpList(P) { return pktList(P, function (p) { return p.m.l4 === 'icmp'; }, 100); }
  function zeroWin(P) { return pktList(P, function (p) { return p.m.tcp && p.m.tcp.win === 0 && !(p.m.flags & 4); }, 100); }

  /* ---------- UI plumbing ---------- */
  var FIELDS = [['ip.addr', 'IP address'], ['ip.src', 'Source IP'], ['ip.dst', 'Destination IP'], ['tcp.port', 'TCP port'], ['udp.port', 'UDP port'], ['frame.len', 'Packet length'], ['ip.ttl', 'TTL'], ['dns.qry.name', 'DNS name'], ['http.host', 'HTTP host'], ['http.request.method', 'HTTP method'], ['eth.addr', 'MAC address'], ['frame.number', 'Packet number']];
  var OPS = ['==', '!=', '>', '<', '>=', '<=', 'contains'];
  function buildFilter(field, op, val) {
    val = String(val).trim(); if (!val) return '';
    var numeric = /^-?\d+(\.\d+)?$/.test(val) || /^\d+\.\d+\.\d+\.\d+$/.test(val) || /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(val);
    return field + ' ' + op + ' ' + (numeric ? val : '"' + val.replace(/"/g, '') + '"');
  }
  var A = {
    table: function (head, rows) { return '<table class="xtable"><thead><tr>' + head.map(function (h) { return '<th>' + esc(t(h)) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>'; },
    cards: function (c) { return '<div class="xsummary">' + c.map(function (x) { return '<div><span>' + esc(t(x[0])) + '</span><b dir="ltr">' + esc(x[1]) + '</b></div>'; }).join('') + '</div>'; },
    fbtn: function (f, label) { return '<button class="mini" type="button" data-f="' + esc(f) + '">' + esc(t(label || 'Filter')) + '</button>'; },
    jbtn: function (no) { return '<button class="mini" type="button" data-no="' + no + '">#' + no + '</button>'; },
    cbtn: function (txt) { return '<button class="mini" type="button" data-copy="' + esc(txt) + '">' + esc(t('Copy')) + '</button>'; },
    mono: function (s) { return '<span class="mono" dir="ltr">' + esc(s) + '</span>'; },
    none: function () { return '<p class="note">' + esc(t('None found.')) + '</p>'; }
  };
  function needCap(fn) { return function () { if (!pk().length) return '<p class="note">' + esc(t('Open a capture first to use this tool.')) + '</p>'; return fn(pk()); }; }
  function bars(rows, fmt, filterFn) {
    var mx = Math.max.apply(null, rows.map(function (r) { return r.n; })) || 1;
    return '<table class="xtable"><tbody>' + rows.map(function (r) { return '<tr><td>' + A.mono(r.k) + '</td><td class="num">' + (fmt ? fmt(r.n) : r.n) + '</td><td class="barcell"><span class="bar" style="width:' + (r.n / mx * 100).toFixed(1) + '%"></span></td><td>' + (filterFn ? A.fbtn(filterFn(r)) : '') + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  /* A tool is { id, g, n, form?: [{id,label,def,type,opts}], out(vals) -> html } */
  var TOOLS = [
    /* capture */
    { id: 'overview', g: 'c', n: 'Capture overview', out: needCap(function (P) { var o = overview(P); return A.cards([['Packets', o.packets], ['Bytes', fmtBytes(o.bytes)], ['Duration', fmtT(o.duration)], ['Hosts', o.hosts], ['Average packet', o.avg + ' B'], ['Smallest', o.min + ' B'], ['Largest', o.max + ' B'], ['Packets per second', o.pps.toFixed(1)], ['Average speed', (o.bps / 1000).toFixed(1) + ' kbps'], ['Problems', o.errors]]); }) },
    { id: 'protocols', g: 'c', n: 'Protocol breakdown', out: needCap(function (P) { return bars(protoBreakdown(P).map(function (r) { return { k: r.k, n: r.n }; }), null, function (r) { return protoFilter(r.k); }); }) },
    { id: 'ports', g: 'c', n: 'Top ports', out: needCap(function (P) { var r = topPorts(P).slice(0, 15); if (!r.length) return A.none(); return A.table(['Port', 'Packets', '', ''], r.map(function (x) { var p = x.k.split(' '); return [A.mono(x.k) + (x.name ? ' ' + esc(x.name) : ''), x.n, '', A.fbtn(p[0].toLowerCase() + '.port == ' + p[1])]; })); }) },
    { id: 'convs', g: 'c', n: 'Conversations', out: needCap(function (P) { var r = conversations(P).slice(0, 20); if (!r.length) return A.none(); return A.table(['Host', 'Packets', 'Bytes', 'Duration', ''], r.map(function (c) { return [A.mono(c.k), c.packets, fmtBytes(c.bytes), fmtT(c.last - c.first), A.fbtn('ip.addr == ' + c.a + ' && ip.addr == ' + c.b)]; })); }) },
    { id: 'timeline', g: 'c', n: 'Traffic timeline', out: needCap(function (P) { var tl = timeline(P, 40), mx = Math.max.apply(null, tl.map(function (b) { return b.bytes; })) || 1; return '<div class="xspark" dir="ltr">' + tl.map(function (b) { return '<i title="' + esc(fmtT(b.start) + ': ' + b.packets + ' packets, ' + fmtBytes(b.bytes)) + '" style="height:' + Math.max(2, b.bytes / mx * 100).toFixed(0) + '%"></i>'; }).join('') + '</div><p class="note">' + esc(fmtT(P[0].rel_t)) + ' - ' + esc(fmtT(P[P.length - 1].rel_t)) + '</p>'; }) },
    { id: 'peak', g: 'c', n: 'Peak throughput', out: needCap(function (P) { var b = peak(P); return A.cards([['Busiest second', t('at {n} s').split('{n}').join('\u2066' + b.sec + '\u2069')], ['Bytes', fmtBytes(b.bytes)], ['Packets', b.packets], ['Speed', (b.bytes * 8 / 1000).toFixed(1) + ' kbps']]) + '<p>' + A.fbtn('frame.time_relative >= ' + b.sec + ' && frame.time_relative < ' + (b.sec + 1), 'Show') + '</p>'; }) },
    { id: 'gaps', g: 'c', n: 'Largest silences', out: needCap(function (P) { var r = gaps(P, 10); return A.table(['Duration', 'Packet', 'Packet'], r.map(function (g) { return [fmtT(g.gap), A.jbtn(g.after), A.jbtn(g.before)]; })); }) },
    { id: 'ttl', g: 'c', n: 'TTL values', out: needCap(function (P) { var r = ttls(P).slice(0, 12); if (!r.length) return A.none(); return bars(r.map(function (x) { var h = hops(x.k); return { k: x.k + (h ? '  (' + h.os + ', ' + h.hops + ' hops)' : ''), n: x.n, raw: x.k }; }), null, function (r) { return 'ip.ttl == ' + r.raw; }); }) },
    { id: 'inventory', g: 'c', n: 'Device inventory (IP and MAC)', out: needCap(function (P) { var r = inventory(P).slice(0, 30); if (!r.length) return A.none(); return A.table(['Host', 'MAC', 'Packets', ''], r.map(function (x) { return [A.mono(x.ip), A.mono(x.macs.join(', ')), x.packets, A.fbtn('ip.addr == ' + x.ip)]; })); }) },
    { id: 'multimac', g: 'c', n: 'IP with several MACs', out: needCap(function (P) { var r = inventory(P).filter(function (x) { return x.macs.length > 1; }); if (!r.length) return '<p class="note">' + esc(t('None found.')) + '</p>'; return '<p class="note">An IP address seen with more than one MAC can be a router, a VM host, or ARP spoofing.</p>' + A.table(['Host', 'MAC', ''], r.map(function (x) { return [A.mono(x.ip), A.mono(x.macs.join(', ')), A.fbtn('ip.addr == ' + x.ip)]; })); }) },
    { id: 'sni', g: 'c', n: 'TLS server names', out: needCap(function (P) { var r = sniList(P); if (!r.length) return A.none(); return bars(r.slice(0, 20), null, function (r) { return 'tls'; }); }) },
    { id: 'httphosts', g: 'c', n: 'HTTP hosts', out: needCap(function (P) { var r = httpHosts(P); if (!r.length) return A.none(); return bars(r.slice(0, 20), null, function (r) { return 'http.host == "' + r.k + '"'; }); }) },
    { id: 'dnsnames', g: 'c', n: 'DNS names asked', out: needCap(function (P) { var r = dnsNames(P); if (!r.length) return A.none(); return bars(r.slice(0, 25), null, function (r) { return 'dns.qry.name == "' + r.k + '"'; }); }) },
    { id: 'scan', g: 'c', n: 'Port scan check', form: [{ id: 'min', label: 'Flag a host that probes at least this many ports', def: '10', type: 'number' }], out: function (v) { if (!pk().length) return needCap()(); var r = portScans(pk(), Number(v.min) || 10); if (!r.length) return '<p class="note">No host probed that many ports with SYN packets.</p>'; return A.table(['Host', 'Ports probed', 'Targets', ''], r.map(function (x) { return [A.mono(x.ip), x.ports, x.targets, A.fbtn('ip.src == ' + x.ip + ' && tcp.flags.syn && !tcp.flags.ack')]; })); } },
    { id: 'halfopen', g: 'c', n: 'Connections with no reply', out: needCap(function (P) { var r = halfOpen(P).slice(0, 30); if (!r.length) return A.none(); return A.table(['Connection', 'Packet'], r.map(function (x) { return [A.mono(x.conn), A.jbtn(x.no)]; })); }) },
    { id: 'retrans', g: 'c', n: 'Retransmissions', out: needCap(function (P) { var r = pktList(P, function (p) { return p.m.tcp && p.m.retrans; }, 50); if (!r.length) return A.none(); return A.table(['Packet', 'Info'], r.map(function (x) { return [A.jbtn(x.no), esc(x.info)]; })) + '<p>' + A.fbtn('tcp.analysis.retransmission', 'Filter') + '</p>'; }) },
    { id: 'rst', g: 'c', n: 'TCP resets', out: needCap(function (P) { var r = pktList(P, function (p) { return p.m.tcp && (p.m.flags & 4); }, 50); if (!r.length) return A.none(); return A.table(['Packet', 'Info'], r.map(function (x) { return [A.jbtn(x.no), esc(x.info)]; })) + '<p>' + A.fbtn('tcp.flags.rst') + '</p>'; }) },
    { id: 'bcast', g: 'c', n: 'Broadcast and multicast', out: needCap(function (P) { var r = bcast(P); if (!r.length) return A.none(); return bars(r, null, function (r) { return 'eth.dst == ' + r.k.split(' ')[1]; }); }) },
    { id: 'longconn', g: 'c', n: 'Longest connections', out: needCap(function (P) { var r = longConns(P).slice(0, 10); if (!r.length) return A.none(); return A.table(['Connection', 'Duration', 'Packets', ''], r.map(function (c) { return [A.mono(c.k), fmtT(c.dur), c.packets, A.jbtn(c.no)]; })); }) },
    { id: 'zerowin', g: 'c', n: 'Zero window events', out: needCap(function (P) { var r = zeroWin(P); if (!r.length) return A.none(); return '<p class="note">A zero window means the receiver ran out of buffer and asked the sender to wait.</p>' + A.table(['Packet', 'Info'], r.slice(0, 40).map(function (x) { return [A.jbtn(x.no), esc(x.info)]; })); }) },
    { id: 'search', g: 'c', n: 'Search packet contents', form: [{ id: 'q', label: 'Text or hex to find', def: '', type: 'text' }, { id: 'mode', label: 'Type', def: 'text', type: 'select', opts: ['text', 'hex'] }], out: function (v) { if (!pk().length) return needCap()(); if (!v.q) return '<p class="note">Type something to search every packet.</p>'; var r = searchPackets(pk(), v.q, v.mode); if (r === null) return '<p class="note">Hex must be pairs of 0-9 and a-f.</p>'; if (!r.length) return A.none(); return A.table(['Packet', 'Offset', 'Info'], r.slice(0, 60).map(function (x) { return [A.jbtn(x.no), x.offset, esc(x.info)]; })); } },
    { id: 'range', g: 'c', n: 'Time range filter', form: [{ id: 'from', label: 'From (seconds)', def: '0', type: 'number' }, { id: 'to', label: 'To (seconds)', def: '1', type: 'number' }], out: function (v) { var f = 'frame.time_relative >= ' + (Number(v.from) || 0) + ' && frame.time_relative <= ' + (Number(v.to) || 0); return '<p>' + A.mono(f) + ' ' + A.fbtn(f, 'Apply filter') + '</p>'; } },
    { id: 'builder', g: 'c', n: 'Filter builder', form: [{ id: 'field', label: 'Field', def: 'ip.addr', type: 'select', opts: FIELDS.map(function (x) { return x[0]; }) }, { id: 'op', label: 'Operator', def: '==', type: 'select', opts: OPS }, { id: 'val', label: 'Value', def: '', type: 'text' }], out: function (v) { var f = buildFilter(v.field, v.op, v.val); if (!f) return '<p class="note">Enter a value.</p>'; return '<p>' + A.mono(f) + ' ' + A.fbtn(f, 'Apply filter') + ' ' + A.cbtn(f) + '</p>'; } },
    { id: 'busy', g: 'c', n: 'Busiest hosts by connections', out: needCap(function (P) { var r = byConnections(P).slice(0, 15); if (!r.length) return A.none(); return A.table(['Host', 'Connections', 'Targets', ''], r.map(function (x) { return [A.mono(x.ip), x.conns, x.targets, A.fbtn('ip.src == ' + x.ip + ' && tcp.flags.syn && !tcp.flags.ack')]; })); }) },
    { id: 'largest', g: 'c', n: 'Largest packets', out: needCap(function (P) { return A.table(['Packet', 'Bytes', 'Info'], largest(P, 10).map(function (x) { return [A.jbtn(x.no), x.len, esc(x.info)]; })); }) },
    { id: 'ipver', g: 'c', n: 'IPv4 and IPv6', out: needCap(function (P) { var v = ipVersions(P); return A.cards([['IPv4', v.v4], ['IPv6', v.v6], ['Not IP', v.other]]); }) },
    { id: 'flagseen', g: 'c', n: 'TCP flags seen', out: needCap(function (P) { var r = flagCounts(P); if (!r.length) return A.none(); return bars(r); }) },
    { id: 'icmp', g: 'c', n: 'ICMP messages', out: needCap(function (P) { var r = icmpList(P); if (!r.length) return A.none(); return A.table(['Packet', 'Info'], r.slice(0, 40).map(function (x) { return [A.jbtn(x.no), esc(x.info)]; })); }) },
    { id: 'when', g: 'c', n: 'Capture start and end', out: needCap(function (P) { var a = P[0], b = P[P.length - 1]; var f = function (p) { return new Date(p.sec * 1000 + Math.floor((p.nsec || 0) / 1e6)).toISOString(); }; return A.table(['Name', 'Value', ''], [['First packet', A.mono(f(a)), A.jbtn(a.no)], ['Last packet', A.mono(f(b)), A.jbtn(b.no)], ['Duration', A.mono(fmtT(b.rel_t - a.rel_t)), '']]); }) },
    { id: 'tiny', g: 'c', n: 'Smallest packets', out: needCap(function (P) { var r = P.slice().sort(function (a, b) { return a.origLen - b.origLen; }).slice(0, 10); return A.table(['Packet', 'Bytes', 'Info'], r.map(function (p) { return [A.jbtn(p.no), p.origLen, esc(p.m.info || '')]; })); }) },
    { id: 'urls', g: 'c', n: 'HTTP requests', out: needCap(function (P) { var r = pktList(P, function (p) { return p.m.method && !p.m.retrans; }, 60); if (!r.length) return A.none(); return A.table(['Packet', 'Request'], r.map(function (x) { return [A.jbtn(x.no), A.mono(x.info)]; })); }) },
    { id: 'windows', g: 'c', n: 'TCP window sizes', out: needCap(function (P) { var w = P.filter(function (p) { return p.m.tcp; }).map(function (p) { return p.m.tcp.win; }); if (!w.length) return A.none(); var mn = Math.min.apply(null, w), mx = Math.max.apply(null, w); return A.cards([['Smallest', mn], ['Largest', mx], ['Packets with TCP', w.length]]); }) },
    /* calculators */
    { id: 'subnet', g: 'k', n: 'Subnet calculator', form: [{ id: 'c', label: 'Network (CIDR)', def: '192.168.1.0/24', type: 'text' }], out: function (v) { var s = subnet(v.c); if (!s) return '<p class="note">Use a form like 10.0.0.0/8.</p>'; return A.table(['Name', 'Value'], [['Network', A.mono(s.network)], ['Mask', A.mono(s.mask)], ['Wildcard', A.mono(s.wildcard)], ['Broadcast', A.mono(s.broadcast)], ['First host', A.mono(s.first)], ['Last host', A.mono(s.last)], ['Usable hosts', s.hosts.toLocaleString()]]); } },
    { id: 'ipconv', g: 'k', n: 'IP converter', form: [{ id: 'ip', label: 'IPv4 address, number or hex', def: '192.168.1.10', type: 'text' }], out: function (v) { var r = ipConvert(v.ip); if (!r) return '<p class="note">Enter an IPv4 address, a decimal number or 0x hex.</p>'; return A.table(['Name', 'Value'], [['Dotted', A.mono(r.dotted)], ['Decimal', A.mono(r.decimal)], ['Hex', A.mono(r.hex)], ['Binary', A.mono(r.binary)]]); } },
    { id: 'ip6', g: 'k', n: 'IPv6 expand and shorten', form: [{ id: 'ip', label: 'IPv6 address', def: '2001:db8::1', type: 'text' }], out: function (v) { var p = ip6expand(v.ip); if (!p) return '<p class="note">Not a valid IPv6 address.</p>'; return A.table(['Name', 'Value'], [['Full', A.mono(p.join(':'))], ['Short', A.mono(ip6short(p))]]); } },
    { id: 'portlookup', g: 'k', n: 'Port lookup', form: [{ id: 'q', label: 'Port number or service name', def: '443', type: 'text' }], out: function (v) { var q = String(v.q).trim().toLowerCase(); if (!q) return ''; var r = Object.keys(PORTS).filter(function (p) { return p === q || PORTS[p].toLowerCase().indexOf(q) >= 0; }); if (!r.length) return A.none(); return A.table(['Port', 'Name'], r.map(function (p) { return [A.mono(p), esc(PORTS[p])]; })); } },
    { id: 'decode', g: 'k', n: 'Text decoder', form: [{ id: 's', label: 'Text, hex, Base64 or URL-encoded', def: 'SGVsbG8=', type: 'text' }], out: function (v) { if (!v.s) return ''; var o = decodeText(v.s); return A.table(['Name', 'Value', ''], Object.keys(o).map(function (k) { return [esc(k), A.mono(o[k]), A.cbtn(o[k])]; })); } },
    { id: 'checksum', g: 'k', n: 'Internet checksum', form: [{ id: 'h', label: 'Header bytes in hex (checksum field set to 0000)', def: '4500 0073 0000 4000 4011 0000 c0a8 0001 c0a8 00c7', type: 'text' }], out: function (v) { var r = checksum(v.h); if (!r) return '<p class="note">Enter hex bytes.</p>'; return A.table(['Name', 'Value'], [['Sum (folded)', A.mono(r.sum)], ['Checksum', A.mono(r.checksum)]]); } },
    { id: 'mac', g: 'k', n: 'MAC address formats', form: [{ id: 'm', label: 'MAC address', def: '00:1A:2B:3C:4D:5E', type: 'text' }], out: function (v) { var r = macFormats(v.m); if (!r) return '<p class="note">A MAC address has 12 hex digits.</p>'; return A.table(['Name', 'Value'], [['Colon', A.mono(r.colon)], ['Dash', A.mono(r.dash)], ['Cisco', A.mono(r.cisco)], ['Plain', A.mono(r.plain)], ['Type', esc(r.kind)]]); } },
    { id: 'transfer', g: 'k', n: 'Transfer time', form: [{ id: 'size', label: 'Size', def: '700', type: 'number' }, { id: 'su', label: 'Unit', def: 'MB', type: 'select', opts: Object.keys(UNIT) }, { id: 'speed', label: 'Speed', def: '50', type: 'number' }, { id: 'ru', label: 'Speed unit', def: 'Mbps', type: 'select', opts: Object.keys(RATE) }], out: function (v) { var s = transfer(Number(v.size), v.su, Number(v.speed), v.ru); if (s === null) return '<p class="note">Enter a size and a speed above zero.</p>'; return A.cards([['Time', fmtT(s)]]); } },
    { id: 'flagsdec', g: 'k', n: 'TCP flags decoder', form: [{ id: 'f', label: 'Flags value (like 18 or 0x12)', def: '0x12', type: 'text' }], out: function (v) { var r = flagsDecode(String(v.f).trim()); if (!r) return '<p class="note">Enter a number from 0 to 511.</p>'; return A.cards([['Flags', r.length ? r.join(' + ') : 'none']]) + '<p class="note">SYN+ACK is the server answering a new connection.</p>'; } },
    { id: 'dnstypes', g: 'k', n: 'DNS record types', form: [{ id: 'q', label: 'Search (name or number)', def: '', type: 'text' }], out: function (v) { var q = String(v.q).trim().toLowerCase(); var r = Object.keys(DNS_TYPES).filter(function (k) { return !q || k === q || DNS_TYPES[k][0].toLowerCase().indexOf(q) >= 0 || DNS_TYPES[k][1].toLowerCase().indexOf(q) >= 0; }); if (!r.length) return A.none(); return A.table(['Value', 'Name', 'Meaning'], r.map(function (k) { return [k, A.mono(DNS_TYPES[k][0]), esc(DNS_TYPES[k][1])]; })); } },
    { id: 'httpcodes', g: 'k', n: 'HTTP status codes', form: [{ id: 'q', label: 'Search (code or words)', def: '', type: 'text' }], out: function (v) { var q = String(v.q).trim().toLowerCase(); var r = Object.keys(HTTP_CODES).filter(function (k) { return !q || k.indexOf(q) === 0 || HTTP_CODES[k].toLowerCase().indexOf(q) >= 0; }); if (!r.length) return A.none(); return A.table(['Value', 'Meaning', ''], r.map(function (k) { return [k, esc(HTTP_CODES[k]), A.fbtn('http.response.code == ' + k)]; })); } },
    { id: 'icmptypes', g: 'k', n: 'ICMP types', out: function () { return A.table(['Value', 'Meaning'], Object.keys(ICMP_TYPES).map(function (k) { return [k, esc(ICMP_TYPES[k])]; })); } },
    { id: 'protonums', g: 'k', n: 'Protocol numbers', form: [{ id: 'q', label: 'Search', def: '', type: 'text' }], out: function (v) { var q = String(v.q).trim().toLowerCase(); var r = Object.keys(IP_PROTOS).filter(function (k) { return !q || String(k).toLowerCase() === q || IP_PROTOS[k].toLowerCase().indexOf(q) >= 0; }); if (!r.length) return A.none(); return A.table(['Value', 'Name'], r.map(function (k) { return [A.mono(k), esc(IP_PROTOS[k])]; })); } },
    { id: 'epoch', g: 'k', n: 'Time converter', form: [{ id: 's', label: 'Unix time or a date', def: '1700000000', type: 'text' }], out: function (v) { var r = epoch(v.s); if (!r) return '<p class="note">Enter Unix seconds, milliseconds or a date.</p>'; return A.table(['Name', 'Value'], [['UTC', A.mono(r.utc)], ['Seconds', A.mono(r.seconds)], ['Milliseconds', A.mono(r.millis)]]); } },
    { id: 'examples', g: 'k', n: 'Filter examples', out: function () { return A.table(['Filter', 'Meaning', ''], EXAMPLES.map(function (e) { return [A.mono(e[0]), esc(e[1]), A.fbtn(e[0], 'Apply filter')]; })); } },
    { id: 'mtu', g: 'k', n: 'MTU and MSS', form: [{ id: 'mtu', label: 'MTU', def: '1500', type: 'number' }, { id: 'v6', label: 'IP version', def: '4', type: 'select', opts: ['4', '6'] }, { id: 'opt', label: 'TCP option bytes', def: '0', type: 'number' }], out: function (v) { var r = mtu(Number(v.mtu), v.v6 === '6', Number(v.opt) || 0); if (!(r.mss > 0)) return '<p class="note">MTU is too small.</p>'; return A.cards([['Largest TCP payload (MSS)', r.mss + ' B'], ['IP header', r.ipHeader + ' B'], ['Frame on Ethernet', r.frame + ' B']]); } },
    { id: 'hops', g: 'k', n: 'TTL to hops', form: [{ id: 'ttl', label: 'TTL seen in a packet', def: '57', type: 'number' }], out: function (v) { var r = hops(v.ttl); if (!r) return '<p class="note">TTL is 1 to 255.</p>'; return A.cards([['Starting TTL', r.start], ['Hops away', r.hops], ['Likely system', r.os]]); } },
    { id: 'bases', g: 'k', n: 'Number bases', form: [{ id: 'n', label: 'Number', def: '255', type: 'text' }, { id: 'from', label: 'Is in', def: '10', type: 'select', opts: ['10', '16', '2', '8'] }], out: function (v) { var r = baseConv(v.n, Number(v.from)); if (!r) return '<p class="note">That is not a valid number in that base.</p>'; return A.table(['Name', 'Value'], [['Decimal', A.mono(r.dec)], ['Hex', A.mono(r.hex)], ['Binary', A.mono(r.bin)], ['Octal', A.mono(r.oct)]]); } },
    { id: 'speed', g: 'k', n: 'Speed units', form: [{ id: 'v', label: 'Value', def: '100', type: 'number' }, { id: 'u', label: 'Unit', def: 'Mbps', type: 'select', opts: ['Mbps', 'Gbps', 'Kbps', 'MB/s', 'KB/s'] }], out: function (v) { var x = Number(v.v); if (!(x >= 0)) return ''; var bps = { Mbps: 1e6, Gbps: 1e9, Kbps: 1e3, 'MB/s': 8e6, 'KB/s': 8e3 }[v.u] * x; return A.table(['Name', 'Value'], [['Mbps', A.mono((bps / 1e6).toFixed(3))], ['Gbps', A.mono((bps / 1e9).toFixed(4))], ['MB/s', A.mono((bps / 8e6).toFixed(3))], ['KB/s', A.mono((bps / 8e3).toFixed(1))]]); } },
    { id: 'innet', g: 'k', n: 'Address in network?', form: [{ id: 'ip', label: 'IP address', def: '192.168.1.77', type: 'text' }, { id: 'c', label: 'Network (CIDR)', def: '192.168.1.0/24', type: 'text' }], out: function (v) { var r = inNet(v.ip, v.c); if (r === null) return '<p class="note">Check the address and the CIDR.</p>'; return A.cards([['Result', r ? 'Inside the network' : 'Outside the network']]); } }
  ];

  var GROUPS = [['h', 'Threat hunting'], ['x', 'Plan tools'], ['v', 'Visual tools'], ['c', 'Capture tools'], ['p', 'Selected packet'], ['s', 'Session and notes'], ['k', 'Calculators and lookups']];
  function formHtml(tool) {
    return (tool.form || []).map(function (f) {
      var def = typeof f.def === 'function' ? f.def() : f.def;
      var ctl = f.type === 'textarea' ? '<textarea data-k="' + f.id + '" rows="5" dir="auto" spellcheck="false">' + esc(def) + '</textarea>' : f.type === 'select' ? '<select data-k="' + f.id + '">' + f.opts.map(function (o) { return '<option value="' + esc(o) + '"' + (o === def ? ' selected' : '') + '>' + esc(t(o)) + '</option>'; }).join('') + '</select>' :
        '<input data-k="' + f.id + '" type="' + (f.type === 'number' ? 'number' : 'text') + '" value="' + esc(def) + '" dir="ltr" spellcheck="false" autocomplete="off">';
      return '<label class="xfield"><span>' + esc(t(f.label)) + '</span>' + ctl + '</label>';
    }).join('');
  }
  function values(el) { var v = {}; Array.prototype.forEach.call(el.querySelectorAll('[data-k]'), function (i) { v[i.getAttribute('data-k')] = i.value; }); return v; }

  /* Packs register as their scripts run, which can be well after the panel is on screen. Without
     this, a tool that registers late is missing from the list until the panel is closed and opened
     again. One short timer coalesces a burst of registrations into a single redraw, and the redraw
     reads the search box and the current pick as it goes, so a reader's query and place survive. */
  var OPEN = null, REFRESH = null;
  function scheduleListRefresh() {
    if (!OPEN || !OPEN.list || !OPEN.list.isConnected || REFRESH) return;
    REFRESH = setTimeout(function () {
      REFRESH = null;
      if (OPEN && OPEN.list && OPEN.list.isConnected) OPEN.render();
    }, 200);
  }
  function open(startId) {
    var old = $('xtoolbox'); if (old) old.remove();
    /* a button that names a tool opens a dialog that wears that tool's name, without the recent list on top */
    var startTool = startId ? TOOLS.filter(function (x) { return x.id === startId; })[0] : null, headName = startTool ? t(startTool.n) : t('Toolbox');
    var el = document.createElement('div'); el.id = 'xtoolbox'; el.className = 'xdlg';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog xtoolbox" role="dialog" aria-modal="true" aria-label="' + esc(headName) + '">' +
      '<button class="x close" type="button" data-xclose aria-label="Close"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<h2 class="xtitle">' + esc(headName) + '</h2><div class="xtb"><nav class="xtbnav"><input type="search" class="xtbsearch" placeholder="' + esc(t('Search tools')) + '" aria-label="' + esc(t('Search tools')) + '"><div class="xtblist"></div></nav><section class="xtbmain" aria-live="polite"></section></div></div>';
    document.body.appendChild(el);
    var list = el.querySelector('.xtblist'), main = el.querySelector('.xtbmain'), search = el.querySelector('.xtbsearch'), cur = null;
    /* the dialog is usable from the keyboard alone: it takes focus when it opens, Escape
       closes it and puts focus back where it came from, the arrow keys walk the tool list,
       and Tab stays inside the dialog instead of wandering into the page behind it. */
    var prevFocus = document.activeElement;
    function close() {
      el.remove(); OPEN = null;
      try { if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus(); } catch (e) { /* gone */ }
    }
    function items() { return Array.prototype.slice.call(list.querySelectorAll('.xtbitem')); }
    function focusables() {
      return Array.prototype.slice.call(el.querySelectorAll('button, input, select, textarea')).filter(function (x) { return !x.disabled && x.type !== 'hidden'; });
    }
    function move(step) {
      var all = items(); if (!all.length) return;
      var i = all.indexOf(document.activeElement);
      var next = i < 0 ? (step > 0 ? 0 : all.length - 1) : (i + step + all.length) % all.length;
      all[next].focus();
    }
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); close(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); return; }
      if (e.key === 'Home' && document.activeElement && document.activeElement.classList.contains('xtbitem')) {
        e.preventDefault(); var a = items(); if (a.length) a[0].focus(); return;
      }
      if (e.key === 'End' && document.activeElement && document.activeElement.classList.contains('xtbitem')) {
        e.preventDefault(); var b = items(); if (b.length) b[b.length - 1].focus(); return;
      }
      if (e.key === 'Tab') {
        var f = focusables(); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      }
    });
    /* The list is long and most sessions use the same handful of tools. The last few picks are
       kept and shown first, so a tool a reader used a minute ago is one click away. Searching
       hides the block: a query is about finding, not about what was used before. */
    var RECENT_KEY = 'tabshark.recentTools', RECENT_MAX = 6;
    function readRecent() {
      try { var raw = window.localStorage.getItem(RECENT_KEY); var a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; } catch (e) { return []; }
    }
    function noteRecent(id) {
      if (!id) return;
      var a = readRecent().filter(function (x) { return x !== id; }); a.unshift(id);
      try { window.localStorage.setItem(RECENT_KEY, JSON.stringify(a.slice(0, RECENT_MAX))); } catch (e) { /* storage off */ }
    }
    function recentHtml() {
      var ids = readRecent().filter(function (id) { return TOOLS.some(function (x) { return x.id === id; }); });
      if (!ids.length) return '';
      return '<h4>' + esc(t('Recently used')) + '</h4>' + ids.map(function (id) {
        var x = TOOLS.filter(function (y) { return y.id === id; })[0];
        return '<button type="button" class="xtbitem' + (cur === x.id ? ' on' : '') + '" data-tool="' + x.id + '">' + esc(t(x.n)) + '</button>';
      }).join('');
    }
    function renderList() {
      var q = search.value.trim().toLowerCase();
      var show = TOOLS.filter(function (x) { return !q || x.n.toLowerCase().indexOf(q) >= 0 || t(x.n).toLowerCase().indexOf(q) >= 0; });
      var html = q || startTool ? '' : recentHtml();
      GROUPS.forEach(function (g) {
        var items = show.filter(function (x) { return x.g === g[0]; }); if (!items.length) return;
        html += '<h4>' + esc(t(g[1])) + '</h4>' + items.map(function (x) { return '<button type="button" class="xtbitem' + (cur === x.id ? ' on' : '') + '" data-tool="' + x.id + '">' + esc(t(x.n)) + '</button>'; }).join('');
      });
      list.innerHTML = html || '<p class="note">' + esc(t('Nothing found.')) + '</p>';
    }
    function run() { var tool = TOOLS.filter(function (x) { return x.id === cur; })[0]; if (!tool) return; var out = main.querySelector('.xtbout'); out.innerHTML = tool.out(values(main)); }
    function pick(id, quiet) {
      cur = id; if (!quiet) noteRecent(id); var tool = TOOLS.filter(function (x) { return x.id === id; })[0]; if (!tool) return;
      main.innerHTML = '<h3 class="xtbh">' + esc(t(tool.n)) + '</h3><div class="xtbform">' + formHtml(tool) + '</div><div class="xtbout"></div>';
      run(); renderList();
    }
    search.addEventListener('input', renderList);
    el.addEventListener('input', function (e) { if (e.target.closest('.xtbform')) run(); });
    el.addEventListener('change', function (e) { if (e.target.closest('.xtbform')) run(); });
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-xclose]')) { close(); return; }
      var ti = e.target.closest('[data-tool]'); if (ti) { pick(ti.getAttribute('data-tool')); return; }
      var f = e.target.closest('[data-f]'); if (f) { App.setFilter(f.getAttribute('data-f')); close(); return; }
      var n = e.target.closest('[data-no]'); if (n) { var no = Number(n.getAttribute('data-no')); close(); if (window.TabSharkExtras && window.TabSharkExtras.jumpTo) window.TabSharkExtras.jumpTo(no); return; }
      var c = e.target.closest('[data-copy]'); if (c) { var txt = c.getAttribute('data-copy'); try { navigator.clipboard.writeText(txt); } catch (x) { /* clipboard blocked */ } c.textContent = t('Copied'); }
    });
    OPEN = { list: list, render: renderList };
    renderList(); pick(startId || (pk().length ? 'overview' : 'subnet'), true);
    /* a tool opened by name is somewhere down a long list: bring its line into view */
    var on = startId && list.querySelector('.xtbitem.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'center' });
    try { search.focus({ preventScroll: true }); } catch (e) { /* nothing to focus */ }
    return el;
  }
  function addButton() {
    var wrap = $('xbtns'); if (!wrap || $('xb-toolbox')) return;
    var b = document.createElement('button'); b.className = 'btn ghost sm'; b.type = 'button'; b.id = 'xb-toolbox'; b.textContent = t('Toolbox');
    b.addEventListener('click', function () { open(); }); wrap.appendChild(b);
  }
  addButton();
  window.TabSharkToolbox = { register: function (x) { TOOLS.push(x); scheduleListRefresh(); }, addAR: function (o) { Object.keys(o).forEach(function (k) { AR[k] = o[k]; }); }, A: A, esc: esc, t: t, fmtBytes: fmtBytes, fmtT: fmtT, counter: counter, pktList: pktList, needCap: needCap, bars: bars, PORTS: PORTS, hops: hops, open: open, tools: TOOLS, subnet: subnet, ipConvert: ipConvert, ip6expand: ip6expand, ip6short: ip6short, decodeText: decodeText, checksum: checksum, macFormats: macFormats, transfer: transfer, flagsDecode: flagsDecode, epoch: epoch, hops: hops, baseConv: baseConv, inNet: inNet, mtu: mtu, buildFilter: buildFilter,
    overview: overview, protoBreakdown: protoBreakdown, protoFilter: protoFilter, topPorts: topPorts, conversations: conversations, timeline: timeline, peak: peak, gaps: gaps, ttls: ttls, inventory: inventory, sniList: sniList, httpHosts: httpHosts, dnsNames: dnsNames, portScans: portScans, halfOpen: halfOpen, bcast: bcast, longConns: longConns, searchPackets: searchPackets, byConnections: byConnections, largest: largest, ipVersions: ipVersions, flagCounts: flagCounts };
})();

try { window.TabSharkToolbox.addAR({ 'at {n} s': 'الثانية {n}' }); } catch (e) { /* no toolbox */ }
