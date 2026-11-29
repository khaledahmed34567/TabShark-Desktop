/* TabShark findings: turns the decoded packets into a short list of findings with a severity,
   a plain explanation and a recommendation, in English and Arabic. Runs only on this device.
   Passwords found in a capture are never copied into a finding. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App) return;
  var ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  var uniq = function (a) { var o = {}; return a.filter(function (x) { return o[x] ? false : (o[x] = 1); }); };
  var nums = function (a, n) { a = a.slice(0, n || 12); return a.join(', '); };
  var pick = function (o, lg) { return o[lg] || o.en; };
  var txt = function (p, from, len) {
    var m = p.m.tcp; if (!m || !p.data) return ''; var b = p.data.subarray(m.ps, Math.min(m.pe, m.ps + (len || 1500))), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return s;
  };
  var isSyn = function (m) { return m.tcp && (m.tcp.flags & 0x12) === 0x02; };
  var isSynAck = function (m) { return m.tcp && (m.tcp.flags & 0x12) === 0x12; };

  /* ---------- detectors: each returns findings { id, sev, count, pkts, t, what, rec, ev } (t, what, rec: {en, ar}; ev: function(lg)) ---------- */
  function portScan(pk) {
    var by = {}, out = [];
    pk.forEach(function (p) {
      var m = p.m; if (!m.ipSrc || !isSyn(m)) return;
      var k = m.ipSrc + '>' + m.ipDst, g = by[k] || (by[k] = { src: m.ipSrc, dst: m.ipDst, ports: {}, pkts: [], open: {} });
      g.ports[m.dp] = 1; g.pkts.push(p.no);
    });
    pk.forEach(function (p) { var m = p.m; if (!isSynAck(m)) return; var g = by[m.ipDst + '>' + m.ipSrc]; if (g && g.ports[m.sp]) g.open[m.sp] = 1; });
    Object.keys(by).forEach(function (k) {
      var g = by[k], n = Object.keys(g.ports).length; if (n < 10) return;
      var open = Object.keys(g.open).map(Number).sort(function (a, b) { return a - b; });
      out.push({ id: 'scan', sev: open.length ? 'high' : 'medium', count: n, pkts: g.pkts,
        t: { en: 'Port scan: ' + g.src + ' probed ' + n + ' ports on ' + g.dst, ar: 'فحص منافذ: الجهاز ' + g.src + ' جرّب ' + n + ' منفذًا على ' + g.dst },
        what: { en: 'One device sent connection requests to many different ports on another device in a short time. This is how attackers look for open services. Replies showed ' + open.length + ' open port(s).',
          ar: 'أرسل جهاز واحد طلبات اتصال إلى منافذ كثيرة مختلفة على جهاز آخر في وقت قصير، وهذه طريقة المهاجمين للبحث عن الخدمات المفتوحة. أظهرت الردود وجود ' + open.length + ' منفذ مفتوح.' },
        rec: { en: 'Check whether ' + g.src + ' is a device you know (for example a scanner you run). If not, block or isolate it, close ports you do not need on ' + g.dst + ', and review the firewall rules.',
          ar: 'تأكد هل ' + g.src + ' جهاز تعرفه (مثل أداة فحص تشغّلها). إن لم يكن، احجبه أو اعزله، وأغلق المنافذ غير اللازمة على ' + g.dst + '، وراجع قواعد الجدار الناري.' },
        ev: function (lg) { return (lg === 'ar' ? 'المصدر ' : 'Source ') + g.src + ' → ' + g.dst + (open.length ? (lg === 'ar' ? '. منافذ مفتوحة: ' : '. Open ports: ') + open.join(', ') : '') + (lg === 'ar' ? '. الحزم: ' : '. Packets: ') + nums(g.pkts, 8) + '...'; } });
    });
    return out;
  }

  function cleartext(pk) {
    var svc = {}, any = [];
    var add = function (name, dst, no) { var k = name + '|' + dst, g = svc[k] || (svc[k] = { name: name, dst: dst, pkts: [] }); g.pkts.push(no); any.push(no); };
    pk.forEach(function (p) {
      var m = p.m; if (!m.tcp || !m.tcp.len) return;
      var dp = m.dp, s = txt(p);
      if (dp === 21 || dp === 110) { if (/^(PASS|USER) /i.test(s) && /^PASS /i.test(s)) add(dp === 21 ? 'FTP' : 'POP3', m.ipDst, p.no); }
      else if (dp === 143) { if (/\sLOGIN\s/i.test(s)) add('IMAP', m.ipDst, p.no); }
      else if (dp === 23) { add('Telnet', m.ipDst, p.no); }
      else if (/^(GET|POST|PUT|HEAD) /.test(s) || m.method) {
        if (/(^|[?&\s])(password|passwd|pwd|pass|secret|api_?key|token)=/i.test(s) || /^Authorization:\s*Basic /im.test(s)) add('HTTP', m.ipDst, p.no);
      }
    });
    var keys = Object.keys(svc); if (!keys.length) return [];
    var names = uniq(keys.map(function (k) { return svc[k].name; }));
    return [{ id: 'cleartext', sev: 'critical', count: any.length, pkts: any,
      t: { en: 'Passwords sent without encryption (' + names.join(', ') + ')', ar: 'كلمات مرور أُرسلت بدون تشفير (' + names.join('، ') + ')' },
      what: { en: 'Login details were sent as plain text. Anyone on the same network, or on the path, can read them with a tool like this one. The values are not copied into this report.',
        ar: 'أُرسلت بيانات تسجيل دخول كنص عادي. يستطيع أي شخص على نفس الشبكة أو في مسار الاتصال قراءتها بأداة مثل هذه. لم تُنسخ القيم نفسها إلى هذا التقرير.' },
      rec: { en: 'Change the exposed passwords now. Move these services to encrypted versions (HTTPS instead of HTTP, SFTP or FTPS instead of FTP, SSH instead of Telnet) and do not reuse these passwords elsewhere.',
        ar: 'غيّر كلمات المرور المكشوفة فورًا. انقل هذه الخدمات إلى نسخ مشفرة (HTTPS بدل HTTP، وSFTP أو FTPS بدل FTP، وSSH بدل Telnet) ولا تستخدم كلمات المرور نفسها في أماكن أخرى.' },
      ev: function (lg) { return keys.map(function (k) { var g = svc[k]; return g.name + ' → ' + g.dst + ' (' + (lg === 'ar' ? 'الحزم ' : 'packets ') + nums(g.pkts, 6) + ')'; }).join('  |  '); } }];
  }

  function beacon(pk) {
    var by = {}, out = [];
    pk.forEach(function (p) {
      var m = p.m; if (!m.ipSrc) return;
      var ev = isSyn(m) ? 'tcp' : (m.l4 === 'udp' && m.dp !== 53 && m.dp !== 123 && m.dp !== 5353 && m.dp !== 137 && m.dp !== 138 && m.dp !== 1900 ? 'udp' : '');
      if (!ev) return;
      var k = m.ipSrc + '>' + m.ipDst + ':' + m.dp + ev, g = by[k] || (by[k] = { src: m.ipSrc, dst: m.ipDst, dp: m.dp, t: [], pkts: [] });
      g.t.push(p.rel_t); g.pkts.push(p.no);
    });
    Object.keys(by).forEach(function (k) {
      var g = by[k]; if (g.t.length < 5) return;
      var d = []; for (var i = 1; i < g.t.length; i++) d.push(g.t[i] - g.t[i - 1]);
      var mean = d.reduce(function (a, b) { return a + b; }, 0) / d.length; if (mean < 1) return;
      var sd = Math.sqrt(d.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / d.length);
      if (sd / mean > 0.2) return;
      out.push({ id: 'beacon', sev: 'high', count: g.t.length, pkts: g.pkts,
        t: { en: 'Regular "beacon" traffic: ' + g.src + ' contacts ' + g.dst + ':' + g.dp + ' about every ' + mean.toFixed(1) + ' s', ar: 'اتصال دوري منتظم (beacon): ' + g.src + ' يتصل بـ ' + g.dst + ':' + g.dp + ' كل ' + mean.toFixed(1) + ' ثانية تقريبًا' },
        what: { en: 'A device connected to the same address and port at almost exactly the same interval, ' + g.t.length + ' times. Real people do not behave this way. Malware often "checks in" to its controller like this.',
          ar: 'اتصل جهاز بنفس العنوان والمنفذ على فترات متساوية تقريبًا، ' + g.t.length + ' مرات. المستخدم العادي لا يتصرف هكذا، والبرمجيات الخبيثة كثيرًا ما "تتصل بمشغلها" بهذا الشكل.' },
        rec: { en: 'Find which program on ' + g.src + ' makes these connections. If you do not recognise it, disconnect the device, scan it with an antivirus, and block ' + g.dst + ' on the firewall.',
          ar: 'اعرف أي برنامج على ' + g.src + ' يقوم بهذه الاتصالات. إن لم تتعرف عليه، افصل الجهاز وافحصه بمضاد فيروسات واحجب ' + g.dst + ' في الجدار الناري.' },
        ev: function (lg) { return g.src + ' → ' + g.dst + ':' + g.dp + ', ' + g.t.length + (lg === 'ar' ? ' اتصالات، الفاصل ' : ' connections, interval ') + mean.toFixed(1) + (lg === 'ar' ? ' ث. الحزم: ' : ' s. Packets: ') + nums(g.pkts, 6) + '...'; } });
    });
    return out;
  }

  function arpSpoof(pk) {
    var map = {}, out = [];
    pk.forEach(function (p) {
      if (p.m.proto !== 'ARP') return; var r = /^(\S+) is at (\S+)$/.exec(p.m.info || ''); if (!r) return;
      var g = map[r[1]] || (map[r[1]] = { macs: {}, pkts: [] }); g.macs[r[2].toLowerCase()] = (g.macs[r[2].toLowerCase()] || 0) + 1; g.pkts.push(p.no);
    });
    Object.keys(map).forEach(function (ip) {
      var g = map[ip], macs = Object.keys(g.macs); if (macs.length < 2) return;
      out.push({ id: 'arp', sev: 'high', count: g.pkts.length, pkts: g.pkts,
        t: { en: 'Possible ARP spoofing: ' + macs.length + ' different devices claim ' + ip, ar: 'احتمال انتحال ARP: ' + macs.length + ' أجهزة مختلفة تدّعي أنها ' + ip },
        what: { en: 'More than one hardware address answered for the same IP address. An attacker can do this to sit between a device and its gateway and read or change the traffic (man-in-the-middle).',
          ar: 'ردّ أكثر من عنوان عتاد (MAC) على نفس عنوان IP. يفعل المهاجم ذلك ليضع نفسه بين الجهاز والبوابة فيقرأ الحركة أو يعدلها (man-in-the-middle).' },
        rec: { en: 'Compare these hardware addresses with the real device for ' + ip + '. If one is unknown, find and remove it from the network. Enable dynamic ARP inspection or static ARP entries for the gateway, and use encrypted connections.',
          ar: 'قارن عناوين العتاد هذه بالجهاز الحقيقي لـ ' + ip + '. إن كان أحدها غير معروف فاعثر عليه وأزله من الشبكة. فعّل فحص ARP الديناميكي أو ثبّت مدخل ARP للبوابة، واستخدم اتصالات مشفرة.' },
        ev: function (lg) { return ip + ' ← ' + macs.join(', ') + (lg === 'ar' ? '. الحزم: ' : '. Packets: ') + nums(g.pkts, 8); } });
    });
    return out;
  }

  function dnsTunnel(pk) {
    var by = {};
    pk.forEach(function (p) {
      var m = p.m; if (m.proto !== 'DNS' || !/^Standard query (0x[0-9a-f]+ )?/i.test(m.info || '') || /response/i.test(m.info || '')) return;
      (m.dnsNames || []).forEach(function (n) {
        if (!n) return; var labels = n.split('.'), long = labels.some(function (l) { return l.length >= 40; }) || n.length >= 70;
        if (!long) return;
        var parent = labels.slice(-2).join('.'), g = by[parent] || (by[parent] = { names: [], pkts: [], src: m.ipSrc });
        g.names.push(n); g.pkts.push(p.no);
      });
    });
    return Object.keys(by).filter(function (k) { return by[k].names.length >= 3; }).map(function (k) {
      var g = by[k];
      return { id: 'tunnel', sev: 'medium', count: g.names.length, pkts: g.pkts,
        t: { en: 'Suspicious DNS: ' + g.names.length + ' very long, random-looking names under ' + k, ar: 'DNS مشبوه: ' + g.names.length + ' اسمًا طويلًا جدًا وعشوائي الشكل تحت ' + k },
        what: { en: 'Normal website names are short and readable. Long random names can hide data inside DNS requests (DNS tunnelling), a way to sneak data out or talk to malware past a firewall.',
          ar: 'أسماء المواقع العادية قصيرة ومقروءة. الأسماء الطويلة العشوائية قد تُخفي بيانات داخل طلبات DNS (DNS tunnelling)، وهي طريقة لتهريب البيانات أو الاتصال ببرمجية خبيثة متجاوزة الجدار الناري.' },
        rec: { en: 'Find what on ' + g.src + ' is sending these queries. Block ' + k + ' at your DNS server, and limit which DNS servers devices may use.',
          ar: 'اعرف ما الذي يرسل هذه الاستعلامات على ' + g.src + '. احجب ' + k + ' على خادم DNS، وحدّد خوادم DNS المسموح للأجهزة باستخدامها.' },
        ev: function (lg) { return g.names[0].slice(0, 40) + '...' + (lg === 'ar' ? ' الحزم: ' : ' Packets: ') + nums(g.pkts, 8); } };
    });
  }

  function simple(pk) {
    var out = [], c = function (f) { return pk.filter(f); }, no = function (a) { return a.map(function (p) { return p.no; }); };
    var re = c(function (p) { return p.m.retrans; });
    if (re.length) out.push({ id: 'retrans', sev: re.length >= 10 ? 'medium' : 'low', count: re.length, pkts: no(re),
      t: { en: re.length + ' TCP retransmissions', ar: re.length + ' إعادة إرسال TCP' },
      what: { en: 'Data had to be sent again because the other side did not confirm it. This points to packet loss, a slow or overloaded link, or a busy server.', ar: 'اضطُر الجهاز إلى إعادة إرسال بيانات لأن الطرف الآخر لم يؤكد وصولها. يدل هذا على ضياع حزم أو اتصال بطيء أو مزدحم أو خادم مشغول.' },
      rec: { en: 'Check the link quality (Wi-Fi signal, cable, congestion) and the server load. If it keeps happening, capture on both ends to see where packets are lost.', ar: 'افحص جودة الاتصال (إشارة الواي فاي، الكابل، الازدحام) وحمل الخادم. إن تكرر الأمر فالتقط من الطرفين لمعرفة أين تضيع الحزم.' },
      ev: function (lg) { return (lg === 'ar' ? 'الحزم: ' : 'Packets: ') + nums(no(re), 12); } });
    var rs = c(function (p) { return p.m.errKind === 'TCP Reset'; });
    if (rs.length) out.push({ id: 'reset', sev: rs.length >= 10 ? 'medium' : 'low', count: rs.length, pkts: no(rs),
      t: { en: rs.length + ' TCP resets', ar: rs.length + ' إعادة ضبط TCP' },
      what: { en: 'A connection was refused or cut abruptly. A reset to a first request usually means nothing listens on that port. Resets in the middle of a session mean the program or a firewall ended it.', ar: 'رُفض اتصال أو قُطع فجأة. الرد بإعادة ضبط على أول طلب يعني غالبًا أنه لا توجد خدمة على ذلك المنفذ، وفي منتصف الجلسة يعني أن البرنامج أو الجدار الناري أنهاها.' },
      rec: { en: 'Check that the service is running and the port is right. If resets are many and from many ports, see the port scan finding.', ar: 'تأكد أن الخدمة تعمل وأن المنفذ صحيح. إن كانت إعادات الضبط كثيرة ومن منافذ كثيرة فراجع نتيجة فحص المنافذ.' },
      ev: function (lg) { return (lg === 'ar' ? 'الحزم: ' : 'Packets: ') + nums(no(rs), 12); } });
    var dn = c(function (p) { return /^DNS /.test(p.m.errKind || ''); });
    if (dn.length) out.push({ id: 'dnsfail', sev: 'low', count: dn.length, pkts: no(dn),
      t: { en: dn.length + ' failed DNS lookups', ar: dn.length + ' عمليات بحث DNS فاشلة' },
      what: { en: 'Name lookups were answered with an error (name does not exist or the server failed). Typos, old settings or a broken DNS server cause this. Malware that tries many random names also causes it.', ar: 'ردّ خادم DNS بخطأ (الاسم غير موجود أو فشل الخادم). يحدث هذا بسبب أخطاء إملائية أو إعدادات قديمة أو خادم DNS معطل، وكذلك عند برمجيات خبيثة تجرّب أسماء عشوائية كثيرة.' },
      rec: { en: 'Check the names that failed. Fix wrong settings, and check the DNS server if lookups for good names fail.', ar: 'راجع الأسماء التي فشلت. صحّح الإعدادات الخاطئة، وافحص خادم DNS إن فشلت أسماء سليمة.' },
      ev: function (lg) { return (lg === 'ar' ? 'الحزم: ' : 'Packets: ') + nums(no(dn), 12); } });
    var ht = c(function (p) { return /^HTTP /.test(p.m.errKind || ''); });
    if (ht.length) { var has5 = ht.some(function (p) { return p.m.status >= 500; }); out.push({ id: 'http', sev: has5 ? 'medium' : 'low', count: ht.length, pkts: no(ht),
      t: { en: ht.length + ' HTTP error responses', ar: ht.length + ' ردود خطأ HTTP' },
      what: { en: 'A web server answered with 4xx or 5xx codes. 401 and 403 mean login or permission problems (many in a row can be password guessing). 404 means a missing page. 500 means a server error.', ar: 'ردّ خادم ويب برموز 4xx أو 5xx. الرمزان 401 و403 يعنيان مشكلة دخول أو صلاحيات (وتكرارهما يمكن أن يكون تخمين كلمات مرور)، و404 صفحة غير موجودة، و500 خطأ في الخادم.' },
      rec: { en: 'Look at the server logs for the same times. Fix broken links or server errors, and check repeated 401/403 for guessing attempts.', ar: 'راجع سجلات الخادم في نفس الأوقات. أصلح الروابط المكسورة وأخطاء الخادم، وافحص تكرار 401/403 لاحتمال محاولات تخمين.' },
      ev: function (lg) { return ht.map(function (p) { return p.no + ': ' + p.m.status; }).slice(0, 8).join(', '); } }); }
    var ic = c(function (p) { return p.m.errKind === 'ICMP'; });
    if (ic.length) out.push({ id: 'icmp', sev: 'low', count: ic.length, pkts: no(ic),
      t: { en: ic.length + ' ICMP error messages', ar: ic.length + ' رسائل خطأ ICMP' },
      what: { en: 'A device or router reported that a destination, host or port could not be reached.', ar: 'أبلغ جهاز أو راوتر بأنه تعذّر الوصول إلى وجهة أو جهاز أو منفذ.' },
      rec: { en: 'Check that the target is on, the route exists and no firewall rule blocks it.', ar: 'تأكد أن الهدف يعمل وأن المسار موجود وأن قاعدة جدار ناري لا تحجبه.' },
      ev: function (lg) { return (lg === 'ar' ? 'الحزم: ' : 'Packets: ') + nums(no(ic), 12); } });
    var tl = c(function (p) { return p.m.errKind === 'TLS Alert'; });
    if (tl.length) out.push({ id: 'tls', sev: 'medium', count: tl.length, pkts: no(tl),
      t: { en: tl.length + ' TLS alert(s)', ar: tl.length + ' تنبيه TLS' },
      what: { en: 'An encrypted connection was ended with an alert. Common causes: old protocol versions, wrong certificate, or a client and server that cannot agree on settings.', ar: 'أُنهي اتصال مشفر بتنبيه. من الأسباب الشائعة: إصدارات بروتوكول قديمة، أو شهادة خاطئة، أو عدم اتفاق العميل والخادم على الإعدادات.' },
      rec: { en: 'Check the certificate and the supported TLS versions on both sides.', ar: 'افحص الشهادة وإصدارات TLS المدعومة عند الطرفين.' },
      ev: function (lg) { return (lg === 'ar' ? 'الحزم: ' : 'Packets: ') + nums(no(tl), 12); } });
    var mf = c(function (p) { return p.m.errKind === 'Malformed'; });
    if (mf.length) out.push({ id: 'malformed', sev: 'medium', count: mf.length, pkts: no(mf),
      t: { en: mf.length + ' malformed packet(s)', ar: mf.length + ' حزمة تالفة' },
      what: { en: 'Some packets do not follow the protocol rules or are cut short. Causes are capture limits, faulty devices, or crafted packets used to test or attack software.', ar: 'بعض الحزم لا تتبع قواعد البروتوكول أو مقطوعة. الأسباب: حدود الالتقاط، أو أجهزة معطلة، أو حزم مصنوعة عمدًا لاختبار البرامج أو مهاجمتها.' },
      rec: { en: 'Check the capture settings (snap length). If they are not caused by capture, find the sender and check that device.', ar: 'افحص إعدادات الالتقاط (طول الحزمة). إن لم يكن السبب الالتقاط فاعرف المرسل وافحص ذلك الجهاز.' },
      ev: function (lg) { return (lg === 'ar' ? 'الحزم: ' : 'Packets: ') + nums(no(mf), 12); } });
    return out;
  }

  /* ---------- exposed credentials: service, host, packet, username and a MASKED password. The full password is never stored or returned. ---------- */
  function maskPw(v) { v = String(v == null ? '' : v); var n = v.length; if (!n) return ''; return (n >= 6 ? v.slice(0, 2) : n >= 3 ? v.slice(0, 1) : '') + '****'; }
  function dec(v) { try { return decodeURIComponent(String(v).replace(/\+/g, ' ')); } catch (e) { return String(v); } }
  var PWK = 'password|passwd|passphrase|pwd|pass', USK = 'username|user_?name|userid|user|login|email|uid';
  function credentials(pk) {
    var out = [], seen = {}, flowUser = {}, telnet = {};
    var put = function (e) { var k = [e.service, e.host, e.user, e.pw, e.pkt].join('|'); if (!seen[k]) { seen[k] = 1; out.push(e); } };
    pk.forEach(function (p) {
      var m = p.m; if (!m.tcp || !m.tcp.len || !m.ipDst) return;
      var s = txt(p), dp = m.dp, addr = m.ipDst + ':' + dp, fk = m.ipSrc + '>' + m.ipDst + ':' + m.sp, mm;
      if (dp === 21 || dp === 110) {
        var svc = dp === 21 ? 'FTP' : 'POP3';
        if ((mm = /^USER ([^\r\n]*)/i.exec(s))) flowUser[fk] = mm[1];
        else if ((mm = /^PASS ([^\r\n]*)/i.exec(s))) put({ service: svc, host: m.ipDst, addr: addr, pkt: p.no, user: flowUser[fk] || '', pw: maskPw(mm[1]) });
      } else if (dp === 143) {
        if ((mm = /^\S+\s+LOGIN\s+(?:"([^"]*)"|(\S+))\s+(?:"([^"]*)"|([^\s\r\n]+))/i.exec(s))) put({ service: 'IMAP', host: m.ipDst, addr: addr, pkt: p.no, user: mm[1] != null ? mm[1] : mm[2], pw: maskPw(mm[3] != null ? mm[3] : mm[4]) });
      } else if (dp === 23) {
        if (!telnet[fk]) { telnet[fk] = 1; put({ service: 'Telnet', host: m.ipDst, addr: addr, pkt: p.no, user: '', pw: '', typed: true }); }
      } else if (/^(GET|POST|PUT|PATCH|DELETE|HEAD) /.test(s) || m.method) {
        var h = (/^Host:\s*([^\r\n\s]+)/im.exec(s) || [])[1] || m.ipDst, ent = { service: 'HTTP', host: h, addr: addr, pkt: p.no, user: '', pw: '' };
        if ((mm = /^Authorization:\s*Basic\s+([A-Za-z0-9+\/=]+)/im.exec(s))) {
          var d = ''; try { d = atob(mm[1]); } catch (e) { d = ''; }
          var i = d.indexOf(':'); if (i >= 0) { put({ service: 'HTTP Basic', host: h, addr: addr, pkt: p.no, user: d.slice(0, i), pw: maskPw(d.slice(i + 1)) }); return; }
        }
        var pw = new RegExp('(?:[?&\\s]|^)(?:' + PWK + ')=([^&\\s]*)', 'i').exec(s) || new RegExp('"(?:' + PWK + ')"\\s*:\\s*"([^"]*)"', 'i').exec(s);
        if (pw) {
          var us = new RegExp('(?:[?&\\s]|^)(?:' + USK + ')=([^&\\s]*)', 'i').exec(s) || new RegExp('"(?:' + USK + ')"\\s*:\\s*"([^"]*)"', 'i').exec(s);
          ent.user = us ? dec(us[1]) : ''; ent.pw = maskPw(dec(pw[1])); put(ent); return;
        }
        var tk = /(?:[?&\s]|^)(?:api_?key|token|secret)=([^&\s]*)/i.exec(s);
        if (tk) { ent.service = 'HTTP token'; ent.pw = maskPw(dec(tk[1])); put(ent); }
      }
    });
    return out;
  }

  function findings(packets) {
    var all = [].concat(cleartext(packets), portScan(packets), arpSpoof(packets), beacon(packets), dnsTunnel(packets), simple(packets));
    all.sort(function (a, b) { return ORDER[a.sev] - ORDER[b.sev] || b.count - a.count; });
    return all;
  }
  var count = function (list) { var c = { critical: 0, high: 0, medium: 0, low: 0, info: 0 }; list.forEach(function (f) { c[f.sev]++; }); return c; };
  App.credentials = credentials; App.findings = findings; App.findingsCount = count; App.findingsText = pick;
})();
