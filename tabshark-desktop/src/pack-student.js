/* Five tools of the student pass. The questions, drills and reports are made from the open capture. */
(function () {
  'use strict';
  var T = window.TabSharkPlanTools, App = window.TabSharkInternals; if (!T) return;
  var L = T.L, esc = T.esc;

  /* ---- 1. filter drills: write the filter, and it is checked by what it finds, not by how it is written ---- */
  var at = 0, typed = '', res = null, solved = {}, tasks = { P: null };
  function drills() {
    var P = T.packets(); if (tasks.P === P && tasks.ar === T.isAr()) return tasks.list;
    var f = T.facts(), top = T.values(f.hosts).sort(function (a, b) { return b.n - a.n; })[0], out = T.values(f.out).sort(function (a, b) { return b.n - a.n; })[0];
    var all = [
      [L('Show only the DNS packets.', 'اعرض حزم DNS بس.'), 'dns', L('A protocol name on its own is a filter.', 'اسم البروتوكول لوحده فلتر.')],
      [L('Show only the ARP packets.', 'اعرض حزم ARP بس.'), 'arp', L('A protocol name on its own is a filter.', 'اسم البروتوكول لوحده فلتر.')],
      top && [L('Show everything ' + top.ip + ' sent or received.', 'اعرض كل اللي ' + top.ip + ' بعته أو استقبله.'), 'ip.addr == ' + top.ip, L('ip.addr matches both the source and the destination.', 'ip.addr بيطابق المصدر والوجهة مع بعض.')],
      top && [L('Show only what ' + top.ip + ' sent.', 'اعرض اللي ' + top.ip + ' بعته بس.'), 'ip.src == ' + top.ip, L('The source address is ip.src.', 'عنوان المصدر هو ip.src.')],
      [L('Show the packets that open a TCP connection: SYN without ACK.', 'اعرض الحزم اللي بتفتح اتصال TCP: ‏SYN من غير ACK.'), 'tcp.flags.syn && !tcp.flags.ack', L('Join two conditions with && and turn one around with !', 'اربط شرطين بـ && واعكس الشرط بـ !')],
      [L('Show the packets that cut a connection off.', 'اعرض الحزم اللي قطعت اتصال.'), 'tcp.flags.rst', L('The flag is RST, under tcp.flags.', 'العلم اسمه RST، تحت tcp.flags.')],
      [L('Show the traffic on port 443, in both directions.', 'اعرض الحركة على بورت 443 في الاتجاهين.'), 'tcp.port == 443', L('tcp.port matches either side; tcp.dstport matches one.', 'tcp.port بيطابق أي طرف، وtcp.dstport بيطابق طرف واحد.')],
      [L('Show the UDP packets that are not DNS.', 'اعرض حزم UDP اللي مش DNS.'), 'udp && !dns', L('Two conditions, the second turned around.', 'شرطين، والتاني معكوس.')],
      [L('Show the packets larger than 500 bytes.', 'اعرض الحزم الأكبر من 500 بايت.'), 'frame.len > 500', L('The size of a packet is frame.len.', 'حجم الحزمة اسمه frame.len.')],
      [L('Show the data TCP had to send twice.', 'اعرض البيانات اللي TCP اضطر يبعتها مرتين.'), 'tcp.analysis.retransmission', L('It is under tcp.analysis.', 'هتلاقيها تحت tcp.analysis.')],
      out && [L('Show the traffic to or from ' + out.ip + ' that is not on port 443.', 'اعرض الحركة من وإلى ' + out.ip + ' اللي مش على بورت 443.'), 'ip.addr == ' + out.ip + ' && !(tcp.port == 443)', L('Put the port condition in brackets and turn it around.', 'حط شرط البورت بين قوسين واعكسه.')],
      [L('Show the ICMP packets.', 'اعرض حزم ICMP.'), 'icmp', L('A protocol name on its own is a filter.', 'اسم البروتوكول لوحده فلتر.')]
    ].filter(Boolean).map(function (x) { return { q: x[0], a: x[1], hint: x[2], set: hits(x[1]) }; }).filter(function (x) { return x.set && x.set.length && x.set.length < P.length; });
    if (tasks.P !== P) { at = 0; typed = ''; res = null; solved = {}; }
    tasks = { P: P, ar: T.isAr(), list: all };
    return all;
  }
  function hits(f) {
    var pred; try { pred = App.compileFilter(f); } catch (e) { return null; }
    if (!pred) return null;
    return T.packets().filter(function (p) { return pred(p); }).map(function (p) { return p.no; });
  }
  function judge(task, f) {
    var got = String(f || '').trim() ? hits(f) : null;
    if (!got) return { bad: true };
    var want = {}, have = {}; task.set.forEach(function (n) { want[n] = 1; }); got.forEach(function (n) { have[n] = 1; });
    var extra = got.filter(function (n) { return !want[n]; }), miss = task.set.filter(function (n) { return !have[n]; });
    return { ok: !extra.length && !miss.length, extra: extra, miss: miss, n: got.length };
  }
  T.define({ id: 'filterdrill', group: 'lab', n: ['Filter drills', 'تدريب الفلاتر'],
    about: ['Write a filter for each task. It is checked by the packets it finds, so any filter that finds the right ones is right.', 'اكتب فلتر لكل مهمة. التصحيح على الحزم اللي الفلتر بيطلعها، فأي فلتر يطلع الحزم الصح يبقى صح.'],
    draw: function () {
      var l = drills(), k = l[at], n = Object.keys(solved).length;
      if (!l.length) return '<p class="note">' + esc(L('This capture is too small for drills. Try the sample capture.', 'الملف صغير على التدريب. جرّب الملف التجريبي.')) + '</p>';
      if (!k) return '<div class="qz-score" dir="ltr">' + n + ' / ' + l.length + '</div>' + T.btn('filterdrill', 'again', L('Start again', 'ابدأ من جديد'), 1);
      var r = res;
      return '<div class="qz-bar"><i style="width:' + Math.round(at / l.length * 100) + '%"></i></div><p class="note">' + esc(L('Task ' + (at + 1) + ' of ' + l.length, 'مهمة ' + (at + 1) + ' من ' + l.length)) + '</p><h4>' + esc(k.q) + '</h4><div class="pt-form">' +
        T.field('f', L('Your filter', 'الفلتر بتاعك'), typed, { dir: 'ltr', enter: 'filterdrill:check', wide: 1, max: 300 }) + '</div>' +
        (r ? '<p role="status">' + (r.show ? esc(L('One way to write it: ', 'طريقة لكتابته: ')) + T.ltr(k.a) : r.hint ? esc(k.hint) : r.bad ? '<b class="pt-bad">' + esc(L('This filter does not work.', 'الفلتر ده مش شغال.')) + '</b> ' + esc(L('Check the spelling and the brackets.', 'راجع الكتابة والأقواس.'))
          : r.ok ? '<b class="pt-ok">' + esc(L('Right.', 'صح.')) + '</b> ' + esc(L('It finds the ' + r.n + ' packets the task asks for.', 'بيطلع الـ' + r.n + ' حزمة المطلوبة بالظبط.'))
          : '<b class="pt-bad">' + esc(L('Not yet.', 'لسه.')) + '</b> ' + esc(L('Missing: ' + r.miss.length + '. Extra: ' + r.extra.length + '.', 'ناقص: ' + r.miss.length + '. زيادة: ' + r.extra.length + '.')) + ' ' + (r.miss.length ? T.go(r.miss[0]) : T.go(r.extra[0]))) + '</p>' : '') +
        '<div class="xactions">' + (r && (r.ok || r.show) ? T.btn('filterdrill', 'next', L('Next task', 'المهمة التالية'), 1) : T.btn('filterdrill', 'check', L('Check', 'راجع'), 1) + T.btn('filterdrill', 'hint', L('Hint', 'تلميح')) + T.btn('filterdrill', 'answer', L('Show the answer', 'اعرض الإجابة'))) + '</div>';
    },
    on: {
      check: function (b, h) { typed = T.read(h).f; res = judge(drills()[at], typed); if (res.ok) solved[at] = 1; T.redraw('filterdrill', res.ok ? '[data-pa$=":next"]' : 'input'); },
      hint: function (b, h) { typed = T.read(h).f; res = { hint: 1 }; T.redraw('filterdrill', 'input'); },
      answer: function (b, h) { typed = T.read(h).f; res = { show: 1 }; T.redraw('filterdrill', '[data-pa$=":next"]'); },
      next: function () { at++; typed = ''; res = null; T.redraw('filterdrill', 'input,[data-pa$=":again"]'); },
      again: function () { at = 0; typed = ''; res = null; solved = {}; T.redraw('filterdrill', 'input'); }
    }
  });

  /* ---- 2. what comes next: part of a real conversation, and the packet after it is the answer ---- */
  function kind(p) {
    var m = p.m, f = m.flags;
    if (m.dns) return m.dns.qr ? 'dnsr' : 'dnsq';
    if (m.arp) return m.arp.op === 2 ? 'arpr' : 'arpq';
    if (m.icmp) return m.icmp.type === 8 ? 'pingq' : m.icmp.type === 0 ? 'pingr' : '';
    if (!m.tcp) return '';
    return f & 4 ? 'rst' : (f & 18) === 18 ? 'synack' : f & 2 ? 'syn' : f & 1 ? 'fin' : m.tcp.len ? 'data' : 'ack';
  }
  function name(k) {
    return { dnsr: L('A DNS answer', 'رد DNS'), dnsq: L('A DNS question', 'سؤال DNS'), arpr: L('An ARP reply with the hardware address', 'رد ARP فيه عنوان الجهاز'), arpq: L('An ARP request to everyone', 'طلب ARP للكل'), pingr: L('An echo reply', 'رد على الـping'), pingq: L('An echo request', 'طلب ping'),
      rst: L('RST: the connection is cut off', 'RST: الاتصال اتقطع'), synack: L('SYN, ACK: the other side agrees to open', 'SYN, ACK: الطرف التاني وافق يفتح'), syn: L('SYN: a request to open', 'SYN: طلب فتح'), fin: L('FIN: one side has finished sending', 'FIN: طرف خلّص إرسال'), data: L('Data', 'بيانات'), ack: L('ACK with no data', 'ACK من غير بيانات') }[k];
  }
  var WHY = {
    dnsr: ['A resolver answers with the same transaction number the question carried.', 'سيرفر DNS بيرد بنفس رقم المعاملة اللي في السؤال.'], arpr: ['Only the owner of the address answers, and it answers the asker directly.', 'صاحب العنوان بس هو اللي بيرد، وبيرد على السائل مباشرة.'], pingr: ['The target sends the same content back, so the time between the two is the round trip.', 'الهدف بيرجّع نفس المحتوى، فالوقت بينهم هو زمن الذهاب والعودة.'],
    synack: ['It confirms the first SYN and sends its own starting number at the same time.', 'بيأكد أول SYN وبيبعت رقم البداية بتاعه في نفس الوقت.'], rst: ['Nothing is listening there, or one side gave up, so the connection ends at once.', 'مفيش خدمة بتسمع هناك، أو طرف استسلم، فالاتصال بيقفل فورًا.'], syn: ['No answer came in time, so the request to open is sent again.', 'مفيش رد جه في وقته، فطلب الفتح اتبعت تاني.'],
    ack: ['It says how much has arrived, and what byte is expected next.', 'بيقول وصل قد إيه، والبايت المتوقع بعده رقم كام.'], data: ['The connection is open, so data can go in either direction.', 'الاتصال مفتوح، فالبيانات ممكن تمشي في أي اتجاه.'], fin: ['TCP closes each direction on its own, and FIN closes the sender\'s side.', 'TCP بيقفل كل اتجاه لوحده، وFIN بيقفل ناحية اللي بعته.']
  };
  function talk(p) { var m = p.m; if (m.arp) return 'arp|' + [m.arp.spa, m.arp.tpa].sort().join('|'); if (m.dns) return 'dns|' + m.dns.id + '|' + [m.ipSrc, m.ipDst].sort().join('|'); if (m.icmp) return 'icmp|' + [m.ipSrc, m.ipDst].sort().join('|'); return m.tcp ? [m.ipSrc + ':' + m.sp, m.ipDst + ':' + m.dp].sort().join('|') : ''; }
  T.quiz({ id: 'nextpacket', group: 'lab', n: ['What comes next?', 'إيه اللي هيحصل بعد كده؟'], about: ['Part of a real conversation from your capture. Say what the next packet is, then see what really came.', 'جزء من محادثة حقيقية من ملفك. قول الحزمة اللي بعدها إيه، وشوف اللي حصل فعلًا.'] }, function (r) {
    var by = {}, seen = {}, qs = [], all = ['dnsr', 'arpr', 'pingr', 'synack', 'rst', 'syn', 'ack', 'data', 'fin'];
    T.packets().forEach(function (p) { var k = talk(p); if (k && kind(p)) (by[k] || (by[k] = [])).push(p); });
    T.shuffle(Object.keys(by), r).forEach(function (k) {
      var c = by[k];
      for (var i = 0; i + 1 < c.length; i++) {
        var a = kind(c[i]), b = kind(c[i + 1]), side = c[i].m.src === c[i + 1].m.src ? 0 : 1, u = a + b + side; if (!WHY[b] || (seen[u] || 0) > 1) continue;
        seen[u] = (seen[u] || 0) + 1;
        var tcp = !!c[i].m.tcp, from = [c[i].m.src, c[i + 1].m.src];
        qs.push({ no: c[i + 1].no, q: L('The next packet comes from ' + from[1] + '. What is it?', 'الحزمة اللي بعدها جاية من ' + from[1] + '. إيه هي؟'),
          pre: '<ol class="pt-seq">' + c.slice(Math.max(0, i - 2), i + 1).map(function (p) { return '<li>' + T.ltr('#' + p.no + '  ' + p.m.src + ' → ' + p.m.dst) + '<br>' + T.ltr(p.m.info.slice(0, 110)) + '</li>'; }).join('') + '</ol>',
          right: name(b), wrong: all.filter(function (x) { return tcp ? /^(synack|rst|syn|ack|data|fin)$/.test(x) : true; }).map(name), why: name(b) + '. ' + L(WHY[b][0], WHY[b][1]) });
      }
    });
    return T.shuffle(qs, r).slice(0, 8);
  });

  /* ---- 3. header trainer: bytes of a real packet, and the field they belong to ---- */
  function hexOf(d, a, z) {
    var from = Math.max(0, Math.floor(a / 16) * 16 - 16), to = Math.min(d.length, from + 64), s = '';
    for (var o = from; o < to; o += 16) {
      s += ('000' + o.toString(16)).slice(-4) + '  ';
      for (var i = o; i < Math.min(o + 16, to); i++) { var x = ('0' + d[i].toString(16)).slice(-2); s += (i === a || (i === o && i > a && i < z) ? '<mark>' : '') + x + (i === z - 1 || (i === Math.min(o + 16, to) - 1 && i >= a && i < z - 1) ? '</mark>' : '') + ' '; }
      s += '\n';
    }
    return '<pre class="pt-hex">' + s + '</pre>';
  }
  function leaves(p) {
    var out = [], root = App.dissect(p, true).root;
    (function walk(n, layer) {
      n.children.forEach(function (c) {
        if (c.children.length) return walk(c, layer || c.label);
        if (c.end > c.start && c.end - c.start <= 8 && !c.bit && !c.err && c.label && c.value !== '' && c.end <= p.data.length && !/^\[/.test(c.label)) out.push({ label: c.label, value: c.value, a: c.start, z: c.end, layer: layer || '' });
      });
    })(root, '');
    return out;
  }
  function tr(s) { return window.TabSharkToolbox.t(s); }
  T.quiz({ id: 'headertrainer', group: 'lab', n: ['Header trainer', 'مدرّب الهيدر'], about: ['Bytes from a packet in your capture are marked. Name the field they belong to.', 'بايتات من حزمة في ملفك متعلّم عليها. قول الخانة دي اسمها إيه.'] }, function (r) {
    var kinds = {}, qs = [], used = {};
    T.packets().forEach(function (p) { if (p.data && p.data.length) (kinds[p.m.proto] || (kinds[p.m.proto] = [])).push(p); });
    var picks = []; for (var i = 0; i < 4; i++) T.shuffle(Object.keys(kinds), r).forEach(function (k) { picks.push(kinds[k][Math.floor(r() * kinds[k].length)]); });
    picks.forEach(function (p) {
      if (qs.length >= 8) return;
      var l = leaves(p), f = l.filter(function (x) { return !used[x.label]; })[Math.floor(r() * l.filter(function (x) { return !used[x.label]; }).length)]; if (!f) return;
      used[f.label] = 1;
      qs.push({ no: p.no, q: L('Packet ' + p.no + ' (' + p.m.proto + '): which field is marked?', 'الحزمة ' + p.no + ' (' + p.m.proto + '): الخانة المتعلّم عليها اسمها إيه؟'), pre: hexOf(p.data, f.a, f.z), right: tr(f.label),
        wrong: l.filter(function (x) { return x.a !== f.a || x.z !== f.z; }).map(function (x) { return tr(x.label); }), why: tr(f.label) + ': ' + f.value + (f.layer ? ' (' + f.layer.split(',')[0] + ')' : '') });
    });
    return qs;
  });

  /* ---- 4. lab report ---- */
  var KEY = 'tabshark.labreport.v1', form = null;
  function rep() {
    var v = form || T.load(KEY, {}), f = T.facts(), P = T.packets(), hs = [];
    var syn = {}; P.forEach(function (p) { var m = p.m; if (T.bare(m)) { var k = m.src + m.sp + m.dst + m.dp; if (!syn[k]) syn[k] = p; } else if (m.tcp && (m.flags & 18) === 18) { var s = syn[m.dst + m.dp + m.src + m.sp]; if (s && !s.__d) { hs.push([s, p]); syn[m.dst + m.dp + m.src + m.sp] = { __d: 1 }; } } });
    var box = function (h, t) { return '<h2>' + esc(h) + '</h2><div class="box" dir="auto">' + esc(t || '') + '</div>'; };
    return T.page(v.title || L('Lab report', 'تقرير معمل'), '<h1 dir="auto">' + esc(v.title || L('Lab report', 'تقرير معمل')) + '</h1><p class="sub"><bdi>' + esc([v.name, v.course].filter(Boolean).join(' · ')) + '</bdi></p>' +
      box(L('Aim', 'الهدف'), v.aim) + '<h2>' + esc(L('The capture', 'ملف الالتقاط')) + '</h2>' + T.ptable([L('Item', 'البند'), L('Value', 'القيمة')], [
        [L('File', 'الملف'), App.state.name || ''], [L('Packets', 'الحزم'), P.length], [L('Size of the traffic', 'حجم الحركة'), { h: T.ltr(T.mb(f.bytes)) }], [L('Duration', 'المدة'), { h: T.ltr(f.secs.toFixed(3) + ' s') }], [L('Started', 'البداية'), { h: T.ltr(T.when(P[0]).toISOString()) }],
        [L('Devices inside the network', 'الأجهزة جوه الشبكة'), Object.keys(f.hosts).length], [L('Addresses outside', 'العناوين بره'), Object.keys(f.out).length]]) +
      '<h2>' + esc(L('Protocols', 'البروتوكولات')) + '</h2>' + T.ptable([L('Protocol', 'البروتوكول'), L('Packets', 'الحزم'), L('Share', 'النسبة')], Object.keys(f.protos).sort(function (a, b) { return f.protos[b] - f.protos[a]; }).map(function (k) { return [k, f.protos[k], (f.protos[k] / P.length * 100).toFixed(1) + '%']; })) +
      (hs.length ? '<h2>' + esc(L('TCP connections opened', 'اتصالات TCP اللي اتفتحت')) + '</h2>' + T.ptable([L('From', 'من'), L('To', 'إلى'), L('Packets', 'الحزم'), L('Round trip', 'الذهاب والعودة')], hs.slice(0, 15).map(function (x) { return [{ h: T.ltr(x[0].m.src + ':' + x[0].m.sp) }, { h: T.ltr(x[0].m.dst + ':' + x[0].m.dp) }, { h: T.ltr('#' + x[0].no + ', #' + x[1].no) }, { h: T.ltr(((x[1].rel_t - x[0].rel_t) * 1000).toFixed(2) + ' ms') }]; })) : '') +
      (Object.keys(f.names).length ? '<h2>' + esc(L('Names seen', 'الأسماء اللي ظهرت')) + '</h2>' + T.ptable([L('Name', 'الاسم'), L('Times', 'المرات'), L('First packet', 'أول حزمة')], T.values(f.names).slice(0, 20).map(function (n) { return [{ h: T.ltr(n.name) }, n.n, n.first]; })) : '') +
      box(L('What I observed', 'اللي لاحظته'), v.saw) + box(L('What it means', 'معناه إيه'), v.means) + box(L('Conclusion', 'الخلاصة'), v.end));
  }
  T.define({ id: 'labreport', group: 'lab', n: ['Lab report', 'تقرير المعمل'], about: ['The tables are filled from your capture. The aim, the observations and the conclusion are yours to write, and they are kept on this device.', 'الجداول بتتملي من ملفك. الهدف والملاحظات والخلاصة إنت اللي بتكتبهم، وبيتحفظوا على جهازك.'],
    draw: function () {
      var v = form || (form = T.load(KEY, {})); var o = function (k, l, x) { return T.field(k, l, v[k], x); };
      return '<div class="pt-form">' + o('name', L('Your name', 'اسمك')) + o('course', L('Course', 'المادة')) + o('title', L('Title', 'العنوان'), { wide: 1 }) + o('aim', L('Aim', 'الهدف'), { rows: 2 }) + o('saw', L('What I observed', 'اللي لاحظته'), { rows: 4 }) + o('means', L('What it means', 'معناه إيه'), { rows: 4 }) + o('end', L('Conclusion', 'الخلاصة'), { rows: 3 }) + '</div><div class="xactions">' +
        T.btn('labreport', 'save', L('Save the report', 'احفظ التقرير'), 1) + '<span class="note">' + esc(L('It opens in any browser and prints to PDF.', 'بيفتح في أي متصفح وبيتطبع PDF.')) + '</span></div>';
    },
    on: { save: function (b, h) { form = T.read(h); T.store(KEY, form); T.save(rep(), 'text/html;charset=utf-8', T.base() + '-lab-report.html'); } }, report: function (v) { form = v; return rep(); }
  });

  /* ---- 5. flash cards: a card that was known comes back later each time ---- */
  var DECK = [
    ['syn', 'TCP', 'What does SYN ask for?', 'SYN بيطلب إيه؟', 'To open a connection. It carries the sender\'s starting sequence number.', 'فتح اتصال. وبيشيل رقم التسلسل اللي المرسل هيبدأ منه.'],
    ['three', 'TCP', 'What are the three packets that open a TCP connection?', 'إيه التلات حزم اللي بيفتحوا اتصال TCP؟', 'SYN, then SYN with ACK, then ACK.', 'SYN، وبعدها SYN مع ACK، وبعدها ACK.'],
    ['rst', 'TCP', 'How is RST different from FIN?', 'الفرق بين RST وFIN إيه؟', 'FIN closes in order after the data is delivered. RST ends the connection at once.', 'FIN بيقفل بنظام بعد ما البيانات توصل. RST بيقطع الاتصال فورًا.'],
    ['win', 'TCP', 'What does a window of zero mean?', 'يعني إيه نافذة بصفر؟', 'The receiver has no room left and asks the sender to wait.', 'المستقبل مكانه خلص وبيطلب من المرسل يستنى.'],
    ['ack', 'TCP', 'What does the acknowledgment number say?', 'رقم الإقرار بيقول إيه؟', 'The next byte the receiver expects.', 'البايت اللي المستقبل مستنيه بعد كده.'],
    ['mss', 'TCP', 'What is the MSS?', 'الـMSS يعني إيه؟', 'The most data one TCP segment may carry, usually 1460 bytes on Ethernet.', 'أكبر كمية بيانات في قطعة TCP واحدة، غالبًا 1460 بايت على Ethernet.'],
    ['udp', 'UDP', 'What does UDP leave out that TCP has?', 'إيه اللي موجود في TCP ومش في UDP؟', 'Opening a connection, ordering, and sending lost data again.', 'فتح الاتصال، والترتيب، وإعادة إرسال اللي ضاع.'],
    ['udphead', 'UDP', 'How long is a UDP header?', 'هيدر UDP طوله كام؟', '8 bytes: two ports, a length and a checksum.', '8 بايت: بورتين، والطول، والـchecksum.'],
    ['dnsport', 'DNS', 'Which port does DNS use?', 'DNS بيستخدم أنهي بورت؟', '53, over UDP and also over TCP when the answer is long.', '53، على UDP، وعلى TCP كمان لما الرد يبقى طويل.'],
    ['nx', 'DNS', 'What does NXDOMAIN mean?', 'NXDOMAIN معناها إيه؟', 'The name does not exist.', 'الاسم ده مش موجود.'],
    ['aaaa', 'DNS', 'What is the difference between A and AAAA?', 'الفرق بين A وAAAA إيه؟', 'A gives an IPv4 address. AAAA gives an IPv6 address.', 'A بيدي عنوان IPv4، وAAAA بيدي عنوان IPv6.'],
    ['arp', 'ARP', 'What question does ARP answer?', 'ARP بيجاوب على أنهي سؤال؟', 'Which hardware address on this network owns this IP address.', 'أنهي عنوان جهاز على الشبكة دي صاحب عنوان IP ده.'],
    ['arpsp', 'ARP', 'Two hardware addresses answer for one IP address. What could it be?', 'عنوانين جهاز بيردوا على نفس الـIP. ممكن يكون إيه؟', 'An address conflict, a backup device taking over, or ARP spoofing.', 'تعارض عناوين، أو جهاز احتياطي بياخد مكان التاني، أو انتحال ARP.'],
    ['ttl', '', 'What happens to the TTL at each router?', 'الـTTL بيحصل له إيه عند كل راوتر؟', 'It goes down by one, and at zero the packet is dropped.', 'بينقص واحد، ولما يوصل صفر الحزمة بتتساب.'],
    ['priv', '', 'Name the three private IPv4 ranges.', 'قول نطاقات IPv4 الخاصة التلاتة.', '10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16.', '10.0.0.0/8 و172.16.0.0/12 و192.168.0.0/16.'],
    ['mtu', '', 'What is the usual MTU on Ethernet?', 'الـMTU المعتاد على Ethernet كام؟', '1500 bytes.', '1500 بايت.'],
    ['eth', '', 'How long is an Ethernet header?', 'هيدر Ethernet طوله كام؟', '14 bytes: destination, source and type.', '14 بايت: الوجهة، والمصدر، والنوع.'],
    ['ping', 'ICMP', 'Which ICMP types make up a ping?', 'الـping معمول من أنهي أنواع ICMP؟', 'Type 8 asks and type 0 answers.', 'نوع 8 بيسأل ونوع 0 بيرد.'],
    ['unre', 'ICMP', 'What does ICMP type 3 mean?', 'ICMP نوع 3 معناه إيه؟', 'The destination could not be reached. The code says why.', 'الوجهة متوصلش ليها، والكود بيقول السبب.'],
    ['sni', 'TLS', 'What does the SNI in a TLS Client Hello show?', 'الـSNI في TLS Client Hello بيبين إيه؟', 'The name of the site the client wants, usually unencrypted.', 'اسم الموقع اللي الجهاز عاوزه، وغالبًا من غير تشفير.'],
    ['tlsold', 'TLS', 'Which TLS versions should no longer be used?', 'أنهي إصدارات TLS المفروض متتستخدمش؟', 'TLS 1.0 and 1.1. Use 1.2 or 1.3.', 'TLS 1.0 و1.1. استخدم 1.2 أو 1.3.'],
    ['h4', 'HTTP', 'What is the difference between 4xx and 5xx?', 'الفرق بين 4xx و5xx إيه؟', '4xx says the request was wrong. 5xx says the server failed.', '4xx يعني الطلب فيه غلط، و5xx يعني السيرفر هو اللي فشل.'],
    ['h3', 'HTTP', 'What does 301 tell a browser?', '301 بتقول للمتصفح إيه؟', 'The page has moved for good, and here is the new address.', 'الصفحة اتنقلت خلاص، وده العنوان الجديد.'],
    ['scan', '', 'What does a port scan look like in a capture?', 'فحص البورتات بيبان إزاي في الملف؟', 'One source sends SYN to many ports on one host in a short time.', 'مصدر واحد بيبعت SYN لبورتات كتير على جهاز واحد في وقت قصير.']
  ];
  var CK = 'tabshark.cards.v1', GAP = [0, 1, 3, 7, 14, 30], up = false;
  function day() { return Math.floor(Date.now() / 86400000); }
  function due() {
    var s = T.load(CK, {}), f = T.packets().length ? T.facts().protos : {}, d = day();
    var has = function (c) { return c[1] && Object.keys(f).some(function (k) { return k.indexOf(c[1]) === 0; }) ? 0 : 1; };
    return DECK.filter(function (c) { var x = s[c[0]]; return !x || x.due <= d; }).sort(function (a, b) { return has(a) - has(b) || ((s[a[0]] || {}).at || 0) - ((s[b[0]] || {}).at || 0); });
  }
  function mark(knew) {
    var c = due()[0], s = T.load(CK, {}); if (!c) return;
    var b = knew ? Math.min(5, ((s[c[0]] || {}).b || 0) + 1) : 0;
    s[c[0]] = { b: b, due: day() + GAP[b], at: Date.now() }; T.store(CK, s); up = false; T.redraw('flashcards', '[data-pa]');
  }
  T.define({ id: 'flashcards', group: 'lab', capture: false, n: ['Flash cards', 'كروت المراجعة'], about: ['Short questions, starting with the protocols in your open capture. A card you know comes back after 1, 3, 7, 14, then 30 days.', 'أسئلة قصيرة، بتبدأ بالبروتوكولات اللي في الملف المفتوح. الكارت اللي عارفه بيرجعلك بعد 1 و3 و7 و14 و30 يوم.'],
    draw: function () {
      var l = due(), c = l[0], s = T.load(CK, {}), known = DECK.filter(function (x) { return (s[x[0]] || {}).b >= 3; }).length, a = T.isAr() ? 1 : 0;
      var head = '<p class="note">' + esc(L('Left for today: ' + l.length + '. Known well: ' + known + ' of ' + DECK.length + '.', 'باقي النهارده: ' + l.length + '. حافظهم كويس: ' + known + ' من ' + DECK.length + '.')) + '</p>';
      if (!c) return head + '<div class="pt-card"><b>' + esc(L('That is all for today.', 'خلصت كروت النهارده.')) + '</b><p>' + esc(L('The next cards open tomorrow or later.', 'الكروت الجاية بتفتح بكرة أو بعده.')) + '</p></div>';
      return head + '<div class="pt-card" aria-live="polite"><b>' + esc(c[2 + a]) + '</b>' + (up ? '<p>' + esc(c[4 + a]) + '</p>' : '') + '</div><div class="xactions">' + (up ? T.btn('flashcards', 'yes', L('I knew it', 'كنت عارفها'), 1) + T.btn('flashcards', 'no', L('Show it again', 'عيدها عليّا')) : T.btn('flashcards', 'flip', L('Show the answer', 'اعرض الإجابة'), 1)) + '</div>';
    },
    on: { flip: function () { up = true; T.redraw('flashcards', '[data-pa$=":yes"]'); }, yes: function () { mark(true); }, no: function () { mark(false); } }, due: due, deck: DECK
  });
  window.TabSharkStudentTools = { drills: drills, judge: judge, hits: hits, leaves: leaves, kind: kind };
})();
