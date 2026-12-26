/* Evidence file (every paid plan). One page that says which capture was examined, proves it with a
   SHA-256 of the original bytes, and lists the packets the examiner marked or wrote a note on.
   It is built and saved on this device. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, last = { raw: null, hash: '', busy: null };
  function ar() { return document.documentElement.lang === 'ar'; }
  function L(en, a) { return ar() ? a : en; }

  function hash() {
    var raw = App.state.raw; if (!raw) return Promise.resolve('');
    if (last.raw === raw && last.busy) return last.busy;
    last = { raw: raw, hash: '', busy: null };
    var mine = last;
    if (!window.crypto || !window.crypto.subtle) return (mine.busy = Promise.resolve(''));
    mine.busy = window.crypto.subtle.digest('SHA-256', raw).then(function (b) {
      mine.hash = [].map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      return mine.hash;
    }, function () { return ''; });
    return mine.busy;
  }
  function notes() {
    try { return (JSON.parse(localStorage.getItem('tabshark.notes')) || {})[App.state.name || 'capture'] || {}; } catch (e) { return {}; }
  }
  function when(p) { var d = new Date(p.sec * 1000 + Math.floor(p.nsec / 1e6)); return isNaN(d.getTime()) ? '' : d.toISOString().replace('T', ' ').replace('Z', ' UTC'); }
  function data(form, sha) {
    var s = App.state, P = s.packets, n = notes(), f = form || {};
    /* the clock can step back inside a capture, so the range is the earliest and the latest, not the ends */
    var first = P[0], end = P[0];
    P.forEach(function (p) {
      if (p.sec < first.sec || (p.sec === first.sec && p.nsec < first.nsec)) first = p;
      if (p.sec > end.sec || (p.sec === end.sec && p.nsec > end.nsec)) end = p;
    });
    return {
      caseNo: String(f.caseNo || '').trim(), examiner: String(f.examiner || '').trim(), summary: String(f.summary || '').trim(),
      file: s.name, bytes: s.cap.size, format: s.cap.format, sha256: sha || '', packets: P.length,
      from: when(first), to: when(end), made: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
      rows: P.filter(function (p) { return p.marked || n[p.no]; }).map(function (p) {
        return { no: p.no, time: when(p), src: p.m.src, dst: p.m.dst, proto: p.m.proto, len: p.origLen, info: p.m.info, note: n[p.no] || '' };
      })
    };
  }
  function kv(d) {
    var none = L('Could not be computed on this device', 'ما قدرناش نحسبها على الجهاز ده');
    return [[L('Case number', 'رقم القضية'), d.caseNo || '-'], [L('Examiner', 'الفاحص'), d.examiner || '-'], [L('Capture file', 'ملف الالتقاط'), d.file],
      [L('Size', 'الحجم'), d.bytes.toLocaleString('en-US') + ' ' + L('bytes', 'بايت') + ' (' + d.format + ')'], ['SHA-256', d.sha256 || none],
      [L('Packets', 'عدد الحزم'), d.packets.toLocaleString('en-US')], [L('First packet', 'أول حزمة'), d.from], [L('Last packet', 'آخر حزمة'), d.to]];
  }
  function doc(d) {
    var H = [L('No.', 'الرقم'), L('Time', 'الوقت'), L('Source', 'المصدر'), L('Destination', 'الوجهة'), L('Protocol', 'البروتوكول'), L('Length', 'الطول'), L('Info', 'المعلومات'), L('Note', 'الملاحظة')];
    return '<!DOCTYPE html><html lang="' + L('en', 'ar') + '" dir="' + L('ltr', 'rtl') + '"><head><meta charset="utf-8"><title>' + esc(L('Evidence file', 'ملف أدلة') + ' - ' + d.file) + '</title><style>' +
      'body{font:14px/1.6 "Segoe UI",Tahoma,system-ui,sans-serif;color:#1d2433;max-width:1040px;margin:40px auto;padding:0 24px}h1{font-size:28px;margin:0 0 4px}h2{font-size:18px;margin:32px 0 10px}.s{color:#5b6472}' +
      'table{width:100%;border-collapse:collapse}th,td{text-align:start;padding:7px 9px;border-bottom:1px solid #dfe3ea;vertical-align:top;overflow-wrap:anywhere}th{font-weight:600}td{unicode-bidi:plaintext}.k th{width:180px;color:#5b6472}' +
      '.l{font-size:12px}.l thead{display:table-header-group}.l tr{break-inside:avoid}p{white-space:pre-wrap}@media print{body{margin:0;max-width:none}}</style></head><body><h1>' + esc(L('Evidence file', 'ملف أدلة')) + '</h1><div class="s">' + esc(L('Made with TabShark on ', 'اتعمل بـ TabShark في ')) + '<bdi>' + esc(d.made) + '</bdi></div>' +
      '<h2>' + esc(L('The capture', 'ملف الالتقاط')) + '</h2><table class="k">' + kv(d).map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>' +
      (d.summary ? '<h2>' + esc(L('Summary', 'الخلاصة')) + '</h2><p dir="auto">' + esc(d.summary) + '</p>' : '') +
      '<h2>' + esc(L('Selected packets', 'الحزم المختارة')) + ' (' + d.rows.length + ')</h2>' + (d.rows.length ? '<table class="l"><thead><tr>' + H.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        d.rows.map(function (r) { return '<tr>' + [r.no, r.time, r.src, r.dst, r.proto, r.len, r.info, r.note].map(function (v) { return '<td>' + esc(v == null ? '' : v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' : '<p>' + esc(L('No packets were selected.', 'مفيش حزم مختارة.')) + '</p>') +
      '<p class="s">' + esc(L('To check that a capture is the one examined here, compute its SHA-256 and compare it with the value above.', 'للتأكد إن الملف هو نفسه اللي اتفحص، احسب بصمة SHA-256 بتاعته وقارنها بالقيمة اللي فوق.')) + '</p></body></html>';
  }
  function save(text, type, ext) {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: type }));
    a.href = url; a.download = String(App.state.name || 'capture').replace(/\.(pcapng|pcap|cap)$/i, '').replace(/[\\/:*?"<>|]+/g, '_') + '-evidence.' + ext;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  var form = {};
  function out(v) {
    form = v || {};
    if (!App.state.packets || !App.state.packets.length) return '<p class="note">' + esc(L('Open a capture first.', 'افتح ملف التقاط الأول.')) + '</p>';
    var raw = App.state.raw, d = data(form, last.raw === raw ? last.hash : '');
    hash().then(function (h) {
      if (App.state.raw !== raw) return;
      [].forEach.call(document.querySelectorAll('[data-ev-hash]'), function (el) { el.textContent = h || kv(d)[4][1]; });
    });
    return '<p class="note">' + esc(L('Mark packets or write notes on them, and they are listed here. The file is saved on this device only.', 'علّم على الحزم أو اكتب عليها ملاحظات وهتظهر هنا. الملف بيتحفظ على جهازك بس.')) + '</p>' +
      '<table class="xtable"><tbody>' + kv(d).slice(2).map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th><td' + (r[0] === 'SHA-256' ? ' class="ev-hash" data-ev-hash dir="ltr"' : '') + '>' + esc(r[0] === 'SHA-256' && !d.sha256 ? L('Computing…', 'جاري الحساب…') : r[1]) + '</td></tr>'; }).join('') +
      '<tr><th scope="row">' + esc(L('Selected packets', 'الحزم المختارة')) + '</th><td>' + d.rows.length + '</td></tr></tbody></table>' +
      '<div class="xactions"><button class="btn" type="button" data-ev="html">' + esc(L('Save the evidence file', 'احفظ ملف الأدلة')) + '</button><button class="btn ghost" type="button" data-ev="json">' + esc(L('Save as JSON', 'احفظ بصيغة JSON')) + '</button></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ev]'); if (!b || !App.state.packets.length) return;
    b.disabled = true;
    hash().then(function (h) {
      b.disabled = false; if (!App.state.packets.length) return;
      var d = data(form, h);
      if (b.getAttribute('data-ev') === 'json') save(JSON.stringify(d, null, 2), 'application/json', 'json'); else save(doc(d), 'text/html;charset=utf-8', 'html');
    });
  });
  TB.addAR({ 'Evidence file': 'ملف الأدلة', 'Case number': 'رقم القضية', 'Examiner': 'الفاحص', 'Your summary': 'خلاصتك' });
  TB.register({ id: 'evidence', g: 's', n: 'Evidence file', form: [{ id: 'caseNo', label: 'Case number', def: '' }, { id: 'examiner', label: 'Examiner', def: '' }, { id: 'summary', label: 'Your summary', def: '', type: 'textarea' }], out: out });
  window.TabSharkEvidence = { data: data, doc: doc, hash: hash };
})();
