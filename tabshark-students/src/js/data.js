/* What the practice pages teach: the cards, the question makers and the filters. Questions are made here from
   rules, so there is always another one, and every answer comes with its reason. */
(function (root) {
  'use strict';
  var D = {};
  /* port, name, over, [what it does en, ar] */
  D.ports = [
    [20, 'FTP data', 'TCP', 'carries the files in an active FTP transfer', 'بينقل الملفات في FTP الوضع النشط'],
    [21, 'FTP', 'TCP', 'carries FTP commands', 'أوامر FTP'],
    [22, 'SSH', 'TCP', 'gives an encrypted remote shell', 'دخول على جهاز بعيد بتشفير'],
    [23, 'Telnet', 'TCP', 'gives a remote shell with no encryption', 'دخول على جهاز بعيد من غير تشفير'],
    [25, 'SMTP', 'TCP', 'moves mail between servers', 'نقل الإيميل بين السيرفرات'],
    [53, 'DNS', 'UDP', 'turns names into addresses', 'تحويل الأسماء لعناوين'],
    [67, 'DHCP server', 'UDP', 'hands out addresses', 'توزيع العناوين على الأجهزة'],
    [80, 'HTTP', 'TCP', 'serves web pages with no encryption', 'صفحات الويب من غير تشفير'],
    [110, 'POP3', 'TCP', 'downloads mail to one device', 'تنزيل الإيميل على جهاز واحد'],
    [123, 'NTP', 'UDP', 'keeps clocks in step', 'ضبط الساعة'],
    [143, 'IMAP', 'TCP', 'reads mail kept on the server', 'قراية الإيميل وهو على السيرفر'],
    [161, 'SNMP', 'UDP', 'watches network devices', 'مراقبة أجهزة الشبكة'],
    [389, 'LDAP', 'TCP', 'looks up a directory of users', 'دليل المستخدمين'],
    [443, 'HTTPS', 'TCP', 'serves web pages under TLS', 'صفحات الويب بتشفير TLS'],
    [445, 'SMB', 'TCP', 'shares files between Windows computers', 'مشاركة الملفات بين أجهزة ويندوز'],
    [3306, 'MySQL', 'TCP', 'answers a MySQL database', 'قاعدة بيانات MySQL'],
    [3389, 'RDP', 'TCP', 'shows a remote Windows desktop', 'سطح مكتب ويندوز عن بعد'],
    [5060, 'SIP', 'UDP', 'sets up internet calls', 'بدء المكالمات على النت']
  ];
  /* deck, front en, front ar, back en, back ar */
  D.cards = [
    ['tcp', 'What are the three steps that open a TCP connection?', 'إيه الخطوات التلاتة اللي بتفتح اتصال TCP؟', 'SYN, then SYN+ACK, then ACK.', 'SYN، وبعدها SYN+ACK، وبعدها ACK.'],
    ['tcp', 'What does an RST mean?', 'RST معناها إيه؟', 'The connection is ended at once: the port is closed, or one side gave up.', 'الاتصال بيتقطع فورًا: البورت مقفول، أو طرف قرر يوقف.'],
    ['tcp', 'What is the difference between FIN and RST?', 'إيه الفرق بين FIN وRST؟', 'FIN closes politely after the data is sent. RST drops the connection right away.', 'FIN بتقفل بهدوء بعد ما البيانات تتبعت. RST بتقطع الاتصال على طول.'],
    ['tcp', 'Why does TCP send the same data again?', 'ليه TCP بيبعت نفس البيانات تاني؟', 'No acknowledgment came in time, or three duplicate ACKs asked for it.', 'لأن التأكيد موصلش في وقته، أو وصل 3 تأكيدات مكررة بتطلبها.'],
    ['tcp', 'What does a zero window tell the sender?', 'لما الـwindow تبقى صفر، ده بيقول إيه للمرسل؟', 'Stop sending: the receiver has no room left.', 'اقف: المستقبل مفيش عنده مكان.'],
    ['tcp', 'What does the sequence number count?', 'الـsequence number بيعد إيه؟', 'Bytes, not packets.', 'بيعد البايتات، مش الحزم.'],
    ['tcp', 'A SYN gets no answer at all. What is likely?', 'SYN اتبعتت ومفيش أي رد. الأغلب إيه؟', 'A firewall dropped it, or the host is down. A closed port would answer with RST.', 'فايروول رماها، أو الجهاز واقع. البورت المقفول كان هيرد بـRST.'],
    ['ip', 'What does TTL do?', 'الـTTL بيعمل إيه؟', 'Each router takes one off. At zero the packet is dropped, so loops end.', 'كل راوتر بينقصه واحد. لما يوصل صفر الحزمة بتترمي، فمفيش لف للأبد.'],
    ['ip', 'Which IPv4 ranges are private?', 'إيه نطاقات IPv4 الخاصة؟', '10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16.', '10.0.0.0/8 و172.16.0.0/12 و192.168.0.0/16.'],
    ['ip', 'How many usable hosts are in a /26?', 'كام جهاز يقدر يشتغل في ‎/26؟', '62: 64 addresses, less the network and the broadcast.', '62: يعني 64 عنوان ناقص عنوان الشبكة وعنوان البرودكاست.'],
    ['ip', 'What is 169.254.x.x?', 'إيه هو 169.254.x.x؟', 'An address a device gave itself because no DHCP server answered.', 'عنوان الجهاز اداه لنفسه لأن مفيش سيرفر DHCP رد عليه.'],
    ['ip', 'How long is an IPv6 address?', 'طول عنوان IPv6 كام؟', '128 bits. IPv4 is 32.', '128 بت. وIPv4 طوله 32.'],
    ['ip', 'Which IP protocol numbers are TCP, UDP and ICMP?', 'أرقام TCP وUDP وICMP في هيدر IP كام؟', 'TCP is 6, UDP is 17 and ICMP is 1.', 'TCP رقمه 6، وUDP رقمه 17، وICMP رقمه 1.'],
    ['lan', 'What does ARP find?', 'ARP بيدور على إيه؟', 'The MAC address that goes with an IPv4 address on the local network.', 'عنوان الـMAC بتاع عنوان IPv4 على الشبكة المحلية.'],
    ['lan', 'What is ff:ff:ff:ff:ff:ff?', 'إيه هو ff:ff:ff:ff:ff:ff؟', 'The broadcast address: every device on the local network gets the frame.', 'عنوان البرودكاست: كل الأجهزة على الشبكة المحلية بتاخد الفريم.'],
    ['lan', 'What are the four steps of DHCP?', 'خطوات DHCP الأربعة إيه؟', 'Discover, Offer, Request, Acknowledge.', 'Discover ثم Offer ثم Request ثم Acknowledge.'],
    ['lan', 'What does a switch learn from a frame?', 'السويتش بيتعلم إيه من الفريم؟', 'Which port the source MAC address is on.', 'عنوان الـMAC بتاع المرسل موجود على أنهي بورت.'],
    ['lan', 'What is the usual MTU on Ethernet?', 'الـMTU المعتاد على Ethernet كام؟', '1500 bytes.', '1500 بايت.'],
    ['dns', 'What is an A record, and an AAAA record?', 'سجل A وسجل AAAA فيهم إيه؟', 'A gives an IPv4 address. AAAA gives an IPv6 address.', 'A فيه عنوان IPv4. وAAAA فيه عنوان IPv6.'],
    ['dns', 'What does NXDOMAIN mean?', 'NXDOMAIN معناها إيه؟', 'The name does not exist.', 'الاسم ده مش موجود.'],
    ['dns', 'What does a CNAME record do?', 'سجل CNAME بيعمل إيه؟', 'It says this name is another name for that one.', 'بيقول إن الاسم ده اسم تاني للاسم التاني.'],
    ['dns', 'When does DNS use TCP?', 'إمتى DNS بيستخدم TCP؟', 'When an answer is too big for UDP, and for zone transfers.', 'لما الرد يبقى أكبر من UDP، وفي نقل الـzone.'],
    ['web', 'What does 404 mean, and 503?', '404 معناها إيه، و503؟', '404: the page is not there. 503: the server cannot answer right now.', '404: الصفحة مش موجودة. 503: السيرفر مش قادر يرد دلوقتي.'],
    ['web', 'What does the first digit of an HTTP status say?', 'أول رقم في كود HTTP بيقول إيه؟', '2 worked, 3 look elsewhere, 4 your request is wrong, 5 the server failed.', '2 تمام، 3 روح مكان تاني، 4 الطلب فيه غلط، 5 السيرفر فيه مشكلة.'],
    ['web', 'What can you see of an HTTPS visit in a capture?', 'إيه اللي بيبان من زيارة HTTPS في الالتقاط؟', 'The addresses, the sizes and usually the site name in the Client Hello. Not the page.', 'العناوين والأحجام وغالبًا اسم الموقع في الـClient Hello. مش الصفحة نفسها.'],
    ['web', 'What is SNI?', 'إيه هو SNI؟', 'The site name the browser sends at the start of TLS, before encryption.', 'اسم الموقع اللي المتصفح بيبعته في أول TLS قبل التشفير.'],
    ['icmp', 'What does ping send?', 'ping بيبعت إيه؟', 'ICMP echo request. The answer is echo reply.', 'ICMP echo request، والرد بيبقى echo reply.'],
    ['icmp', 'How does traceroute find each router?', 'traceroute بيعرف كل راوتر إزاي؟', 'It sends packets with TTL 1, 2, 3 and so on. Each router that drops one says so.', 'بيبعت حزم بـTTL بـ1 وبعدها 2 وبعدها 3. وكل راوتر يرمي واحدة بيبعت يقول.'],
    ['icmp', 'What does "port unreachable" mean?', 'port unreachable معناها إيه؟', 'The host is there, but nothing listens on that UDP port.', 'الجهاز موجود، بس مفيش حاجة شغالة على بورت UDP ده.'],
    ['layers', 'Name the seven OSI layers from the bottom.', 'رتّب طبقات OSI السبعة من تحت.', 'Physical, data link, network, transport, session, presentation, application.', 'Physical, Data link, Network, Transport, Session, Presentation, Application.'],
    ['layers', 'Which layer does a router work on, and a switch?', 'الراوتر شغال على أنهي طبقة، والسويتش؟', 'A router on layer 3 (IP). A switch on layer 2 (MAC).', 'الراوتر على الطبقة 3 (IP). والسويتش على الطبقة 2 (MAC).'],
    ['layers', 'What is each layer adding called?', 'لما كل طبقة تضيف الهيدر بتاعها، ده اسمه إيه؟', 'Encapsulation.', 'Encapsulation، يعني التغليف.']
  ];
  D.decks = { tcp: ['TCP', 'TCP'], ip: ['Addresses', 'العناوين'], lan: ['Local network', 'الشبكة المحلية'], dns: ['DNS', 'DNS'], web: ['Web and TLS', 'الويب وTLS'], icmp: ['ICMP', 'ICMP'], layers: ['Layers', 'الطبقات'], ports: ['Ports', 'البورتات'] };
  D.ports.forEach(function (p) { D.cards.push(['ports', 'Which service uses port ' + p[0] + '?', 'أنهي خدمة على بورت ' + p[0] + '؟', p[1] + ' over ' + p[2] + ': it ' + p[3] + '.', p[1] + ' على ' + p[2] + ': ' + p[4] + '.']); });

  /* the days between two looks at a card, box by box */
  D.boxes = [0, 1, 3, 7, 16, 35];

  /* ---- question makers: each returns { q, o: [four], a: index, why } in both languages ---- */
  D.random = function (seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  var int = function (r, a, b) { return a + Math.floor(r() * (b - a + 1)); }, one = function (r, l) { return l[int(r, 0, l.length - 1)]; };
  var ip = D.ip = function (n) { return [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.'); };
  var mask = function (p) { return p ? (0xFFFFFFFF << (32 - p)) >>> 0 : 0; };
  function mix(r, right, wrong) {
    var l = [right]; wrong.forEach(function (x) { if (l.length < 4 && l.indexOf(x) < 0) l.push(x); });
    for (var i = l.length - 1; i > 0; i--) { var j = int(r, 0, i), t = l[i]; l[i] = l[j]; l[j] = t; }
    return { o: l, a: l.indexOf(right) };
  }
  var host = function (r) { var a = one(r, [[10, int(r, 0, 255)], [172, int(r, 16, 31)], [192, 168]]); return ((a[0] << 24) | (a[1] << 16) | (int(r, 0, 255) << 8) | int(r, 1, 254)) >>> 0; };
  var FL = [['FIN', 1], ['SYN', 2], ['RST', 4], ['PSH', 8], ['ACK', 16], ['URG', 32]], flags = function (v) { return FL.filter(function (f) { return v & f[1]; }).map(function (f) { return f[0]; }).join(', '); };
  var hex2 = function (v) { return ('0' + v.toString(16)).slice(-2); };
  D.make = {
    subnet: function (r) {
      var p = int(r, 20, 30), a = host(r), m = mask(p), net = (a & m) >>> 0, size = Math.pow(2, 32 - p), bc = net + size - 1, kind = int(r, 0, 4), x;
      if (kind === 0) { x = mix(r, ip(net), [ip(net + size), ip(net + 1), ip((net - size) >>> 0), ip(bc)]); return { q: ['What is the network address of ' + ip(a) + '/' + p + '?', 'إيه عنوان الشبكة بتاع ' + ip(a) + '/' + p + '؟'], o: x.o, a: x.a, why: ['The mask is ' + ip(m) + ', so a block holds ' + size + ' addresses. This one starts at ' + ip(net) + ' and ends at ' + ip(bc) + '.', 'الماسك ' + ip(m) + '، يعني كل بلوك فيه ' + size + ' عنوان. البلوك ده بيبدأ من ' + ip(net) + ' لحد ' + ip(bc) + '.'] }; }
      if (kind === 1) { x = mix(r, ip(bc), [ip(bc - 1), ip(net), ip(bc + size), ip(bc + 1)]); return { q: ['What is the broadcast address of ' + ip(net) + '/' + p + '?', 'إيه عنوان البرودكاست بتاع ' + ip(net) + '/' + p + '؟'], o: x.o, a: x.a, why: ['The block holds ' + size + ' addresses and the last one is the broadcast: ' + ip(bc) + '.', 'البلوك فيه ' + size + ' عنوان، وآخر واحد هو البرودكاست: ' + ip(bc) + '.'] }; }
      if (kind === 2) { x = mix(r, String(size - 2), [String(size), String(size - 1), String(size / 2 - 2 > 0 ? size / 2 - 2 : size + 2), String(size * 2 - 2)]); return { q: ['How many devices can use addresses in a /' + p + '?', 'كام جهاز يقدر ياخد عنوان في ‎/' + p + '؟'], o: x.o, a: x.a, why: ['2 to the power of ' + (32 - p) + ' is ' + size + '. Take away the network and the broadcast.', '2 أس ' + (32 - p) + ' بيساوي ' + size + '. اطرح عنوان الشبكة وعنوان البرودكاست.'] }; }
      if (kind === 3) { x = mix(r, ip(m), [ip(mask(p - 1)), ip(mask(p + 1)), ip(mask(p - 2)), ip(mask(p > 21 ? p - 3 : p + 2))]); return { q: ['Which mask is /' + p + '?', 'أنهي ماسك هو ‎/' + p + '؟'], o: x.o, a: x.a, why: [p + ' ones, then zeros: ' + ip(m) + '.', p + ' واحد من الشمال والباقي أصفار: ' + ip(m) + '.'] }; }
      var same = r() < .5, b = same ? (net + int(r, 1, size - 2)) >>> 0 : (net + size + int(r, 1, size - 2)) >>> 0; if (a === net || a === bc) a = net + 1; if (b === a) b = (net + (a === net + 1 ? 2 : 1)) >>> 0;
      return { q: ['Are ' + ip(a) + '/' + p + ' and ' + ip(b) + '/' + p + ' on the same network?', 'هل ' + ip(a) + '/' + p + ' و' + ip(b) + '/' + p + ' على نفس الشبكة؟'], o: [['Yes, they talk directly', 'أيوه، بيكلموا بعض على طول'], ['No, they need a router', 'لأ، محتاجين راوتر']], a: same ? 0 : 1, why: ['The first network runs from ' + ip(net) + ' to ' + ip(bc) + '.', 'الشبكة الأولى من ' + ip(net) + ' لحد ' + ip(bc) + '.'] };
    },
    ports: function (r) {
      var p = one(D.random(int(r, 0, 1e9)), D.ports), others = D.ports.filter(function (x) { return x !== p; }), x, w = []; while (w.length < 3) { var o = one(r, others); if (w.indexOf(o) < 0) w.push(o); }
      if (r() < .5) { x = mix(r, p[1], w.map(function (o) { return o[1]; })); return { q: ['You see traffic to port ' + p[0] + '. What is it, most likely?', 'شايف ترافيك رايح على بورت ' + p[0] + '. الأغلب ده إيه؟'], o: x.o, a: x.a, why: [p[1] + ' ' + p[3] + ', on ' + p[2] + ' port ' + p[0] + '.', p[1] + ': ' + p[4] + '، على ' + p[2] + ' بورت ' + p[0] + '.'] }; }
      x = mix(r, String(p[0]), w.map(function (o) { return String(o[0]); })); return { q: ['Which port does ' + p[1] + ' use?', p[1] + ' شغال على أنهي بورت؟'], o: x.o, a: x.a, why: [p[1] + ' uses ' + p[2] + ' port ' + p[0] + '. It ' + p[3] + '.', p[1] + ' على ' + p[2] + ' بورت ' + p[0] + ': ' + p[4] + '.'] };
    },
    flags: function (r) {
      var v = one(r, [2, 18, 16, 24, 17, 4, 20, 25, 1]), x = mix(r, flags(v), [2, 18, 16, 24, 17, 4, 20, 25, 41].filter(function (q) { return q !== v; }).sort(function () { return r() - .5; }).map(flags));
      if (r() < .6) return { q: ['The TCP flags byte is 0x' + hex2(v) + '. Which flags are set?', 'بايت الـflags في TCP قيمته 0x' + hex2(v) + '. إيه الـflags الشغالة؟'], o: x.o, a: x.a, why: ['FIN 01, SYN 02, RST 04, PSH 08, ACK 10. Added up: ' + flags(v) + '.', 'FIN بـ01، SYN بـ02، RST بـ04، PSH بـ08، ACK بـ10. المجموع: ' + flags(v) + '.'] };
      var s = one(r, [['A client sent SYN and the port is open. What comes back?', 'العميل بعت SYN والبورت مفتوح. إيه اللي بيرجع؟', 'SYN, ACK', 'The second step of the handshake says yes and starts the other direction.', 'الخطوة التانية بتقول تمام وبتفتح الاتجاه التاني.'], ['A client sent SYN and the port is closed. What comes back?', 'العميل بعت SYN والبورت مقفول. إيه اللي بيرجع؟', 'RST, ACK', 'A closed port refuses at once with a reset.', 'البورت المقفول بيرفض على طول بـreset.'], ['One side has no more data to send. What does it send?', 'طرف خلّص كل البيانات اللي عنده. بيبعت إيه؟', 'FIN, ACK', 'FIN says: I am done. ACK is on in almost every packet after the first.', 'FIN معناها خلّصت. وACK شغالة في كل الحزم تقريبًا بعد أول واحدة.'], ['The server answered with SYN and ACK. What does the client send?', 'السيرفر رد بـSYN وACK. العميل بيبعت إيه؟', 'ACK', 'That is the third step, and the connection is open.', 'دي الخطوة التالتة، والاتصال كده اتفتح.']]);
      x = mix(r, s[2], ['SYN, ACK', 'RST, ACK', 'ACK', 'FIN, ACK', 'SYN'].filter(function (q) { return q !== s[2]; })); return { q: [s[0], s[1]], o: x.o, a: x.a, why: [s[3], s[4]] };
    },
    header: function (r) {
      var ttl = one(r, [64, 128, 255, 57, 113, 250]), pr = one(r, [[6, 'TCP'], [17, 'UDP'], [1, 'ICMP']]), len = int(r, 60, 1400), src = host(r), dst = host(r);
      var b = [0x45, 0, len >> 8, len & 255, int(r, 0, 255), int(r, 0, 255), 0x40, 0, ttl, pr[0], int(r, 0, 255), int(r, 0, 255)].concat(ip(src).split('.').map(Number), ip(dst).split('.').map(Number)), dump = b.map(hex2), h = dump.slice(0, 16).join(' ') + '\n' + dump.slice(16).join(' '), k = int(r, 0, 3), x;
      if (k === 0) { x = mix(r, String(ttl), [String(b[7]), String(pr[0]), String(ttl === 64 ? 128 : 64), String(ttl - 1), String(b[10])]); return { hex: h, q: ['Here is an IPv4 header. What is the TTL?', 'ده هيدر IPv4. الـTTL كام؟'], o: x.o, a: x.a, why: ['TTL is the ninth byte: 0x' + hex2(ttl) + ' is ' + ttl + '.', 'الـTTL هو البايت التاسع: 0x' + hex2(ttl) + ' يعني ' + ttl + '.'] }; }
      if (k === 1) { x = mix(r, pr[1], ['TCP', 'UDP', 'ICMP', 'ARP']); return { hex: h, q: ['Here is an IPv4 header. What does the packet carry?', 'ده هيدر IPv4. الحزمة شايلة إيه؟'], o: x.o, a: x.a, why: ['The tenth byte is the protocol: 0x' + hex2(pr[0]) + ' is ' + pr[1] + '.', 'البايت العاشر هو البروتوكول: 0x' + hex2(pr[0]) + ' يعني ' + pr[1] + '.'] }; }
      if (k === 2) { x = mix(r, ip(src), [ip(dst), ip((src ^ 1) >>> 0), ip((src ^ 0x100) >>> 0), ip((dst ^ 2) >>> 0)]); return { hex: h, q: ['Here is an IPv4 header. Who sent the packet?', 'ده هيدر IPv4. مين اللي بعت الحزمة؟'], o: x.o, a: x.a, why: ['The source is bytes 13 to 16: ' + dump.slice(12, 16).join(' ') + '. The destination follows it.', 'المرسل في البايتات من 13 لـ16: ' + dump.slice(12, 16).join(' ') + '. والمستقبل بعده.'] }; }
      x = mix(r, String(len), [String(len - 20), String((b[3] << 8) | b[2]), String(b[3]), String(len + 20)]); return { hex: h, q: ['Here is an IPv4 header. How long is the whole packet, in bytes?', 'ده هيدر IPv4. الحزمة كلها كام بايت؟'], o: x.o, a: x.a, why: ['The total length is bytes 3 and 4: 0x' + dump[2] + dump[3] + ' is ' + len + '.', 'الطول الكلي في البايت 3 و4: 0x' + dump[2] + dump[3] + ' يعني ' + len + '.'] };
    },
    numbers: function (r) {
      var v = int(r, 17, 254), x, w = [v ^ 1, v ^ 16, v + 1, v ^ 3];
      if (r() < .5) { x = mix(r, String(v), w.map(String)); return { q: ['What is 0x' + hex2(v) + ' in decimal?', '0x' + hex2(v) + ' بالعشري كام؟'], o: x.o, a: x.a, why: [(v >> 4) + ' times 16 plus ' + (v & 15) + ' is ' + v + '.', (v >> 4) + ' في 16 زائد ' + (v & 15) + ' يساوي ' + v + '.'] }; }
      var bin = function (n) { return ('0000000' + n.toString(2)).slice(-8); }; x = mix(r, bin(v), w.map(function (n) { return bin(n & 255); })); return { q: ['What is ' + v + ' in binary?', v + ' بالثنائي كام؟'], o: x.o, a: x.a, why: [v + ' is ' + [128, 64, 32, 16, 8, 4, 2, 1].filter(function (n) { return v & n; }).join(' + ') + '.', v + ' يساوي ' + [128, 64, 32, 16, 8, 4, 2, 1].filter(function (n) { return v & n; }).join(' + ') + '.'] };
    }
  };
  D.topics = { subnet: ['Subnets', 'تقسيم الشبكات'], ports: ['Ports', 'البورتات'], flags: ['TCP flags', 'أعلام TCP'], header: ['Reading a header', 'قراية الهيدر'], numbers: ['Hex and binary', 'السداسي والثنائي'] };
  /* a set of questions with no two the same */
  D.set = function (topic, n, seed) {
    var r = D.random(seed), keys = topic === 'all' ? Object.keys(D.make) : [topic], out = [], seen = {}, g = 0;
    while (out.length < n && g++ < n * 40) { var k = keys[out.length % keys.length], q = D.make[k](r), id = q.q[0] + (q.hex || ''); if (seen[id]) continue; seen[id] = 1; q.topic = k; out.push(q); }
    return out;
  };

  /* ---- filters worth knowing, all of them in TabShark's own words ---- */
  D.filters = [
    ['tcp', 'tcp.flags.syn && !tcp.flags.ack', 'Every new connection being asked for', 'كل اتصال جديد بيتطلب'],
    ['tcp', 'tcp.flags.rst', 'Connections that were refused or cut', 'الاتصالات اللي اترفضت أو اتقطعت'],
    ['tcp', 'tcp.analysis.retransmission', 'Data that had to be sent again', 'البيانات اللي اتبعتت تاني'],
    ['tcp', 'tcp.window_size == 0', 'A receiver that is full', 'مستقبل مفيش عنده مكان'],
    ['tcp', 'tcp.port == 443', 'Everything on port 443', 'كل اللي على بورت 443'],
    ['tcp', 'tcp.len > 1000', 'Packets that carry a lot of data', 'الحزم اللي شايلة بيانات كتير'],
    ['dns', 'dns', 'All DNS', 'كل الـDNS'],
    ['dns', 'dns.qry.name contains "mail"', 'Questions about a name', 'الأسئلة عن اسم معين'],
    ['web', 'http.request.method == "GET"', 'Pages being asked for', 'الصفحات اللي بتتطلب'],
    ['web', 'http.response.code >= 400', 'Pages that failed', 'الصفحات اللي فشلت'],
    ['web', 'tls', 'Encrypted visits', 'الزيارات المشفرة'],
    ['ip', 'ip.addr == 192.168.1.10', 'One device, both directions', 'جهاز واحد، رايح وجاي'],
    ['ip', 'ip.src == 192.168.1.10', 'Only what a device sent', 'اللي الجهاز بعته بس'],
    ['ip', 'ip.ttl < 10', 'Packets near the end of their life', 'حزم قربت تنتهي'],
    ['ip', 'ipv6', 'Only IPv6', 'IPv6 بس'],
    ['lan', 'arp', 'Who has which address', 'مين معاه أنهي عنوان'],
    ['lan', 'eth.dst == ff:ff:ff:ff:ff:ff', 'Frames sent to everyone', 'الفريمات اللي رايحة للكل'],
    ['icmp', 'icmp', 'Ping and network errors', 'الـping وأخطاء الشبكة'],
    ['mix', 'error', 'Everything TabShark marked as a problem', 'كل اللي تابشارك علّم عليه كمشكلة'],
    ['mix', 'frame.len > 1400', 'The biggest frames', 'أكبر الفريمات'],
    ['mix', '(dns || http) && !icmp', 'Join filters with and, or, not', 'اجمع الفلاتر بـ and و or و not']
  ];
  root.TabSharkStudy = D; if (typeof module === 'object') module.exports = D;
})(typeof window === 'object' ? window : globalThis);
