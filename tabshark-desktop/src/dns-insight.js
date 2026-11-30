/* TabShark DNS insight (web + desktop): matches every DNS query to its response, shows latency, failures and unanswered queries. */
(function () {
  'use strict';
  function analyze(P) {
    var pend = {}, rows = [];
    P.forEach(function (p, idx) {
      var m = p.m || {}; if (m.proto !== 'DNS' || !m.dnsNames || !m.dnsNames.length) return;
      var mm = /query( response)? (0x[0-9a-f]{4})/i.exec(m.info || ''); if (!mm) return;
      var isResp = !!mm[1], id = mm[2].toLowerCase(), client = isResp ? m.ipDst : m.ipSrc, server = isResp ? m.ipSrc : m.ipDst, key = client + '|' + server + '|' + id + '|' + m.dnsNames[0];
      if (!isResp) {
        var row = { name: m.dnsNames[0], type: (m.dns && m.dns.qtype) || '', client: client, server: server, id: id, q: p.no, qIdx: idx, t: p.rel_t, r: null, ms: null, status: 'No response', answers: '' };
        rows.push(row); (pend[key] = pend[key] || []).push(row);
      } else {
        var list = pend[key], row2 = list && list.shift();
        if (!row2) { rows.push({ name: m.dnsNames[0], type: (m.dns && m.dns.qtype) || '', client: client, server: server, id: id, q: null, qIdx: idx, t: p.rel_t, r: p.no, ms: null, status: 'Response without query', answers: '' }); return; }
        row2.r = p.no; row2.ms = Math.max(0, (p.rel_t - row2.t) * 1000);
        var rc = m.error && /^DNS /.test(m.errKind || '') ? m.errKind.slice(4) : '';
        row2.status = rc || 'OK'; var tail = /query response 0x[0-9a-f]{4}(?: [^A-Z0-9]*)? ?(.*)$/i.exec(m.info || ''); row2.answers = (tail ? tail[1] : '').replace(rc, '').trim();
      }
    });
    var answered = rows.filter(function (r) { return r.ms !== null; }), ms = answered.map(function (r) { return r.ms; }).sort(function (a, b) { return a - b; });
    var names = {}; rows.forEach(function (r) { names[r.name] = (names[r.name] || 0) + 1; });
    return { rows: rows, queries: rows.filter(function (r) { return r.q !== null; }).length, answered: answered.length, unanswered: rows.filter(function (r) { return r.status === 'No response'; }).length,
      failed: rows.filter(function (r) { return r.ms !== null && r.status !== 'OK'; }).length, avg: ms.length ? ms.reduce(function (a, b) { return a + b; }, 0) / ms.length : 0, max: ms.length ? ms[ms.length - 1] : 0,
      top: Object.keys(names).map(function (k) { return { name: k, count: names[k] }; }).sort(function (a, b) { return b.count - a.count || (a.name < b.name ? -1 : 1); }).slice(0, 10) };
  }
  window.TabSharkDnsInsight = { analyze: analyze };
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox;
  if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'DNS insight': 'تحليل DNS', 'Queries': 'الاستعلامات', 'Answered': 'تم الرد', 'No response': 'بلا رد', 'Failed': 'فشلت', 'Average': 'المتوسط', 'Slowest': 'الأبطأ', 'Name': 'الاسم', 'Type': 'النوع', 'Server': 'الخادم', 'Result': 'النتيجة', 'Time (ms)': 'الزمن (ms)', 'Response without query': 'رد بلا استعلام', 'No DNS traffic in this capture.': 'لا توجد حركة DNS في هذا الالتقاط.', 'Go to query': 'اذهب للاستعلام', 'OK': 'سليم', 'No such name': 'اسم غير موجود' });
  TB.register({ id: 'dnsinsight', g: 'h', n: 'DNS insight', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = analyze(P);
    if (!a.rows.length) return '<p>' + esc(t('No DNS traffic in this capture.')) + '</p>';
    return '<p>' + [['Queries', a.queries], ['Answered', a.answered], ['No response', a.unanswered], ['Failed', a.failed]].map(function (x) { return esc(t(x[0])) + ': <b data-xdi="' + x[0] + '">' + x[1] + '</b>'; }).join(' &middot; ') + ' &middot; ' + esc(t('Average')) + ': <b dir="ltr">' + a.avg.toFixed(1) + ' ms</b> &middot; ' + esc(t('Slowest')) + ': <b dir="ltr">' + a.max.toFixed(1) + ' ms</b></p>' +
      '<table class="xtable"><thead><tr><th>' + esc(t('Name')) + '</th><th>' + esc(t('Type')) + '</th><th>' + esc(t('Server')) + '</th><th>' + esc(t('Result')) + '</th><th class="num">' + esc(t('Time (ms)')) + '</th><th></th></tr></thead><tbody>' + a.rows.map(function (r) {
        return '<tr><td dir="ltr">' + esc(r.name) + '</td><td>' + esc(r.type) + '</td><td dir="ltr">' + esc(r.server) + '</td><td>' + esc(t(r.status)) + (r.answers ? ' <span dir="ltr">' + esc(r.answers) + '</span>' : '') + '</td><td class="num">' + (r.ms === null ? '' : r.ms.toFixed(1)) + '</td><td><button class="btn ghost sm" type="button" data-xdi-go="' + r.qIdx + '">' + esc(t('Go to query')) + '</button></td></tr>'; }).join('') + '</tbody></table>';
  } });
  document.addEventListener('click', function (e) { var g = e.target.closest && e.target.closest('[data-xdi-go]'); if (!g) return; var idx = Number(g.getAttribute('data-xdi-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); });
})();
