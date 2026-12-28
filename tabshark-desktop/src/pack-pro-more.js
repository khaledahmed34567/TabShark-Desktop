/* Eight more tools of the Pro plan: a list of bad addresses against the capture, detection rules, triage of the
   findings, the least a firewall has to allow, where the time went, service levels, names that imitate other
   names, and the command for the next capture. All of it is worked out on this device. */
(function () {
  'use strict';
  var T = window.TabSharkPlanTools, App = window.TabSharkInternals, N = window.TabSharkNames; if (!T || !N) return;
  var L = T.L, esc = T.esc;
  var IP4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/, NAME = /^(?=.{1,253}$)(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z][a-z0-9-]{0,62}$/i;
  function isIp6(s) { if (!/^[0-9a-f:]+$/i.test(s) || s.indexOf(':') < 0) return false; try { return !!new URL('http://[' + s + ']/').hostname; } catch (e) { return false; } }
  function num(ip) { return ip.split('.').reduce(function (n, x) { return n * 256 + +x; }, 0); }
  function filterIp(ip) { return (ip.indexOf(':') >= 0 ? 'ipv6.addr == ' : 'ip.addr == ') + ip; }
  function code(t) { return '<pre class="pt-code">' + esc(t) + '</pre><button class="mini" type="button" data-copy="' + esc(t) + '">' + esc(L('Copy', 'انسخ')) + '</button>'; }

  /* ---- 1. a list of bad addresses, names and JA3 hashes against the capture ---- */
  var IK = 'tabshark.iocs.v1';
  /* reports break addresses on purpose so nobody clicks them: evil[.]com, hxxp://, 1.2.3[.]4 */
  function parse(text) {
    var out = { ip: [], net: [], name: [], hash: [], other: 0 }, have = {};
    String(text || '').split(/\r?\n/).forEach(function (line) {
      line = line.replace(/#.*$/, '').replace(/\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\)/gi, '.').replace(/\[:\]/g, ':').replace(/hxxp/gi, 'http').replace(/\[:\/\/\]/g, '://');
      line.split(/[\s,;|"'<>]+/).forEach(function (w) {
        w = w.trim().toLowerCase().replace(/^\*\./, ''); if (!w) return;
        var u = /^[a-z]+:\/\/([^/?#]+)/.exec(w); if (u) w = u[1].replace(/^.*@/, ''); else w = w.replace(/^([a-z0-9.-]+\.[a-z]{2,})\/.*$/, '$1');
        w = w.replace(/^([^:]+):\d+$/, '$1').replace(/^\[|\]$/g, '').replace(/\.$/, '');
        if (have[w]) return; have[w] = 1;
        var c = /^([\d.]+)\/(\d{1,2})$/.exec(w);
        if (IP4.test(w) || isIp6(w)) out.ip.push(w); else if (c && IP4.test(c[1]) && +c[2] >= 1 && +c[2] <= 32) out.net.push([num(c[1]), +c[2], w]); else if (/^[0-9a-f]{32}$/.test(w)) out.hash.push(w); else if (NAME.test(w)) out.name.push(w); else if (/^[0-9a-f]{40}$|^[0-9a-f]{64}$|\d/.test(w)) out.other++;
      });
    });
    return out;
  }
  function matches(text) {
    var l = parse(text), f = T.facts(), out = [], ips = {};
    [f.out, f.hosts].forEach(function (o) { Object.keys(o).forEach(function (k) { ips[k] = o[k]; }); });
    var flat = {}; Object.keys(ips).forEach(function (k) { flat[k.toLowerCase()] = ips[k]; });
    l.ip.forEach(function (x) { var h = flat[x]; if (h) out.push({ kind: 'ip', ioc: x, what: h.ip, n: h.n, first: h.first, f: filterIp(h.ip) }); });
    l.net.forEach(function (c) { var s = Math.pow(2, 32 - c[1]); Object.keys(ips).forEach(function (k) { if (IP4.test(k) && Math.floor(num(k) / s) === Math.floor(c[0] / s)) out.push({ kind: 'ip', ioc: c[2], what: k, n: ips[k].n, first: ips[k].first, f: filterIp(k) }); }); });
    l.name.forEach(function (x) { Object.keys(f.names).forEach(function (k) { if (k === x || k.slice(-x.length - 1) === '.' + x) out.push({ kind: 'name', ioc: x, what: k, n: f.names[k].n, first: f.names[k].first, f: '' }); }); });
    l.hash.forEach(function (x) { var j = f.ja3[x]; if (j) out.push({ kind: 'ja3', ioc: x, what: j.sni ? x + ' (' + j.sni + ')' : x, n: j.n, first: j.first, f: '' }); });
    return { list: l, hits: out.sort(function (a, b) { return a.first - b.first; }) };
  }
  var iocs = null;
  function kindName(k) { return { ip: L('Address', 'عنوان'), name: L('Name', 'اسم'), ja3: 'JA3' }[k]; }
  T.define({ id: 'iocmatch', group: 'pro', n: ['Match a threat list', 'مطابقة قايمة تهديدات'], about: ['Paste the addresses, ranges, names and JA3 hashes from a threat report, broken up like evil[.]com or not. It says which of them are in this capture, and the list is kept for the next one.', 'الصق العناوين والنطاقات والأسماء وبصمات JA3 من تقرير تهديدات، حتى لو مكتوبة evil[.]com. هيقولك مين منهم في الملف ده، والقايمة بتتحفظ للملف اللي بعده.'],
    draw: function () {
      if (iocs === null) iocs = T.load(IK, ''); var r = String(iocs).trim() ? matches(iocs) : null, n = r ? r.list.ip.length + r.list.net.length + r.list.name.length + r.list.hash.length : 0;
      return '<div class="pt-form">' + T.field('l', L('The list, in any shape', 'القايمة، بأي شكل'), iocs, { rows: 7, dir: 'ltr' }) + '</div><div class="xactions">' + T.btn('iocmatch', 'go', L('Match', 'طابق'), 1) + (r && r.hits.length ? T.btn('iocmatch', 'csv', L('Download CSV', 'نزّل CSV')) : '') + '</div>' +
        (!r ? '' : !n ? '<p class="pt-bad">' + esc(L('There is no address, name or JA3 hash in this text.', 'مفيش عنوان ولا اسم ولا بصمة JA3 في النص ده.')) + '</p>' : '<p role="status">' + (r.hits.length ? '<b class="pt-bad">' + esc(L('Found here: ' + r.hits.length + '.', 'موجود هنا: ' + r.hits.length + '.')) + '</b> ' : '<b class="pt-ok">' + esc(L('None of them is in this capture.', 'ولا واحد منهم في الملف ده.')) + '</b> ') + esc(L('Looked for ' + n + '.' + (r.list.other ? ' Skipped ' + r.list.other + ' that a capture cannot show, such as file hashes.' : ''), 'اتدوّر على ' + n + '.' + (r.list.other ? ' و' + r.list.other + ' مش بيبانوا في ملف التقاط، زي بصمات الملفات.' : ''))) + '</p>' +
          (r.hits.length ? T.table([L('Kind', 'النوع'), L('On the list', 'في القايمة'), L('In the capture', 'في الملف'), L('Times', 'المرات'), L('First packet', 'أول حزمة'), ''], r.hits.map(function (x) { return [esc(kindName(x.kind)), T.ltr(x.ioc), T.ltr(x.what), x.n, T.go(x.first), x.f ? T.show(x.f) : '']; })) : ''));
    },
    on: { go: function (b, h) { iocs = T.read(h).l.slice(0, 400000); T.store(IK, iocs); T.redraw('iocmatch', '[data-pa$=":go"]'); }, csv: function () { T.save(T.csv(['kind', 'on the list', 'in the capture', 'times', 'first packet'], matches(iocs).hits.map(function (x) { return [x.kind, x.ioc, x.what, x.n, x.first]; })), 'text/csv;charset=utf-8', T.base() + '-matches.csv'); } }, parse: parse, matches: matches });

  /* ---- 2. detection rules ---- */
  var det = { l: '', kind: 'suricata', sid: '1000001', name: '' };
  function detect(o) {
    var l = parse(o.l), sid = /^\d{1,9}$/.test(o.sid) && +o.sid > 0 ? +o.sid : 1000001, title = String(o.name || '').replace(/[^\w .,()-]/g, ' ').trim().slice(0, 60) || 'TabShark indicator', out = [], id = function () { return 'sid:' + sid++ + '; rev:1;'; };
    var ips = l.ip.concat(l.net.map(function (x) { return x[2]; }));
    if (!ips.length && !l.name.length && !l.hash.length) return '';
    if (o.kind === 'suricata') {
      ips.forEach(function (x) { var a = x.indexOf(':') >= 0 ? '[' + x + ']' : x; out.push('alert ip $HOME_NET any -> ' + a + ' any (msg:"' + title + ' - address ' + x.replace(/:/g, '.') + '"; classtype:trojan-activity; ' + id() + ')'); });
      l.name.forEach(function (x) { ['dns', 'tls'].forEach(function (p) { out.push('alert ' + p + ' $HOME_NET any -> any any (msg:"' + title + ' - ' + p.toUpperCase() + ' ' + x + '"; ' + (p === 'dns' ? 'dns.query' : 'tls.sni') + '; dotprefix; content:".' + x + '"; nocase; endswith; classtype:trojan-activity; ' + id() + ')'); }); });
      l.hash.forEach(function (x) { out.push('alert tls $HOME_NET any -> any any (msg:"' + title + ' - JA3 ' + x.slice(0, 8) + '"; ja3.hash; content:"' + x + '"; classtype:trojan-activity; ' + id() + ')'); });
      return out.join('\n') + '\n';
    }
    if (o.kind === 'zeek') {
      out.push('#fields\tindicator\tindicator_type\tmeta.source\tmeta.desc');
      l.ip.forEach(function (x) { out.push([x, 'Intel::ADDR', 'TabShark', title].join('\t')); }); l.net.forEach(function (x) { out.push([x[2], 'Intel::SUBNET', 'TabShark', title].join('\t')); }); l.name.forEach(function (x) { out.push([x, 'Intel::DOMAIN', 'TabShark', title].join('\t')); });
      return out.join('\n') + '\n';
    }
    var uuid = function (s) { var h = ''; for (var r = 0; r < 4; r++) { var v = 2166136261 ^ r * 7919; for (var i = 0; i < s.length; i++) v = Math.imul(v ^ s.charCodeAt(i), 16777619); h += ('0000000' + (v >>> 0).toString(16)).slice(-8); } return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-a' + h.slice(17, 20) + '-' + h.slice(20, 32); };
    var head = function (t, cat, x) { return 'title: ' + t + '\nid: ' + uuid(t + x) + '\nstatus: experimental\ndescription: Made with TabShark from a list of indicators\nlogsource:\n  category: ' + cat + '\ndetection:\n  selection:\n'; }, tail = '  condition: selection\nfalsepositives:\n  - Unknown\nlevel: high\n';
    if (l.name.length) out.push(head(title + ' DNS', 'dns', l.name.join()) + '    query|endswith:\n' + l.name.map(function (x) { return "      - '." + x + "'\n"; }).join('') + '  exact:\n    query:\n' + l.name.map(function (x) { return "      - '" + x + "'\n"; }).join('') + tail.replace('condition: selection', 'condition: selection or exact'));
    if (ips.length) out.push(head(title + ' address', 'firewall', ips.join()) + '    dst_ip' + (l.net.length ? '|cidr' : '') + ':\n' + ips.map(function (x) { return "      - '" + x + (l.net.length && x.indexOf('/') < 0 ? (x.indexOf(':') >= 0 ? '/128' : '/32') : '') + "'\n"; }).join('') + tail);
    return out.join('---\n');
  }
  T.define({ id: 'detectrules', group: 'pro', capture: false, n: ['Detection rules', 'قواعد كشف'], about: ['Turns addresses, names and JA3 hashes into rules for Suricata, Zeek or Sigma, ready for a sensor or a SIEM. Test them on your own traffic before you rely on them.', 'بيحوّل العناوين والأسماء وبصمات JA3 لقواعد Suricata أو Zeek أو Sigma جاهزة لجهاز المراقبة أو الـSIEM. جرّبها على حركة شبكتك قبل ما تعتمد عليها.'],
    draw: function () {
      var t = det.l.trim() ? detect(det) : '', l = parse(det.l), left = det.kind === 'suricata' ? 0 : l.hash.length;
      return '<div class="pt-form">' + T.field('l', L('Addresses, names or JA3 hashes', 'عناوين أو أسماء أو بصمات JA3'), det.l, { rows: 5, dir: 'ltr' }) + T.field('kind', L('For', 'لـ'), det.kind, { opts: [['suricata', 'Suricata'], ['zeek', 'Zeek (intel)'], ['sigma', 'Sigma']] }) + T.field('sid', L('First rule number (Suricata)', 'رقم أول قاعدة (Suricata)'), det.sid, { dir: 'ltr', max: 9 }) + T.field('name', L('Name of the rules, in English', 'اسم القواعد بالإنجليزي'), det.name, { dir: 'ltr', max: 60, wide: 1 }) + '</div><div class="xactions">' + T.btn('detectrules', 'go', L('Write the rules', 'اكتب القواعد'), 1) + (T.load(IK, '') && T.packets().length ? T.btn('detectrules', 'hits', L('Use what matched in this capture', 'خد اللي اتطابق في الملف ده')) : '') + (t ? T.btn('detectrules', 'save', L('Save the file', 'احفظ الملف')) : '') + '</div>' +
        (det.l.trim() ? t ? code(t) + (left ? '<p class="note">' + esc(L('JA3 hashes are written for Suricata only: ' + left + ' left out here.', 'بصمات JA3 بتتكتب لـSuricata بس: ' + left + ' مش موجودين هنا.')) + '</p>' : '') : '<p class="pt-bad">' + esc(L('There is nothing here to write a rule for.', 'مفيش حاجة هنا تتكتب لها قاعدة.')) + '</p>' : '');
    },
    on: {
      go: function (b, h) { det = T.read(h); T.redraw('detectrules', '[data-pa$=":go"]'); },
      hits: function (b, h) { det = T.read(h); var l = matches(T.load(IK, '')).hits.map(function (x) { return x.ioc; }).filter(function (x, i, a) { return a.indexOf(x) === i; }); if (!l.length) return App.toast(L('Nothing on your list is in this capture.', 'مفيش حاجة من قايمتك في الملف ده.')); det.l = l.join('\n'); T.redraw('detectrules', '[data-pa$=":go"]'); },
      save: function () { T.save(detect(det), 'text/plain;charset=utf-8', { suricata: 'tabshark.rules', zeek: 'tabshark-intel.dat', sigma: 'tabshark-sigma.yml' }[det.kind]); }
    }, detect: detect });

  /* ---- 3. triage: a decision and a reason for every finding ---- */
  var TK = 'tabshark.triage.v1', SAY = [['', 'Not looked at', 'لسه'], ['real', 'Real', 'حقيقي'], ['false', 'False alarm', 'إنذار غلط'], ['more', 'Needs more', 'محتاج مراجعة']];
  function sayName(v) { var s = SAY.filter(function (x) { return x[0] === v; })[0] || SAY[0]; return L(s[1], s[2]); }
  function fileKey() { return (App.state.name || '') + '|' + T.packets().length + '|' + T.facts().bytes; }
  function rows() {
    var all = T.load(TK, {}), mine = (all[fileKey()] || {}).v || {}, seen = {};
    return T.facts().findings.map(function (x) { var k = (x.id || '') + '|' + ((x.t && x.t.en) || ''); seen[k] = (seen[k] || 0) + 1; k += '#' + seen[k]; var o = mine[k] || {}; return { k: k, f: x, say: o.s || '', why: o.w || '' }; });
  }
  function put(k, o) {
    var all = T.load(TK, {}), id = fileKey(), e = all[id] || { v: {} }; e.at = Date.now(); e.v[k] = o; all[id] = e;
    var ids = Object.keys(all).sort(function (a, b) { return all[b].at - all[a].at; }); ids.slice(40).forEach(function (x) { delete all[x]; }); T.store(TK, all);
  }
  T.define({ id: 'triage', group: 'pro', n: ['Triage board', 'لوحة الفرز'], about: ['Go through the findings one by one: real, false alarm or needs more, each with your reason. It is kept for this capture and becomes a report.', 'امشي على النتايج واحدة واحدة: حقيقي أو إنذار غلط أو محتاج مراجعة، ومع كل قرار سببه. القرارات بتتحفظ للملف ده وبتطلع تقرير.'],
    draw: function () {
      var l = rows(), n = l.filter(function (x) { return x.say; }).length; if (!l.length) return '<p class="pt-ok">' + esc(L('There are no findings in this capture to go through.', 'مفيش نتايج في الملف ده تتراجع.')) + '</p>';
      return '<p class="note">' + esc(L('Decided: ' + n + ' of ' + l.length, 'اتقرر: ' + n + ' من ' + l.length)) + '</p><div class="qz-bar"><i style="width:' + Math.round(n / l.length * 100) + '%"></i></div>' + l.map(function (x, i) {
        return '<div class="pt-tri s-' + (x.say || 'none') + '"><div><b dir="auto">' + esc(T.say(x.f.t)) + '</b> <span class="' + (/critical|high/.test(x.f.sev) ? 'pt-bad' : '') + '">' + esc(T.sevName(x.f.sev)) + '</span> ' + T.go(x.f.pkts[0]) + '</div><select data-pa="triage:say" data-i="' + i + '" aria-label="' + esc(L('Decision', 'القرار')) + '">' + SAY.map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === x.say ? ' selected' : '') + '>' + esc(L(s[1], s[2])) + '</option>'; }).join('') + '</select><input type="text" dir="auto" maxlength="300" data-pa="triage:why" data-i="' + i + '" value="' + esc(x.why) + '" placeholder="' + esc(L('Your reason', 'السبب')) + '" aria-label="' + esc(L('Your reason', 'السبب')) + '"></div>'; }).join('') + '<div class="xactions">' + T.btn('triage', 'save', L('Save the report', 'احفظ التقرير'), 1) + T.btn('triage', 'csv', L('Download CSV', 'نزّل CSV')) + '</div>';
    },
    on: {
      say: function (b) { var i = b.getAttribute('data-i'), x = rows()[i]; put(x.k, { s: b.value, w: x.why }); T.redraw('triage', 'select[data-i="' + i + '"]'); },
      why: function (b) { var x = rows()[b.getAttribute('data-i')]; put(x.k, { s: x.say, w: b.value.trim() }); },
      csv: function () { T.save(T.csv(['finding', 'severity', 'decision', 'reason', 'first packet'], rows().map(function (x) { return [T.say(x.f.t), x.f.sev, x.say, x.why, x.f.pkts[0]]; })), 'text/csv;charset=utf-8', T.base() + '-triage.csv'); },
      save: function () { var l = rows(); T.save(T.page(L('Triage report', 'تقرير الفرز'), '<h1>' + esc(L('Triage report', 'تقرير الفرز')) + '</h1><p class="sub">' + esc(L('File: ', 'الملف: ')) + '<bdi>' + esc(App.state.name || '') + '</bdi></p><div class="big">' + ['real', 'more', 'false', ''].map(function (s) { return '<div><b>' + l.filter(function (x) { return x.say === s; }).length + '</b>' + esc(sayName(s)) + '</div>'; }).join('') + '</div>' + T.ptable([L('Finding', 'النتيجة'), L('Severity', 'الخطورة'), L('Decision', 'القرار'), L('Reason', 'السبب'), L('Packet', 'الحزمة')], l.map(function (x) { return [T.say(x.f.t), { h: '<span class="' + esc(x.f.sev) + '">' + esc(T.sevName(x.f.sev)) + '</span>' }, sayName(x.say), x.why, x.f.pkts[0]]; }))), 'text/html;charset=utf-8', T.base() + '-triage.html'); }
    }, rows: rows });

  /* ---- 4. the least a firewall has to allow ---- */
  var al = { host: '', plat: 'nft' };
  function needs(host) {
    var by = {}; T.values(T.facts().pairs).forEach(function (p) { if (p.src !== host || T.group(p.dst)) return; var k = p.l4 + ' ' + p.port; (by[k] || (by[k] = { l4: p.l4.toLowerCase(), port: p.port, to: [], n: 0, first: p.first })).to.push(p.dst); by[k].n += p.n; });
    return T.values(by).sort(function (a, b) { return b.n - a.n; });
  }
  function allow(host, plat) {
    var l = needs(host), six = host.indexOf(':') >= 0, out = [], many = function (x) { return x.to.length > 12; }; if (!l.length) return '';
    /* a service reached at many addresses is allowed to any address: those change every day */
    if (plat === 'nft') {
      out.push('table inet tabshark_allow {', '  chain forward {', '    type filter hook forward priority 0; policy accept;', '    ct state established,related accept');
      l.forEach(function (x) { out.push('    ' + (six ? 'ip6' : 'ip') + ' saddr ' + host + (many(x) ? '' : ' ' + (six ? 'ip6' : 'ip') + ' daddr { ' + x.to.join(', ') + ' }') + ' ' + x.l4 + ' dport ' + x.port + ' accept'); });
      out.push('    ' + (six ? 'ip6' : 'ip') + ' saddr ' + host + ' log prefix "tabshark-deny " drop', '  }', '}');
    } else if (plat === 'ipt') {
      var c = six ? 'ip6tables' : 'iptables'; out.push(c + ' -N TS-ALLOW', c + ' -A TS-ALLOW -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT');
      l.forEach(function (x) { (many(x) ? [''] : x.to).forEach(function (d) { out.push(c + ' -A TS-ALLOW -p ' + x.l4 + (d ? ' -d ' + d : '') + ' --dport ' + x.port + ' -j ACCEPT'); }); });
      out.push(c + ' -A TS-ALLOW -j LOG --log-prefix "tabshark-deny "', c + ' -A TS-ALLOW -j DROP', c + ' -I FORWARD -s ' + host + ' -j TS-ALLOW');
    } else if (plat === 'cisco') {
      out.push((six ? 'ipv6 access-list' : 'ip access-list extended') + ' TABSHARK-ALLOW'); l.forEach(function (x) { (many(x) ? ['any'] : x.to).forEach(function (d) { out.push(' permit ' + x.l4 + ' host ' + host + ' ' + (d === 'any' ? 'any' : 'host ' + d) + ' eq ' + x.port); }); });
      out.push(' deny ' + (six ? 'ipv6' : 'ip') + ' host ' + host + ' any log', ' permit ' + (six ? 'ipv6' : 'ip') + ' any any');
    } else {
      var m = '/' + (six ? 'ipv6' : 'ip') + ' firewall filter add chain=forward src-address=' + host + ' '; out.push(m + 'connection-state=established,related action=accept comment="tabshark-allow"');
      l.forEach(function (x) { (many(x) ? [''] : x.to).forEach(function (d) { out.push(m + (d ? 'dst-address=' + d + ' ' : '') + 'protocol=' + x.l4 + ' dst-port=' + x.port + ' action=accept comment="tabshark-allow"'); }); }); out.push(m + 'action=drop log=yes comment="tabshark-allow"');
    }
    return out.join('\n') + '\n';
  }
  T.define({ id: 'allowlist', group: 'pro', n: ['Allow only what is used', 'السماح للمستخدم فعلًا بس'], about: ['Pick a device and get firewall rules that allow only the services it used in this capture, and log the rest. A short capture misses things, so use one that covers a full working day.', 'اختار جهاز وخد قواعد جدار ناري بتسمح للخدمات اللي استخدمها في الملف ده بس، وبتسجّل الباقي. الملف القصير بيفوّت حاجات، فاستخدم ملف فيه يوم شغل كامل.'],
    draw: function () {
      var hs = T.values(T.facts().hosts).map(function (h) { return { ip: h.ip, n: needs(h.ip).length }; }).filter(function (h) { return h.n; }).sort(function (a, b) { return b.n - a.n; });
      if (!hs.length) return '<p class="note">' + esc(L('No device inside the network opens a connection in this capture.', 'مفيش جهاز جوه الشبكة بيفتح اتصال في الملف ده.')) + '</p>';
      if (!hs.some(function (h) { return h.ip === al.host; })) al.host = hs[0].ip; var l = needs(al.host);
      return '<div class="pt-form">' + pick('host', L('Device', 'الجهاز'), al.host, hs.map(function (h) { return [h.ip, h.ip]; })) + pick('plat', L('Firewall', 'الجدار الناري'), al.plat, [['nft', 'Linux (nftables)'], ['ipt', 'Linux (iptables)'], ['cisco', 'Cisco IOS'], ['mt', 'MikroTik']]) + '</div>' + T.table([L('Service', 'الخدمة'), L('Goes to', 'رايح لـ'), L('Connections', 'الاتصالات'), L('First packet', 'أول حزمة')], l.map(function (x) { return [T.ltr(x.l4.toUpperCase() + ' ' + x.port), x.to.length > 3 ? esc(L(x.to.length + ' addresses', x.to.length + ' عنوان')) : x.to.map(T.ltr).join('<br>'), x.n, T.go(x.first)]; })) + code(allow(al.host, al.plat)) +
        '<p class="note">' + esc(L('TabShark changes nothing on your network. Read the rules, try them outside working hours, and look at the log before you leave them on.', 'تابشارك مش بيغيّر حاجة في شبكتك. اقرا القواعد، وجرّبها بره وقت الشغل، وبص على السجل قبل ما تسيبها شغالة.')) + '</p>';
    },
    on: { host: function (b) { al.host = b.value; T.redraw('allowlist', 'select'); }, plat: function (b) { al.plat = b.value; T.redraw('allowlist', '[data-pa$=":plat"]'); } }, allow: allow, needs: needs });
  function pick(k, label, v, opts) { return '<label class="xfield"><span>' + esc(label) + '</span><select data-pa="allowlist:' + k + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }

  /* ---- 5. where the time went: the network, the server, or the download ---- */
  function conns() {
    var by = {}, out = [];
    T.packets().forEach(function (p) {
      var m = p.m; if (!m.tcp) return; var a = m.ipSrc + ' ' + m.sp, b = m.ipDst + ' ' + m.dp, k = a + '>' + b, r = b + '>' + a;
      if (T.bare(m)) { if (!by[k] || by[k].sa !== undefined) { by[k] = { c: m.ipSrc, s: m.ipDst, port: m.dp, syn: p.rel_t, no: p.no, tries: 1, sni: '', waits: [], bytes: 0 }; out.push(by[k]); } else by[k].tries++; return; }
      var c = by[k], up = true; if (!c) { c = by[r]; up = false; } if (!c) return;
      if (!up && (m.flags & 18) === 18 && c.sa === undefined) { c.sa = p.rel_t; return; }
      if (m.flags & 4) { c.rst = 1; if (c.sa === undefined && !up) c.refused = 1; }
      if (up && c.sa !== undefined && c.est === undefined) c.est = p.rel_t;
      if (m.sni) c.sni = m.sni; else if (m.host && !c.sni) c.sni = m.host;
      if (!m.tcp.len) return;
      if (up) { if (c.ask === undefined || c.ans) { c.ask = p.rel_t; c.ans = 0; } c.first = c.first === undefined ? p.rel_t : c.first; }
      else { c.bytes += m.tcp.len; if (c.ask !== undefined && !c.ans) { c.waits.push(p.rel_t - c.ask); c.ans = 1; c.from = p.rel_t; c.down = c.down || 0; } if (c.from !== undefined) { c.down += p.rel_t - c.from; c.from = p.rel_t; } }
    });
    return out;
  }
  /* The trip is measured from this side to the server and back, whichever end the capture was taken at. */
  function split() {
    return conns().filter(function (c) { return c.sa !== undefined && c.waits.length; }).map(function (c) {
      var rtt = Math.max(c.sa - c.syn, 0) + (c.est !== undefined ? Math.max(c.est - c.sa, 0) : 0), net = rtt, srv = 0;
      c.waits.forEach(function (w) { var t = Math.min(rtt, w); net += t; srv += w - t; });
      var o = { c: c.c, s: c.s, port: c.port, name: c.sni, no: c.no, rtt: rtt, net: net, srv: srv, down: c.down || 0 }; o.all = o.net + o.srv + o.down; o.why = o.srv >= o.net && o.srv >= o.down ? 'srv' : o.net >= o.down ? 'net' : 'down'; return o;
    }).sort(function (a, b) { return b.all - a.all; });
  }
  function ms(s) { return (s * 1000 < 10 ? (s * 1000).toFixed(1) : Math.round(s * 1000)) + ' ms'; }
  function whyName(w) { return { srv: L('The server', 'السيرفر'), net: L('The network', 'الشبكة'), down: L('The download', 'التنزيل') }[w]; }
  T.define({ id: 'delaysplit', group: 'pro', n: ['Where the time went', 'الوقت راح فين'], about: ['Splits every connection into the trip on the network, the wait for the server and the download, and says which one made it slow.', 'بيقسم كل اتصال لوقت الطريق على الشبكة، وانتظار السيرفر، والتنزيل، وبيقول مين فيهم سبب البطء.'],
    draw: function () {
      var l = split(); if (!l.length) return '<p class="note">' + esc(L('No connection here has its opening and an answer in the capture.', 'مفيش اتصال هنا بدايته ورده موجودين في الملف.')) + '</p>';
      var sum = { net: 0, srv: 0, down: 0 }; l.forEach(function (x) { sum.net += x.net; sum.srv += x.srv; sum.down += x.down; }); var all = sum.net + sum.srv + sum.down || 1, top = ['srv', 'net', 'down'].sort(function (a, b) { return sum[b] - sum[a]; })[0];
      return '<div class="pt-verdict lv1"><b>' + esc(L('Most of the time went to: ', 'أكتر وقت راح لـ: ') + whyName(top)) + '</b><p>' + esc(whyName(top) + ' ' + Math.round(sum[top] / all * 100) + '%') + '</p></div>' + legend() + T.table([L('Connection', 'الاتصال'), L('Total', 'الكل'), L('How it splits', 'التقسيم'), L('Slowest part', 'أبطأ جزء'), ''], l.map(function (x) { return [T.ltr((x.name || x.s) + ':' + x.port) + '<br><small>' + T.ltr(x.c) + '</small>', T.ltr(ms(x.all)), '<div class="pt-split" title="' + esc([ms(x.net), ms(x.srv), ms(x.down)].join(' / ')) + '">' + ['net', 'srv', 'down'].map(function (k) { return '<i class="' + k + '" style="width:' + (x.all ? x[k] / x.all * 100 : 0).toFixed(1) + '%"></i>'; }).join('') + '</div><small>' + T.ltr([ms(x.net), ms(x.srv), ms(x.down)].join(' / ')) + '</small>', esc(whyName(x.why)), T.go(x.no)]; }), 60) + '<div class="xactions">' + T.btn('delaysplit', 'csv', L('Download CSV', 'نزّل CSV'), 1) + '</div>';
    },
    on: { csv: function () { T.save(T.csv(['client', 'server', 'port', 'name', 'network ms', 'server ms', 'download ms', 'total ms', 'slowest', 'first packet'], split().map(function (x) { return [x.c, x.s, x.port, x.name, (x.net * 1e3).toFixed(2), (x.srv * 1e3).toFixed(2), (x.down * 1e3).toFixed(2), (x.all * 1e3).toFixed(2), { srv: 'server', net: 'network', down: 'download' }[x.why], x.no]; })), 'text/csv;charset=utf-8', T.base() + '-delay.csv'); } }, split: split, conns: conns });
  function legend() { return '<p class="pt-leg">' + ['net', 'srv', 'down'].map(function (k) { return '<span><i class="' + k + '"></i>' + esc(whyName(k)) + '</span>'; }).join('') + '</p>'; }

  /* ---- 6. service levels ---- */
  var SK = 'tabshark.levels.v1', lim = null;
  function pct(a, p) { if (!a.length) return null; a = a.slice().sort(function (x, y) { return x - y; }); return a[Math.min(a.length - 1, Math.ceil(p / 100 * a.length) - 1)]; }
  function levels(l) {
    var by = {}; conns().forEach(function (c) { var k = c.s + ' ' + c.port, o = by[k] || (by[k] = { s: c.s, port: c.port, name: '', n: 0, bad: 0, open: [], wait: [], no: c.no }); o.n++; o.name = o.name || c.sni; if (c.sa === undefined) o.bad++; else o.open.push(c.sa - c.syn); o.wait = o.wait.concat(c.waits); });
    return T.values(by).map(function (o) { o.open95 = pct(o.open, 95); o.w50 = pct(o.wait, 50); o.w95 = pct(o.wait, 95); o.w99 = pct(o.wait, 99); o.fail = o.bad / o.n * 100; o.miss = []; if (o.open95 !== null && o.open95 * 1000 > l.open) o.miss.push('open'); if (o.w95 !== null && o.w95 * 1000 > l.wait) o.miss.push('wait'); if (o.fail > l.fail) o.miss.push('fail'); return o; }).sort(function (a, b) { return b.miss.length - a.miss.length || b.n - a.n; });
  }
  function limits() { var v = lim || T.load(SK, null) || {}, ok = function (x, d) { x = parseFloat(x); return x >= 0 && x < 1e6 ? x : d; }; return { open: ok(v.open, 100), wait: ok(v.wait, 500), fail: ok(v.fail, 1) }; }
  T.define({ id: 'slacheck', group: 'pro', n: ['Service levels', 'مستوى الخدمة'], about: ['Set the limits you promise: how fast a service opens, how fast it answers and how often it may fail. Every service in the capture passes or misses them.', 'حدد الحدود اللي بتلتزم بيها: الخدمة تفتح في قد إيه، وترد في قد إيه، ومسموح تفشل قد إيه. كل خدمة في الملف يا تعدّي يا لأ.'],
    draw: function () {
      var m = limits(), l = levels(m), bad = l.filter(function (x) { return x.miss.length; }).length, cell = function (v, on) { return v === null ? '<span class="note">' + esc(L('No data', 'مفيش')) + '</span>' : '<span class="' + (on ? 'pt-bad' : '') + '">' + T.ltr(v) + '</span>'; };
      return '<div class="pt-form">' + T.field('open', L('Opens within (ms)', 'تفتح خلال (ملي ثانية)'), m.open, { dir: 'ltr', enter: 'slacheck:go', max: 8 }) + T.field('wait', L('Answers within (ms)', 'ترد خلال (ملي ثانية)'), m.wait, { dir: 'ltr', enter: 'slacheck:go', max: 8 }) + T.field('fail', L('Connections that may fail (%)', 'اتصالات مسموح تفشل (%)'), m.fail, { dir: 'ltr', enter: 'slacheck:go', max: 6 }) + '</div><div class="xactions">' + T.btn('slacheck', 'go', L('Check', 'راجع'), 1) + (l.length ? T.btn('slacheck', 'csv', L('Download CSV', 'نزّل CSV')) : '') + '</div>' +
        (!l.length ? '<p class="note">' + esc(L('No TCP connection opens in this capture.', 'مفيش اتصال TCP بيتفتح في الملف ده.')) + '</p>' : '<p role="status"><b class="' + (bad ? 'pt-bad' : 'pt-ok') + '">' + esc(bad ? L(bad + ' of ' + l.length + ' services miss a limit.', bad + ' من ' + l.length + ' خدمة خارج الحدود.') : L('Every service is inside the limits.', 'كل الخدمات جوه الحدود.')) + '</b></p>' +
          T.table([L('Service', 'الخدمة'), L('Connections', 'الاتصالات'), L('Opens, 95%', 'الفتح 95%'), L('Answers, 50%', 'الرد 50%'), L('Answers, 95%', 'الرد 95%'), L('Failed', 'فشل'), ''], l.map(function (x) { return [T.ltr((x.name || x.s) + ':' + x.port), x.n, cell(x.open95 === null ? null : ms(x.open95), x.miss.indexOf('open') >= 0), cell(x.w50 === null ? null : ms(x.w50)), cell(x.w95 === null ? null : ms(x.w95), x.miss.indexOf('wait') >= 0), cell(x.fail.toFixed(1) + '%', x.miss.indexOf('fail') >= 0), T.go(x.no)]; })));
    },
    on: { go: function (b, h) { lim = T.read(h); lim = limits(); T.store(SK, lim); T.redraw('slacheck', '[data-pa$=":go"]'); }, csv: function () { var f = function (v) { return v === null ? '' : (v * 1e3).toFixed(2); }; T.save(T.csv(['server', 'port', 'name', 'connections', 'open p95 ms', 'answer p50 ms', 'answer p95 ms', 'answer p99 ms', 'failed %', 'missed'], levels(limits()).map(function (x) { return [x.s, x.port, x.name, x.n, f(x.open95), f(x.w50), f(x.w95), f(x.w99), x.fail.toFixed(2), x.miss.join(' ')]; })), 'text/csv;charset=utf-8', T.base() + '-levels.csv'); } }, levels: levels, pct: pct });

  /* ---- 7. names that imitate other names ---- */
  var LK = 'tabshark.brands.v1', mine = null;
  function brands() { if (mine === null) mine = T.load(LK, ''); return String(mine).toLowerCase().split(/[\s,;]+/).filter(function (x) { return NAME.test(x); }).slice(0, 200); }
  function odd(n) { var s = N.label(n), v = (s.match(/[aeiouy]/g) || []).length, d = (s.match(/\d/g) || []).length, f = {}; for (var i = 0; i < s.length; i++) f[s[i]] = (f[s[i]] || 0) + 1; var h = 0; Object.keys(f).forEach(function (k) { var p = f[k] / s.length; h -= p * Math.log(p) / Math.LN2; }); return s.length >= 12 && s.indexOf('-') < 0 && h > 3.2 && (v / s.length < 0.22 || (d >= 3 && d / s.length > 0.25)); }
  function fakes() {
    var list = brands().concat(N.known), f = T.facts(), out = [], own = {}; list.forEach(function (x) { own[N.owned(x)] = 1; });
    T.values(f.names).forEach(function (n) {
      if (own[N.owned(n.name)]) return; var hit = null;
      list.some(function (b) { var w = N.like(n.name, b); if (w && w !== 'end') hit = { why: w, as: b }; return !!hit; });
      if (!hit && /(^|\.)xn--/.test(n.name)) hit = { why: 'puny', as: '' }; if (!hit && odd(n.name)) hit = { why: 'odd', as: '' };
      if (hit) out.push({ name: n.name, own: N.owned(n.name), why: hit.why, as: hit.as, n: n.n, first: n.first });
    });
    return out.sort(function (a, b) { return a.first - b.first; });
  }
  function whyFake(x) { return { eye: L('Looks the same as ', 'شكله زي ') + x.as, near: L('One letter away from ', 'فرق حرف واحد عن ') + x.as, inside: L('Uses the name of ', 'مستخدم اسم ') + x.as, puny: L('Letters from another alphabet', 'حروف من لغة تانية'), odd: L('Reads like random letters', 'حروف شكلها عشوائي') }[x.why]; }
  T.define({ id: 'lookalikes', group: 'pro', n: ['Names in disguise', 'أسماء متنكرة'], about: ['Finds names in the capture that imitate a known site or yours, use letters from another alphabet, or read like random letters. A match is a lead to check, not proof.', 'بيطلع الأسماء اللي بتقلّد موقع معروف أو موقعك، أو فيها حروف من لغة تانية، أو شكلها حروف عشوائية. النتيجة بداية بحث مش دليل.'],
    draw: function () {
      var b = brands(), l = fakes();
      return '<div class="pt-form">' + T.field('b', L('Your own names, one on each line', 'أسماء مواقعك، كل اسم في سطر'), mine, { rows: 3, dir: 'ltr' }) + '</div><div class="xactions">' + T.btn('lookalikes', 'go', L('Look', 'دوّر'), 1) + (l.length ? T.btn('lookalikes', 'csv', L('Download CSV', 'نزّل CSV')) : '') + '<span class="note">' + esc(L('Compared with ' + (b.length + N.known.length) + ' names.', 'المقارنة مع ' + (b.length + N.known.length) + ' اسم.')) + '</span></div>' +
        (l.length ? T.table([L('Name', 'الاسم'), L('Why', 'السبب'), L('Times', 'المرات'), L('First packet', 'أول حزمة')], l.map(function (x) { return [T.ltr(x.name), '<span dir="auto">' + esc(whyFake(x)) + '</span>', x.n, T.go(x.first)]; })) : '<p class="pt-ok">' + esc(L('No name here imitates another.', 'مفيش اسم هنا بيقلّد اسم تاني.')) + '</p>');
    },
    on: { go: function (b, h) { mine = T.read(h).b; T.store(LK, mine); T.redraw('lookalikes', '[data-pa$=":go"]'); }, csv: function () { T.save(T.csv(['name', 'domain', 'reason', 'imitates', 'times', 'first packet'], fakes().map(function (x) { return [x.name, x.own, x.why, x.as, x.n, x.first]; })), 'text/csv;charset=utf-8', T.base() + '-lookalikes.csv'); } }, fakes: fakes, odd: odd });

  /* ---- 8. the command for the next capture ---- */
  var cap = { tool: 'dumpcap', card: '', host: '', port: '', l4: '', size: '100', files: '10', head: '' };
  function command(o) {
    var card = String(o.card || '').trim(), host = String(o.host || '').trim().toLowerCase(), port = String(o.port || '').trim(), size = +o.size, files = +o.files;
    if (card && !/^[\w .:()#-]{1,80}$/.test(card)) return { err: L('The card name has characters that do not belong in it.', 'اسم الكارت فيه رموز مش من الاسم.') };
    if (host && !IP4.test(host) && !isIp6(host) && !NAME.test(host)) return { err: L('Write one address or one name for the device.', 'اكتب عنوان واحد أو اسم واحد للجهاز.') };
    if (port && !(/^\d{1,5}$/.test(port) && +port >= 1 && +port <= 65535)) return { err: L('A port is a number from 1 to 65535.', 'البورت رقم من 1 إلى 65535.') };
    if (!(size >= 1 && size <= 10000 && size % 1 === 0)) return { err: L('The size of a file is from 1 to 10000 MB.', 'حجم الملف من 1 إلى 10000 ميجا.') };
    if (!(files >= 2 && files <= 1000 && files % 1 === 0)) return { err: L('Keep from 2 to 1000 files.', 'عدد الملفات من 2 إلى 1000.') };
    var f = [host && 'host ' + host, o.l4 && !port && o.l4, port && (o.l4 ? o.l4 + ' ' : '') + 'port ' + port].filter(Boolean).join(' and '), slice = o.head ? '128' : '';
    if (o.tool === 'pktmon') { if (host && NAME.test(host) && !IP4.test(host)) return { err: L('pktmon filters by address, not by name.', 'pktmon بيفلتر بالعنوان مش بالاسم.') };
      return { run: 'pktmon filter remove\n' + (host || port || o.l4 ? 'pktmon filter add TabShark' + (host ? ' -i ' + host : '') + (o.l4 ? ' -t ' + o.l4.toUpperCase() : '') + (port ? ' -p ' + port : '') + '\n' : '') + 'pktmon start --capture --pkt-size ' + (slice || '0') + ' --file-name capture.etl --file-size ' + size + ' --log-mode circular', stop: 'pktmon stop\npktmon etl2pcap capture.etl --out capture.pcapng', list: 'pktmon list', total: size }; }
    var q = card && /\s|[()#]/.test(card) ? '"' + card + '"' : card;
    if (o.tool === 'tcpdump') return { run: 'sudo tcpdump -i ' + (q || 'any') + ' -n -s ' + (slice || '0') + ' -C ' + size + ' -W ' + files + ' -w capture.pcap' + (f ? " '" + f + "'" : ''), stop: 'Ctrl+C', list: 'tcpdump -D', total: size * files };
    return { run: o.tool + ' -i ' + (q || '1') + (slice ? ' -s ' + slice : '') + ' -b filesize:' + size * 1000 + ' -b files:' + files + ' -w capture.pcapng' + (f ? ' -f "' + f + '"' : ''), stop: 'Ctrl+C', list: o.tool + ' -D', total: size * files };
  }
  T.define({ id: 'capturecmd', group: 'pro', capture: false, n: ['The next capture', 'الالتقاط الجاي'], about: ['Writes the command that captures just what you need and keeps it running for days without filling the disk: old files are replaced by new ones.', 'بيكتب الأمر اللي بيلتقط المطلوب بس ويفضل شغال أيام من غير ما يملا الهارد: الملفات القديمة بتتبدل بالجديدة.'],
    draw: function () {
      var r = command(cap), top = T.packets().length ? T.values(T.facts().hosts).concat(T.values(T.facts().out)).sort(function (a, b) { return b.n - a.n; })[0] : null;
      return '<div class="pt-form">' + T.field('tool', L('Tool', 'الأداة'), cap.tool, { opts: [['dumpcap', 'dumpcap (Wireshark)'], ['tcpdump', 'tcpdump (Linux, macOS)'], ['tshark', 'tshark'], ['pktmon', 'pktmon (Windows)']] }) + T.field('card', L('Network card, empty for the first', 'كارت الشبكة، فاضي يعني الأول'), cap.card, { dir: 'ltr', ph: cap.tool === 'tcpdump' ? 'eth0' : '1', max: 80 }) + T.field('host', L('Only this device', 'الجهاز ده بس'), cap.host, { dir: 'ltr', ph: top ? top.ip : '192.168.1.10' }) + T.field('port', L('Only this port', 'البورت ده بس'), cap.port, { dir: 'ltr', max: 5 }) + T.field('l4', L('Transport', 'النقل'), cap.l4, { opts: [['', L('Both', 'الاتنين')], ['tcp', 'TCP'], ['udp', 'UDP']] }) + T.field('head', L('How much of each packet', 'قد إيه من كل حزمة'), cap.head, { opts: [['', L('All of it', 'كلها')], ['1', L('Headers only, no contents', 'الهيدرز بس من غير محتوى')]] }) + T.field('size', L('Size of each file (MB)', 'حجم كل ملف (ميجا)'), cap.size, { dir: 'ltr', max: 5 }) + T.field('files', L('Files to keep', 'عدد الملفات اللي تفضل'), cap.files, { dir: 'ltr', max: 4 }) + '</div><div class="xactions">' + T.btn('capturecmd', 'go', L('Write the command', 'اكتب الأمر'), 1) + '</div>' +
        (r.err ? '<p role="alert"><b class="pt-bad">' + esc(r.err) + '</b></p>' : '<h4>' + esc(L('To see the cards', 'علشان تشوف الكروت')) + '</h4>' + code(r.list) + '<h4>' + esc(L('To start', 'علشان تبدأ')) + '</h4>' + code(r.run) + '<h4>' + esc(L('To stop', 'علشان توقف')) + '</h4>' + (r.stop === 'Ctrl+C' ? '<p>' + T.ltr('Ctrl+C') + '</p>' : code(r.stop)) + '<p class="note">' + esc(L('It never takes more than about ' + r.total + ' MB. Capture only on a network you run or have permission for.', 'أقصى مساحة حوالي ' + r.total + ' ميجا. التقط بس على شبكة تحت إدارتك أو معاك إذن عليها.')) + '</p>');
    },
    on: { go: function (b, h) { cap = T.read(h); T.redraw('capturecmd', '[data-pa$=":go"]'); } }, command: command });

  var st = document.createElement('style');
  st.textContent = '.pt-tri select,.pt-tri input{font:inherit;font-size:13.5px;height:38px;padding:0 11px;border:1px solid var(--border);border-radius:9px;background:var(--bg);color:var(--text)}.pt-tri select:focus-visible,.pt-tri input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}.pt-tri{display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:8px 12px;padding:12px 14px;margin:8px 0;border:1px solid var(--border);border-inline-start:4px solid var(--border);border-radius:12px;background:var(--elevated);align-items:center}.pt-tri input{grid-column:1/-1;width:100%;box-sizing:border-box}.pt-tri.s-real{border-inline-start-color:#f87171}.pt-tri.s-false{border-inline-start-color:#22A06B}.pt-tri.s-more{border-inline-start-color:#E0A100}' +
    '.pt-split{display:flex;direction:ltr;height:12px;min-width:140px;border-radius:4px;overflow:hidden;background:var(--border)}.pt-split i{display:block;height:100%}.pt .net{background:#5B8DEF}.pt .srv{background:#E0A100}.pt .down{background:#22A06B}.pt-leg{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 10px}.pt-leg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-inline-end:6px;vertical-align:-1px}@media(max-width:700px){.pt-tri{grid-template-columns:1fr}}';
  document.head.appendChild(st);
})();
