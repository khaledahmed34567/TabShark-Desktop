/* The sums behind the study desk: no page, no storage, so the tests can run them. */
(function (root) {
  'use strict';
  var K = {};

  /* ---- a TCP conversation from the first packet to the last, with its numbers and both sides' states ---- */
  K.talk = function (o) {
    var c = o.c, s = o.s, up = o.up, down = o.down, L = [], cs = 'CLOSED', ss = 'LISTEN';
    function say(from, flags, seq, ack, len, en, ar, c2, s2, lost) { cs = c2 || cs; ss = s2 || ss; L.push({ from: from, flags: flags, seq: seq >>> 0, ack: ack === null ? null : ack >>> 0, len: len || 0, client: cs, server: ss, lost: !!lost, why: [en, ar] }); }
    say('c', 'SYN', c, null, 0, 'The client picks a starting number and asks to open.', 'الجهاز بيختار رقم بداية ويطلب يفتح الاتصال.', 'SYN-SENT', 'SYN-RECEIVED');
    say('s', 'SYN, ACK', s, c + 1, 0, 'The server picks its own number. A SYN counts as one byte, so it acknowledges the client\'s number plus one.', 'السيرفر بيختار رقمه. والـSYN بيتحسب بايت واحد، فبيرد برقم الجهاز زائد واحد.', 'ESTABLISHED');
    say('c', 'ACK', c + 1, s + 1, 0, 'The third step. Both sides are open now.', 'الخطوة التالتة. الطرفين مفتوحين دلوقتي.', '', 'ESTABLISHED');
    if (o.lost) say('c', 'PSH, ACK', c + 1, s + 1, up, 'This packet is lost on the road. Nobody tells the client.', 'الحزمة دي ضاعت في الطريق. ومحدش بيقول للجهاز.', '', '', true);
    say('c', 'PSH, ACK', c + 1, s + 1, up, o.lost ? 'No answer came in time, so the client sends the same bytes with the same number: a retransmission.' : 'The client sends ' + up + ' bytes.', o.lost ? 'مفيش رد جه في الوقت، فالجهاز بيبعت نفس البايتات بنفس الرقم: إعادة إرسال.' : 'الجهاز بيبعت ' + up + ' بايت.');
    say('s', 'ACK', s + 1, c + 1 + up, 0, 'The acknowledgment is the number of the next byte the server waits for.', 'رقم التأكيد هو رقم البايت اللي السيرفر مستنيه بعد كده.');
    say('s', 'PSH, ACK', s + 1, c + 1 + up, down, 'The server answers with ' + down + ' bytes.', 'السيرفر بيرد بـ' + down + ' بايت.');
    say('c', 'ACK', c + 1 + up, s + 1 + down, 0, 'The client has them all.', 'الجهاز استلمهم كلهم.');
    say('c', 'FIN, ACK', c + 1 + up, s + 1 + down, 0, 'The client has no more to send.', 'الجهاز معندوش حاجة تانية يبعتها.', 'FIN-WAIT-1', 'CLOSE-WAIT');
    say('s', 'ACK', s + 1 + down, c + 2 + up, 0, 'A FIN counts as one byte too.', 'الـFIN برضه بيتحسب بايت واحد.', 'FIN-WAIT-2');
    say('s', 'FIN, ACK', s + 1 + down, c + 2 + up, 0, 'The server closes its side.', 'السيرفر بيقفل ناحيته.', 'TIME-WAIT', 'LAST-ACK');
    say('c', 'ACK', c + 2 + up, s + 2 + down, 0, 'The last one. The client waits a while before it forgets the connection, in case this packet is lost.', 'آخر حزمة. والجهاز بيستنى شوية قبل ما ينسى الاتصال، لو الحزمة دي ضاعت.', '', 'CLOSED');
    return L;
  };

  /* ---- the headers at the start of a packet, field by field ---- */
  K.bytes = function (t) { var h = String(t || '').replace(/0x/gi, '').replace(/[\s:,-]+/g, ''); return !h || h.length % 2 || /[^0-9a-f]/i.test(h) ? null : h.match(/../g).map(function (x) { return parseInt(x, 16); }); };
  K.checksum = function (b) { var s = 0; for (var i = 0; i < b.length; i += 2) s += b[i] * 256 + (b[i + 1] || 0); while (s > 65535) s = (s & 65535) + (s >>> 16); return ~s & 65535; };
  var PROTO = { 1: 'ICMP', 2: 'IGMP', 6: 'TCP', 17: 'UDP', 47: 'GRE', 50: 'ESP', 89: 'OSPF' }, ETHER = { 0x0800: 'IPv4', 0x0806: 'ARP', 0x86dd: 'IPv6', 0x8100: '802.1Q' };
  K.read = function (b) {
    var out = [], at = 0;
    function n(i, k) { var v = 0; while (k--) v = v * 256 + b[at + i++]; return v; }
    function hex(i, k) { return b.slice(at + i, at + i + k).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(':'); }
    function ip(i) { return b.slice(at + i, at + i + 4).join('.'); }
    function put(name, size, f) { out.push({ name: name, size: size, fields: f }); at += size; }
    function left() { return b.length - at; }
    var next = '';
    var eth = left() >= 14 && !!ETHER[n(12, 2)];
    if (!(eth && (n(12, 2) !== 0x0800 || b[14] >> 4 === 4)) && left() >= 20 && b[0] >> 4 === 4 && (b[0] & 15) >= 5) next = 'IPv4';
    else if (left() >= 14) { var type = n(12, 2); next = ETHER[type] || ''; put('Ethernet', 14, [['Destination', 'الوجهة', 48, hex(0, 6)], ['Source', 'المصدر', 48, hex(6, 6)], ['Type', 'النوع', 16, '0x' + ('000' + type.toString(16)).slice(-4) + (next ? ' ' + next : '')]]); }
    if (next === 'IPv4') {
      if (left() < 20 || b[at] >> 4 !== 4) return out;
      var ihl = (b[at] & 15) * 4; if (ihl < 20 || left() < ihl) return out;
      var fl = n(6, 2), p = b[at + 9], good = K.checksum(b.slice(at, at + ihl)) === 0;
      put('IPv4', ihl, [['Version', 'الإصدار', 4, 4], ['Header length', 'طول الهيدر', 4, ihl / 4 + ' × 4 = ' + ihl], ['DSCP and ECN', 'الأولوية', 8, b[at + 1]], ['Total length', 'الطول الكلي', 16, n(2, 2)], ['Identification', 'رقم التعريف', 16, n(4, 2)], ['Flags', 'الأعلام', 3, [fl & 0x4000 ? 'DF' : '', fl & 0x2000 ? 'MF' : ''].filter(Boolean).join(' ') || '0'], ['Fragment offset', 'مكان الجزء', 13, (fl & 0x1fff) * 8], ['TTL', 'TTL', 8, b[at + 8]], ['Protocol', 'البروتوكول', 8, p + (PROTO[p] ? ' ' + PROTO[p] : '')], ['Checksum', 'رقم التحقق', 16, '0x' + ('000' + n(10, 2).toString(16)).slice(-4), good], ['Source', 'المصدر', 32, ip(12)], ['Destination', 'الوجهة', 32, ip(16)]].concat(ihl > 20 ? [['Options', 'اختيارات', (ihl - 20) * 8, hex(20, ihl - 20)]] : []));
      next = fl & 0x1fff ? '' : PROTO[p] || '';
    }
    if (next === 'ARP' && left() >= 28) put('ARP', 28, [['Hardware type', 'نوع الشبكة', 16, n(0, 2)], ['Protocol type', 'نوع البروتوكول', 16, '0x' + ('000' + n(2, 2).toString(16)).slice(-4)], ['Hardware size', 'طول عنوان MAC', 8, b[at + 4]], ['Protocol size', 'طول عنوان IP', 8, b[at + 5]], ['Operation', 'العملية', 16, n(6, 2) + (n(6, 2) === 1 ? ' request' : n(6, 2) === 2 ? ' reply' : '')], ['Sender MAC', 'MAC المرسل', 48, hex(8, 6)], ['Sender IP', 'IP المرسل', 32, ip(14)], ['Target MAC', 'MAC المطلوب', 48, hex(18, 6)], ['Target IP', 'IP المطلوب', 32, ip(24)]]);
    if (next === 'TCP' && left() >= 20) {
      var off = (b[at + 12] >> 4) * 4, f = b[at + 13]; if (off < 20 || left() < off) return out;
      put('TCP', off, [['Source port', 'بورت المصدر', 16, n(0, 2)], ['Destination port', 'بورت الوجهة', 16, n(2, 2)], ['Sequence number', 'رقم التسلسل', 32, n(4, 4)], ['Acknowledgment number', 'رقم التأكيد', 32, n(8, 4)], ['Header length', 'طول الهيدر', 4, off / 4 + ' × 4 = ' + off], ['Reserved', 'محجوز', 4, b[at + 12] & 15], ['Flags', 'الأعلام', 8, ['CWR', 'ECE', 'URG', 'ACK', 'PSH', 'RST', 'SYN', 'FIN'].filter(function (_, i) { return f & (128 >> i); }).join(' ') || '0'], ['Window', 'النافذة', 16, n(14, 2)], ['Checksum', 'رقم التحقق', 16, '0x' + ('000' + n(16, 2).toString(16)).slice(-4)], ['Urgent pointer', 'مؤشر العاجل', 16, n(18, 2)]].concat(off > 20 ? [['Options', 'اختيارات', (off - 20) * 8, hex(20, off - 20)]] : []));
    }
    if (next === 'UDP' && left() >= 8) put('UDP', 8, [['Source port', 'بورت المصدر', 16, n(0, 2)], ['Destination port', 'بورت الوجهة', 16, n(2, 2)], ['Length', 'الطول', 16, n(4, 2)], ['Checksum', 'رقم التحقق', 16, '0x' + ('000' + n(6, 2).toString(16)).slice(-4)]]);
    if (next === 'ICMP' && left() >= 8) put('ICMP', 8, [['Type', 'النوع', 8, b[at] + (b[at] === 8 ? ' echo request' : b[at] === 0 ? ' echo reply' : b[at] === 3 ? ' unreachable' : b[at] === 11 ? ' time exceeded' : '')], ['Code', 'الكود', 8, b[at + 1]], ['Checksum', 'رقم التحقق', 16, '0x' + ('000' + n(2, 2).toString(16)).slice(-4)], ['The rest', 'الباقي', 32, hex(4, 4)]]);
    if (left() > 0) out.push({ name: 'Data', size: left(), fields: [] });
    return out;
  };
  K.samples = function () {
    var ip = function (p, rest, a, z) { var h = [0x45, 0, 0, 20 + rest.length, 0x1c, 0x46, 0x40, 0, 64, p, 0, 0].concat(a, z), c = K.checksum(h); h[10] = c >> 8; h[11] = c & 255; return h.concat(rest); }, me = [192, 168, 1, 10], mac = [0x3c, 0x52, 0x82, 0x11, 0x20, 0x09], gw = [0xa4, 0x91, 0xb1, 0x40, 0x07, 0x5e];
    var hex = function (l) { return l.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(' '); }, ping = [8, 0, 0, 0, 0, 1, 0, 7, 97, 98, 99, 100], c = K.checksum(ping); ping[2] = c >> 8; ping[3] = c & 255;
    return [['TCP SYN', hex(gw.concat(mac, [8, 0], ip(6, [0xc0, 0x10, 1, 0xbb, 0x1a, 0x2b, 0x3c, 0x4d, 0, 0, 0, 0, 0x60, 2, 0xfa, 0xf0, 0x5c, 0x1e, 0, 0, 2, 4, 5, 0xb4], me, [203, 0, 113, 80])))], ['UDP', hex(gw.concat(mac, [8, 0], ip(17, [0xd4, 0x31, 0, 53, 0, 12, 0x2a, 0x10, 0x5a, 0x11, 1, 0], me, [192, 168, 1, 1])))], ['Ping', hex(ip(1, ping, me, [192, 0, 2, 1]))], ['ARP', hex([255, 255, 255, 255, 255, 255].concat(mac, [8, 6, 0, 1, 8, 0, 6, 4, 0, 1], mac, me, [0, 0, 0, 0, 0, 0, 192, 168, 1, 1]))]];
  };

  /* ---- marks: points weighted by hours; a course without a mark is not counted ---- */
  K.gpa = function (l) { var h = 0, p = 0; l.forEach(function (x) { var a = Number(x.h), b = Number(x.p); if (a > 0 && x.p !== '' && x.p != null && b >= 0 && isFinite(a + b)) { h += a; p += a * b; } }); return { hours: h, points: p, value: h ? p / h : null }; };
  /* the average the remaining hours need for a target */
  K.need = function (now, target, more) { return more > 0 ? (target * (now.hours + more) - now.points) / more : null; };

  /* ---- the timetable ---- */
  K.mins = function (t) { var m = /^(\d\d):(\d\d)$/.exec(t || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
  /* what is on now, or the next one within a week; day 0 is Sunday */
  K.next = function (l, d) {
    var now = d.getDay() * 1440 + d.getHours() * 60 + d.getMinutes(), best = null;
    l.forEach(function (x) { var a = x.day * 1440 + K.mins(x.from), z = x.day * 1440 + K.mins(x.to), wait = (a - now + 10080) % 10080, on = now >= a && now < z; if (on) wait = 0; if (!best || wait < best.wait) best = { row: x, wait: wait, on: on }; });
    return best;
  };
  K.clash = function (l, x) { return l.filter(function (y) { return y !== x && y.id !== x.id && y.day === x.day && K.mins(x.from) < K.mins(y.to) && K.mins(y.from) < K.mins(x.to); })[0] || null; };

  /* ---- cards from lines: "question = answer", or a tab or a semicolon between them ---- */
  K.lines = function (t) { return String(t || '').split(/\r?\n/).map(function (l) { var m = /^\s*(.+?)\s*(?:\t|=|;|؛)\s*(.+?)\s*$/.exec(l); return m ? { q: m[1].slice(0, 300), a: m[2].slice(0, 600) } : null; }).filter(Boolean); };

  /* ---- which layer does it belong to ---- */
  K.layers = [['Application', 'التطبيق'], ['Transport', 'النقل'], ['Network', 'الشبكة'], ['Link', 'الربط']];
  K.belongs = [['HTTP', 0], ['DNS', 0], ['DHCP', 0], ['SMTP', 0], ['SSH', 0], ['FTP', 0], ['SNMP', 0], ['NTP', 0], ['TCP', 1], ['UDP', 1], ['Port number', 1, 'رقم البورت'], ['Sequence number', 1, 'رقم التسلسل'], ['IPv4', 2], ['IPv6', 2], ['ICMP', 2], ['TTL', 2], ['Router', 2, 'الراوتر'], ['Ethernet', 3], ['MAC address', 3, 'عنوان MAC'], ['Switch', 3, 'السويتش'], ['VLAN tag', 3, 'علامة VLAN'], ['Wi-Fi (802.11)', 3]];
  root.TabSharkDesk = K; if (typeof module === 'object') module.exports = K;
})(typeof window === 'object' ? window : globalThis);
