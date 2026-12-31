/* Seven more tools: the noise out of the list (everyone), a filter in plain words and a packet hunt (students),
   what limits a transfer, the network over the days and the same filter for tcpdump and Wireshark (Pro), and a
   handover note (companies). All of it is worked out on this device. */
(function () {
  'use strict';
  var T = window.TabSharkPlanTools, App = window.TabSharkInternals; if (!T) return;
  var L = T.L, esc = T.esc;
  function code(t) { return '<pre class="pt-code">' + esc(t) + '</pre><button class="mini" type="button" data-copy="' + esc(t) + '">' + esc(L('Copy', 'انسخ')) + '</button>'; }
  function med(a) { if (!a.length) return null; a = a.slice().sort(function (x, y) { return x - y; }); var i = Math.floor(a.length / 2); return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2; }

  /* ---- a filter as a tree. The analyzer's own reader says first whether it is written right. ---- */
  var CMP = ['==', '!=', '>', '<', '>=', '<=', 'contains'], FIELD = /^[a-z][a-z0-9]*(\.[a-z0-9_]+)+$/;
  function tree(text) {
    text = String(text || '').trim(); if (!text) return null; App.compileFilter(text);
    var t = [], re = /\s*(&&|\|\||==|!=|>=|<=|[()!<>]|"[^"]*"|[^\s()!<>=&|"]+)/y, m, at = 0; while (re.lastIndex < text.length && (m = re.exec(text))) t.push(m[1]);
    var low = function (x) { return x === undefined ? '' : x.toLowerCase(); }, bare = function (x) { return x[0] === '"' ? x.slice(1, -1) : x; };
    function list(op, sub, sym, word) { var l = [sub()]; while (t[at] === sym || low(t[at]) === word) { at++; l.push(sub()); } return l.length > 1 ? { op: op, l: l } : l[0]; }
    function or() { return list('or', and, '||', 'or'); }
    function and() { return list('and', not, '&&', 'and'); }
    function not() { if (t[at] === '!' || low(t[at]) === 'not') { at++; return { op: 'not', x: not() }; } return one(); }
    function one() {
      var w = t[at++]; if (w === '(') { var f = or(); at++; return f; }
      if (CMP.indexOf(low(t[at])) >= 0) { var c = low(t[at++]); return { f: low(w), c: c, v: bare(t[at++]) }; }
      return w[0] !== '"' && (PROTO[low(w)] || FIELD.test(low(w)) || /^(errors?|retransmission|port|srcport|dstport)$/.test(low(w))) ? { is: low(w) } : { text: bare(w) };
    }
    return or();
  }
  var PROTO = { eth: 'Ethernet', ip: 'IPv4', ipv4: 'IPv4', ipv6: 'IPv6', arp: 'ARP', tcp: 'TCP', udp: 'UDP', icmp: 'ICMP', icmpv6: 'ICMPv6', dns: 'DNS', mdns: 'DNS', http: 'HTTP', tls: 'TLS', ssl: 'TLS', https: 'TLS', frame: 'frame' };

  /* ---- 1. the noise out of the list ---- */
  var NOISE = [
    ['ARP', 'arp', 'Devices asking for the hardware address of an IP', 'أجهزة بتسأل عن عنوان MAC بتاع IP'],
    ['mDNS', 'udp.port == 5353', 'Printers, phones and TVs announcing themselves', 'طابعات وموبايلات وشاشات بتعلن عن نفسها'],
    ['LLMNR', 'udp.port == 5355', 'Windows asking the local network for a name', 'ويندوز بيسأل الشبكة المحلية عن اسم'],
    ['SSDP', 'udp.port == 1900', 'Devices searching for services on the network', 'أجهزة بتدوّر على خدمات في الشبكة'],
    ['NetBIOS', 'udp.port == 137 || udp.port == 138', 'The older Windows name service', 'خدمة الأسماء القديمة في ويندوز'],
    ['DHCP', 'udp.port == 67 || udp.port == 68 || udp.port == 546 || udp.port == 547', 'Addresses being handed out', 'توزيع العناوين على الأجهزة'],
    ['NTP', 'udp.port == 123', 'Clocks being set', 'ضبط الساعة'],
    ['ICMPv6', 'icmpv6', 'Neighbours and routers in IPv6. Errors come this way too.', 'الجيران والراوترات في IPv6. ورسايل الأخطاء بتيجي من هنا كمان.']
  ], quiet = null;
  function noise() { var P = T.packets(); return NOISE.map(function (x) { var f = App.compileFilter(x[1]), n = 0, b = 0, first = 0; P.forEach(function (p) { if (f(p)) { n++; b += p.origLen; first = first || p.no; } }); return { k: x[0], f: x[1], t: L(x[2], x[3]), n: n, bytes: b, first: first }; }).filter(function (x) { return x.n; }); }
  function without(l) { return l.map(function (x) { return x.f.indexOf('||') >= 0 ? '!(' + x.f + ')' : /==/.test(x.f) ? '!(' + x.f + ')' : '!' + x.f; }).join(' && '); }
  function chosen(l) { return l.filter(function (x) { return quiet ? quiet[x.k] : x.k !== 'ICMPv6'; }); }
  T.define({ id: 'cleanview', group: 'all', n: ['Take the noise out', 'شيل الدوشة من القايمة'], about: ['The background talk that every network has, counted. Choose what to hide and the list keeps only the rest. Nothing is deleted from the capture.', 'الكلام الجانبي اللي في أي شبكة، بعدده. اختار تخفي إيه والقايمة يفضل فيها الباقي. مفيش حاجة بتتمسح من الملف.'],
    draw: function () {
      var l = noise(), c = chosen(l), P = T.packets().length, hid = 0, f = without(c); if (!l.length) return '<p class="pt-ok">' + esc(L('There is no background noise in this capture.', 'مفيش دوشة في الملف ده.')) + '</p>';
      if (f) { var g = App.compileFilter(f); hid = T.packets().filter(function (p) { return !g(p); }).length; }
      return T.table([L('Hide', 'اخفي'), L('What it is', 'إيه ده'), L('Packets', 'الحزم'), L('Traffic', 'الحركة'), ''], l.map(function (x) { return ['<label><input type="checkbox" data-pa="cleanview:pick" data-k="' + x.k + '"' + (c.indexOf(x) >= 0 ? ' checked' : '') + '> ' + T.ltr(x.k) + '</label>', esc(x.t), x.n, T.ltr(T.mb(x.bytes)), T.go(x.first)]; })) +
        '<p role="status"><b>' + esc(L('Left in the list: ', 'هيفضل في القايمة: ') + (P - hid) + L(' of ', ' من ') + P) + '</b></p><div class="xactions">' + (f ? '<button class="btn" type="button" data-f="' + esc(f) + '">' + esc(L('Hide them', 'اخفيهم')) + '</button>' : '') + '</div>' + (f ? code(f) : '');
    },
    on: { pick: function (b, h) { quiet = {}; [].forEach.call(h.querySelectorAll('[data-k]'), function (x) { quiet[x.getAttribute('data-k')] = x.checked; }); T.redraw('cleanview', '[data-k="' + b.getAttribute('data-k') + '"]'); } }, noise: noise, without: without });

  /* ---- 2. a filter in plain words ---- */
  var SAY = {
    'frame.len': ['the packet size', 'حجم الحزمة'], 'frame.cap_len': ['the captured size', 'الحجم الملتقط'], 'frame.number': ['the packet number', 'رقم الحزمة'], 'frame.marked': ['the mark', 'العلامة'], 'frame.time_relative': ['the seconds since the start', 'الثواني من البداية'],
    'eth.src': ['the sending MAC address', 'عنوان MAC اللي بعت'], 'eth.dst': ['the receiving MAC address', 'عنوان MAC اللي بيستقبل'], 'eth.addr': ['the MAC address on either side', 'عنوان MAC على أي طرف'],
    'ip.src': ['the sending IPv4 address', 'عنوان IPv4 اللي بعت'], 'ip.dst': ['the receiving IPv4 address', 'عنوان IPv4 اللي بيستقبل'], 'ip.addr': ['the IPv4 address on either side', 'عنوان IPv4 على أي طرف'], 'ip.ttl': ['the TTL', 'الـTTL'],
    'ipv6.src': ['the sending IPv6 address', 'عنوان IPv6 اللي بعت'], 'ipv6.dst': ['the receiving IPv6 address', 'عنوان IPv6 اللي بيستقبل'], 'ipv6.addr': ['the IPv6 address on either side', 'عنوان IPv6 على أي طرف'],
    'tcp.srcport': ['the sending TCP port', 'بورت TCP اللي بعت'], 'tcp.dstport': ['the receiving TCP port', 'بورت TCP اللي بيستقبل'], 'tcp.port': ['the TCP port on either side', 'بورت TCP على أي طرف'],
    'udp.srcport': ['the sending UDP port', 'بورت UDP اللي بعت'], 'udp.dstport': ['the receiving UDP port', 'بورت UDP اللي بيستقبل'], 'udp.port': ['the UDP port on either side', 'بورت UDP على أي طرف'],
    port: ['the port on either side', 'البورت على أي طرف'], srcport: ['the sending port', 'البورت اللي بعت'], dstport: ['the receiving port', 'البورت اللي بيستقبل'],
    'tcp.len': ['the bytes of data in the TCP segment', 'بايتات البيانات في سيجمنت TCP'], 'tcp.seq': ['the sequence number, counted from zero', 'رقم التسلسل محسوب من صفر'], 'tcp.ack': ['the acknowledgment number, counted from zero', 'رقم التأكيد محسوب من صفر'], 'tcp.window_size': ['the window written in the header', 'النافذة المكتوبة في الهيدر'],
    'tcp.flags.fin': ['the FIN flag', 'علم FIN'], 'tcp.flags.syn': ['the SYN flag', 'علم SYN'], 'tcp.flags.rst': ['the RST flag', 'علم RST'], 'tcp.flags.reset': ['the RST flag', 'علم RST'], 'tcp.flags.psh': ['the PSH flag', 'علم PSH'], 'tcp.flags.push': ['the PSH flag', 'علم PSH'], 'tcp.flags.ack': ['the ACK flag', 'علم ACK'], 'tcp.flags.urg': ['the URG flag', 'علم URG'],
    'tcp.analysis.retransmission': ['data sent again', 'بيانات اتبعتت تاني'], 'dns.qry.name': ['the name asked for in DNS', 'الاسم المطلوب في DNS'], 'http.request.method': ['the HTTP method', 'نوع طلب HTTP'], 'http.host': ['the HTTP host', 'اسم الموقع في HTTP'], 'http.response.code': ['the HTTP answer code', 'رقم رد HTTP'], 'tls.handshake.extensions_server_name': ['the server name in TLS', 'اسم السيرفر في TLS']
  }, REL = { '==': ['is', 'يساوي'], '!=': ['is not', 'مش بيساوي'], '>': ['is more than', 'أكبر من'], '<': ['is less than', 'أقل من'], '>=': ['is at least', 'على الأقل'], '<=': ['is at most', 'بالكتير'], contains: ['contains', 'فيه'] };
  function name(f) { var x = SAY[f]; return x ? L(x[0], x[1]) : f; }
  function words(n, inside) {
    if (n.op === 'not') { var w = n.x; return w.is && PROTO[w.is] ? L('it is not ' + PROTO[w.is], 'مش ' + PROTO[w.is]) : w.is && /^tcp\.flags/.test(w.is) ? L(name(w.is) + ' is off', name(w.is) + ' مقفول') : L('it is not true that ', 'مش صحيح إن ') + words(w, 1); }
    if (n.op) { var s = n.l.map(function (x) { return words(x, 1); }).join(n.op === 'and' ? L(', and ', '، و') : L(', or ', '، أو ')); return inside ? '(' + s + ')' : s; }
    if (n.text !== undefined) return L('“' + n.text + '” appears in the row', '«' + n.text + '» مكتوبة في السطر');
    if (n.is) return PROTO[n.is] ? (n.is === 'frame' ? L('any packet', 'أي حزمة') : L('it is ' + PROTO[n.is], 'هي ' + PROTO[n.is])) : /^error/.test(n.is) ? L('it was marked as a problem', 'متعلّم عليها كمشكلة') : /^retr|retransmission$/.test(n.is) ? L('it is data sent again', 'هي بيانات اتبعتت تاني') : /^tcp\.flags/.test(n.is) ? L(name(n.is) + ' is on', name(n.is) + ' شغال') : L(name(n.is) + ' is there', name(n.is) + ' موجود');
    if (/^tcp\.flags|marked$|retransmission$/.test(n.f) && /^[=!]=$/.test(n.c)) { var on = /^(1|true)$/i.test(n.v) === (n.c === '=='); return L(name(n.f) + (on ? ' is on' : ' is off'), name(n.f) + (on ? ' شغال' : ' مقفول')); }
    return name(n.f) + ' ' + L(REL[n.c][0], REL[n.c][1]) + ' ' + n.v;
  }
  function parts(n) { return n.op === 'not' ? [n] : n.op ? n.l : [n]; }
  function text(n) { if (n.op === 'not') return '!' + (n.x.op || n.x.f ? '(' + text(n.x) + ')' : text(n.x)); if (n.op) return n.l.map(function (x) { return x.op && x.op !== 'not' ? '(' + text(x) + ')' : text(x); }).join(n.op === 'and' ? ' && ' : ' || '); return n.text !== undefined ? '"' + n.text + '"' : n.is || n.f + ' ' + n.c + ' ' + (/[\s()!<>=&|]/.test(n.v) || n.c === 'contains' || n.v === '' ? '"' + n.v + '"' : n.v); }
  function count(f) { var g = App.compileFilter(f); return T.packets().filter(g).length; }
  var EX = ['tcp.flags.syn && !tcp.flags.ack', '(dns || tls) && ip.addr == 192.168.1.10', 'http.response.code >= 400', 'tcp.port == 443 && tcp.len > 0 && !retransmission'], read1 = null, trans1 = null;
  function box(id, v, label) { return '<div class="pt-form">' + T.field('f', label, v, { dir: 'ltr', wide: 1, max: 600, enter: id + ':go' }) + '</div><div class="xactions">' + T.btn(id, 'go', id === 'filterread' ? L('Explain it', 'اشرحه') : L('Translate it', 'ترجمه'), 1) + T.btn(id, 'cur', L('Use the filter in the bar', 'خد الفلتر اللي في الشريط')) + '</div><p class="note">' + EX.map(function (x, i) { return '<button class="mini" type="button" data-pa="' + id + ':ex" data-i="' + i + '" dir="ltr">' + esc(x) + '</button>'; }).join(' ') + '</p>'; }
  function grab(set) { return { go: function (b, h) { set(T.read(h).f); }, cur: function () { set(App.state.filterText || ''); }, ex: function (b) { set(EX[b.getAttribute('data-i')]); } }; }
  function bad(e) { return '<p class="pt-bad" role="alert">' + esc(L('This filter is not written right: ', 'الفلتر ده مش مكتوب صح: ')) + T.ltr(e.message) + '</p>'; }
  T.define({ id: 'filterread', group: 'lab', capture: false, n: ['A filter in plain words', 'الفلتر بكلام عادي'], about: ['Write any filter and read what it asks for, part by part. With a capture open, every part also says how many packets it finds.', 'اكتب أي فلتر واقرا هو بيطلب إيه، جزء جزء. ولو فيه ملف مفتوح، كل جزء بيقول بيلاقي كام حزمة.'],
    draw: function () {
      var v = read1 === null ? (App.state.filterText || EX[0]) : read1, n, o = box('filterread', v, L('The filter', 'الفلتر')), has = T.packets().length; if (!v.trim()) return o;
      try { n = tree(v); } catch (e) { return o + bad(e); }
      var p = parts(n);
      return o + '<div class="pt-verdict lv1"><b>' + esc(L('Show a packet when ', 'اعرض الحزمة لما ')) + '<bdi>' + esc(words(n)) + '</bdi></b>' + (has ? '<p>' + esc(L('It finds ', 'بيلاقي ') + count(v) + L(' of ', ' من ') + has + L(' packets here.', ' حزمة هنا.')) + '</p>' : '') + '</div>' +
        (p.length > 1 ? T.table([L('Part', 'الجزء'), L('What it asks for', 'بيطلب إيه')].concat(has ? [L('Packets', 'الحزم')] : []), p.map(function (x) { return [T.ltr(text(x)), esc(words(x))].concat(has ? [count(text(x))] : []); })) + '<p class="note">' + esc(n.op === 'and' ? L('“And” keeps a packet only when every part is true, so each part you add can only make the list shorter.', '«و» معناها إن كل الأجزاء لازم تكون صح، فكل جزء بتضيفه بيقصّر القايمة أو يسيبها زي ما هي.') : L('“Or” keeps a packet when any part is true, so each part you add can only make the list longer.', '«أو» معناها إن جزء واحد صح كفاية، فكل جزء بتضيفه بيطوّل القايمة أو يسيبها زي ما هي.')) + '</p>' : '') + (has ? '<div class="xactions">' + T.show(v) + '</div>' : '');
    },
    on: grab(function (v) { read1 = v; T.redraw('filterread', '[data-f-key]'); }), tree: tree, words: words, text: text });

  /* ---- 3. a hunt for packets ---- */
  var hunt = null, hseed = Math.floor(Date.now() / 1000) % 1e6;
  function goals() {
    var P = T.packets(), out = [];
    function first(en, ar, tip, f) { var p = P.filter(f)[0]; if (p) out.push({ q: L(en, ar), tip: tip, no: p.no, ok: function (x) { return x.no === p.no; } }); }
    first('Find the first packet that asks to open a TCP connection.', 'لاقي أول حزمة بتطلب فتح اتصال TCP.', 'tcp.flags.syn && !tcp.flags.ack', function (p) { return T.bare(p.m); });
    first('Find the first packet that agrees to open a TCP connection.', 'لاقي أول حزمة بتوافق على فتح اتصال TCP.', 'tcp.flags.syn && tcp.flags.ack', function (p) { return p.m.tcp && (p.m.flags & 18) === 18; });
    first('Find the first connection that was refused or cut.', 'لاقي أول اتصال اترفض أو اتقطع.', 'tcp.flags.rst', function (p) { return p.m.tcp && (p.m.flags & 4); });
    first('Find the first packet that closes its side of a connection.', 'لاقي أول حزمة بتقفل طرفها في الاتصال.', 'tcp.flags.fin', function (p) { return p.m.tcp && (p.m.flags & 1); });
    first('Find the first data that was sent again.', 'لاقي أول بيانات اتبعتت تاني.', 'retransmission', function (p) { return p.m.retrans; });
    first('Find the first DNS question.', 'لاقي أول سؤال DNS.', 'dns', function (p) { return p.m.dns && !p.m.dns.qr; });
    first('Find the first DNS answer.', 'لاقي أول رد DNS.', 'dns', function (p) { return p.m.dns && p.m.dns.qr; });
    first('Find the first DNS answer that says the name does not exist.', 'لاقي أول رد DNS بيقول إن الاسم مش موجود.', 'dns', function (p) { return p.m.dns && p.m.dns.qr && p.m.dns.rc === 3; });
    first('Find the first encrypted visit that says which site it is going to.', 'لاقي أول زيارة مشفرة مكتوب فيها اسم الموقع.', 'tls.handshake.extensions_server_name', function (p) { return p.m.sni && !p.m.retrans; });
    first('Find the first web page asked for without encryption.', 'لاقي أول صفحة اتطلبت من غير تشفير.', 'http.request.method', function (p) { return p.m.method; });
    first('Find the first web answer that reports an error.', 'لاقي أول رد ويب فيه خطأ.', 'http.response.code >= 400', function (p) { return p.m.status >= 400; });
    first('Find the first question about a MAC address.', 'لاقي أول سؤال عن عنوان MAC.', 'arp', function (p) { return p.m.arp && p.m.arp.op === 1; });
    first('Find the first ping request.', 'لاقي أول طلب ping.', 'icmp', function (p) { return p.m.proto === 'ICMP' && /request/i.test(p.m.info) && /echo/i.test(p.m.info); });
    var big = P.reduce(function (n, p) { return Math.max(n, p.origLen); }, 0); if (P.length > 1) out.push({ q: L('Find a packet of the biggest size in the capture.', 'لاقي حزمة بأكبر حجم في الملف.'), tip: 'frame.len >= ' + big, no: P.filter(function (p) { return p.origLen === big; })[0].no, ok: function (x) { return x.origLen === big; } });
    return out;
  }
  function deal() { var s = hseed; hunt = { P: T.packets(), ar: T.isAr(), at: 0, tries: 0, clean: 0, said: '', done: false, l: T.shuffle(goals(), function () { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }).slice(0, 6) }; }
  T.define({ id: 'packethunt', group: 'lab', n: ['Packet hunt', 'صيد الحزم'], about: ['Six packets to find in the capture that is open. Filter the list, read it, and type the number of the packet. After two misses it gives you a filter to start from.', '6 حزم تدوّر عليهم في الملف المفتوح. فلتر القايمة واقراها، واكتب رقم الحزمة. وبعد غلطتين بيديك فلتر تبدأ منه.'],
    draw: function () {
      if (!hunt || hunt.P !== T.packets() || hunt.ar !== T.isAr()) deal(); var n = hunt.l.length, g = hunt.l[hunt.at]; if (!n) return '<p class="note">' + esc(L('This capture has too little in it for a hunt. Try the sample capture.', 'الملف ده فيه حاجات قليلة على الصيد. جرّب الملف التجريبي.')) + '</p>';
      if (!g) return '<div class="qz-score" dir="ltr">' + hunt.clean + ' / ' + n + '</div><p>' + esc(L('found on the first try.', 'اتلاقوا من أول مرة.')) + '</p>' + T.btn('packethunt', 'again', L('Another hunt', 'صيد تاني'), 1);
      return '<div class="qz-bar"><i style="width:' + Math.round(hunt.at / n * 100) + '%"></i></div><p class="note">' + esc((hunt.at + 1) + ' / ' + n) + '</p><h4>' + esc(g.q) + '</h4>' + (hunt.done ? '' : '<div class="pt-form">' + T.field('no', L('Packet number', 'رقم الحزمة'), '', { dir: 'ltr', max: 9, enter: 'packethunt:check' }) + '</div>') + '<div role="status">' + hunt.said + '</div><div class="xactions">' +
        (hunt.done ? T.btn('packethunt', 'next', hunt.at + 1 < n ? L('Next one', 'اللي بعدها') : L('See your score', 'شوف نتيجتك'), 1) : T.btn('packethunt', 'check', L('This is it', 'هي دي'), 1) + T.btn('packethunt', 'give', L('Show me', 'ورّيني'))) + '</div>';
    },
    on: {
      check: function (b, h) {
        var v = T.read(h).no.replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/[^\d]/g, ''), g = hunt.l[hunt.at], p = v && T.packets().filter(function (x) { return x.no === +v; })[0];
        if (!p) hunt.said = '<p class="pt-bad">' + esc(L('There is no packet with this number.', 'مفيش حزمة بالرقم ده.')) + '</p>';
        else if (g.ok(p)) { if (!hunt.tries) hunt.clean++; hunt.done = true; hunt.said = '<p class="pt-ok">' + esc(L('Found it.', 'لقيتها.')) + '</p>' + T.ltr('#' + p.no + '  ' + p.m.info.slice(0, 120)) + ' ' + T.go(p.no); }
        else { hunt.tries++; hunt.said = '<p class="pt-bad">' + esc(L('Not this one. Packet ', 'مش دي. الحزمة ') + p.no + L(' is: ', ' هي: ')) + T.ltr(p.m.info.slice(0, 120)) + '</p>' + (hunt.tries > 1 ? '<p>' + esc(L('Start from this filter: ', 'ابدأ من الفلتر ده: ')) + T.ltr(g.tip) + '</p>' + T.show(g.tip) : ''); }
        T.redraw('packethunt', hunt.done ? '[data-pa$=":next"]' : '[data-f-key]');
      },
      give: function () { var g = hunt.l[hunt.at]; hunt.tries++; hunt.done = true; hunt.said = '<p>' + esc(L('It is packet ', 'هي الحزمة ')) + T.go(g.no) + ' ' + esc(L('and this filter leads to it: ', 'والفلتر ده بيوصّلك ليها: ')) + T.ltr(g.tip) + '</p>'; T.redraw('packethunt', '[data-pa$=":next"]'); },
      next: function () { hunt.at++; hunt.tries = 0; hunt.done = false; hunt.said = ''; T.redraw('packethunt', '[data-f-key],[data-pa$=":again"]'); }, again: function () { hseed++; deal(); T.redraw('packethunt', '[data-f-key]'); }
    }, goals: goals });

  /* ---- 4. what limits a transfer ---- */
  function flows(min) {
    var by = {}, out = [];
    T.packets().forEach(function (p) {
      var m = p.m; if (!m.tcp) return; var a = m.ipSrc + ' ' + m.sp, b = m.ipDst + ' ' + m.dp, k = a + '>' + b, c = by[k] || by[b + '>' + a];
      if (T.bare(m) && (!c || c.syned !== p.m.tcp.seq)) { c = by[k] = { c: a, s: b, port: m.dp, no: p.no, syn: p.rel_t, syned: m.tcp.seq, sni: '', d: { up: half(), down: half() } }; delete by[b + '>' + a]; out.push(c); }
      if (!c) return; var up = a === c.c, me = c.d[up ? 'up' : 'down'], you = c.d[up ? 'down' : 'up'], ws = /(?:^| )WS=(\d+)/.exec(m.opts || ''); c.sni = c.sni || m.sni || m.host || '';
      if (m.flags & 2) { me.scale = ws ? +ws[1] : 0; me.isn = m.tcp.seq; me.end = 1; if (!up && c.sa === undefined) c.sa = p.rel_t; return; }
      if (up && c.sa !== undefined && c.est === undefined) c.est = p.rel_t;
      if (m.flags & 4) return; var sc = me.scale && you.scale ? me.scale : 1, win = m.tcp.win * sc; if (win > you.win) you.win = win; if (win === 0) you.zero++;
      if (m.flags & 16) { var k2 = rel(m.tcp.ack, you.isn); if (k2 !== null && k2 > you.acked && k2 <= you.end + 1) { you.acked = k2; if (k2 >= you.end) you.empty = p.rel_t; } you.room = win; }
      if (!m.tcp.len) return; var from = rel(m.tcp.seq, me.isn), to = from === null ? 0 : from + m.tcp.len; if (m.retrans) { me.again++; me.seg++; return; }
      if (me.t0 === undefined) me.t0 = p.rel_t; else if (me.end - me.acked <= 0) me.idle += Math.max(0, p.rel_t - (me.empty === undefined ? me.t1 : me.empty) - trip(c)); me.t1 = p.rel_t; me.seg++; me.bytes += m.tcp.len; if (to > me.end) me.end = to;
      var fly = me.end - Math.max(1, me.acked); if (fly > me.fly) me.fly = fly; if (me.room && fly >= me.room * .8) me.full++;
    });
    /* data that answers an acknowledgment needs a round trip to show up when the capture is taken beside the receiver */
    function trip(c) { return c.sa === undefined ? 0 : (c.sa - c.syn) + (c.est === undefined ? 0 : c.est - c.sa); }
    function half() { return { bytes: 0, seg: 0, again: 0, win: 0, zero: 0, fly: 0, full: 0, idle: 0, acked: 1, end: 1, room: 0, scale: 0, isn: null }; }
    function rel(n, isn) { return isn === null || isn === undefined ? null : (n - isn + 4294967296) % 4294967296; }
    out.forEach(function (c) { var big = c.d.down.bytes >= c.d.up.bytes ? 'down' : 'up', d = c.d[big]; c.big = big; c.x = d; c.secs = d.t1 - d.t0; c.rtt = c.sa === undefined ? 0 : (c.sa - c.syn) + (c.est === undefined ? 0 : Math.max(0, c.est - c.sa)); c.rate = c.secs > 0 ? d.bytes / c.secs : 0; c.top = c.rtt > 0 && d.win ? d.win / c.rtt : 0; c.loss = d.seg ? d.again / d.seg * 100 : 0; c.why = why(c); });
    return out.filter(function (c) { return c.x.bytes >= min && c.secs > 0; }).sort(function (a, b) { return b.x.bytes - a.x.bytes; });
  }
  function why(c) {
    var d = c.x; if (d.zero) return 'zero'; if (c.loss >= 1 && d.again > 1) return 'loss'; if (d.full >= Math.max(3, d.seg * .1)) return 'win'; if (d.idle > c.secs * .5) return 'app'; return 'path';
  }
  var WHY = {
    zero: ['The receiver had no room', 'المستقبل مكانش عنده مكان', 'It said its window was zero, so the sender had to stop. Look at the program that reads the data, or the disk it writes to.', 'قال إن نافذته صفر، فالمرسل اضطر يقف. بص على البرنامج اللي بيقرا البيانات أو القرص اللي بيكتب عليه.'],
    loss: ['Lost packets', 'حزم بتضيع', 'Part of the data was sent again, and TCP slows down each time. Look at the Wi-Fi, the cable or a full link on the way.', 'جزء من البيانات اتبعت تاني، وTCP بيبطّأ كل مرة. بص على الواي فاي أو الكابل أو وصلة مليانة في السكة.'],
    win: ['The receive window', 'نافذة الاستقبال', 'The sender filled the window and waited for room. A bigger receive window, or a shorter distance, would let it go faster.', 'المرسل ملا النافذة واستنى مكان. نافذة استقبال أكبر أو مسافة أقصر هتخليه أسرع.'],
    app: ['The sending program', 'البرنامج اللي بيبعت', 'For more than half of the time everything had arrived and there was nothing on the way. The network was waiting for the program.', 'أكتر من نص الوقت كل حاجة كانت وصلت ومفيش حاجة في السكة. الشبكة هي اللي كانت مستنية البرنامج.'],
    path: ['The path itself', 'الطريق نفسه', 'No loss, no full window and no long pauses: the speed is what the path and the sender’s own pace allowed.', 'مفيش فقد ولا نافذة مليانة ولا وقفات طويلة: السرعة دي هي اللي الطريق وسرعة المرسل سمحوا بيها.']
  };
  function bits(n) { n *= 8; return n >= 1e9 ? (n / 1e9).toFixed(2) + ' Gb/s' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' Mb/s' : (n / 1e3).toFixed(1) + ' kb/s'; }
  T.define({ id: 'speedlimit', group: 'pro', n: ['What limits the speed', 'إيه اللي محدد السرعة'], about: ['For every sizeable transfer: the speed it reached, the most its window allowed, and the likeliest thing that held it back.', 'لكل نقل كبير: السرعة اللي وصلها، وأقصى سرعة النافذة تسمح بيها، وأقرب سبب كان ماسكه.'],
    draw: function () {
      var l = flows(20000); if (!l.length) return '<p class="note">' + esc(L('No connection that opens in this capture moves 20 KB or more. This tool needs a download or an upload.', 'مفيش اتصال بدايته في الملف نقل 20 كيلوبايت أو أكتر. الأداة دي محتاجة تنزيل أو رفع.')) + '</p>';
      var a = l[0], w = WHY[a.why]; return '<div class="pt-verdict lv1"><b>' + esc(L('The biggest transfer was most likely held back by: ', 'أكبر نقل غالبًا كان ماسكه: ') + L(w[0], w[1])) + '</b><p>' + esc(L(w[2], w[3])) + '</p></div>' +
        T.table([L('Connection', 'الاتصال'), L('Moved', 'اتنقل'), L('Speed', 'السرعة'), L('Most the window allows', 'أقصى سرعة للنافذة'), L('Round trip', 'رايح جاي'), L('Sent again', 'اتبعت تاني'), L('Likely limit', 'السبب الأقرب'), ''], l.map(function (c) { return [T.ltr((c.sni || c.s.split(' ')[0]) + ':' + c.port) + '<br><small>' + esc(c.big === 'down' ? L('to the client', 'رايح للعميل') : L('to the server', 'رايح للسيرفر')) + '</small>', T.ltr(T.mb(c.x.bytes)), T.ltr(bits(c.rate)), c.top ? T.ltr(bits(c.top)) : '-', c.rtt ? T.ltr((c.rtt * 1000).toFixed(1) + ' ms') : '-', T.ltr(c.loss.toFixed(1) + '%'), esc(L(WHY[c.why][0], WHY[c.why][1])), T.go(c.no)]; }), 60) +
        '<p class="note">' + esc(L('Measured from where the capture was taken. Close to the receiver, data on its way looks smaller than it is.', 'القياس من مكان الالتقاط. لو كان قريب من المستقبل، البيانات اللي في السكة بتبان أقل من الحقيقة.')) + '</p><div class="xactions">' + T.btn('speedlimit', 'csv', L('Download CSV', 'نزّل CSV'), 1) + '</div>';
    },
    on: { csv: function () { T.save(T.csv(['client', 'server', 'name', 'direction', 'bytes', 'seconds', 'bits per second', 'window ceiling bits per second', 'round trip ms', 'sent again %', 'likely limit', 'first packet'], flows(20000).map(function (c) { return [c.c, c.s, c.sni, c.big === 'down' ? 'to client' : 'to server', c.x.bytes, c.secs.toFixed(3), Math.round(c.rate * 8), Math.round(c.top * 8), (c.rtt * 1000).toFixed(2), c.loss.toFixed(2), { zero: 'receiver full', loss: 'packet loss', win: 'receive window', app: 'sending program', path: 'path' }[c.why], c.no]; })), 'text/csv;charset=utf-8', T.base() + '-speed.csv'); } }, flows: flows });

  /* ---- 5. the network over the days ---- */
  var TK = 'tabshark.trend.v1', METER = [['retr', 'Sent again', 'اتبعت تاني', '%', .5], ['dns', 'DNS that failed', 'DNS فشل', '%', 2], ['fail', 'Connections with no answer', 'اتصالات من غير رد', '%', 2], ['open', 'Opening a connection', 'فتح الاتصال', 'ms', 20], ['wait', 'Waiting for the server', 'انتظار السيرفر', 'ms', 50]];
  function measure() {
    var P = T.packets(), seg = 0, again = 0, q = 0, bad1 = 0, o = [], w = [], none = 0, bytes = 0, C = T.tools.delaysplit ? T.tools.delaysplit.conns() : [], r = function (n) { return n === null ? null : Math.round(n * 100) / 100; };
    P.forEach(function (p) { var m = p.m; bytes += p.origLen; if (m.tcp && m.tcp.len) { seg++; if (m.retrans) again++; } if (m.dns && m.dns.qr) { q++; if (m.dns.rc) bad1++; } }); C.forEach(function (c) { if (c.sa === undefined) none++; else o.push((c.sa - c.syn) * 1000); c.waits.forEach(function (x) { w.push(x * 1000); }); });
    return { name: String(App.state.name || '').slice(0, 120), at: T.when(P[0]).getTime(), n: P.length, bytes: bytes, retr: seg ? r(again / seg * 100) : null, dns: q ? r(bad1 / q * 100) : null, fail: C.length ? r(none / C.length * 100) : null, open: r(med(o)), wait: r(med(w)) };
  }
  function days() { var l = T.load(TK, []); return (Array.isArray(l) ? l : []).filter(function (x) { return x && isFinite(x.at) && typeof x.name === 'string'; }).sort(function (a, b) { return a.at - b.at; }); }
  function odd(l, m) { var x = l[l.length - 1], before = med(l.slice(0, -1).map(function (y) { return y[m[0]]; }).filter(function (y) { return typeof y === 'number'; })), v = x && x[m[0]]; return l.length > 3 && typeof v === 'number' && before !== null && v - before > m[4] && v > before * 2 ? before : null; }
  function line(l, k) { var a = l.map(function (x) { return x[k]; }), v = a.filter(function (x) { return typeof x === 'number'; }), top = Math.max.apply(null, v.concat(1e-9)), n = Math.max(1, a.length - 1), pts = []; a.forEach(function (x, i) { if (typeof x === 'number') pts.push((4 + i / n * 152).toFixed(1) + ',' + (34 - x / top * 28).toFixed(1)); }); return v.length ? '<svg class="pt-line" viewBox="0 0 160 38" width="160" height="38" aria-hidden="true"><path d="M4 34H156" stroke="var(--border)"/><polyline points="' + pts.join(' ') + '" fill="none" stroke="var(--accent)" stroke-width="2"/>' + pts.map(function (p, i) { var c = p.split(','); return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + (i === pts.length - 1 ? 3.6 : 2) + '" fill="var(--accent)"/>'; }).join('') + '</svg>' : ''; }
  function unit(v, u) { return typeof v === 'number' ? T.ltr(v + (u === '%' ? '%' : ' ms')) : '-'; }
  T.define({ id: 'captrend', group: 'pro', n: ['The network over the days', 'الشبكة على مدار الأيام'], about: ['Add a capture from each day and see five numbers move: data sent again, DNS that failed, connections with no answer, and two waiting times. Only the numbers are kept, on this device.', 'ضيف ملف من كل يوم وشوف خمس أرقام بتتحرك: البيانات اللي اتبعتت تاني، وDNS اللي فشل، والاتصالات اللي من غير رد، ووقتين انتظار. الأرقام بس هي اللي بتتحفظ، على الجهاز ده.'],
    draw: function () {
      var l = days(), now = measure(), have = l.some(function (x) { return x.at === now.at && x.name === now.name; }), last = l[l.length - 1], alarms = METER.filter(function (m) { return odd(l, m) !== null; });
      return '<div class="xactions">' + T.btn('captrend', 'add', have ? L('This capture is in', 'الملف ده متضاف') : L('Add this capture', 'ضيف الملف ده'), 1, have ? ' disabled' : '') + (l.length ? T.btn('captrend', 'csv', L('Download CSV', 'نزّل CSV')) + T.btn('captrend', 'wipe', L('Start over', 'ابدأ من الأول')) : '') + '</div>' +
        (l.length > 3 ? '<p role="status"><b class="' + (alarms.length ? 'pt-bad' : 'pt-ok') + '">' + esc(alarms.length ? L('Unusual in the latest: ', 'مش معتاد في آخر ملف: ') + alarms.map(function (m) { return L(m[1], m[2]); }).join(L(', ', '، ')) : L('The latest capture looks like the ones before it.', 'آخر ملف شبه اللي قبله.')) + '</b></p>' : '<p class="note">' + esc(L('From the fourth capture on, the latest is compared with the usual.', 'من رابع ملف، الأخير بيتقارن بالمعتاد.')) + '</p>') +
        T.table([L('Number', 'الرقم'), L('This capture', 'الملف ده'), L('Latest', 'آخر واحد'), L('Usual', 'المعتاد'), L('Over the days', 'على مدار الأيام')], METER.map(function (m) { return [esc(L(m[1], m[2])), unit(now[m[0]], m[3]), last ? '<span class="' + (odd(l, m) !== null ? 'pt-bad' : '') + '">' + unit(last[m[0]], m[3]) + '</span>' : '-', unit(med(l.slice(0, -1).map(function (x) { return x[m[0]]; }).filter(function (x) { return typeof x === 'number'; })), m[3]), line(l, m[0])]; })) +
        (l.length ? T.table([L('Capture', 'الملف'), L('Date', 'التاريخ'), L('Packets', 'الحزم'), ''], l.slice().reverse().map(function (x) { return ['<bdi>' + esc(x.name) + '</bdi>', T.ltr(new Date(x.at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'), +x.n || 0, '<button class="mini" type="button" data-pa="captrend:rm" data-k="' + x.at + '">' + esc(L('Remove', 'شيله')) + '</button>']; })) : '');
    },
    on: {
      add: function () { var x = measure(), l = days().filter(function (y) { return y.at !== x.at || y.name !== x.name; }).concat(x).sort(function (a, b) { return a.at - b.at; }).slice(-90); if (T.store(TK, l)) T.redraw('captrend', '[data-pa$=":csv"]'); },
      rm: function (b) { T.store(TK, days().filter(function (x) { return String(x.at) !== b.getAttribute('data-k'); })); T.redraw('captrend', 'button'); },
      wipe: function (b) { if (!b.getAttribute('data-sure')) { b.setAttribute('data-sure', 1); b.textContent = L('Press again to remove all of them', 'دوس تاني علشان يتشالوا كلهم'); return; } T.store(TK, []); T.redraw('captrend', 'button'); },
      csv: function () { T.save(T.csv(['capture', 'start (UTC)', 'packets', 'bytes', 'sent again %', 'dns failed %', 'no answer %', 'open ms (median)', 'server wait ms (median)'], days().map(function (x) { return [x.name, new Date(x.at).toISOString(), x.n, x.bytes, x.retr, x.dns, x.fail, x.open, x.wait]; })), 'text/csv;charset=utf-8', 'tabshark-network-over-the-days.csv'); }
    }, measure: measure, odd: odd });

  /* ---- 6. the same filter for tcpdump and Wireshark ---- */
  var IP4 = /^(\d{1,3}\.){3}\d{1,3}$/, IP6 = /^[0-9a-f:]*:[0-9a-f:.]+$/i, MAC = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i, NUM = /^\d{1,10}$/;
  var TCPF = { fin: 'tcp-fin', syn: 'tcp-syn', rst: 'tcp-rst', reset: 'tcp-rst', psh: 'tcp-push', push: 'tcp-push', ack: 'tcp-ack', urg: 'tcp-urg' };
  function dump(n) {
    var no = [], near = [];
    function flag(f, on, neg) { var s = 'tcp[tcpflags] & ' + TCPF[f] + ' != 0'; near.push('ip4'); if (!on) s = '(tcp and not (' + s + '))'; return neg ? 'not (' + s + ')' : s; }
    function go(x) {
      if (x.op === 'not') { var i = go(x.x); return i && 'not (' + i + ')'; }
      if (x.op) { var l = x.l.map(function (y) { var s = go(y); return s && (y.op && y.op !== 'not' ? '(' + s + ')' : s); }); return l.every(Boolean) ? l.join(' ' + x.op + ' ') : ''; }
      var s = x.is ? word(x.is) : x.f ? field(x) : ''; if (!s) no.push(text(x)); return s;
    }
    function word(w) {
      if (/^(eth|frame)$/.test(w)) return 'greater 0'; if (/^(ip|ipv4)$/.test(w)) return 'ip'; if (w === 'ipv6') return 'ip6'; if (w === 'icmpv6') return 'icmp6'; if (/^(arp|tcp|udp|icmp)$/.test(w)) return w;
      if (/^m?dns$/.test(w)) { near.push('port'); return '(port 53 or udp port 5353)'; } if (w === 'http') { near.push('port'); return 'tcp port 80'; } if (/^(tls|ssl|https)$/.test(w)) { near.push('port'); return 'tcp port 443'; }
      var f = /^tcp\.flags\.(\w+)$/.exec(w); return f && TCPF[f[1]] ? flag(f[1], true) : '';
    }
    function field(x) {
      var v = x.v, c = x.c, neg = c === '!=', eq = c === '==' || neg, wrap = function (s) { return neg ? 'not (' + s + ')' : s; }, m;
      if ((m = /^(ip|ipv6)\.(addr|src|dst)$/.exec(x.f))) return eq && (m[1] === 'ip' ? IP4 : IP6).test(v) ? wrap((m[1] === 'ip' ? 'ip ' : 'ip6 ') + (m[2] === 'addr' ? '' : m[2] + ' ') + 'host ' + v) : '';
      if ((m = /^eth\.(addr|src|dst)$/.exec(x.f))) return eq && MAC.test(v) ? wrap('ether ' + (m[1] === 'addr' ? 'host ' : m[1] + ' ') + v.replace(/-/g, ':').toLowerCase()) : '';
      if ((m = /^(?:(tcp|udp)\.)?(src|dst)?port$/.exec(x.f))) {
        if (!NUM.test(v) || +v > 65535) return ''; var h = (m[1] ? m[1] + ' ' : '') + (m[2] ? m[2] + ' ' : ''), a = { '>': [+v + 1, 65535], '>=': [+v, 65535], '<': [0, +v - 1], '<=': [0, +v] }[c];
        return eq ? wrap(h + 'port ' + +v) : a && a[0] <= a[1] ? h + 'portrange ' + a[0] + '-' + a[1] : '';
      }
      if (!NUM.test(v)) { m = /^tcp\.flags\.(\w+)$/.exec(x.f); return m && TCPF[m[1]] && eq && /^(true|false)$/i.test(v) ? flag(m[1], /true/i.test(v), neg) : ''; }
      if ((m = /^tcp\.flags\.(\w+)$/.exec(x.f))) return TCPF[m[1]] && eq && /^[01]$/.test(v) ? flag(m[1], v === '1', neg) : '';
      if (c === 'contains') return ''; var cmp = c === '==' ? '=' : c, e = { 'frame.len': 'len', 'ip.ttl': 'ip[8]', 'tcp.window_size': 'tcp[14:2]', 'tcp.len': '(ip[2:2] - ((ip[0] & 0xf) << 2) - ((tcp[12] & 0xf0) >> 2))' }[x.f];
      if (!e) return ''; if (/tcp|ip\[/.test(e)) near.push('ip4'); e += ' ' + (neg ? '=' : cmp) + ' ' + +v; return wrap(x.f === 'tcp.len' ? '(tcp and ' + e + ')' : e);
    }
    var s = go(n); return { ok: s, no: no, near: near.filter(function (a, i, l) { return l.indexOf(a) === i; }) };
  }
  function shark(n) {
    var near = [], q = function (v) { return '"' + v.replace(/[\\"]/g, '\\$&') + '"'; };
    function go(x) {
      if (x.op === 'not') { var i = go(x.x); return '!(' + i + ')'; }
      if (x.op) return x.l.map(function (y) { return y.op && y.op !== 'not' ? '(' + go(y) + ')' : go(y); }).join(x.op === 'and' ? ' && ' : ' || ');
      if (x.text !== undefined) { near.push('text'); return 'frame contains ' + q(x.text); }
      if (x.is) { if (/^m?dns$/.test(x.is)) return '(dns || mdns)'; if (/^(ssl|https)$/.test(x.is)) return 'tls'; if (x.is === 'ipv4') return 'ip'; if (x.is === 'retransmission') return 'tcp.analysis.retransmission'; if (/^error/.test(x.is)) { near.push('error'); return '(_ws.expert.severity == "Error" || _ws.expert.severity == "Warning")'; } if (/^(src|dst)?port$/.test(x.is)) return '(tcp || udp)'; if (/^tcp\.(flags|window)/.test(x.is)) return field(x.is, '==', '1', x.is); return /^(tcp\.(len|seq|ack)|ip\.ttl|frame\.(len|cap_len|number|time_relative))$/.test(x.is) ? x.is + ' > 0' : x.is; }
      return x.c === '!=' ? '!(' + field(x.f, '==', x.v) + ')' : field(x.f, x.c, x.v);
    }
    function field(f, c, v, bareWin) {
      if (/^(src|dst)?port$/.test(f)) return '(tcp.' + f + ' ' + c + ' ' + v + ' || udp.' + f + ' ' + c + ' ' + v + ')';
      f = f.replace('tcp.flags.rst', 'tcp.flags.reset').replace('tcp.flags.psh', 'tcp.flags.push'); if (f === 'tcp.window_size') { f = 'tcp.window_size_value'; if (bareWin) return f + ' > 0'; }
      if (/retransmission$/.test(f)) return /^(1|true)$/i.test(v) ? f : '!' + f;
      return f + ' ' + c + ' ' + (/^(dns|http\.(host|request)|tls)/.test(f) || c === 'contains' ? q(v) : v);
    }
    return { ok: go(n), near: near };
  }
  T.define({ id: 'filtertrans', group: 'pro', capture: false, n: ['The same filter elsewhere', 'نفس الفلتر في برنامج تاني'], about: ['Turns a TabShark filter into a capture filter for tcpdump and a display filter for Wireshark, and says which part changes its meaning or cannot be carried over.', 'بيحوّل فلتر تابشارك لفلتر التقاط لـtcpdump وفلتر عرض لـWireshark، وبيقول أنهي جزء معناه بيتغير أو مينفعش يتنقل.'],
    draw: function () {
      var v = trans1 === null ? (App.state.filterText || EX[3]) : trans1, n, o = box('filtertrans', v, L('The TabShark filter', 'فلتر تابشارك')); if (!v.trim()) return o; try { n = tree(v); } catch (e) { return o + bad(e); }
      var d = dump(n), w = shark(n), NEAR = { port: ['tcpdump cannot see DNS, HTTP or TLS, so it goes by their usual ports. The same protocol on another port is missed.', 'tcpdump مش بيشوف DNS وHTTP وTLS، فبيمشي على البورتات المعتادة. ولو البروتوكول على بورت تاني مش هيتلقط.'], ip4: ['tcpdump reads these header bytes in IPv4 only.', 'tcpdump بيقرا بايتات الهيدر دي في IPv4 بس.'], text: ['Wireshark looks for the word in the bytes of the packet. TabShark looks for it in the row.', 'Wireshark بيدوّر على الكلمة في بايتات الحزمة. وتابشارك بيدوّر في السطر.'], error: ['The two programs do not mark the same packets as problems.', 'البرنامجين مش بيعلّموا على نفس الحزم كمشاكل.'] };
      var notes = function (l) { return l.map(function (k) { return '<p class="note">' + esc(L(NEAR[k][0], NEAR[k][1])) + '</p>'; }).join(''); };
      return o + '<h4>tcpdump</h4>' + (d.ok ? code("sudo tcpdump -n -i eth0 '" + d.ok + "'") + '<p class="note">' + esc(L('eth0 is the name of the network card. tcpdump -D lists yours.', 'eth0 هو اسم كارت الشبكة. الأمر tcpdump -D بيعرض الأسماء اللي عندك.')) + '</p>' + notes(d.near) : '<p class="pt-bad">' + esc(L('A capture filter has no way to say: ', 'فلتر الالتقاط ملوش طريقة يقول: ')) + d.no.map(T.ltr).join(' ') + '</p><p class="note">' + esc(L('Capture more than you need, then filter in the analyzer.', 'التقط أكتر من اللي محتاجه، وفلتر بعدها في المحلل.')) + '</p>') + '<h4>Wireshark</h4>' + code(w.ok) + notes(w.near);
    },
    on: grab(function (v) { trans1 = v; T.redraw('filtertrans', '[data-f-key]'); }), dump: function (f) { return dump(tree(f)); }, shark: function (f) { return shark(tree(f)); } });

  /* ---- 7. a note for whoever takes over ---- */
  var HK = 'tabshark.handover.v1', hand = null, PRI = [['now', 'Now', 'دلوقتي'], ['today', 'Today', 'النهارده'], ['week', 'This week', 'الأسبوع ده']];
  function keepHand(h) { hand = T.read(h); T.store(HK, { from: hand.from, to: hand.to }); return hand; }
  function handed() { if (!hand) { var k = T.load(HK, {}) || {}; hand = { from: String(k.from || ''), to: String(k.to || ''), pri: 'today', what: '', done: '', next: '' }; } return hand; }
  function note(v, md) {
    var f = T.facts(), P = T.packets(), H = function (t) { return md ? '## ' + t : t + ':'; }, one = function (t) { return String(t || '').trim(); }, p = PRI.filter(function (x) { return x[0] === v.pri; })[0] || PRI[1], o = [(md ? '# ' : '') + L('Handover: ', 'تسليم: ') + (App.state.name || '')];
    o.push([v.from && L('From: ', 'من: ') + one(v.from), v.to && L('To: ', 'إلى: ') + one(v.to), L('Needed: ', 'مطلوب: ') + L(p[1], p[2])].filter(Boolean).join(md ? '  \n' : '\n')); if (one(v.what)) o.push(H(L('What is happening', 'إيه اللي بيحصل')) + '\n' + one(v.what));
    o.push(H(L('The capture', 'ملف الالتقاط')) + '\n' + L(P.length + ' packets, ' + T.mb(f.bytes) + ', ' + f.secs.toFixed(1) + ' seconds, starting ', P.length + ' حزمة، ' + T.mb(f.bytes) + '، ' + f.secs.toFixed(1) + ' ثانية، من ') + T.when(P[0]).toISOString().slice(0, 19).replace('T', ' ') + ' UTC');
    o.push(H(L('What the capture shows', 'الملف بيبيّن إيه')) + '\n' + (f.findings.length ? f.findings.slice(0, 6).map(function (x) { return '- [' + T.sevName(x.sev) + '] ' + T.say(x.t) + (x.pkts && x.pkts.length ? L(' (packet ', ' (حزمة ') + x.pkts[0] + ')' : ''); }).join('\n') + (f.findings.length > 6 ? '\n- ' + L('and ' + (f.findings.length - 6) + ' more in the findings list', 'و' + (f.findings.length - 6) + ' كمان في قايمة النتايج') : '') : L('No findings. That describes this capture only.', 'مفيش نتايج. وده وصف للملف ده بس.')));
    if (one(v.done)) o.push(H(L('Already tried', 'اتجرب خلاص')) + '\n' + one(v.done)); if (one(v.next)) o.push(H(L('Next step', 'الخطوة الجاية')) + '\n' + one(v.next)); return o.join('\n\n') + '\n';
  }
  T.define({ id: 'handover', group: 'team', n: ['Handover note', 'ملاحظة تسليم'], about: ['A short note for the colleague who takes over: what the capture shows is filled in, and you add what was tried and what comes next. Ready for a ticket, a chat or an email.', 'ملاحظة قصيرة للزميل اللي هيكمّل: اللي الملف بيبيّنه متكتب جاهز، وإنت تضيف اتجرب إيه وإيه الخطوة الجاية. جاهزة لتذكرة أو شات أو إيميل.'],
    draw: function () {
      var v = handed(); return '<div class="pt-form">' + T.field('from', L('From', 'من'), v.from, { max: 80 }) + T.field('to', L('To', 'إلى'), v.to, { max: 80 }) + T.field('pri', L('Needed', 'مطلوب'), v.pri, { opts: PRI.map(function (x) { return [x[0], L(x[1], x[2])]; }) }) + T.field('what', L('What is happening', 'إيه اللي بيحصل'), v.what, { rows: 2 }) + T.field('done', L('Already tried', 'اتجرب خلاص'), v.done, { rows: 2 }) + T.field('next', L('Next step', 'الخطوة الجاية'), v.next, { rows: 2 }) + '</div><div class="xactions">' + T.btn('handover', 'make', L('Write the note', 'اكتب الملاحظة'), 1) + T.btn('handover', 'md', L('Save as Markdown', 'احفظها Markdown')) + '</div><pre class="pt-code pt-note" dir="auto">' + esc(note(v)) + '</pre><button class="mini" type="button" data-copy="' + esc(note(v)) + '">' + esc(L('Copy', 'انسخ')) + '</button>';
    },
    on: { make: function (b, h) { keepHand(h); T.redraw('handover', '[data-copy]'); }, md: function (b, h) { T.save(note(keepHand(h), 1), 'text/markdown;charset=utf-8', T.base() + '-handover.md'); } }, note: note });

  var st = document.createElement('style'); st.textContent = '.pt-line{display:block;direction:ltr;max-width:100%}html .pt .pt-note{direction:inherit;text-align:start;unicode-bidi:plaintext;font-family:inherit;font-size:14px}.pt .note .mini{margin:0 0 6px}'; document.head.appendChild(st);
})();
