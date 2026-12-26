/* Packet quiz (student pass). Questions are made from the capture that is open, so every answer can be
   checked in the packet list. A question whose answer would be a tie or a guess is not asked. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc;
  function L(en, ar) { return document.documentElement.lang === 'ar' ? ar : en; }
  /* a small repeatable generator: the same seed always gives the same quiz */
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function tally(P, f) { var o = new Map(); P.forEach(function (p) { var k = f(p); if (k) o.set(k, (o.get(k) || 0) + 1); }); return Array.from(o.entries()).sort(function (a, b) { return b[1] - a[1]; }); }
  function clear(t) { return t.length > 0 && (t.length === 1 || t[0][1] > t[1][1]); }

  function build(P, seed) {
    var r = rng(seed || 1), out = [];
    function ask(q, right, wrong, why, filter) {
      var w = []; wrong.map(String).forEach(function (x) { if (x !== String(right) && w.indexOf(x) < 0) w.push(x); });
      if (w.length < 2) return;
      out.push({ q: q, right: String(right), opts: shuffle([String(right)].concat(shuffle(w, r).slice(0, 3)), r), why: why, filter: filter || '' });
    }
    function near(n) { return [n + 1, n + 2, n * 2 + 1, n > 1 ? n - 1 : n + 4]; }
    var protos = tally(P, function (p) { return p.m.proto; });
    if (clear(protos)) ask(L('Which protocol label appears on the most packets?', 'أنهي بروتوكول مكتوب على أكبر عدد من الحزم؟'), protos[0][0], protos.slice(1).map(function (x) { return x[0]; }).concat(['TCP', 'UDP', 'DNS', 'ARP']),
      L(protos[0][0] + ' is on ' + protos[0][1] + ' of ' + P.length + ' packets.', protos[0][0] + ' على ' + protos[0][1] + ' من ' + P.length + ' حزمة.'));
    var srcs = tally(P, function (p) { return p.m.ipSrc; });
    if (clear(srcs)) ask(L('Which address sent the most IP packets?', 'أنهي عنوان بعت أكبر عدد من حزم IP؟'), srcs[0][0], srcs.slice(1, 6).map(function (x) { return x[0]; }).concat(tally(P, function (p) { return p.m.ipDst; }).slice(0, 5).map(function (x) { return x[0]; })),
      L(srcs[0][0] + ' sent ' + srcs[0][1] + ' packets.', srcs[0][0] + ' بعت ' + srcs[0][1] + ' حزمة.'), (srcs[0][0].indexOf(':') >= 0 ? 'ipv6.src == ' : 'ip.src == ') + srcs[0][0]);
    var syn = P.filter(function (p) { return p.m.tcp && (p.m.flags & 2) && !(p.m.flags & 16); });
    if (syn.length) ask(L('How many packets ask to open a TCP connection (SYN without ACK)?', 'كام حزمة بتطلب فتح اتصال TCP (علم SYN من غير ACK)؟'), syn.length, near(syn.length),
      L('A SYN without an ACK is the first step of the three-way handshake.', 'علم SYN من غير ACK هو أول خطوة في المصافحة الثلاثية.'), 'tcp.flags.syn && !tcp.flags.ack');
    var rst = P.filter(function (p) { return p.m.tcp && (p.m.flags & 4); })[0];
    if (rst) ask(L('Packet ' + rst.no + ' carries the RST flag. What does it say?', 'الحزمة ' + rst.no + ' عليها علم RST. معناه إيه؟'), L('This connection is over, right now', 'الاتصال ده انتهى فورًا'),
      [L('Please send that data again', 'ابعت البيانات دي تاني'), L('I received everything so far', 'استلمت كل حاجة لحد دلوقتي'), L('Slow down, my buffer is full', 'هدّي السرعة، الذاكرة عندي مليانة')],
      L('RST ends a connection at once, or refuses one that was asked for.', 'علم RST بينهي الاتصال فورًا، أو بيرفض اتصال اتطلب.'), 'tcp.flags.rst');
    var q = P.filter(function (p) { return p.m.dns && !p.m.dns.qr && p.m.dnsNames && p.m.dnsNames[0]; })[0];
    if (q) ask(L('Which name does the DNS query in packet ' + q.no + ' ask about?', 'استعلام DNS في الحزمة ' + q.no + ' بيسأل عن أنهي اسم؟'), q.m.dnsNames[0], tally(P, function (p) { return p.m.dnsNames && p.m.dnsNames[0]; }).map(function (x) { return x[0]; }).concat(['mail.example.net', 'cdn.example.org', 'login.example.edu']),
      L('The name is in the Queries part of the DNS layer.', 'الاسم موجود في جزء الاستعلامات جوه طبقة DNS.'), 'frame.number == ' + q.no);
    var SERVICE = { 53: 'DNS', 80: 'HTTP', 443: 'HTTPS', 22: 'SSH', 25: 'SMTP', 123: 'NTP' };
    var sv = P.filter(function (p) { return SERVICE[p.m.dp]; }); sv = sv[Math.floor(r() * sv.length)];
    if (sv) ask(L('Packet ' + sv.no + ' goes to port ' + sv.m.dp + '. Which service usually answers there?', 'الحزمة ' + sv.no + ' رايحة لمنفذ ' + sv.m.dp + '. أنهي خدمة بترد عليه عادةً؟'), SERVICE[sv.m.dp], Object.keys(SERVICE).map(function (k) { return SERVICE[k]; }),
      L('Port ' + sv.m.dp + ' is registered for ' + SERVICE[sv.m.dp] + '.', 'منفذ ' + sv.m.dp + ' مسجل لخدمة ' + SERVICE[sv.m.dp] + '.'), 'frame.number == ' + sv.no);
    var arp = P.filter(function (p) { return p.m.proto === 'ARP'; })[0];
    if (arp) ask(L('Packet ' + arp.no + ' is ARP. What is ARP for?', 'الحزمة ' + arp.no + ' نوعها ARP. وظيفته إيه؟'), L('Finding the hardware address behind an IP address', 'معرفة العنوان الفعلي (MAC) لعنوان IP'),
      [L('Turning a site name into an IP address', 'تحويل اسم موقع لعنوان IP'), L('Encrypting traffic on the local network', 'تشفير الشبكة المحلية'), L('Setting the clock from a server', 'ضبط الساعة من خادم')],
      L('ARP asks the local network who owns an IP address, and the owner answers with its MAC.', 'ARP بيسأل الشبكة المحلية مين صاحب عنوان IP، وصاحبه بيرد بعنوان MAC.'), 'arp');
    var re = P.filter(function (p) { return p.m.retrans; });
    if (re.length) ask(L('How many packets are marked as TCP retransmissions?', 'كام حزمة متعلّم عليها إنها إعادة إرسال TCP؟'), re.length, near(re.length),
      L('TCP sends data again when no acknowledgment arrives in time.', 'TCP بيبعت البيانات تاني لما الإقرار ما يوصلش في وقته.'), 'tcp.analysis.retransmission');
    return shuffle(out, r);
  }

  var run = null, seed = 1;
  function start() { run = { packets: App.state.packets, qs: build(App.state.packets, seed), at: 0, score: 0, picked: null }; }
  function panel() {
    var P = App.state.packets;
    if (!P || !P.length) return '<p class="note">' + esc(L('Open a capture first: the questions are made from it.', 'افتح ملف التقاط الأول: الأسئلة بتتعمل منه.')) + '</p>';
    if (!run || run.packets !== P) start();
    var n = run.qs.length;
    if (!n) return '<p class="note">' + esc(L('This capture is too small to make a fair quiz. Try the sample capture.', 'الملف ده صغير على اختبار عادل. جرّب الملف التجريبي.')) + '</p>';
    if (run.at >= n) return '<div class="qz-score" dir="ltr">' + run.score + ' / ' + n + '</div><p>' + esc(run.score === n ? L('Every answer was right.', 'كل الإجابات صح.') : L('Open the packets behind the ones you missed, then try again.', 'افتح الحزم بتاعة الأسئلة اللي غلطت فيها وجرّب تاني.')) + '</p><button class="btn" type="button" data-qz="again">' + esc(L('Take it again', 'أعد الاختبار')) + '</button>';
    var q = run.qs[run.at], done = run.picked !== null;
    return '<div class="qz-bar"><i style="width:' + Math.round((run.at + (done ? 1 : 0)) / n * 100) + '%"></i></div><p class="note">' + esc(L('Question ' + (run.at + 1) + ' of ' + n, 'سؤال ' + (run.at + 1) + ' من ' + n)) + '</p><h4>' + esc(q.q) + '</h4><div class="qz-opts">' +
      q.opts.map(function (o, i) { return '<button type="button" dir="auto" data-qz-pick="' + i + '"' + (done ? ' disabled' : '') + ' class="' + (done && o === q.right ? 'right' : done && i === run.picked ? 'wrong' : '') + '">' + esc(o) + '</button>'; }).join('') + '</div>' +
      (done ? '<p role="status"><b>' + esc(q.opts[run.picked] === q.right ? L('Right.', 'صح.') : L('Not quite. The answer is ', 'مش مظبوط. الإجابة: ') + q.right + '.') + '</b> ' + esc(q.why) + '</p><div class="xactions"><button class="btn" type="button" data-qz="next">' + esc(run.at + 1 < n ? L('Next question', 'السؤال التالي') : L('See your score', 'شوف نتيجتك')) + '</button>' +
        (q.filter ? '<button class="btn ghost" type="button" data-f="' + esc(q.filter) + '">' + esc(L('Show the packets', 'اعرض الحزم')) + '</button>' : '') + '</div>' : '');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-qz],[data-qz-pick]'), out = b && b.closest('.xtbout'); if (!out || !run) return;
    if (b.hasAttribute('data-qz-pick')) {
      if (run.picked !== null) return;
      run.picked = Number(b.getAttribute('data-qz-pick')); var q = run.qs[run.at]; if (q.opts[run.picked] === q.right) run.score++;
    } else if (b.getAttribute('data-qz') === 'next') { run.at++; run.picked = null; } else { seed++; start(); }
    out.innerHTML = panel();
    var f = out.querySelector('[data-qz],[data-qz-pick]'); if (f) f.focus();
  });
  TB.addAR({ 'Packet quiz': 'اختبار الحزم' });
  TB.register({ id: 'labquiz', g: 'h', n: 'Packet quiz', form: [], out: panel });
  window.TabSharkLabQuiz = { build: build, panel: panel };
})();
