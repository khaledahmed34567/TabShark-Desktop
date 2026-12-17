/* TabShark pack 4 (web + desktop): pivot table, plain-language summary, health score, time window, host pair, spikes, Markdown report. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function sortBy(a, f) { return a.sort(function (x, y) { return f(y) - f(x); }); }
  var FIELDS = { 'Source IP': function (p) { return p.m.ipSrc; }, 'Destination IP': function (p) { return p.m.ipDst; }, 'Protocol': function (p) { return p.m.proto; }, 'Source port': function (p) { return p.m.sp; }, 'Destination port': function (p) { return p.m.dp; }, 'Packet size': function (p) { var l = p.origLen || 0; return l < 64 ? 'Under 64' : l < 128 ? '64 to 127' : l < 256 ? '128 to 255' : l < 512 ? '256 to 511' : l < 1024 ? '512 to 1023' : '1024 or more'; }, 'TTL': function (p) { return p.m.ttl; }, 'Second': function (p) { return Math.floor(p.rel_t); }, 'Source MAC': function (p) { return p.m.ethSrc; } };
  var T = {};
  T.pivot = function (P, field, metric, limit) {
    var f = FIELDS[field] || FIELDS['Protocol'], G = {}, tot = 0; P.forEach(function (p, i) { var k = f(p); if (k === undefined || k === '' || k === null) k = '(none)'; var g = G[k] || (G[k] = { k: String(k), n: 0, b: 0, idx: i, no: p.no }); g.n++; g.b += p.origLen || 0; });
    var key = metric === 'Bytes' ? 'b' : 'n', r = sortBy(keys(G).map(function (k) { return G[k]; }), function (x) { return x[key]; }); r.forEach(function (x) { tot += x[key]; });
    return { rows: r.slice(0, limit || 20).map(function (x) { return { k: x.k, n: x.n, b: x.b, pct: tot ? x[key] * 100 / tot : 0, idx: x.idx, no: x.no }; }), total: tot, groups: r.length };
  };
  T.stats = function (P) {
    var hosts = {}, pr = {}, tcp = 0, udp = 0, dnsq = 0, http = 0, httpRetr = 0, tls = 0, bytes = 0, retr = 0, rst = 0, errs = 0;
    /* A retransmission is the same request seen twice on the wire, not a second request. Counting it as one
       told the reader that three requests were made when two were; the frame is still in the list and the
       retransmission is still counted as a problem, so nothing is hidden by leaving it out of this number. */
    P.forEach(function (p) { var m = p.m || {}; bytes += p.origLen || 0; if (m.ipSrc) { hosts[m.ipSrc] = 1; hosts[m.ipDst] = 1; } pr[m.proto || 'Unknown'] = (pr[m.proto || 'Unknown'] || 0) + 1; if (m.l4 === 'tcp') { tcp++; if (m.tcp && (m.tcp.flags & 4)) rst++; } if (m.l4 === 'udp') udp++; if (m.dns && !m.dns.qr && !m.retrans) dnsq++; if (m.method) { if (m.retrans) httpRetr++; else http++; } if (m.sni) tls++; if (m.retrans) retr++; if (m.error) errs++; });
    var top = sortBy(keys(pr), function (k) { return pr[k]; })[0] || '', dur = P.length > 1 ? P[P.length - 1].rel_t - P[0].rel_t : 0;
    return { packets: P.length, bytes: bytes, dur: dur, hosts: keys(hosts).length, tcp: tcp, udp: udp, dnsq: dnsq, http: http, httpRetr: httpRetr, tls: tls, retr: retr, rst: rst, errs: errs, top: top, topPct: P.length ? pr[top] * 100 / P.length : 0 };
  };
  /* One retransmission is not "1 retransmissions". The count was right; the sentence around it was not. */
  function plural(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
  function summaryText(P, ar) {
    var s = T.stats(P), L = [];
    if (ar) {
      L.push('يحتوي الالتقاط على ' + s.packets + ' حزمة (' + s.bytes + ' بايت) خلال ' + s.dur.toFixed(3) + ' ثانية بين ' + s.hosts + ' جهاز.');
      L.push('أكثر بروتوكول ظهوراً هو ' + s.top + ' (' + s.topPct.toFixed(0) + '% من الحزم). اتصالات TCP: ' + s.tcp + ' حزمة، UDP: ' + s.udp + ' حزمة.');
      L.push('استعلامات DNS: ' + s.dnsq + '، طلبات HTTP: ' + s.http + (s.httpRetr ? ' (إعادة إرسال ' + s.httpRetr + ' لم تُحسب)' : '') + '، اتصالات TLS بأسماء: ' + s.tls + '.');
      L.push(s.retr + s.rst + s.errs === 0 ? 'لا توجد إعادة إرسال ولا إعادة ضبط ولا أخطاء.' : 'مشاكل: إعادة إرسال ' + s.retr + '، إعادة ضبط TCP ' + s.rst + '، حزم بها أخطاء ' + s.errs + '.');
    } else {
      L.push('The capture holds ' + s.packets + ' packets (' + s.bytes + ' bytes) over ' + s.dur.toFixed(3) + ' seconds between ' + s.hosts + ' hosts.');
      L.push('The most common protocol is ' + s.top + ' (' + s.topPct.toFixed(0) + '% of packets). TCP: ' + s.tcp + ' packets, UDP: ' + s.udp + ' packets.');
      L.push('DNS queries: ' + s.dnsq + ', HTTP requests: ' + s.http + (s.httpRetr ? ' (' + s.httpRetr + (s.httpRetr === 1 ? ' retransmission' : ' retransmissions') + ' not counted)' : '') + ', TLS connections with a name: ' + s.tls + '.');
      L.push(s.retr + s.rst + s.errs === 0 ? 'No retransmissions, resets or errors.' : 'Problems: ' + plural(s.retr, 'retransmission') + ', ' + plural(s.rst, 'TCP reset') + ', ' + plural(s.errs, 'packet') + ' with errors.');
    }
    return L;
  }
  T.summaryText = summaryText;
  T.window = function (P, from, to, limit) {
    var r = []; for (var i = 0; i < P.length; i++) { var t = P[i].rel_t; if (t >= from && t <= to) r.push(i); }
    return { idx: r.slice(0, limit || 100), count: r.length, bytes: r.reduce(function (n, i) { return n + (P[i].origLen || 0); }, 0) };
  };
  T.pair = function (P, a, b) {
    var n = 0, bytes = 0, ab = 0, ba = 0, pr = {}, ports = {}, t0 = null, t1 = null, first = -1;
    P.forEach(function (p, i) { var m = p.m || {}; if (!m.ipSrc) return; var fwd = m.ipSrc === a && m.ipDst === b, rev = m.ipSrc === b && m.ipDst === a; if (!fwd && !rev) return; n++; bytes += p.origLen || 0; if (fwd) ab++; else ba++; pr[m.proto] = (pr[m.proto] || 0) + 1; var sv = m.dp && m.dp < 49152 ? m.dp : m.sp; if (sv) ports[sv] = (ports[sv] || 0) + 1; if (t0 === null) { t0 = p.rel_t; first = i; } t1 = p.rel_t; });
    return { n: n, bytes: bytes, ab: ab, ba: ba, pr: pr, ports: ports, dur: n ? t1 - t0 : 0, first: first };
  };
  T.spikes = function (P) {
    var S = {}; P.forEach(function (p) { var s = Math.floor(p.rel_t); S[s] = (S[s] || 0) + 1; });
    var k = keys(S).map(Number).sort(function (a, b) { return a - b; }); if (k.length < 3) return { rows: [], mean: 0, sd: 0 };
    var all = []; for (var s = k[0]; s <= k[k.length - 1]; s++) all.push(S[s] || 0); var mean = all.reduce(function (a, b) { return a + b; }, 0) / all.length, sd = Math.sqrt(all.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / all.length);
    var rows = []; for (var j = 0; j < all.length; j++) if (all[j] > mean + 2 * sd && all[j] > mean + 2) rows.push({ sec: k[0] + j, n: all[j], x: mean ? all[j] / mean : 0 });
    return { rows: sortBy(rows, function (r) { return r.n; }), mean: mean, sd: sd };
  };
  T.score = function (P) {
    var D = [], sc = 100, P1 = window.TabSharkPack1 || {}, P3 = window.TabSharkPack3 || {}, st = T.stats(P);
    function ded(n, pts, why) { if (pts > 0) { D.push({ n: n, pts: pts, why: why }); sc -= pts; } }
    if (P3.checklist) P3.checklist(P).rows.forEach(function (r) { if (r.c[1] === 'Review') ded(r.c[0], 6, r.c[2]); });
    var rp = st.tcp ? st.retr * 100 / st.tcp : 0; ded('Retransmissions', Math.min(20, Math.round(rp * 2)), st.retr);
    ded('TCP resets', Math.min(10, st.rst), st.rst);
    var mal = P.filter(function (p) { return p.m && p.m.errKind === 'Malformed'; }).length; ded('Malformed packets', Math.min(15, mal * 3), mal);
    return { score: Math.max(0, sc), ded: D };
  };
  T.markdown = function (P, name, arOpt) {
    var ar = arOpt !== undefined ? !!arOpt : (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang === 'ar');
    var TBx = window.TabSharkToolbox;
    function L10(en, arText) { return ar ? arText : en; }
    function tr(x) { return ar && TBx && TBx.t ? TBx.t(x) : x; }
    var L = ['# ' + L10('TabShark report: ', 'تقرير TabShark: ') + (name || 'capture'), '', '## ' + L10('Summary', 'الملخص'), ''].concat(summaryText(P, ar).map(function (x) { return '- ' + x; }));
    L.push('', '## ' + L10('Top protocols', 'أهم البروتوكولات'), '', '| ' + L10('Protocol', 'البروتوكول') + ' | ' + L10('Packets', 'الحزم') + ' | ' + L10('Share', 'النسبة') + ' |', '|---|---|---|');
    T.pivot(P, 'Protocol', 'Packets', 8).rows.forEach(function (r) { L.push('| ' + r.k + ' | ' + r.n + ' | ' + r.pct.toFixed(1) + '% |'); });
    L.push('', '## ' + L10('Top talkers (bytes)', 'أكثر الأجهزة إرسالاً (بايت)'), '', '| ' + L10('Host', 'الجهاز') + ' | ' + L10('Bytes', 'البايتات') + ' |', '|---|---|'); T.pivot(P, 'Source IP', 'Bytes', 8).rows.forEach(function (r) { L.push('| ' + r.k + ' | ' + r.b + ' |'); });
    if (window.TabSharkPack3 && window.TabSharkPack3.checklist) { L.push('', '## ' + L10('Security checklist', 'قائمة فحص الأمان'), '', '| ' + L10('Check', 'الفحص') + ' | ' + L10('Result', 'النتيجة') + ' | ' + L10('Count', 'العدد') + ' |', '|---|---|---|'); window.TabSharkPack3.checklist(P).rows.forEach(function (r) { L.push('| ' + tr(String(r.c[0])) + ' | ' + tr(String(r.c[1])) + ' | ' + r.c[2] + ' |'); }); }
    var sc = T.score(P); L.push('', '## ' + L10('Health score', 'درجة سلامة الالتقاط'), '', sc.score + ' / 100'); sc.ded.forEach(function (d) { L.push('- ' + tr(d.n) + ': -' + d.pts); });
    return L.join('\n') + '\n';
  };
  window.TabSharkPack4 = T;
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({
    'Pivot table': 'جدول محوري', 'Group by': 'التجميع حسب', 'Measure': 'المقياس', 'Rows to show': 'عدد الصفوف', 'Source IP': 'عنوان المصدر', 'Destination IP': 'عنوان الوجهة', 'Protocol': 'البروتوكول', 'Source port': 'منفذ المصدر', 'Destination port': 'منفذ الوجهة', 'Packet size': 'حجم الحزمة', 'TTL': 'TTL', 'Second': 'الثانية', 'Source MAC': 'ماك المصدر', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Value': 'القيمة', 'Share': 'النسبة', 'Groups': 'المجموعات', 'Go to packet': 'اذهب للحزمة', '(none)': '(لا شيء)', 'Under 64': 'أقل من 64', '64 to 127': '64 إلى 127', '128 to 255': '128 إلى 255', '256 to 511': '256 إلى 511', '512 to 1023': '512 إلى 1023', '1024 or more': '1024 أو أكثر',
    'Plain summary': 'ملخص بلغة بسيطة', 'Copy': 'نسخ', 'Health score': 'درجة سلامة الالتقاط', 'out of 100': 'من 100', 'Points taken off': 'نقاط خُصمت', 'Reason': 'السبب', 'Points': 'النقاط', 'Nothing was taken off. The capture looks healthy.': 'لم تُخصم أي نقاط. الالتقاط يبدو سليماً.', 'Retransmissions': 'إعادة الإرسال', 'TCP resets': 'إعادة ضبط TCP', 'Malformed packets': 'حزم تالفة',
    'Time window': 'نافذة زمنية', 'From (seconds)': 'من (ثانية)', 'To (seconds)': 'إلى (ثانية)', 'Packets in the window': 'حزم في النافذة', 'Bytes in the window': 'بايتات في النافذة', 'No packets in this time window.': 'لا توجد حزم في هذه النافذة الزمنية.', 'Time (s)': 'الوقت (ث)', 'Info': 'المعلومات', 'Showing the first 100.': 'عرض أول 100 فقط.',
    'Host pair': 'زوج أجهزة', 'Host A': 'الجهاز أ', 'Host B': 'الجهاز ب', 'Type two IP addresses from this capture.': 'اكتب عنواني IP من هذا الالتقاط.', 'No packets between these two hosts.': 'لا توجد حزم بين هذين الجهازين.', 'A to B packets': 'حزم من أ إلى ب', 'B to A packets': 'حزم من ب إلى أ', 'Duration (s)': 'المدة (ث)', 'Protocols': 'البروتوكولات', 'Service ports': 'منافذ الخدمات',
    'Traffic spikes': 'قفزات الحركة', 'Average packets per second': 'متوسط الحزم في الثانية', 'Spike': 'القفزة', 'Times the average': 'مرات المتوسط', 'No spikes. The traffic rate is steady.': 'لا قفزات. معدل الحركة ثابت.', 'Second ': 'الثانية ', 'Needs a capture of at least 3 seconds.': 'يلزم التقاط مدته 3 ثوان على الأقل.',
    'Markdown report': 'تقرير Markdown', 'Download report': 'تنزيل التقرير', 'A text report you can paste into a ticket, wiki or chat.': 'تقرير نصي يمكنك لصقه في تذكرة أو ويكي أو محادثة.'
  });
  function need() { return TB.needCap()(); }
  function go(i, n) { return '<button class="btn ghost sm" type="button" data-xp4-go="' + i + '">' + esc(t('Go to packet')) + ' #' + n + '</button>'; }
  TB.register({ id: 'p4pivot', g: 'c', n: 'Pivot table', form: [{ id: 'f', label: 'Group by', def: 'Protocol', type: 'select', opts: keys(FIELDS) }, { id: 'm', label: 'Measure', def: 'Packets', type: 'select', opts: ['Packets', 'Bytes'] }, { id: 'n', label: 'Rows to show', def: '20', type: 'number' }], out: function (v) {
    var P = App.state.packets; if (!P || !P.length) return need(); var r = T.pivot(P, v.f, v.m, Math.max(1, Math.min(200, Number(v.n) || 20))), mx = r.rows.length ? (v.m === 'Bytes' ? r.rows[0].b : r.rows[0].n) : 1;
    return '<p>' + esc(t('Groups')) + ': <b data-xp4="g">' + r.groups + '</b></p><table class="xtable"><thead><tr><th>' + esc(t(v.f || 'Protocol')) + '</th><th class="num">' + esc(t('Packets')) + '</th><th class="num">' + esc(t('Bytes')) + '</th><th class="num">' + esc(t('Share')) + '</th><th></th><th></th></tr></thead><tbody>' + r.rows.map(function (x) { var val = v.m === 'Bytes' ? x.b : x.n; return '<tr><td dir="ltr">' + esc(t(x.k)) + '</td><td class="num">' + x.n + '</td><td class="num">' + x.b + '</td><td class="num">' + x.pct.toFixed(1) + '%</td><td dir="ltr"><svg width="124" height="10" viewBox="0 0 124 10" role="img"><rect x="0" y="1" rx="4" height="8" fill="#60A5FA" width="' + Math.max(2, Math.round(val * 120 / (mx || 1))) + '"></rect></svg></td><td>' + go(x.idx, x.no) + '</td></tr>'; }).join('') + '</tbody></table>';
  } });
  TB.register({ id: 'p4summary', g: 'c', n: 'Plain summary', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return need(); var ar = (document.documentElement.lang === 'ar'), L = summaryText(P, ar), txt = L.join('\n');
    return '<p>' + TB.A.cbtn(txt) + '</p>' + L.map(function (x) { return '<p data-xp4="s">' + esc(x) + '</p>'; }).join('');
  } });
  TB.register({ id: 'p4score', g: 'c', n: 'Health score', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return need(); var s = T.score(P);
    return '<p style="font-size:1.6em"><b data-xp4="score">' + s.score + '</b> ' + esc(t('out of 100')) + '</p>' + (s.ded.length ? '<h4>' + esc(t('Points taken off')) + '</h4><table class="xtable"><thead><tr><th>' + esc(t('Reason')) + '</th><th class="num">' + esc(t('Points')) + '</th></tr></thead><tbody>' + s.ded.map(function (d) { return '<tr><td>' + esc(t(d.n)) + '</td><td class="num">' + d.pts + '</td></tr>'; }).join('') + '</tbody></table>' : '<p>' + esc(t('Nothing was taken off. The capture looks healthy.')) + '</p>');
  } });
  TB.register({ id: 'p4window', g: 'c', n: 'Time window', form: [{ id: 'a', label: 'From (seconds)', def: '0', type: 'number' }, { id: 'b', label: 'To (seconds)', def: '1', type: 'number' }], out: function (v) {
    var P = App.state.packets; if (!P || !P.length) return need(); var r = T.window(P, Number(v.a) || 0, Number(v.b) || 0, 100); if (!r.count) return '<p>' + esc(t('No packets in this time window.')) + '</p>';
    return '<p>' + esc(t('Packets in the window')) + ': <b data-xp4="c">' + r.count + '</b> &middot; ' + esc(t('Bytes in the window')) + ': <b>' + r.bytes + '</b>' + (r.count > 100 ? ' &middot; ' + esc(t('Showing the first 100.')) : '') + '</p><table class="xtable"><thead><tr><th>#</th><th class="num">' + esc(t('Time (s)')) + '</th><th>' + esc(t('Protocol')) + '</th><th>' + esc(t('Info')) + '</th><th></th></tr></thead><tbody>' + r.idx.map(function (i) { var p = P[i]; return '<tr><td>' + p.no + '</td><td class="num">' + p.rel_t.toFixed(6) + '</td><td>' + esc(p.m.proto || '') + '</td><td dir="ltr">' + esc((p.m.info || '').slice(0, 90)) + '</td><td>' + go(i, p.no) + '</td></tr>'; }).join('') + '</tbody></table>';
  } });
  TB.register({ id: 'p4pair', g: 'c', n: 'Host pair', form: [{ id: 'a', label: 'Host A', def: '', type: 'text' }, { id: 'b', label: 'Host B', def: '', type: 'text' }], out: function (v) {
    var P = App.state.packets; if (!P || !P.length) return need(); if (!v.a || !v.b) return '<p class="note">' + esc(t('Type two IP addresses from this capture.')) + '</p>'; var r = T.pair(P, String(v.a).trim(), String(v.b).trim()); if (!r.n) return '<p>' + esc(t('No packets between these two hosts.')) + '</p>';
    var pr = sortBy(keys(r.pr), function (k) { return r.pr[k]; }).map(function (k) { return k + ' ' + r.pr[k]; }).join(', '), po = sortBy(keys(r.ports), function (k) { return r.ports[k]; }).slice(0, 8).join(', ');
    return '<table class="xtable"><tbody><tr><th>' + esc(t('Packets')) + '</th><td data-xp4="n">' + r.n + '</td></tr><tr><th>' + esc(t('Bytes')) + '</th><td>' + r.bytes + '</td></tr><tr><th>' + esc(t('A to B packets')) + '</th><td>' + r.ab + '</td></tr><tr><th>' + esc(t('B to A packets')) + '</th><td>' + r.ba + '</td></tr><tr><th>' + esc(t('Duration (s)')) + '</th><td>' + r.dur.toFixed(3) + '</td></tr><tr><th>' + esc(t('Protocols')) + '</th><td dir="ltr">' + esc(pr) + '</td></tr><tr><th>' + esc(t('Service ports')) + '</th><td dir="ltr">' + esc(po) + '</td></tr></tbody></table><p>' + go(r.first, P[r.first].no) + '</p>';
  } });
  TB.register({ id: 'p4spikes', g: 'c', n: 'Traffic spikes', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return need(); var r = T.spikes(P); if (!r.mean) return '<p>' + esc(t('Needs a capture of at least 3 seconds.')) + '</p>';
    var h = '<p>' + esc(t('Average packets per second')) + ': <b>' + r.mean.toFixed(1) + '</b></p>'; if (!r.rows.length) return h + '<p>' + esc(t('No spikes. The traffic rate is steady.')) + '</p>';
    return h + '<table class="xtable"><thead><tr><th>' + esc(t('Second')) + '</th><th class="num">' + esc(t('Packets')) + '</th><th class="num">' + esc(t('Times the average')) + '</th></tr></thead><tbody>' + r.rows.map(function (x) { return '<tr><td class="num">' + x.sec + '</td><td class="num">' + x.n + '</td><td class="num">' + x.x.toFixed(1) + 'x</td></tr>'; }).join('') + '</tbody></table>';
  } });
  TB.register({ id: 'p4markdown', g: 'c', n: 'Markdown report', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return need(); var md = T.markdown(P, App.state.name || 'capture');
    return '<p class="note">' + esc(t('A text report you can paste into a ticket, wiki or chat.')) + '</p><p>' + TB.A.cbtn(md) + ' <button class="btn ghost sm" type="button" data-xp4-dl="1">' + esc(t('Download report')) + '</button></p><pre dir="ltr" data-xp4="md">' + esc(md) + '</pre>';
  } });
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-xp4-go]'); if (g) { var idx = Number(g.getAttribute('data-xp4-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); return; }
    var d = e.target.closest && e.target.closest('[data-xp4-dl]'); if (d && App.state.packets && App.state.packets.length) { var url = URL.createObjectURL(new Blob([T.markdown(App.state.packets, App.state.name || 'capture')], { type: 'text/markdown;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = 'tabshark-report.md'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); }
  });
})();
