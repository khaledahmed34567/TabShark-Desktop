/* Five tools of the Pro plan: the normal picture of a network, the story of an incident in order, block rules,
   indicators to hand over, and the findings against ATT&CK. All of it is worked out on this device. */
(function () {
  'use strict';
  var T = window.TabSharkPlanTools, App = window.TabSharkInternals; if (!T) return;
  var L = T.L, esc = T.esc;
  var IP4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/, NAME = /^(?=.{1,253}$)(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z][a-z0-9-]{0,62}$/i;
  function ip6(s) { return /^[0-9a-f:]+$/i.test(s) && s.indexOf(':') >= 0 && s.split('::').length <= 2 && s.split(':').length <= 8 && !/:::/.test(s) && s.split(':').every(function (g) { return g.length <= 4; }) && (s.indexOf('::') >= 0 || s.split(':').length === 8); }

  /* ---- 1. what is normal here ---- */
  var BK = 'tabshark.baseline.v1', CAP = 3000;
  function now() {
    var f = T.facts();
    return { devices: Object.keys(f.hosts), names: Object.keys(f.names), services: T.values(f.pairs).map(function (p) { return p.l4 + ' ' + p.port + ' ' + (T.inside(p.dst) ? 'in' : 'out'); }).filter(function (x, i, a) { return a.indexOf(x) === i; }), rate: f.secs > 0 ? f.bytes / f.secs : 0 };
  }
  function base() { var b = T.load(BK, null); return b && Array.isArray(b.devices) && Array.isArray(b.names) && Array.isArray(b.services) && Array.isArray(b.rates) ? b : null; }
  function learn() {
    var b = base() || { n: 0, devices: [], names: [], services: [], rates: [], files: [] }, c = now(), id = (App.state.name || '') + '|' + T.packets().length + '|' + T.facts().bytes;
    if ((b.files || []).indexOf(id) >= 0) return false;
    ['devices', 'names', 'services'].forEach(function (k) { var have = {}; b[k].forEach(function (x) { have[x] = 1; }); c[k].forEach(function (x) { if (!have[x] && b[k].length < CAP) b[k].push(x); }); });
    b.rates = b.rates.concat(c.rate).slice(-50); b.files = (b.files || []).concat(id).slice(-50); b.n++; b.at = Date.now();
    return T.store(BK, b);
  }
  function against() {
    var b = base(), f = T.facts(), c = now(), out = []; if (!b) return null;
    var no = function (k) { var have = {}; b[k].forEach(function (x) { have[x] = 1; }); return c[k].filter(function (x) { return !have[x]; }); };
    no('devices').forEach(function (x) { out.push({ k: 'device', what: x, first: f.hosts[x].first, f: (x.indexOf(':') >= 0 ? 'ipv6.addr == ' : 'ip.addr == ') + x }); });
    no('services').forEach(function (x) { var s = x.split(' '), p = T.values(f.pairs).filter(function (y) { return y.l4 === s[0] && String(y.port) === s[1] && (T.inside(y.dst) ? 'in' : 'out') === s[2]; })[0]; out.push({ k: 'service', what: s[0] + ' ' + s[1], way: s[2], first: p.first, f: s[0].toLowerCase() + '.port == ' + s[1] }); });
    no('names').forEach(function (x) { out.push({ k: 'name', what: x, first: f.names[x].first, f: '' }); });
    var mean = b.rates.reduce(function (a, x) { return a + x; }, 0) / (b.rates.length || 1);
    return { b: b, out: out, rate: c.rate, mean: mean };
  }
  function kindName(x) { return x.k === 'device' ? L('Device', 'جهاز') : x.k === 'name' ? L('Name', 'اسم') : x.way === 'out' ? L('Service outside', 'خدمة بره') : L('Service inside', 'خدمة جوه'); }
  T.define({ id: 'baseline', group: 'pro', n: ['What is normal here', 'الطبيعي في الشبكة دي'], about: ['Teach it with captures from ordinary days. It then lists the devices, services and names that never appeared before.', 'علّمه بملفات من أيام عادية، وبعدها يطلعلك الأجهزة والخدمات والأسماء اللي مظهرتش قبل كده.'],
    draw: function () {
      var r = against(), h = '';
      if (!r) h = '<p>' + esc(L('Nothing learned yet. Open a capture from an ordinary day and add it.', 'لسه ما اتعلمش حاجة. افتح ملف من يوم عادي وضيفه.')) + '</p>';
      else {
        h = '<p>' + esc(L('Learned from ' + r.b.n + (r.b.n === 1 ? ' capture: ' : ' captures: '), 'اتعلم من ' + r.b.n + (r.b.n === 1 ? ' ملف: ' : ' ملفات: '))) + esc(L(r.b.devices.length + ' devices, ' + r.b.services.length + ' services, ' + r.b.names.length + ' names.', r.b.devices.length + ' جهاز، ' + r.b.services.length + ' خدمة، ' + r.b.names.length + ' اسم.')) + '</p>' +
          (r.mean > 0 && r.rate > 0 ? '<p>' + esc(L('Traffic now is ', 'الحركة دلوقتي ')) + '<b>' + T.ltr((r.rate / r.mean).toFixed(1) + '×') + '</b> ' + esc(L('the usual rate.', 'المعدل المعتاد.')) + '</p>' : '') +
          (r.out.length ? '<h4>' + esc(L('New in this capture: ' + r.out.length, 'جديد في الملف ده: ' + r.out.length)) + '</h4>' + T.table([L('Kind', 'النوع'), L('What', 'إيه'), L('First packet', 'أول حزمة'), ''], r.out.map(function (x) { return [esc(kindName(x)), T.ltr(x.what), T.go(x.first), x.f ? T.show(x.f) : '']; })) : '<p class="pt-ok">' + esc(L('Nothing here is new.', 'مفيش حاجة جديدة هنا.')) + '</p>');
      }
      return h + '<div class="xactions">' + T.btn('baseline', 'learn', L('Add this capture to the normal', 'ضيف الملف ده للطبيعي'), 1) + (r && r.out.length ? T.btn('baseline', 'csv', L('Download CSV', 'نزّل CSV')) : '') + (r ? T.btn('baseline', 'forget', L('Start over', 'ابدأ من الأول')) : '') + '</div>';
    },
    on: {
      learn: function () { App.toast(learn() ? L('Added to the normal picture.', 'اتضاف للطبيعي.') : L('This capture is already in it.', 'الملف ده متضاف قبل كده.')); T.redraw('baseline'); },
      csv: function () { T.save(T.csv(['kind', 'value', 'direction', 'first packet'], against().out.map(function (x) { return [x.k, x.what, x.way || '', x.first]; })), 'text/csv;charset=utf-8', T.base() + '-new.csv'); },
      forget: function (b) { if (!b.__sure) { b.__sure = 1; b.textContent = L('Press again to erase what it learned', 'اضغط تاني لمسح اللي اتعلمه'); return; } localStorage.removeItem(BK); T.redraw('baseline'); }
    }, learn: learn, against: against });

  /* ---- 2. the incident in order ---- */
  function events() {
    var P = T.packets(), f = T.facts(), ev = [], by = {}, seen = {};
    P.forEach(function (p) { by[p.no] = p; });
    var add = function (no, k, text, sev) { var p = by[no]; if (p) ev.push({ no: no, t: p.rel_t, at: T.when(p), k: k, text: text, sev: sev || '' }); };
    f.findings.forEach(function (x) { add(x.pkts[0], 'finding', T.say(x.t), x.sev); if (x.pkts.length > 1 && by[x.pkts[x.pkts.length - 1]]) add(x.pkts[x.pkts.length - 1], 'end', L('Last packet of: ', 'آخر حزمة في: ') + T.say(x.t), x.sev); });
    T.values(f.out).sort(function (a, b) { return a.first - b.first; }).slice(0, 60).forEach(function (h) { add(h.first, 'contact', L('First contact with ', 'أول اتصال بـ ') + h.ip); });
    T.values(f.names).sort(function (a, b) { return a.first - b.first; }).slice(0, 80).forEach(function (n) { add(n.first, 'name', L('Name first asked for: ', 'أول مرة يتطلب الاسم: ') + n.name); });
    P.forEach(function (p) { var m = p.m; if (m.dns && m.dns.qr && m.dns.rc === 3 && !seen[m.dnsNames[0]]) { seen[m.dnsNames[0]] = 1; add(p.no, 'nx', L('Name does not exist: ', 'اسم مش موجود: ') + (m.dnsNames[0] || '')); } if (m.status >= 500 && !seen['s' + m.src]) { seen['s' + m.src] = 1; add(p.no, 'error', L('Server error ' + m.status + ' from ', 'خطأ سيرفر ' + m.status + ' من ') + m.src); } });
    return ev.sort(function (a, b) { return a.no - b.no; });
  }
  function clock(d) { return d.toISOString().slice(11, 23); }
  var only = 'all';
  function shown() { return events().filter(function (e) { return only === 'all' || (only === 'finding' ? e.k === 'finding' || e.k === 'end' : e.k !== 'finding' && e.k !== 'end'); }); }
  T.define({ id: 'casetimeline', group: 'pro', n: ['Incident timeline', 'الخط الزمني للحادث'], about: ['Findings, first contacts, names and failures in the order they happened, in UTC.', 'النتايج وأول الاتصالات والأسماء والأعطال بترتيب ما حصلوا، بتوقيت UTC.'],
    draw: function () {
      var l = shown();
      return '<div class="pt-form"><label class="xfield"><span>' + esc(L('Show', 'اعرض')) + '</span><select data-pa="casetimeline:only">' + [['all', L('Everything', 'كله')], ['finding', L('Findings only', 'النتايج بس')], ['rest', L('Contacts, names and failures', 'الاتصالات والأسماء والأعطال')]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === only ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label></div>' +
        T.table([L('Time', 'الوقت'), L('What happened', 'اللي حصل'), L('Severity', 'الخطورة'), L('Packet', 'الحزمة')], l.map(function (e) { return [T.ltr(clock(e.at)), '<span dir="auto">' + esc(e.text) + '</span>', e.sev ? '<span class="' + (/critical|high/.test(e.sev) ? 'pt-bad' : '') + '">' + esc(T.sevName(e.sev)) + '</span>' : '', T.go(e.no)]; })) +
        (l.length ? '<div class="xactions">' + T.btn('casetimeline', 'html', L('Save as a page', 'احفظه صفحة'), 1) + T.btn('casetimeline', 'csv', L('Download CSV', 'نزّل CSV')) + '</div>' : '');
    },
    on: {
      only: function (b) { only = b.value; T.redraw('casetimeline', 'select'); },
      csv: function () { T.save(T.csv(['time (UTC)', 'seconds', 'event', 'severity', 'packet'], shown().map(function (e) { return [e.at.toISOString(), e.t.toFixed(6), e.text, e.sev, e.no]; })), 'text/csv;charset=utf-8', T.base() + '-timeline.csv'); },
      html: function () { T.save(T.page(L('Incident timeline', 'الخط الزمني للحادث'), '<h1>' + esc(L('Incident timeline', 'الخط الزمني للحادث')) + '</h1><p class="sub">' + esc(L('File: ', 'الملف: ')) + '<bdi>' + esc(App.state.name || '') + '</bdi></p>' + T.ptable([L('Time (UTC)', 'الوقت (UTC)'), L('What happened', 'اللي حصل'), L('Severity', 'الخطورة'), L('Packet', 'الحزمة')], shown().map(function (e) { return [{ h: T.ltr(e.at.toISOString().replace('T', ' ').slice(0, 23)) }, e.text, { h: '<span class="' + e.sev + '">' + (e.sev ? esc(T.sevName(e.sev)) : '') + '</span>' }, e.no]; }))), 'text/html;charset=utf-8', T.base() + '-timeline.html'); }
    }, events: events });

  /* ---- 3. block rules ---- */
  var PLAT = [['win', 'Windows (PowerShell)'], ['ipt', 'Linux (iptables)'], ['nft', 'Linux (nftables)'], ['cisco', 'Cisco IOS'], ['mt', 'MikroTik'], ['hosts', 'hosts'], ['dnsm', 'dnsmasq / Pi-hole']];
  var want = { val: '', port: '', plat: 'win' };
  function kindOf(v) { v = String(v || '').trim(); return IP4.test(v) ? 'ip4' : ip6(v) ? 'ip6' : NAME.test(v) ? 'name' : ''; }
  /* -> { on, off } as text, or { err } */
  function rules(v, port, plat) {
    v = String(v || '').trim().toLowerCase(); port = String(port || '').trim();
    var k = kindOf(v), six = k === 'ip6', byName = plat === 'hosts' || plat === 'dnsm';
    if (!k) return { err: L('Write one IP address or one name, with nothing after it.', 'اكتب عنوان IP واحد أو اسم واحد، ومن غير حاجة بعده.') };
    if (port && !(/^\d{1,5}$/.test(port) && +port >= 1 && +port <= 65535)) return { err: L('A port is a number from 1 to 65535.', 'البورت رقم من 1 إلى 65535.') };
    if (k === 'name' && !byName) return { err: L('A firewall blocks addresses. For a name, choose hosts or dnsmasq.', 'الجدار الناري بيقفل عناوين. للاسم اختار hosts أو dnsmasq.') };
    if (k !== 'name' && byName) return { err: L('hosts and dnsmasq block names. For an address, choose a firewall.', 'hosts وdnsmasq بيقفلوا أسماء. للعنوان اختار جدار ناري.') };
    var n = 'TabShark block ' + v + (port ? ' port ' + port : ''), t = port ? ' -p tcp --dport ' + port : '', ipt = six ? 'ip6tables' : 'iptables';
    if (plat === 'win') return { on: 'New-NetFirewallRule -DisplayName "' + n + '" -Direction Outbound -RemoteAddress ' + v + (port ? ' -Protocol TCP -RemotePort ' + port : '') + ' -Action Block' + (port ? '' : '\nNew-NetFirewallRule -DisplayName "' + n + '" -Direction Inbound -RemoteAddress ' + v + ' -Action Block'), off: 'Remove-NetFirewallRule -DisplayName "' + n + '"' };
    if (plat === 'ipt') { var r = ['OUTPUT -d ' + v + t, 'FORWARD -d ' + v + t].concat(port ? [] : ['INPUT -s ' + v]); return { on: r.map(function (x) { return 'sudo ' + ipt + ' -I ' + x + ' -j DROP'; }).join('\n'), off: r.map(function (x) { return 'sudo ' + ipt + ' -D ' + x + ' -j DROP'; }).join('\n') }; }
    if (plat === 'nft') { var a = (six ? 'ip6' : 'ip') + ' daddr ' + v + (port ? ' tcp dport ' + port : '') + ' drop'; return { on: "sudo nft add table inet tabshark\nsudo nft 'add chain inet tabshark out { type filter hook output priority 0 ; }'\nsudo nft 'add chain inet tabshark fwd { type filter hook forward priority 0 ; }'\nsudo nft add rule inet tabshark out " + a + '\nsudo nft add rule inet tabshark fwd ' + a, off: 'sudo nft delete table inet tabshark' }; }
    if (plat === 'cisco') { var six2 = six ? 'ipv6 access-list TABSHARK-BLOCK6' : 'ip access-list extended TABSHARK-BLOCK', pr = port ? 'tcp' : six ? 'ipv6' : 'ip'; return { on: six2 + '\n deny ' + pr + ' any host ' + v + (port ? ' eq ' + port : '') + '\n permit ' + (six ? 'ipv6' : 'ip') + ' any any\n!\ninterface <INSIDE-INTERFACE>\n ' + (six ? 'ipv6 traffic-filter TABSHARK-BLOCK6 in' : 'ip access-group TABSHARK-BLOCK in'), off: 'interface <INSIDE-INTERFACE>\n no ' + (six ? 'ipv6 traffic-filter TABSHARK-BLOCK6 in' : 'ip access-group TABSHARK-BLOCK in') + '\n!\nno ' + six2 }; }
    if (plat === 'mt') { var m = '/' + (six ? 'ipv6' : 'ip') + ' firewall filter '; return { on: m + 'add chain=forward dst-address=' + v + (port ? ' protocol=tcp dst-port=' + port : '') + ' action=drop comment="' + n + '" place-before=0', off: m + 'remove [find comment="' + n + '"]' }; }
    if (plat === 'hosts') return { on: '0.0.0.0 ' + v, off: L('Delete that line from the file.', 'امسح السطر ده من الملف.'), where: L('Add it at the end of C:\\Windows\\System32\\drivers\\etc\\hosts, or /etc/hosts. It blocks this exact name on this device only.', 'ضيفه في آخر C:\\Windows\\System32\\drivers\\etc\\hosts أو /etc/hosts. بيقفل الاسم ده بالظبط على الجهاز ده بس.') };
    return { on: 'address=/' + v + '/0.0.0.0\naddress=/' + v + '/::', off: L('Delete the two lines and restart dnsmasq.', 'امسح السطرين وشغّل dnsmasq من جديد.'), where: L('Add them to a file in /etc/dnsmasq.d/ and restart dnsmasq. It blocks the name and everything under it.', 'ضيفهم في ملف جوه /etc/dnsmasq.d/ وشغّل dnsmasq من جديد. بيقفل الاسم وكل اللي تحته.') };
  }
  function suspects() {
    var f = T.facts(), P = T.packets(), out = {}, order = [];
    f.findings.filter(function (x) { return /critical|high|medium/.test(x.sev); }).forEach(function (x) {
      x.pkts.slice(0, 60).forEach(function (no) { var p = P[no - 1] && P[no - 1].no === no ? P[no - 1] : P.filter(function (q) { return q.no === no; })[0]; if (!p) return;
        [p.m.ipSrc, p.m.ipDst].forEach(function (ip) { if (ip && !T.group(ip) && !T.inside(ip) && !out[ip]) { out[ip] = T.say(x.t); order.push(ip); } }); });
    });
    return order.slice(0, 12).map(function (ip) { return { ip: ip, why: out[ip] }; });
  }
  T.define({ id: 'blockrules', group: 'pro', n: ['Block rules', 'قواعد الحظر'], about: ['Ready commands to block an address or a name, with the commands that undo them. TabShark changes nothing itself: you run them where you decide.', 'أوامر جاهزة لحظر عنوان أو اسم، ومعاها أوامر الرجوع. TabShark مش بيغير حاجة بنفسه: إنت بتشغلها في المكان اللي تختاره.'],
    draw: function () {
      var s = suspects(), r = want.val ? rules(want.val, want.port, want.plat) : null, code = function (t) { return '<pre class="pt-code">' + esc(t) + '</pre><button class="mini" type="button" data-copy="' + esc(t) + '">' + esc(L('Copy', 'نسخ')) + '</button>'; };
      return (s.length ? '<h4>' + esc(L('Outside addresses in the findings', 'عناوين بره ظهرت في النتايج')) + '</h4>' + T.table([L('Address', 'العنوان'), L('Seen in', 'ظهر في'), ''], s.map(function (x) { return [T.ltr(x.ip), '<span dir="auto">' + esc(x.why) + '</span>', '<button class="mini" type="button" data-pa="blockrules:use" data-v="' + esc(x.ip) + '">' + esc(L('Use', 'استخدم')) + '</button>']; })) : '') +
        '<div class="pt-form">' + T.field('val', L('IP address or name', 'عنوان IP أو اسم'), want.val, { dir: 'ltr', enter: 'blockrules:make', max: 253 }) + T.field('port', L('Port (leave empty for all)', 'البورت (سيبه فاضي للكل)'), want.port, { dir: 'ltr', enter: 'blockrules:make', max: 5 }) + T.field('plat', L('Where', 'فين'), want.plat, { opts: PLAT, wide: 1 }) + '</div><div class="xactions">' + T.btn('blockrules', 'make', L('Write the rules', 'اكتب القواعد'), 1) + '</div>' +
        (!r ? '' : r.err ? '<p class="pt-bad" role="alert">' + esc(r.err) + '</p>' : (kindOf(want.val) !== 'name' && T.inside(want.val) ? '<p class="pt-bad">' + esc(L('This address is inside your network. Blocking it cuts off one of your own devices.', 'العنوان ده جوه شبكتك. حظره هيقطع جهاز من أجهزتك.')) + '</p>' : '') +
          '<h4>' + esc(L('Block', 'حظر')) + '</h4>' + (r.where ? '<p class="note">' + esc(r.where) + '</p>' : '') + code(r.on) + '<h4>' + esc(L('Undo', 'رجوع')) + '</h4>' + (r.where ? '<p>' + esc(r.off) + '</p>' : code(r.off)));
    },
    on: { use: function (b) { want.val = b.getAttribute('data-v'); if (/^(hosts|dnsm)$/.test(want.plat)) want.plat = 'win'; T.redraw('blockrules', '[data-pa$=":make"]'); }, make: function (b, h) { want = T.read(h); T.redraw('blockrules', '[data-pa$=":make"]'); } }, rules: rules, suspects: suspects });

  /* ---- 4. indicators ---- */
  function indicators() {
    var f = T.facts(), P = T.packets(), hot = {};
    f.findings.filter(function (x) { return x.sev !== 'low' && x.sev !== 'info'; }).forEach(function (x) { x.pkts.forEach(function (n) { hot[n] = 1; }); });
    var bad = {}; P.forEach(function (p) { if (!hot[p.no]) return; [p.m.ipSrc, p.m.ipDst].concat(p.m.dnsNames || [], p.m.sni || [], p.m.host || []).forEach(function (x) { if (x) bad[String(x).toLowerCase().replace(/:\d+$/, '')] = 1; }); });
    return [].concat(T.values(f.out).map(function (h) { return { type: h.ip.indexOf(':') >= 0 ? 'ipv6' : 'ipv4', value: h.ip, n: h.n, first: h.first, hot: !!bad[h.ip.toLowerCase()] }; }), T.values(f.names).map(function (n) { return { type: 'domain', value: n.name, n: n.n, first: n.first, hot: !!bad[n.name] }; }), T.values(f.ja3).map(function (j) { return { type: 'ja3', value: j.hash, n: j.n, first: j.first, hot: !!hot[j.first] }; }))
      .sort(function (a, b) { return b.hot - a.hot || b.n - a.n; }).slice(0, 500);
  }
  function uuid() { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return [].map.call(b, function (x, i) { return (/^(4|6|8|10)$/.test(i) ? '-' : '') + ('0' + x.toString(16)).slice(-2); }).join(''); }
  function stix(list) {
    var P = T.packets(), at = new Date().toISOString(), by = {}; P.forEach(function (p) { by[p.no] = p; });
    return JSON.stringify({ type: 'bundle', id: 'bundle--' + uuid(), objects: list.filter(function (x) { return x.type !== 'ja3'; }).map(function (x) {
      return { type: 'indicator', spec_version: '2.1', id: 'indicator--' + uuid(), created: at, modified: at, name: x.value, description: 'Seen in ' + x.n + ' packets of a capture read with TabShark.', indicator_types: ['unknown'], pattern: '[' + ({ ipv4: 'ipv4-addr', ipv6: 'ipv6-addr', domain: 'domain-name' })[x.type] + ":value = '" + x.value.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "']", pattern_type: 'stix', valid_from: T.when(by[x.first]).toISOString() };
    }) }, null, 2);
  }
  function defang(s) { return s.replace(/\./g, '[.]').replace(/:/g, '[:]'); }
  function chosen(h) { var l = indicators(), on = {}; [].forEach.call(h.querySelectorAll('[data-ioc]'), function (c) { if (c.checked) on[c.getAttribute('data-ioc')] = 1; }); return l.filter(function (x) { return on[x.type + '|' + x.value]; }); }
  function give(h, make, type, ext) { var l = chosen(h); if (!l.length) return App.toast(L('Choose at least one.', 'اختار واحد على الأقل.')); T.save(make(l), type, T.base() + '-indicators.' + ext); }
  T.define({ id: 'indicators', group: 'pro', n: ['Indicators to share', 'مؤشرات للمشاركة'], about: ['Outside addresses, names and JA3 fingerprints from the capture. The ones named in a finding are already chosen; most of the others are ordinary traffic.', 'العناوين والأسماء وبصمات JA3 من الملف. اللي ظهر في نتيجة متعلّم عليه، وأغلب الباقي حركة عادية.'],
    draw: function () {
      var l = indicators();
      return T.table(['', L('Type', 'النوع'), L('Value', 'القيمة'), L('Packets', 'الحزم'), L('First packet', 'أول حزمة')], l.map(function (x) { return ['<input type="checkbox" data-ioc="' + esc(x.type + '|' + x.value) + '"' + (x.hot ? ' checked' : '') + ' aria-label="' + esc(x.value) + '">', T.ltr(x.type), T.ltr(x.value), x.n, T.go(x.first)]; }), 500) +
        (l.length ? '<div class="xactions">' + T.btn('indicators', 'csv', L('Download CSV', 'نزّل CSV'), 1) + T.btn('indicators', 'stix', L('STIX 2.1 file', 'ملف STIX 2.1')) + T.btn('indicators', 'txt', L('Text that cannot be clicked', 'نص مينفعش يتضغط عليه')) + '</div><p class="note">' + esc(L('JA3 fingerprints go in the CSV and the text, not in the STIX file.', 'بصمات JA3 بتنزل في CSV والنص، ومش في ملف STIX.')) + '</p>' : '');
    },
    on: {
      csv: function (b, h) { give(h, function (l) { return T.csv(['type', 'value', 'packets', 'first packet', 'in a finding'], l.map(function (x) { return [x.type, x.value, x.n, x.first, x.hot ? 'yes' : 'no']; })); }, 'text/csv;charset=utf-8', 'csv'); },
      stix: function (b, h) { if (chosen(h).length && !chosen(h).some(function (x) { return x.type !== 'ja3'; })) return App.toast(L('A STIX file needs an address or a name.', 'ملف STIX محتاج عنوان أو اسم.')); give(h, stix, 'application/json', 'stix.json'); },
      txt: function (b, h) { give(h, function (l) { return l.map(function (x) { return x.type + '\t' + (x.type === 'ja3' ? x.value : defang(x.value)); }).join('\r\n') + '\r\n'; }, 'text/plain;charset=utf-8', 'txt'); }
    }, list: indicators, stix: stix });

  /* ---- 5. ATT&CK ---- */
  var ATT = {
    scan: ['T1046', 'Network Service Discovery', 'Discovery'], beacon: ['T1071', 'Application Layer Protocol', 'Command and Control'], arp: ['T1557.002', 'Adversary-in-the-Middle: ARP Cache Poisoning', 'Credential Access'], tunnel: ['T1071.004', 'Application Layer Protocol: DNS', 'Command and Control'], cleartext: ['T1040', 'Network Sniffing', 'Credential Access'],
    guess: ['T1110', 'Brute Force', 'Credential Access'], portscan: ['T1046', 'Network Service Discovery', 'Discovery'], sweep: ['T1018', 'Remote System Discovery', 'Discovery'], synflood: ['T1499.001', 'Endpoint Denial of Service: OS Exhaustion Flood', 'Impact'], dnstunnel: ['T1071.004', 'Application Layer Protocol: DNS', 'Command and Control'], dnslong: ['T1071.004', 'Application Layer Protocol: DNS', 'Command and Control'], upload: ['T1048', 'Exfiltration Over Alternative Protocol', 'Exfiltration'], oddport: ['T1571', 'Non-Standard Port', 'Command and Control'], twomacs: ['T1557.002', 'Adversary-in-the-Middle: ARP Cache Poisoning', 'Credential Access'], bigping: ['T1095', 'Non-Application Layer Protocol', 'Command and Control'], clear: ['T1040', 'Network Sniffing', 'Credential Access']
  };
  var TAC = { 'Discovery': 'الاستكشاف', 'Command and Control': 'القيادة والتحكم', 'Credential Access': 'الوصول لبيانات الدخول', 'Impact': 'التأثير', 'Exfiltration': 'تسريب البيانات' };
  function attack() {
    var P = T.packets(), out = {}, add = function (id, text, no) { var a = ATT[id]; if (!a) return; var g = out[a[0]] || (out[a[0]] = { id: a[0], name: a[1], tactic: a[2], why: [], no: no }); if (g.why.indexOf(text) < 0) g.why.push(text); g.no = Math.min(g.no, no); };
    T.facts().findings.forEach(function (x) { add(x.id, T.say(x.t), x.pkts[0]); });
    var H = window.TabSharkHunt; if (H) H.analyze(P).findings.forEach(function (x) { if (!ATT[x.id]) return; var d = H.describe(x)[T.isAr() ? 'ar' : 'en']; add(x.id, d[0] + ': ' + d[1], x.pkts[0]); });
    return T.values(out).sort(function (a, b) { return a.tactic < b.tactic ? -1 : a.tactic > b.tactic ? 1 : a.no - b.no; });
  }
  T.define({ id: 'attackmap', group: 'pro', n: ['Findings on ATT&CK', 'النتايج على ATT&CK'], about: ['The findings next to the MITRE ATT&CK technique they could be a sign of. A match is a lead to check, not proof of an attack.', 'النتايج قدام أسلوب MITRE ATT&CK اللي ممكن تكون علامة عليه. التطابق خيط تراجعه، مش دليل على هجوم.'],
    draw: function () {
      var l = attack();
      return l.length ? T.table([L('Tactic', 'المرحلة'), L('Technique', 'الأسلوب'), L('Why', 'السبب'), L('First packet', 'أول حزمة')], l.map(function (x) { return [esc(L(x.tactic, TAC[x.tactic])), T.ltr(x.id) + '<br>' + T.ltr(x.name), x.why.slice(0, 4).map(function (w) { return '<div dir="auto">' + esc(w) + '</div>'; }).join(''), T.go(x.no)]; })) + '<div class="xactions">' + T.btn('attackmap', 'csv', L('Download CSV', 'نزّل CSV'), 1) + T.btn('attackmap', 'layer', L('Navigator layer', 'ملف Navigator')) + '</div>'
        : '<p class="pt-ok">' + esc(L('No finding in this capture points to a technique.', 'مفيش نتيجة في الملف ده بتشاور على أسلوب.')) + '</p>';
    },
    on: {
      csv: function () { T.save(T.csv(['tactic', 'technique', 'name', 'why', 'first packet'], attack().map(function (x) { return [x.tactic, x.id, x.name, x.why.join(' | '), x.no]; })), 'text/csv;charset=utf-8', T.base() + '-attack.csv'); },
      layer: function () { T.save(JSON.stringify({ name: 'TabShark: ' + T.base(), versions: { layer: '4.5' }, domain: 'enterprise-attack', description: 'Leads from one capture, to be checked by a person.', techniques: attack().map(function (x) { return { techniqueID: x.id, score: 1, color: '#2563EB', comment: x.why.join(' | ') }; }) }, null, 2), 'application/json', T.base() + '-attack-layer.json'); }
    }, map: attack });
})();
