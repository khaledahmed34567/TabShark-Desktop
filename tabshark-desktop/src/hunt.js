/* TabShark Threat hunt: runs a set of checks over the packets already decoded on this device and
   explains each finding in plain words. Nothing leaves the device. A finding is a lead, not a verdict. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox;
  var lang = function () { try { return localStorage.getItem('tabshark.lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };

  /* ---------- helpers ---------- */
  function isPrivate(ip) {
    if (!ip) return false;
    if (ip.indexOf(':') >= 0) { var l = ip.toLowerCase(); return /^f[cd]/.test(l) || /^fe[89ab]/.test(l) || l === '::1'; }
    var p = ip.split('.').map(Number);
    return p[0] === 10 || p[0] === 127 || (p[0] === 192 && p[1] === 168) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 169 && p[1] === 254);
  }
  function entropy(s) {
    if (!s) return 0; var c = {}, i; for (i = 0; i < s.length; i++) c[s[i]] = (c[s[i]] || 0) + 1;
    var e = 0; Object.keys(c).forEach(function (k) { var p = c[k] / s.length; e -= p * Math.log(p) / Math.LN2; }); return e;
  }
  function syn(m) { return m.tcp && (m.flags & 2) && !(m.flags & 16); }
  var NOISE = { 53: 1, 67: 1, 68: 1, 123: 1, 137: 1, 138: 1, 1900: 1, 5353: 1, 5355: 1, 546: 1, 547: 1 };
  var CLEAR = { 21: 'FTP', 23: 'Telnet', 69: 'TFTP', 110: 'POP3', 143: 'IMAP', 513: 'rlogin', 514: 'rsh' };
  var ODD = { 4444: 'Metasploit default', 5555: 'common backdoor / ADB', 31337: 'classic backdoor', 12345: 'NetBus-style backdoor', 1337: 'hacker "leet" port', 6667: 'IRC (botnet control)', 9001: 'Tor relay', 9050: 'Tor SOCKS' };
  /* services that ask for a password: many short connections to one of them look like guessing */
  var LOGIN = { 21: 'FTP', 22: 'SSH', 23: 'Telnet', 445: 'SMB', 3389: 'RDP', 5900: 'VNC' };
  var SEV = { high: 3, medium: 2, low: 1 };

  var PROFILES = {
    normal: { scanPorts: 10, sweepHosts: 10, floodSyn: 100, beaconMin: 6, beaconCv: 0.2, dnsUnique: 20, dnsLabel: 40, exfilBytes: 1048576, resets: 20, bigPing: 3, logins: 8 },
    strict: { scanPorts: 5, sweepHosts: 5, floodSyn: 40, beaconMin: 4, beaconCv: 0.3, dnsUnique: 10, dnsLabel: 30, exfilBytes: 204800, resets: 10, bigPing: 1, logins: 5 }
  };

  /* ---------- the checks. Each returns findings: { id, sev, args, pkts, filter } ---------- */
  function analyze(P, mode) {
    var T = PROFILES[mode === 'strict' ? 'strict' : 'normal'], out = [], i, p, m;
    if (!P || !P.length) return { findings: [], score: 0, level: 'none', mode: mode || 'normal', packets: 0 };
    var scan = {}, sweep = {}, synTo = {}, synack = {}, flows = {}, dnsQ = [], clear = {}, odd = {}, bytes = {}, macs = {}, bigPing = [], rst = {}, oldTls = [], guess = {};
    for (i = 0; i < P.length; i++) {
      p = P[i]; m = p.m || {};
      if (syn(m) && m.ipSrc) {
        var s = scan[m.ipSrc + '>' + m.ipDst] || (scan[m.ipSrc + '>' + m.ipDst] = { src: m.ipSrc, dst: m.ipDst, ports: {}, first: p.no });
        s.ports[m.dp] = 1;
        var w = sweep[m.ipSrc] || (sweep[m.ipSrc] = { src: m.ipSrc, dsts: {}, first: p.no }); w.dsts[m.ipDst] = 1;
        var f = synTo[m.ipDst] || (synTo[m.ipDst] = { dst: m.ipDst, n: 0, srcs: {}, first: p.no }); f.n++; f.srcs[m.ipSrc] = 1;
        if (LOGIN[m.dp]) { var gk = m.ipSrc + '>' + m.ipDst + ':' + m.dp, gs = guess[gk] || (guess[gk] = { src: m.ipSrc, dst: m.ipDst, port: m.dp, name: LOGIN[m.dp], sp: {}, n: 0, first: p.no, a: p.rel_t, b: p.rel_t }); if (!gs.sp[m.sp]) { gs.sp[m.sp] = 1; gs.n++; } gs.b = p.rel_t; }
        var k = m.ipSrc + '|' + m.ipDst + '|' + m.dp + '|tcp';
        (flows[k] || (flows[k] = { src: m.ipSrc, dst: m.ipDst, port: m.dp, proto: 'TCP', t: [], first: p.no })).t.push(p.rel_t);
      } else if (m.tcp && (m.flags & 2) && (m.flags & 16) && m.ipSrc) { synack[m.ipSrc] = (synack[m.ipSrc] || 0) + 1; }
      if (m.l4 === 'udp' && m.ipSrc && m.dp && !NOISE[m.dp] && !NOISE[m.sp]) {
        var ku = m.ipSrc + '|' + m.ipDst + '|' + m.dp + '|udp';
        (flows[ku] || (flows[ku] = { src: m.ipSrc, dst: m.ipDst, port: m.dp, proto: 'UDP', t: [], first: p.no })).t.push(p.rel_t);
      }
      if (m.dnsNames && m.dnsNames.length && m.dp === 53) m.dnsNames.forEach(function (n) { dnsQ.push({ n: String(n), no: p.no, src: m.ipSrc }); });
      if (m.ipSrc && (m.tcp || m.l4 === 'udp')) {
        var cp = CLEAR[m.dp] ? m.dp : (CLEAR[m.sp] ? m.sp : 0);
        if (cp) { var c = clear[cp] || (clear[cp] = { port: cp, name: CLEAR[cp], n: 0, hosts: {}, first: p.no }); c.n++; c.hosts[m.ipSrc] = 1; c.hosts[m.ipDst] = 1; }
        var op = ODD[m.dp] ? m.dp : (ODD[m.sp] ? m.sp : 0);
        if (op) { var o = odd[op] || (odd[op] = { port: op, why: ODD[op], n: 0, first: p.no }); o.n++; }
      }
      if (m.ipSrc && m.ipDst) { var bk = m.ipSrc + '>' + m.ipDst; bytes[bk] = (bytes[bk] || 0) + p.origLen; }
      if (m.ipSrc && m.ethSrc && m.ethSrc !== 'ff:ff:ff:ff:ff:ff' && m.ipv === 4 && isPrivate(m.ipSrc)) { var mc = macs[m.ipSrc] || (macs[m.ipSrc] = { ip: m.ipSrc, m: {}, first: p.no }); mc.m[m.ethSrc] = 1; }
      if (m.arp && m.arp.spa && m.arp.sha && m.arp.spa !== '0.0.0.0') { var ma = macs[m.arp.spa] || (macs[m.arp.spa] = { ip: m.arp.spa, m: {}, first: p.no }); if (!ma.m[m.arp.sha]) { ma.m[m.arp.sha] = 1; if (Object.keys(ma.m).length > 1) { ma.first = p.no; ma.arp = true; } } }
      if (m.l4 === 'icmp' && p.origLen > 200) bigPing.push(p.no);
      if (m.tcp && (m.flags & 4) && m.ipSrc) { var r = rst[m.ipSrc] || (rst[m.ipSrc] = { ip: m.ipSrc, n: 0, first: p.no }); r.n++; }
      if (/TLSv1\.0|TLSv1\.1|SSLv/i.test((m.info || '') + ' ' + (m.proto || ''))) oldTls.push(p.no);
    }
    /* port scan: one host probing many ports on one target */
    Object.keys(scan).forEach(function (k) { var s = scan[k], n = Object.keys(s.ports).length; if (n >= T.scanPorts) out.push({ id: 'portscan', sev: 'high', args: { src: s.src, dst: s.dst, n: n }, pkts: [s.first], filter: 'ip.src == ' + s.src + ' && ip.dst == ' + s.dst + ' && tcp.flags.syn && !tcp.flags.ack' }); });
    /* host sweep: one host knocking on many targets */
    Object.keys(sweep).forEach(function (k) { var s = sweep[k], n = Object.keys(s.dsts).length; if (n >= T.sweepHosts) out.push({ id: 'sweep', sev: 'medium', args: { src: s.src, n: n }, pkts: [s.first], filter: 'ip.src == ' + s.src + ' && tcp.flags.syn && !tcp.flags.ack' }); });
    /* SYN flood: lots of connection starts to one target that never get answered */
    Object.keys(synTo).forEach(function (k) { var f = synTo[k], a = synack[f.dst] || 0; if (f.n >= T.floodSyn && f.n > a * 5) out.push({ id: 'synflood', sev: 'high', args: { dst: f.dst, n: f.n, a: a, srcs: Object.keys(f.srcs).length }, pkts: [f.first], filter: 'ip.dst == ' + f.dst + ' && tcp.flags.syn && !tcp.flags.ack' }); });
    /* beaconing: very regular repeats from one host to one server and port */
    Object.keys(flows).forEach(function (k) {
      var f = flows[k]; if (f.t.length < T.beaconMin) return;
      var d = [], j; for (j = 1; j < f.t.length; j++) d.push(f.t[j] - f.t[j - 1]);
      var mean = d.reduce(function (a, b) { return a + b; }, 0) / d.length; if (mean < 1 || mean > 3600) return;
      var sd = Math.sqrt(d.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / d.length);
      if (sd / mean <= T.beaconCv) out.push({ id: 'beacon', sev: 'medium', args: { src: f.src, dst: f.dst, port: f.port, proto: f.proto, n: f.t.length, every: mean }, pkts: [f.first], filter: 'ip.src == ' + f.src + ' && ip.dst == ' + f.dst + ' && ' + f.proto.toLowerCase() + '.dstport == ' + f.port });
    });
    /* DNS tunnelling: very long or random-looking names, or many odd subdomains of one domain */
    var longN = dnsQ.filter(function (q) { return q.n.split('.').some(function (l) { return l.length >= T.dnsLabel; }) || q.n.length > 100; });
    var byDom = {};
    dnsQ.forEach(function (q) { var l = q.n.toLowerCase().split('.'); if (l.length < 3) return; var dom = l.slice(-2).join('.'), sub = l.slice(0, -2).join('.'); var d = byDom[dom] || (byDom[dom] = { dom: dom, subs: {}, len: 0, first: q.no, ent: 0 }); if (!d.subs[sub]) { d.subs[sub] = 1; d.len += sub.length; d.ent += entropy(sub); } });
    var flaggedDom = {};
    Object.keys(byDom).forEach(function (k) { var d = byDom[k], n = Object.keys(d.subs).length; if (n >= T.dnsUnique && d.len / n >= 12 && d.ent / n >= 3) { flaggedDom[k] = 1; out.push({ id: 'dnstunnel', sev: 'high', args: { dom: d.dom, n: n, avg: Math.round(d.len / n) }, pkts: [d.first], filter: 'dns.qry.name contains "' + d.dom + '"' }); } });
    if (longN.length && !Object.keys(flaggedDom).length) out.push({ id: 'dnslong', sev: 'medium', args: { n: longN.length, ex: longN[0].n.slice(0, 60) }, pkts: [longN[0].no], filter: 'dns' });
    /* unencrypted protocols that can leak passwords */
    Object.keys(clear).forEach(function (k) { var c = clear[k]; out.push({ id: 'clear', sev: 'medium', args: { name: c.name, port: c.port, n: c.n, hosts: Object.keys(c.hosts).length }, pkts: [c.first], filter: 'tcp.port == ' + c.port + ' || udp.port == ' + c.port }); });
    /* ports that are often used by malware or tunnels */
    Object.keys(odd).forEach(function (k) { var o = odd[k]; out.push({ id: 'oddport', sev: 'medium', args: { port: o.port, why: o.why, n: o.n }, pkts: [o.first], filter: 'tcp.port == ' + o.port + ' || udp.port == ' + o.port }); });
    /* large one-way upload from the inside to the internet */
    Object.keys(bytes).forEach(function (k) {
      var a = k.split('>'); if (!isPrivate(a[0]) || isPrivate(a[1])) return;
      var up = bytes[k], down = bytes[a[1] + '>' + a[0]] || 0;
      if (up >= T.exfilBytes && up > down * 5) { var first = 0; for (var j = 0; j < P.length; j++) if (P[j].m.ipSrc === a[0] && P[j].m.ipDst === a[1]) { first = P[j].no; break; } out.push({ id: 'upload', sev: 'medium', args: { src: a[0], dst: a[1], up: up, down: down }, pkts: [first], filter: 'ip.src == ' + a[0] + ' && ip.dst == ' + a[1] }); }
    });
    /* one source opening the door of a login service again and again */
    Object.keys(guess).forEach(function (k) { var g = guess[k]; if (g.n >= T.logins && g.b - g.a <= g.n * 30) out.push({ id: 'guess', sev: 'medium', args: { src: g.src, dst: g.dst, port: g.port, name: g.name, n: g.n }, pkts: [g.first], filter: 'ip.addr == ' + g.src + ' && tcp.port == ' + g.port }); });
    /* one address answering from two MAC addresses */
    Object.keys(macs).forEach(function (k) { var mc = macs[k], list = Object.keys(mc.m); if (list.length >= 2) out.push({ id: 'twomacs', sev: 'medium', args: { ip: mc.ip, macs: list.join(', ') }, pkts: [mc.first], filter: mc.arp ? 'arp' : 'ip.src == ' + mc.ip }); });
    if (bigPing.length >= T.bigPing) out.push({ id: 'bigping', sev: 'low', args: { n: bigPing.length }, pkts: [bigPing[0]], filter: 'icmp && frame.len > 200' });
    Object.keys(rst).forEach(function (k) { var r = rst[k]; if (r.n >= T.resets) out.push({ id: 'resets', sev: 'low', args: { ip: r.ip, n: r.n }, pkts: [r.first], filter: 'ip.src == ' + r.ip + ' && tcp.flags.reset' }); });
    if (oldTls.length) out.push({ id: 'oldtls', sev: 'low', args: { n: oldTls.length }, pkts: [oldTls[0]], filter: 'tls.handshake.version < 0x0303' });
    out.sort(function (a, b) { return SEV[b.sev] - SEV[a.sev]; });
    var score = Math.min(100, out.reduce(function (s, f) { return s + (f.sev === 'high' ? 30 : f.sev === 'medium' ? 15 : 5); }, 0));
    var level = !out.length ? 'clean' : score >= 60 ? 'high' : score >= 25 ? 'medium' : 'low';
    return { findings: out, score: score, level: level, mode: mode === 'strict' ? 'strict' : 'normal', packets: P.length };
  }

  /* ---------- wording, English and Arabic ---------- */
  var kb = function (n) { return n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };
  var every = function (s) { return s < 120 ? s.toFixed(1) + ' s' : (s / 60).toFixed(1) + ' min'; };
  var TXT = {
    portscan: { en: ['Port scan', function (a) { return a.src + ' tried ' + a.n + ' different ports on ' + a.dst + '. Scanners do this to find open services.'; }, 'Check who owns ' + 'the source. If it is not your own scanner, block it and review the target.'],
      ar: ['مسح منافذ', function (a) { return a.src + ' جرّب ' + a.n + ' منفذًا مختلفًا على ' + a.dst + '. الماسحات تفعل ذلك لاكتشاف الخدمات المفتوحة.'; }, 'تحقق من صاحب المصدر. إن لم يكن ماسحك أنت، احظره وراجع الجهاز المستهدف.'] },
    sweep: { en: ['Host sweep', function (a) { return a.src + ' contacted ' + a.n + ' different machines. This is how a scanner or a worm looks for targets.'; }, 'Find out what ' + 'that device is. A server or a monitoring tool may be normal.'],
      ar: ['مسح أجهزة', function (a) { return a.src + ' اتصل بـ ' + a.n + ' جهازًا مختلفًا. هكذا يبحث الماسح أو الدودة عن أهداف.'; }, 'اعرف ما هو هذا الجهاز. قد يكون خادمًا أو أداة مراقبة وهذا طبيعي.'] },
    synflood: { en: ['Possible SYN flood', function (a) { return a.dst + ' got ' + a.n + ' connection starts from ' + a.srcs + ' source(s) but answered only ' + a.a + '. That can overload a server.'; }, 'Check the server load and your firewall rate limits.'],
      ar: ['احتمال هجوم SYN flood', function (a) { return a.dst + ' استقبل ' + a.n + ' طلب اتصال من ' + a.srcs + ' مصدر ورد على ' + a.a + ' فقط. هذا قد يُرهق الخادم.'; }, 'افحص حمل الخادم وحدود المعدل في الجدار الناري.'] },
    beacon: { en: ['Regular beaconing', function (a) { return a.src + ' contacts ' + a.dst + ' on ' + a.proto + ' ' + a.port + ' ' + a.n + ' times, about every ' + every(a.every) + ', with very steady timing. Malware often "phones home" like this. Updaters and heartbeats do too.'; }, 'Look up the destination. If you do not know it, find the program on ' + 'that device that makes the calls.'],
      ar: ['اتصال دوري منتظم', function (a) { return a.src + ' يتصل بـ ' + a.dst + ' على ' + a.proto + ' ' + a.port + ' عدد ' + a.n + ' مرة تقريبًا كل ' + every(a.every) + ' وبتوقيت ثابت جدًا. البرمجيات الخبيثة تتصل هكذا، وكذلك برامج التحديث ونبضات الحياة.'; }, 'ابحث عن الوجهة. إن لم تعرفها، حدد البرنامج على ذلك الجهاز الذي يجري هذه الاتصالات.'] },
    dnstunnel: { en: ['Possible DNS tunnel', function (a) { return a.n + ' random-looking names under ' + a.dom + ' (average ' + a.avg + ' characters before the domain). Data can be hidden inside DNS names.'; }, ''],
      ar: ['احتمال نفق DNS', function (a) { return a.n + ' اسمًا يبدو عشوائيًا تحت ' + a.dom + ' (متوسط ' + a.avg + ' حرفًا قبل النطاق). يمكن إخفاء بيانات داخل أسماء DNS.'; }, 'افحص ما هو هذا النطاق ومن أي جهاز تخرج الاستعلامات.'] },
    dnslong: { en: ['Very long DNS names', function (a) { return a.n + ' DNS queries have very long names, for example "' + a.ex + '". Normal names are short.'; }, 'Open the packet and see which device asked.'],
      ar: ['أسماء DNS طويلة جدًا', function (a) { return a.n + ' استعلام DNS بأسماء طويلة جدًا، مثل "' + a.ex + '". الأسماء العادية قصيرة.'; }, 'افتح الحزمة وانظر أي جهاز سأل.'] },
    clear: { en: ['Unencrypted ' + 'protocol in use', function (a) { return a.name + ' (port ' + a.port + ') sent ' + a.n + ' packets between ' + a.hosts + ' hosts. It is not encrypted, so passwords and data can be read.'; }, 'Switch to the encrypted version (SFTP, SSH, IMAPS, POP3S).'],
      ar: ['بروتوكول غير مشفّر', function (a) { return a.name + ' (المنفذ ' + a.port + ') أرسل ' + a.n + ' حزمة بين ' + a.hosts + ' أجهزة. هو غير مشفّر، فيمكن قراءة كلمات المرور والبيانات.'; }, 'انتقل إلى النسخة المشفّرة (SFTP أو SSH أو IMAPS أو POP3S).'] },
    oddport: { en: ['Port often used by malware', function (a) { return 'Port ' + a.port + ' (' + a.why + ') carried ' + a.n + ' packets. This is a lead only. Some tools use these ports for good reasons.'; }, 'Check the program that opened the connection.'],
      ar: ['منفذ تستخدمه البرمجيات الخبيثة كثيرًا', function (a) { return 'المنفذ ' + a.port + ' (' + a.why + ') حمل ' + a.n + ' حزمة. هذه إشارة فقط، فبعض الأدوات تستخدمه لأسباب مشروعة.'; }, 'افحص البرنامج الذي فتح الاتصال.'] },
    upload: { en: ['Large upload to the internet', function (a) { return a.src + ' sent ' + kb(a.up) + ' to ' + a.dst + ' and got back only ' + kb(a.down) + '. Backups and cloud sync look like this. So can stolen data.'; }, 'Confirm that the upload was expected.'],
      ar: ['رفع كبير إلى الإنترنت', function (a) { return a.src + ' أرسل ' + kb(a.up) + ' إلى ' + a.dst + ' ولم يستقبل إلا ' + kb(a.down) + '. النسخ الاحتياطي والمزامنة تبدو هكذا، وكذلك البيانات المسروقة.'; }, 'تأكد أن هذا الرفع كان متوقعًا.'] },
    guess: { en: ['Repeated logins', function (a) { return a.src + ' opened ' + a.n + ' separate connections to ' + a.name + ' (port ' + a.port + ') on ' + a.dst + ' in a short time. Guessing passwords looks like this. So does a script, a backup or a monitoring tool.'; }, 'Read the login log of the target for the same minutes, and check whether any attempt succeeded.'],
      ar: ['محاولات دخول متكررة', function (a) { return a.src + ' فتح ' + a.n + ' اتصالًا منفصلًا مع ' + a.name + ' (منفذ ' + a.port + ') على ' + a.dst + ' في وقت قصير. تخمين كلمات المرور يبدو هكذا، وكذلك برنامج نصي أو نسخ احتياطي أو أداة مراقبة.'; }, 'اقرأ سجل الدخول على الجهاز المستهدف في نفس الدقائق، وتأكد هل نجحت أي محاولة.'] },
    twomacs: { en: ['One IP, two MAC addresses', function (a) { return a.ip + ' was seen from ' + a.macs + '. This can mean ARP spoofing (a device pretending to be another). A router, a bridge or a VM can cause it too.'; }, 'Compare the MAC addresses with your device list.'],
      ar: ['عنوان IP واحد بعنوانَي MAC', function (a) { return 'ظهر ' + a.ip + ' من ' + a.macs + '. قد يعني انتحال ARP (جهاز يدّعي أنه جهاز آخر). وقد يسببه موجّه أو جسر أو جهاز افتراضي.'; }, 'قارن عناوين MAC بقائمة أجهزتك.'] },
    bigping: { en: ['Large ping packets', function (a) { return a.n + ' ICMP packets are bigger than 200 bytes. A normal ping is about 64. Data can travel inside ICMP.'; }, 'Open the packets and look at the payload.'],
      ar: ['حزم ping كبيرة', function (a) { return a.n + ' حزمة ICMP أكبر من 200 بايت. الـ ping العادي نحو 64. يمكن تمرير بيانات داخل ICMP.'; }, 'افتح الحزم وانظر المحتوى.'] },
    resets: { en: ['Many connection resets', function (a) { return a.ip + ' sent ' + a.n + ' TCP resets. A service that refuses connections or a firewall can do this.'; }, 'Check whether that service is running.'],
      ar: ['إعادات ضبط اتصال كثيرة', function (a) { return a.ip + ' أرسل ' + a.n + ' إعادة ضبط TCP. قد تكون خدمة ترفض الاتصالات أو جدارًا ناريًا.'; }, 'تحقق هل الخدمة تعمل.'] },
    oldtls: { en: ['Old TLS or SSL version', function (a) { return a.n + ' packets use TLS 1.0, 1.1 or SSL. These are weak and retired.'; }, 'Update the client or server to TLS 1.2 or newer.'],
      ar: ['إصدار TLS أو SSL قديم', function (a) { return a.n + ' حزمة تستخدم TLS 1.0 أو 1.1 أو SSL. هذه ضعيفة وملغاة.'; }, 'حدّث العميل أو الخادم إلى TLS 1.2 أو أحدث.'] }
  };
  TXT.dnstunnel.en[2] = 'Check what that domain is and which device sends the queries.';
  var LV = { clean: ['Clean', 'سليم'], low: ['Low risk', 'خطر منخفض'], medium: ['Medium risk', 'خطر متوسط'], high: ['High risk', 'خطر مرتفع'] };
  var SEVW = { high: ['High', 'مرتفع'], medium: ['Medium', 'متوسط'], low: ['Low', 'منخفض'] };
  var UI = {
    ar: { 'Threat hunting': 'كشف التهديدات', 'Threat hunt: run all checks': 'صيد التهديدات: شغّل كل الفحوص', 'Sensitivity': 'الحساسية', 'Normal': 'عادية', 'Strict': 'صارمة', 'Risk score': 'درجة الخطر', 'Findings': 'النتائج', 'Packets checked': 'الحزم المفحوصة', 'What to do': 'ماذا تفعل', 'Copy report': 'نسخ التقرير', 'No suspicious patterns found. This does not prove the capture is safe, only that these checks found nothing.': 'لم نجد أنماطًا مشبوهة. هذا لا يثبت أن الالتقاط آمن، فقط أن هذه الفحوص لم تجد شيئًا.', 'Findings are leads, not proof. Many have harmless explanations.': 'النتائج إشارات وليست دليلًا. كثير منها له تفسير بريء.', 'Show packets': 'اعرض الحزم' }
  };

  function report(res) {
    var L = lang() === 'ar' ? 1 : 0, lines = ['TabShark threat hunt', 'Risk: ' + LV[res.level][0] + ' (' + res.score + '/100), ' + res.findings.length + ' findings, ' + res.packets + ' packets', ''];
    res.findings.forEach(function (f, i) { var x = TXT[f.id].en; lines.push((i + 1) + '. [' + SEVW[f.sev][0] + '] ' + x[0] + ': ' + x[1](f.args)); });
    return lines.join('\n');
  }
  function render(res) {
    var A = TB.A, esc = TB.esc, t = TB.t, ar = lang() === 'ar', L = ar ? 1 : 0, head;
    head = '<div class="xhunthead ' + res.level + '"><div class="xscore" dir="ltr"><b>' + res.score + '</b><span>/100</span></div><div><div class="xlevel">' + esc(LV[res.level][L]) + '</div><div class="note">' + esc(t('Findings')) + ': ' + res.findings.length + ' · ' + esc(t('Packets checked')) + ': ' + res.packets + '</div></div></div>';
    if (!res.findings.length) return head + '<p class="note">' + esc(t('No suspicious patterns found. This does not prove the capture is safe, only that these checks found nothing.')) + '</p>';
    var cards = res.findings.map(function (f) {
      var x = TXT[f.id][ar ? 'ar' : 'en'];
      return '<article class="xfinding ' + f.sev + '"><header><span class="xsev ' + f.sev + '">' + esc(SEVW[f.sev][L]) + '</span><h4>' + esc(x[0]) + '</h4></header><p>' + esc(x[1](f.args)) + '</p><p class="note"><b>' + esc(t('What to do')) + ':</b> ' + esc(x[2]) + '</p><p>' + A.fbtn(f.filter, 'Show packets') + ' ' + f.pkts.map(A.jbtn).join(' ') + '</p></article>';
    }).join('');
    return head + cards + '<p class="note">' + esc(t('Findings are leads, not proof. Many have harmless explanations.')) + '</p><p>' + A.cbtn(report(res)) + '</p>';
  }
  if (TB) {
    TB.addAR(UI.ar);
    TB.register({ id: 'hunt', g: 'h', n: 'Threat hunt: run all checks', form: [{ id: 'mode', label: 'Sensitivity', def: 'Normal', type: 'select', opts: ['Normal', 'Strict'] }],
      out: function (v) { if (!App.state.packets || !App.state.packets.length) return TB.needCap()(); return render(analyze(App.state.packets, String(v.mode).toLowerCase() === 'strict' ? 'strict' : 'normal')); } });
  }
  window.TabSharkHunt = { describe: function (f) { var o = {}; ['en', 'ar'].forEach(function (k) { var x = TXT[f.id][k]; o[k] = [x[0], x[1](f.args), x[2]]; }); return o; }, analyze: analyze, report: report, render: render, isPrivate: isPrivate, entropy: entropy };
})();
