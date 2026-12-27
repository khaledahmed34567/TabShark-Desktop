/* Five tools of the company packages: a report under the company's name, traffic between zones, the asset
   register, the controls a capture says something about, and one file that gives a whole team the same setup.
   Everything typed here stays on this device until the person saves a file and hands it over. */
(function () {
  'use strict';
  var T = window.TabSharkPlanTools, App = window.TabSharkInternals; if (!T) return;
  var L = T.L, esc = T.esc;
  var K = { brand: 'tabshark.brand.v1', zones: 'tabshark.zones.v1', assets: 'tabshark.assets.v1', base: 'tabshark.baseline.v1', rules: 'tabshark.watchrules.v1' };
  function str(v, n) { return String(v == null ? '' : v).slice(0, n); }
  function pickFile(accept, max, then) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = accept;
    i.addEventListener('change', function () { var f = i.files && i.files[0]; if (!f) return; if (f.size > max) return App.toast(L('This file is too big. The most is ' + T.mb(max) + '.', 'الملف كبير. الحد الأقصى ' + T.mb(max) + '.')); then(f); });
    i.click();
  }

  /* ---- 1. company report ---- */
  var brand = null;
  function getBrand() { var b = brand || T.load(K.brand, {}); return (brand = b && typeof b === 'object' ? b : {}); }
  var MARK = [['', '-'], ['internal', 'Internal'], ['confidential', 'Confidential'], ['restricted', 'Restricted']], MARK_AR = { internal: 'داخلي', confidential: 'سري', restricted: 'محظور التداول' };
  function report(v) {
    var f = T.facts(), P = T.packets(), n = App.findingsCount(f.findings), a = T.isAr(), title = v.title || L('Network capture report', 'تقرير فحص الشبكة'), mark = v.mark ? (a ? MARK_AR[v.mark] : MARK.filter(function (m) { return m[0] === v.mark; })[0][1]) : '';
    var worst = n.critical ? L('Critical findings need action now.', 'فيه نتايج حرجة محتاجة تصرف دلوقتي.') : n.high ? L('High findings should be checked first.', 'النتايج العالية تتراجع الأول.') : f.findings.length ? L('No critical or high findings in this capture.', 'مفيش نتايج حرجة أو عالية في الملف ده.') : L('No findings in this capture. That describes this capture only, not the whole network.', 'مفيش نتايج في الملف ده. الكلام ده عن الملف بس، مش عن الشبكة كلها.');
    return T.page(title, (/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v.logo || '') ? '<img class="logo" alt="" src="' + v.logo + '">' : '') + '<h1 dir="auto">' + esc(title) + '</h1><p class="sub"><bdi>' + esc(v.company || '') + '</bdi>' + (v.dept ? ' · <bdi>' + esc(v.dept) + '</bdi>' : '') + (v.by ? ' · ' + esc(L('Prepared by ', 'إعداد ')) + '<bdi>' + esc(v.by) + '</bdi>' : '') + (mark ? ' <span class="tag">' + esc(mark) + '</span>' : '') + '</p>' +
      '<h2>' + esc(L('Summary', 'الخلاصة')) + '</h2><p><b>' + esc(worst) + '</b></p>' + (v.summary ? '<div class="box" dir="auto">' + esc(v.summary) + '</div>' : '') +
      '<div class="big"><div><b dir="ltr">' + (n.critical + n.high) + '</b>' + esc(L('critical or high', 'حرج أو عالي')) + '</div><div><b dir="ltr">' + f.findings.length + '</b>' + esc(L('findings in all', 'كل النتايج')) + '</div><div><b dir="ltr">' + Object.keys(f.hosts).length + '</b>' + esc(L('devices inside', 'أجهزة جوه')) + '</div><div><b dir="ltr">' + Object.keys(f.out).length + '</b>' + esc(L('addresses outside', 'عناوين بره')) + '</div></div>' +
      (f.findings.length ? '<h2>' + esc(L('Findings', 'النتايج')) + '</h2>' + T.ptable([L('Severity', 'الخطورة'), L('Finding', 'النتيجة'), L('What to do', 'المطلوب')], f.findings.slice(0, 40).map(function (x) { return [{ h: '<span class="' + x.sev + '">' + esc(T.sevName(x.sev)) + '</span>' }, T.say(x.t), T.say(x.rec)]; })) : '') +
      '<h2>' + esc(L('Busiest devices', 'أكتر الأجهزة نشاطًا')) + '</h2>' + T.ptable([L('Address', 'العنوان'), L('Name', 'الاسم'), L('Packets', 'الحزم'), L('Traffic', 'الحركة')], T.values(f.hosts).sort(function (x, y) { return y.bytes - x.bytes; }).slice(0, 15).map(function (h) { return [{ h: T.ltr(h.ip) }, (assetOf(h) || {}).name || '', h.n, { h: T.ltr(T.mb(h.bytes)) }]; })) +
      '<h2>' + esc(L('The capture', 'ملف الالتقاط')) + '</h2>' + T.ptable([L('Item', 'البند'), L('Value', 'القيمة')], [[L('File', 'الملف'), App.state.name || ''], [L('Packets', 'الحزم'), P.length], [L('From', 'من'), { h: T.ltr(T.when(P[0]).toISOString()) }], [L('To', 'إلى'), { h: T.ltr(T.when(P[P.length - 1]).toISOString()) }]]),
      { foot: L('Findings are leads for a person to check. Report made with TabShark on ', 'النتايج خيوط يراجعها شخص. التقرير اتعمل بـTabShark يوم ') });
  }
  function keepBrand(h) { var b = getBrand(), v = T.read(h); v.logo = b.logo || ''; brand = v; T.store(K.brand, v); return v; }
  T.define({ id: 'companyreport', group: 'team', n: ['Company report', 'تقرير باسم الشركة'], about: ['A report with your company name and logo: a summary for managers, the findings, and what to do about each. Your details are kept on this device for next time.', 'تقرير باسم شركتك واللوجو بتاعها: خلاصة للإدارة، والنتايج، والمطلوب في كل واحدة. بياناتك بتتحفظ على جهازك للمرة الجاية.'],
    draw: function () {
      var v = getBrand(), o = function (k, l, x) { return T.field(k, l, v[k], x); };
      return '<div class="pt-form">' + o('company', L('Company', 'الشركة')) + o('dept', L('Department', 'القسم')) + o('title', L('Report title', 'عنوان التقرير')) + o('by', L('Prepared by', 'إعداد')) + o('mark', L('Marking', 'درجة السرية'), { opts: MARK.map(function (m) { return [m[0], T.isAr() && m[0] ? MARK_AR[m[0]] : m[1]]; }) }) + o('summary', L('A few words for managers (optional)', 'كلمتين للإدارة (اختياري)'), { rows: 3 }) + '</div><div class="xactions">' + T.btn('companyreport', 'save', L('Save the report', 'احفظ التقرير'), 1) + T.btn('companyreport', 'logo', v.logo ? L('Change the logo', 'غيّر اللوجو') : L('Add a logo', 'ضيف اللوجو')) + (v.logo ? T.btn('companyreport', 'nologo', L('Remove the logo', 'شيل اللوجو')) : '') + '</div><p class="note">' + esc(v.logo ? L('A logo is set.', 'اللوجو متضاف.') : L('PNG or JPEG, up to 300 KB.', 'PNG أو JPEG، لحد 300 كيلوبايت.')) + '</p>';
    },
    on: {
      save: function (b, h) { T.save(report(keepBrand(h)), 'text/html;charset=utf-8', T.base() + '-report.html'); },
      logo: function (b, h) { keepBrand(h); pickFile('image/png,image/jpeg', 307200, function (f) { if (!/^image\/(png|jpeg)$/.test(f.type)) return App.toast(L('The logo has to be PNG or JPEG.', 'اللوجو لازم يكون PNG أو JPEG.')); var r = new FileReader(); r.onload = function () { brand.logo = String(r.result); T.store(K.brand, brand); T.redraw('companyreport'); }; r.readAsDataURL(f); }); },
      nologo: function (b, h) { keepBrand(h); brand.logo = ''; T.store(K.brand, brand); T.redraw('companyreport'); }
    }, report: report });

  /* ---- 2. zones ---- */
  function num(ip) { var p = ip.split('.'); return p.length === 4 && p.every(function (x) { return /^\d{1,3}$/.test(x) && +x < 256; }) ? ((+p[0] << 24) | (+p[1] << 16) | (+p[2] << 8) | +p[3]) >>> 0 : null; }
  /* text -> { zones, rules, err }. Zone: "Office = 192.168.1.0/24, 10.0.0.5". Rule: "Office -> Servers: 443, 53" or "any". */
  function parse(zt, rt) {
    var zones = [], rules = [], err = '', names = { internet: 'Internet' };
    String(zt || '').split(/\r?\n/).forEach(function (line, i) {
      line = line.trim(); if (!line || err) return;
      var m = /^([^=]+)=(.+)$/.exec(line), nets = m && m[2].split(',').map(function (x) { var c = /^\s*([\d.]+)(?:\/(\d{1,2}))?\s*$/.exec(x), n = c && num(c[1]), b = c && c[2] !== undefined ? +c[2] : 32; return n === null || !c || b > 32 ? null : { n: b ? (n >>> (32 - b)) : 0, b: b }; });
      if (!m || !nets.every(Boolean)) return void (err = L('Zones, line ' + (i + 1) + ': write it like Office = 192.168.1.0/24', 'المناطق، سطر ' + (i + 1) + ': اكتبه زي Office = 192.168.1.0/24'));
      var nm = m[1].trim(); if (names[nm.toLowerCase()]) return void (err = L('Zones, line ' + (i + 1) + ': this name is already used.', 'المناطق، سطر ' + (i + 1) + ': الاسم ده مستخدم.'));
      names[nm.toLowerCase()] = nm; zones.push({ name: nm, nets: nets });
    });
    String(rt || '').split(/\r?\n/).forEach(function (line, i) {
      line = line.trim(); if (!line || err) return;
      var m = /^(.+?)\s*(?:->|→)\s*(.+?)\s*:\s*(.+)$/.exec(line), any = m && /^(any|\*|الكل)$/i.test(m[3].trim()), ports = m && !any ? m[3].split(',').map(function (x) { return /^\s*\d{1,5}\s*$/.test(x) && +x > 0 && +x < 65536 ? +x : 0; }) : [];
      if (!m || (!any && ports.indexOf(0) >= 0)) return void (err = L('Allowed, line ' + (i + 1) + ': write it like Office -> Servers: 443, 53', 'المسموح، سطر ' + (i + 1) + ': اكتبه زي Office -> Servers: 443, 53'));
      var a = names[m[1].toLowerCase()], b = names[m[2].toLowerCase()]; if (!a || !b) return void (err = L('Allowed, line ' + (i + 1) + ': there is no zone called ' + (a ? m[2] : m[1]) + '.', 'المسموح، سطر ' + (i + 1) + ': مفيش منطقة اسمها ' + (a ? m[2] : m[1]) + '.'));
      rules.push({ from: a, to: b, any: any, ports: ports });
    });
    return { zones: zones, rules: rules, err: err };
  }
  function zoneOf(ip, zones) {
    var n = num(ip), best = null, bb = -1;
    if (n !== null) zones.forEach(function (z) { z.nets.forEach(function (x) { if (x.b > bb && (x.b ? n >>> (32 - x.b) : 0) === x.n) { best = z.name; bb = x.b; } }); });
    return best || (T.inside(ip) ? '' : 'Internet');
  }
  function zoneCheck(s) {
    var c = parse(s.zones, s.rules), cells = {}, bad = [], lost = {};
    if (c.err || !c.zones.length) return { err: c.err, zones: c.zones };
    T.values(T.facts().pairs).forEach(function (p) {
      var a = zoneOf(p.src, c.zones), b = zoneOf(p.dst, c.zones); if (!a) lost[p.src] = 1; if (!b) lost[p.dst] = 1; if (!a || !b) return;
      var k = a + '>' + b, x = cells[k] || (cells[k] = { n: 0, bad: 0 }); x.n++;
      if (a === b || c.rules.some(function (r) { return r.from === a && r.to === b && (r.any || r.ports.indexOf(p.port) >= 0); })) return;
      x.bad++; bad.push({ a: a, b: b, p: p });
    });
    return { zones: c.zones, cells: cells, bad: bad, lost: Object.keys(lost) };
  }
  function getZones() { var z = T.load(K.zones, null); return z && typeof z.zones === 'string' ? z : { zones: '', rules: '' }; }
  T.define({ id: 'zonecheck', group: 'team', n: ['Traffic between zones', 'الحركة بين المناطق'], about: ['Write your zones and what is allowed between them. Every other connection from one zone to another is listed. Traffic inside a zone is allowed.', 'اكتب مناطق شبكتك والمسموح بينها، وأي اتصال تاني من منطقة لمنطقة هيظهر. الحركة جوه نفس المنطقة مسموحة.'],
    draw: function () {
      var s = getZones(), r = zoneCheck(s), h = '<div class="pt-form">' + T.field('zones', L('Zones, one on each line', 'المناطق، واحدة في كل سطر'), s.zones, { rows: 4, dir: 'ltr', ph: 'Office = 192.168.1.0/24\nServers = 192.168.10.0/24' }) + T.field('rules', L('Allowed. Internet is everything outside', 'المسموح. Internet يعني كل اللي بره'), s.rules, { rows: 4, dir: 'ltr', ph: 'Office -> Servers: 443, 53\nOffice -> Internet: any' }) + '</div><div class="xactions">' + T.btn('zonecheck', 'run', L('Save and check', 'احفظ وافحص'), 1) + (r.bad && r.bad.length ? T.btn('zonecheck', 'csv', L('Download CSV', 'نزّل CSV')) : '') + '</div>';
      if (r.err) return h + '<p class="pt-bad" role="alert">' + esc(r.err) + '</p>'; if (!r.cells) return h;
      var names = r.zones.map(function (z) { return z.name; }).concat('Internet');
      return h + '<h4>' + esc(L('Connections, from the row to the column', 'الاتصالات، من الصف للعمود')) + '</h4><div class="pt-matrix">' + T.table([''].concat(names), names.map(function (a) { return ['<b dir="auto">' + esc(a) + '</b>'].concat(names.map(function (b) { var x = r.cells[a + '>' + b]; return !x ? '·' : x.bad ? '<span class="pt-bad">' + T.ltr(x.n + ' (' + x.bad + ')') + '</span>' : T.ltr(x.n); })); })) + '</div>' +
        (r.bad.length ? '<h4>' + esc(L('Not allowed: ' + r.bad.length, 'مش مسموح: ' + r.bad.length)) + '</h4>' + T.table([L('From', 'من'), L('To', 'إلى'), L('Service', 'الخدمة'), L('Packet', 'الحزمة')], r.bad.map(function (x) { return ['<span dir="auto">' + esc(x.a) + '</span> ' + T.ltr(x.p.src), '<span dir="auto">' + esc(x.b) + '</span> ' + T.ltr(x.p.dst), T.ltr(x.p.l4 + ' ' + x.p.port), T.go(x.p.first)]; })) : '<p class="pt-ok">' + esc(L('Every connection between zones is allowed.', 'كل اتصال بين المناطق مسموح.')) + '</p>') +
        (r.lost.length ? '<p class="note">' + esc(L('In no zone: ', 'مش في أي منطقة: ')) + r.lost.slice(0, 12).map(T.ltr).join(' ') + (r.lost.length > 12 ? ' +' + (r.lost.length - 12) : '') + '</p>' : '') + '<p class="note">' + esc(L('Only connections that opened during the capture are counted, plus UDP services.', 'بيتحسب الاتصالات اللي اتفتحت وقت الالتقاط بس، ومعاها خدمات UDP.')) + '</p>';
    },
    on: {
      run: function (b, h) { var v = T.read(h); T.store(K.zones, { zones: str(v.zones, 8000), rules: str(v.rules, 8000) }); T.redraw('zonecheck'); },
      csv: function () { T.save(T.csv(['from zone', 'from', 'to zone', 'to', 'service', 'first packet'], zoneCheck(getZones()).bad.map(function (x) { return [x.a, x.p.src, x.b, x.p.dst, x.p.l4 + ' ' + x.p.port, x.p.first]; })), 'text/csv;charset=utf-8', T.base() + '-zones.csv'); }
    }, check: zoneCheck, parse: parse });

  /* ---- 3. asset register ---- */
  function assets() { var a = T.load(K.assets, []); return Array.isArray(a) ? a.filter(function (x) { return x && typeof x.id === 'string' && x.id; }) : []; }
  function norm(id) { id = String(id || '').trim().toLowerCase(); return /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/.test(id) ? id.replace(/-/g, ':') : num(id) !== null || (/^[0-9a-f:]+$/.test(id) && id.split(':').length > 2) ? id : ''; }
  function assetOf(h) { return assets().filter(function (a) { return a.id === h.ip.toLowerCase() || (h.mac && a.id === h.mac.toLowerCase()); })[0]; }
  function cells(line) { var out = [], cur = '', q = false; for (var i = 0; i < line.length; i++) { var c = line[i]; if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === ',' || c === ';' || c === '\t') { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(function (x) { return x.trim(); }); }
  function readCsv(text) {
    var good = [], skipped = 0, seen = {};
    String(text || '').replace(/^\ufeff/, '').split(/\r?\n/).forEach(function (line, i) {
      if (!line.trim()) return; var c = cells(line), id = norm(c[0]); if (!id) { if (i || !/ip|mac|address|عنوان/i.test(c[0])) skipped++; return; }
      if (seen[id]) return; seen[id] = 1; good.push({ id: id, name: str(c[1], 80), owner: str(c[2], 80), dept: str(c[3], 80) });
    });
    return { list: good.slice(0, 2000), skipped: skipped };
  }
  function census() {
    var l = assets(), used = {}, known = [], unknown = [];
    T.values(T.facts().hosts).forEach(function (h) { var a = l.filter(function (x) { return x.id === h.ip.toLowerCase() || (h.mac && x.id === h.mac.toLowerCase()); })[0]; if (a) { used[a.id] = 1; known.push({ h: h, a: a }); } else unknown.push(h); });
    return { known: known, unknown: unknown, away: l.filter(function (a) { return !used[a.id]; }), all: l };
  }
  T.define({ id: 'assetregister', group: 'team', n: ['Asset register', 'سجل الأجهزة'], about: ['Your list of devices and who owns them, checked against every capture you open. A device that is not on the list stands out.', 'قايمة أجهزتك وأصحابها، بتتراجع على كل ملف تفتحه. أي جهاز مش في القايمة بيبان.'],
    draw: function () {
      var c = census(), row = function (h, a) { return [T.ltr(h.ip), h.mac ? T.ltr(h.mac) : '', '<span dir="auto">' + esc([a.name, a.owner, a.dept].filter(Boolean).join(' · ')) + '</span>', T.go(h.first)]; };
      return '<div class="xactions">' + T.btn('assetregister', 'open', L('Load a list (CSV)', 'حمّل قايمة (CSV)'), !c.all.length) + (c.unknown.length ? T.btn('assetregister', 'add', L('Add the unknown devices', 'ضيف الأجهزة المجهولة')) : '') + (c.all.length ? T.btn('assetregister', 'csv', L('Save the list (CSV)', 'احفظ القايمة (CSV)')) : '') + '</div><p class="note">' + esc(L('Columns: address (IP or MAC), name, owner, department.', 'الأعمدة: العنوان (IP أو MAC)، الاسم، المسؤول، القسم.')) + '</p>' +
        '<h4>' + esc(L('Not on the list: ' + c.unknown.length, 'مش في القايمة: ' + c.unknown.length)) + '</h4>' + (c.unknown.length ? T.table([L('Address', 'العنوان'), 'MAC', L('Packets', 'الحزم'), L('First packet', 'أول حزمة')], c.unknown.map(function (h) { return [T.ltr(h.ip), h.mac ? T.ltr(h.mac) : '', h.n, T.go(h.first)]; })) : '<p class="pt-ok">' + esc(L('Every device here is on your list.', 'كل الأجهزة هنا في قايمتك.')) + '</p>') +
        (c.known.length ? '<h4>' + esc(L('On the list and seen: ' + c.known.length, 'في القايمة وظهروا: ' + c.known.length)) + '</h4>' + T.table([L('Address', 'العنوان'), 'MAC', L('Name, owner, department', 'الاسم والمسؤول والقسم'), L('First packet', 'أول حزمة')], c.known.map(function (x) { return row(x.h, x.a); })) : '') +
        (c.away.length ? '<h4>' + esc(L('On the list, not seen here: ' + c.away.length, 'في القايمة ومظهروش هنا: ' + c.away.length)) + '</h4>' + T.table([L('Address', 'العنوان'), L('Name, owner, department', 'الاسم والمسؤول والقسم')], c.away.map(function (a) { return [T.ltr(a.id), '<span dir="auto">' + esc([a.name, a.owner, a.dept].filter(Boolean).join(' · ')) + '</span>']; })) : '');
    },
    on: {
      open: function () { pickFile('.csv,.txt,text/csv,text/plain', 1048576, function (f) { f.text().then(function (t) { var r = readCsv(t); if (!r.list.length) return App.toast(L('No address was found in this file.', 'مفيش عناوين في الملف ده.')); if (T.store(K.assets, r.list)) App.toast(L('Devices loaded: ' + r.list.length + '. Lines skipped: ' + r.skipped + '.', 'الأجهزة اللي اتحملت: ' + r.list.length + '. سطور اتسابت: ' + r.skipped + '.')); T.redraw('assetregister'); }); }); },
      add: function () { var c = census(); T.store(K.assets, c.all.concat(c.unknown.map(function (h) { return { id: h.ip.toLowerCase(), name: '', owner: '', dept: '' }; })).slice(0, 2000)); T.redraw('assetregister'); },
      csv: function () { T.save(T.csv(['address', 'name', 'owner', 'department'], assets().map(function (a) { return [a.id, a.name, a.owner, a.dept]; })), 'text/csv;charset=utf-8', 'tabshark-assets.csv'); }
    }, census: census, readCsv: readCsv });

  /* ---- 4. controls ---- */
  var CLEAR = { 21: 'FTP', 23: 'Telnet', 69: 'TFTP', 110: 'POP3', 143: 'IMAP', 513: 'rlogin' };
  function controls() {
    var f = T.facts(), P = T.packets(), by = {}, H = window.TabSharkHunt, hunt = H ? H.analyze(P).findings : [], ids = {};
    f.findings.forEach(function (x) { (ids[x.id] || (ids[x.id] = [])).push(x.pkts[0]); }); hunt.forEach(function (x) { (ids[x.id] || (ids[x.id] = [])).push(x.pkts[0]); });
    var svc = {}, http = 0, tls = 0, firstHttp = 0, admin = [], old = 0;
    P.forEach(function (p) {
      var m = p.m, d = CLEAR[m.dp] && (m.tcp ? T.bare(m) || m.tcp.len : 1) && m.l4 ? CLEAR[m.dp] : ''; if (d && !svc[d]) svc[d] = p.no;
      if (m.proto === 'HTTP') { http++; firstHttp = firstHttp || p.no; } if (/^(TLS|SSL)/.test(m.proto)) { tls++; if (/^(TLSv1(\.0|\.1)?|SSL.*)$/.test(m.proto) && /Server Hello/.test(m.info) && !old) old = p.no; }
      if (T.bare(m) && (m.dp === 23 || m.dp === 5900) && !by[m.dp]) { by[m.dp] = 1; admin.push(p.no); }
    });
    var first = function (l) { return l.filter(Boolean).sort(function (a, b) { return a - b; })[0] || 0; }, hit = function (l) { return first([].concat.apply([], l.map(function (k) { return ids[k] || []; }))); };
    var z = zoneCheck(getZones()), c = census(), names = Object.keys(svc);
    var row = function (en, ar, ref, seen, no, whyEn, whyAr, none) { return { t: [en, ar], ref: ref, state: !seen ? 'none' : no ? 'bad' : 'ok', no: no || 0, why: !seen ? none : no ? [whyEn, whyAr] : ['', ''] }; };
    return [
      row('Data is encrypted on the wire', 'البيانات مشفرة على الشبكة', 'PCI DSS 4.2.1 · ISO 27001 A.8.24', http + tls + names.length > 0, first([ids.cleartext && ids.cleartext[0], firstHttp].concat(names.map(function (k) { return svc[k]; }))), [ids.cleartext ? 'Logins crossed unencrypted.' : '', http ? 'HTTP packets without encryption: ' + http + '.' : '', names.length ? 'Unencrypted services: ' + names.join(', ') + '.' : ''].filter(Boolean).join(' '), [ids.cleartext ? 'بيانات دخول عدّت من غير تشفير.' : '', http ? 'حزم HTTP من غير تشفير: ' + http + '.' : '', names.length ? 'خدمات من غير تشفير: ' + names.join('، ') + '.' : ''].filter(Boolean).join(' '), ['No web or login traffic in this capture.', 'مفيش حركة ويب أو تسجيل دخول في الملف ده.']),
      row('Current TLS versions only', 'إصدارات TLS الحديثة بس', 'PCI DSS 4.2.1 · ISO 27001 A.8.24', tls > 0, first([old, hit(['tls', 'oldtls'])]), 'A connection used an outdated version.', 'فيه اتصال استخدم إصدار قديم.', ['No TLS in this capture.', 'مفيش TLS في الملف ده.']),
      row('No insecure services', 'مفيش خدمات غير آمنة', 'PCI DSS 2.2.5 · ISO 27001 A.8.21', true, first(names.map(function (k) { return svc[k]; })), names.join(', ') + ' in use.', names.join(', ') + ' شغالة.'),
      row('Remote administration is encrypted', 'الإدارة عن بعد مشفرة', 'PCI DSS 2.2.7 · ISO 27001 A.8.5', P.some(function (p) { return /^(22|23|3389|5900|5985|5986)$/.test(p.m.dp) && T.bare(p.m); }), admin[0], 'Telnet or VNC was opened.', 'اتفتح Telnet أو VNC.', ['No remote administration in this capture.', 'مفيش إدارة عن بعد في الملف ده.']),
      row('Scans and attacks are noticed', 'الفحص والهجمات بتتلاحظ', 'PCI DSS 11.5.1 · ISO 27001 A.8.16', true, hit(['scan', 'portscan', 'sweep', 'synflood', 'beacon']), 'Signs of scanning, flooding or regular check-ins. See whether your monitoring raised them.', 'علامات فحص أو إغراق أو اتصال منتظم. شوف المراقبة عندك نبهت عليها ولا لأ.'),
      row('One owner for each address', 'صاحب واحد لكل عنوان', 'ISO 27001 A.8.20', true, hit(['arp', 'twomacs']), 'One address was claimed by more than one device.', 'عنوان واحد ادّعاه أكتر من جهاز.'),
      row('Networks are separated', 'الشبكات مفصولة', 'PCI DSS 1.4.1 · ISO 27001 A.8.22', !!z.cells, z.bad && z.bad[0] ? z.bad[0].p.first : 0, (z.bad || []).length + ' connections between zones are not allowed.', (z.bad || []).length + ' اتصال بين المناطق مش مسموح.', ['Write your zones in "Traffic between zones" first.', 'اكتب مناطقك في «الحركة بين المناطق» الأول.']),
      row('Devices are known', 'الأجهزة معروفة', 'PCI DSS 12.5.1 · ISO 27001 A.5.9', c.all.length > 0, c.unknown[0] ? c.unknown[0].first : 0, c.unknown.length + ' devices are not on your register.', c.unknown.length + ' جهاز مش في سجلك.', ['Load your list in "Asset register" first.', 'حمّل قايمتك في «سجل الأجهزة» الأول.'])
    ];
  }
  function stateName(s) { return s === 'bad' ? L('Problem seen', 'ظهرت مشكلة') : s === 'ok' ? L('Nothing against it here', 'مفيش حاجة ضده هنا') : L('Not covered', 'مش مغطى'); }
  T.define({ id: 'controls', group: 'team', n: ['Controls check', 'مراجعة الضوابط'], about: ['What this capture says about eight common controls in PCI DSS 4 and ISO 27001:2022. It helps you gather evidence. It is not an audit and does not certify anything.', 'الملف بيقول إيه عن تمن ضوابط معروفة في PCI DSS 4 وISO 27001:2022. بيساعدك تجمع أدلة، ومش تدقيق ولا شهادة.'],
    draw: function () {
      var a = T.isAr() ? 1 : 0;
      return T.table([L('Control', 'الضابط'), L('Reference', 'المرجع'), L('In this capture', 'في الملف ده'), ''], controls().map(function (c) { return [esc(c.t[a]), T.ltr(c.ref), '<b class="' + (c.state === 'bad' ? 'pt-bad' : c.state === 'ok' ? 'pt-ok' : '') + '">' + esc(stateName(c.state)) + '</b>' + (c.why[a] ? '<br><span dir="auto">' + esc(c.why[a]) + '</span>' : ''), c.no ? T.go(c.no) : '']; })) + '<div class="xactions">' + T.btn('controls', 'html', L('Save as a page', 'احفظها صفحة'), 1) + T.btn('controls', 'csv', L('Download CSV', 'نزّل CSV')) + '</div>';
    },
    on: {
      html: function () { var a = T.isAr() ? 1 : 0, b = getBrand(), t = L('Controls check', 'مراجعة الضوابط'); T.save(T.page(t, '<h1>' + esc(t) + '</h1><p class="sub"><bdi>' + esc([b.company, App.state.name].filter(Boolean).join(' · ')) + '</bdi></p>' + T.ptable([L('Control', 'الضابط'), L('Reference', 'المرجع'), L('In this capture', 'في الملف ده'), L('Packet', 'الحزمة')], controls().map(function (c) { return [c.t[a], { h: T.ltr(c.ref) }, { h: '<b class="' + (c.state === 'bad' ? 'high' : '') + '">' + esc(stateName(c.state)) + '</b><br>' + esc(c.why[a]) }, c.no || '']; })) + '<p class="sub">' + esc(L('Evidence from one capture. Not an audit and not a certificate.', 'أدلة من ملف واحد. مش تدقيق ومش شهادة.')) + '</p>'), 'text/html;charset=utf-8', T.base() + '-controls.html'); },
      csv: function () { T.save(T.csv(['control', 'reference', 'state', 'detail', 'packet'], controls().map(function (c) { return [c.t[0], c.ref, { bad: 'problem seen', ok: 'nothing against it here', none: 'not covered' }[c.state], c.why[0], c.no || '']; })), 'text/csv;charset=utf-8', T.base() + '-controls.csv'); }
    }, list: controls });

  /* ---- 5. team kit ---- */
  function saved() { return window.TabSharkExtras && window.TabSharkExtras.SavedFilters; }
  function kit() { var F = saved(); return { kind: 'tabshark-team-kit', v: 1, made: new Date().toISOString(), brand: getBrand(), zones: getZones(), assets: assets(), baseline: T.load(K.base, null), rules: T.load(K.rules, []), filters: F ? F.load() : [] }; }
  function works(f) { try { return !!App.compileFilter(f); } catch (e) { return false; } }
  /* a kit is a file from someone else: every part is checked, and what does not fit is left out */
  function take(text) {
    var j; try { j = JSON.parse(text); } catch (e) { return null; } if (!j || j.kind !== 'tabshark-team-kit' || j.v !== 1) return null;
    var got = { rules: 0, filters: 0, assets: 0, zones: 0, baseline: 0, brand: 0 };
    if (j.zones && typeof j.zones.zones === 'string' && j.zones.zones.trim()) { var z = { zones: str(j.zones.zones, 8000), rules: str(j.zones.rules, 8000) }; if (!parse(z.zones, z.rules).err && T.store(K.zones, z)) got.zones = 1; }
    if (Array.isArray(j.assets) && j.assets.length) { var l = j.assets.slice(0, 2000).map(function (a) { return a && norm(a.id) ? { id: norm(a.id), name: str(a.name, 80), owner: str(a.owner, 80), dept: str(a.dept, 80) } : null; }).filter(Boolean); if (l.length && T.store(K.assets, l)) got.assets = l.length; }
    if (Array.isArray(j.rules)) { var have = T.load(K.rules, []); if (!Array.isArray(have)) have = []; j.rules.forEach(function (r) { if (!r || typeof r.name !== 'string' || typeof r.filter !== 'string' || !(r.min >= 1) || have.length >= 40 || !works(r.filter) || have.some(function (x) { return x && x.filter === r.filter && x.min === Math.floor(r.min); })) return; have.push({ name: str(r.name, 60), filter: str(r.filter, 500), min: Math.floor(r.min) }); got.rules++; }); T.store(K.rules, have); }
    var F = saved(); if (F && Array.isArray(j.filters)) j.filters.slice(0, 50).reverse().forEach(function (f) { if (typeof f === 'string' && f.length <= 500 && works(f) && F.load().indexOf(f) < 0) { F.add(f); got.filters++; } });
    var b = j.baseline, arr = function (x, n) { return Array.isArray(x) ? x.filter(function (y) { return typeof y === 'string' && y.length < 260; }).slice(0, n) : []; };
    if (b && Array.isArray(b.devices) && Array.isArray(b.rates) && T.store(K.base, { n: Math.max(1, Math.floor(b.n) || 1), devices: arr(b.devices, 3000), names: arr(b.names, 3000), services: arr(b.services, 3000), files: arr(b.files, 50), rates: b.rates.filter(function (x) { return typeof x === 'number' && isFinite(x); }).slice(-50), at: Date.now() })) got.baseline = 1;
    if (j.brand && typeof j.brand === 'object' && j.brand.company) { var me = getBrand(), nb = { company: str(j.brand.company, 200), dept: str(j.brand.dept, 200), title: str(j.brand.title, 200), by: me.by || '', mark: /^(internal|confidential|restricted)$/.test(j.brand.mark) ? j.brand.mark : '', summary: '', logo: /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(j.brand.logo || '') && j.brand.logo.length < 450000 ? j.brand.logo : '' }; if (T.store(K.brand, nb)) { brand = nb; got.brand = 1; } }
    return got;
  }
  T.define({ id: 'teamkit', group: 'team', capture: false, n: ['Team kit', 'حقيبة الفريق'], about: ['One file with your zones, asset register, watch rules, saved filters, report details and the normal picture of the network. A colleague opens it and has the same setup.', 'ملف واحد فيه مناطقك وسجل الأجهزة وقواعد المراقبة والفلاتر المحفوظة وبيانات التقرير والطبيعي في الشبكة. زميلك يفتحه يبقى عنده نفس الإعداد.'],
    draw: function () {
      var k = kit(), y = function (v) { return v ? '<span class="pt-ok">' + esc(L('Yes', 'موجود')) + '</span>' : esc(L('Empty', 'فاضي')); };
      return T.table([L('Part', 'الجزء'), L('On this device', 'على الجهاز ده')], [[esc(L('Zones', 'المناطق')), y(k.zones.zones.trim())], [esc(L('Asset register', 'سجل الأجهزة')), String(k.assets.length)], [esc(L('Watch rules', 'قواعد المراقبة')), String((k.rules || []).length)], [esc(L('Saved filters', 'الفلاتر المحفوظة')), String(k.filters.length)], [esc(L('Report details', 'بيانات التقرير')), y(k.brand.company)], [esc(L('What is normal here', 'الطبيعي في الشبكة')), y(k.baseline)]]) +
        '<div class="xactions">' + T.btn('teamkit', 'save', L('Save the team kit', 'احفظ حقيبة الفريق'), 1) + T.btn('teamkit', 'open', L('Open a team kit', 'افتح حقيبة فريق')) + '</div><p class="note">' + esc(L('Opening a kit replaces the zones, the register, the report details and the normal picture. Rules and filters are added to yours. The file names your devices, so share it only inside the company.', 'فتح الحقيبة بيبدّل المناطق والسجل وبيانات التقرير والطبيعي. القواعد والفلاتر بتتضاف على اللي عندك. الملف فيه أسماء أجهزتك، فشاركه جوه الشركة بس.')) + '</p>';
    },
    on: {
      save: function () { T.save(JSON.stringify(kit(), null, 1), 'application/json', 'tabshark-team-kit.json'); },
      open: function () { pickFile('.json,application/json', 3145728, function (f) { f.text().then(function (t) { var g = take(t); App.toast(g ? L('Team kit opened: ' + g.rules + ' rules and ' + g.filters + ' filters added, ' + g.assets + ' devices loaded.', 'الحقيبة اتفتحت: اتضاف ' + g.rules + ' قاعدة و' + g.filters + ' فلتر، واتحمل ' + g.assets + ' جهاز.') : L('This is not a TabShark team kit.', 'الملف ده مش حقيبة فريق من TabShark.')); T.redraw('teamkit'); }); }); }
    }, kit: kit, take: take });
})();
