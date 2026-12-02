/* TabShark tool kit (web + desktop): turns a small table definition into a Toolbox tool. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  var GO = { 'Go to packet': 'اذهب للحزمة', 'Result': 'النتيجة' };
  TB.addAR(GO);
  var REG = {};
  function csvCell(v) { v = String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  /* A table stops at 200 rows so the page stays quick, but a reader has to be told: a table that
     silently ends is a table that lies about the capture. The count goes in its own isolate so a
     number after an Arabic sentence cannot drag the words. */
  var FSI = '\u2068', PDI = '\u2069';
  function truncatedNote(total) {
    if (!(total > 200)) return '';
    var ar;
    try { ar = document.documentElement.classList.contains('ar') || document.documentElement.getAttribute('lang') === 'ar'; } catch (e) { ar = false; }
    var n = FSI + total + PDI, shown = FSI + 200 + PDI;
    return '<p class="note" data-xk-trunc="1">' + (ar
      ? 'يُعرض أول ' + shown + ' صف من ' + n + '. نزّل CSV لترى كل الصفوف.'
      : 'Showing the first ' + shown + ' rows of ' + n + '. Download the CSV to see all of them.') + '</p>';
  }
  function toCsv(d, P) { var a = d.fn(P); return '\ufeff' + [d.cols].concat(a.rows.map(function (r) { return r.c; })).map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'; }
  function toTsv(d, P) { var a = d.fn(P); return [d.cols].concat(a.rows.map(function (r) { return r.c; })).map(function (r) { return r.map(function (v) { return String(v).replace(/[\t\r\n]+/g, ' '); }).join('\t'); }).join('\n') + '\n'; }
  function toJson(d, P) { var a = d.fn(P); return JSON.stringify({ tool: d.n, columns: d.cols, rows: a.rows.map(function (r) { return r.c; }) }, null, 2); }
  function toMd(d, P) {
    var a = d.fn(P), esc2 = function (v) { return String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' '); };
    var head = '| ' + d.cols.map(function (c) { return esc2(t(c)); }).join(' | ') + ' |';
    var sep = '| ' + d.cols.map(function () { return '---'; }).join(' | ') + ' |';
    var body = (a.rows || []).map(function (r) { return '| ' + r.c.map(function (v) { return esc2(typeof v === 'number' ? v : t(v)); }).join(' | ') + ' |'; });
    return [t(d.n), '', head, sep].concat(body).join('\n') + '\n';
  }
  function sumLine(a) { return (a.sum || []).map(function (s) { return t(s[0]) + ': ' + s[1]; }).join(' | '); }
  function toSummary(d, P) {
    var a = d.fn(P), lines = [t(d.n), t(d.desc)], s = sumLine(a);
    if (s) lines.push(s);
    if (!a.rows.length) lines.push(t(a.emptyNote || 'Nothing to show for this capture.'));
    return lines.join('\n') + '\n';
  }
  function toText(d, P) {
    var a = d.fn(P), lines = [t(d.n), '', t(d.desc), ''], s = sumLine(a);
    if (s) lines.push(s, '');
    if (a.rows.length) {
      var rows = [d.cols.map(function (c) { return t(c); })].concat(a.rows.map(function (r) { return r.c.map(function (v) { return String(v); }); }));
      var w = d.cols.map(function (c, i) { return Math.max.apply(null, rows.map(function (r) { return String(r[i] == null ? '' : r[i]).length; })); });
      rows.forEach(function (r) {
        lines.push(r.map(function (v, i) { v = String(v == null ? '' : v); return v + new Array(Math.max(1, w[i] - v.length + 1)).join(' '); }).join('  ').replace(/\s+$/, ''));
      });
    } else lines.push(t(a.emptyNote || 'Nothing to show for this capture.'));
    return lines.join('\n') + '\n';
  }
  function counts(P) {
    var out = [];
    Object.keys(REG).forEach(function (id) {
      var d = REG[id], a; try { a = d.fn(P || []); } catch (e) { return; }
      out.push({ id: id, n: d.n, rows: (a.rows || []).length });
    });
    return out;
  }
  function rows(id, P) {
    var d = REG[id]; if (!d) return null;
    var a = d.fn(P || []);
    return { n: d.n, cols: d.cols, rows: a.rows || [], sum: a.sum || [], emptyNote: a.emptyNote || '' };
  }
  function list(P) {
    var out = [];
    Object.keys(REG).forEach(function (id) {
      var d = REG[id], a; try { a = d.fn(P || []); } catch (e) { return; }
      out.push({ id: id, n: d.n, desc: d.desc, rows: (a.rows || []).length });
    });
    return out;
  }
  function allJson(P) {
    var out = { capture: { packets: P ? P.length : 0 }, tools: {} };
    Object.keys(REG).forEach(function (id) {
      var d = REG[id], a; try { a = d.fn(P || []); } catch (e) { return; }
      if (!a.rows || !a.rows.length) return;
      out.tools[id] = { name: d.n, description: d.desc, summary: (a.sum || []).map(function (s) { return { label: s[0], value: s[1] }; }), columns: d.cols, rows: a.rows.map(function (r) { return r.c; }) };
    });
    return JSON.stringify(out, null, 2);
  }
  var MORE = {}, SORT = {};
  function cellHtml(r) {
    return r.c.map(function (v, i) { var s = String(v), num = typeof v === 'number'; return '<td' + (num ? ' class="num"' : (/\d+\.\d+|:\d|<->|^\//.test(s) ? ' dir="ltr"' : '')) + '>' + esc(num ? s : t(s)) + '</td>'; }).join('');
  }
  function tailHtml(r, any) {
    if (!any) return '';
    return '<td>' + (r.idx !== undefined ? '<button class="btn ghost sm" type="button" data-xk-go="' + r.idx + '">' + esc(t('Go to packet')) + ' \u2066#' + r.no + '\u2069' + '</button>' : '') + (r.f ? '<button class="btn ghost sm" type="button" data-xk-filter="' + esc(r.f) + '">' + esc(t('Use this filter')) + '</button>' : '') + '</td>';
  }
  function rowHtml(r, any) { return '<tr>' + cellHtml(r) + tailHtml(r, any) + '</tr>'; }
  function define(d) {
    var ar = {}; ar[d.n] = d.ar; ar[d.desc] = d.descAr; Object.keys(d.tr || {}).forEach(function (k) { ar[k] = d.tr[k]; }); d.cols.forEach(function (c) { if (d.tr && d.tr[c]) ar[c] = d.tr[c]; }); TB.addAR(ar);
    TB.register({ id: d.id, g: 'h', n: d.n, form: [], out: function () {
      var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = d.fn(P), h = '<p class="note">' + esc(t(d.desc)) + '</p>';
      if (a.sum && a.sum.length) h += '<p>' + a.sum.map(function (s, i) { return esc(t(s[0])) + ': <b data-xk="' + i + '">' + esc(String(s[1])) + '</b>'; }).join(' &middot; ') + '</p>';
      if (!a.rows.length) { MORE[d.id] = null; return h + '<p>' + esc(t(a.emptyNote || 'Nothing to show for this capture.')) + '</p>'; }
      var any = a.rows.some(function (r) { return r.idx !== undefined || r.f; });
      var shown = a.rows.slice(0, 200);
      MORE[d.id] = a.rows.length > 200 ? { rows: a.rows.slice(200), any: any } : null;
      h += '<table class="xtable" data-xk-tbl="' + d.id + '"><thead><tr>' + d.cols.map(function (c, i) { return '<th data-xk-sort="' + i + '" title="' + esc(t('Sort by this column')) + '">' + esc(t(c)) + ' &#8645;</th>'; }).join('') + (any ? '<th></th>' : '') + '</tr></thead><tbody>';
      h += shown.map(function (r) { return rowHtml(r, any); }).join('') + '</tbody></table>';
      if (MORE[d.id]) h += '<p><button class="btn ghost sm" type="button" data-xk-more="' + d.id + '">' + esc(t('Show all rows')) + ' (' + a.rows.length + ')</button></p>';
      h += '<p><input class="btn ghost sm" type="search" data-xk-search="' + d.id + '" placeholder="' + esc(t('Filter rows')) + '" aria-label="' + esc(t('Filter rows')) + '"> <button class="btn ghost sm" type="button" data-xk-csv="' + d.id + '">' + esc(t('Download CSV')) + '</button> <button class="btn ghost sm" type="button" data-xk-copy="' + d.id + '">' + esc(t('Copy table')) + '</button> <button class="btn ghost sm" type="button" data-xk-json="' + d.id + '">' + esc(t('Download JSON')) + '</button> <button class="btn ghost sm" type="button" data-xk-txt="' + d.id + '">' + esc(t('Text report')) + '</button> <button class="btn ghost sm" type="button" data-xk-sum="' + d.id + '">' + esc(t('Copy summary')) + '</button> <button class="btn ghost sm" type="button" data-xk-md="' + d.id + '">' + esc(t('Copy Markdown')) + '</button></p>';
      return h + truncatedNote(a.rows.length);
    } });
    REG[d.id] = d;
  }
  TB.addAR({ 'Use this filter': 'استخدم هذا الفلتر', 'Download CSV': 'تنزيل CSV', 'Nothing to show for this capture.': 'لا شيء لعرضه في هذا الالتقاط.', 'Copy table': 'انسخ الجدول', 'Copied': 'تم النسخ', 'Download JSON': 'تنزيل JSON', 'Text report': 'تقرير نصي', 'Copy summary': 'انسخ الملخص', 'Sort by this column': 'رتّب حسب هذا العمود', 'Show all rows': 'اعرض كل الصفوف', 'Filter rows': 'رشّح الصفوف', 'Copy Markdown': 'انسخ Markdown' });
  document.addEventListener('click', function (e) { var f = e.target.closest && e.target.closest('[data-xk-filter]'); if (f) { App.setFilter(f.getAttribute('data-xk-filter')); return; } var g = e.target.closest && e.target.closest('[data-xk-go]'); if (!g) return; var idx = Number(g.getAttribute('data-xk-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); });
  function save(d, text, mime, ext) { var url = URL.createObjectURL(new Blob([text], { type: mime })), a = document.createElement('a'); a.href = url; a.download = 'tabshark-' + d.id.replace(/^p\d+/, '') + '.' + ext; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-xk-csv]'); if (!b) return; var d = REG[b.getAttribute('data-xk-csv')], P = App.state.packets; if (!d || !P || !P.length) return; save(d, toCsv(d, P), 'text/csv;charset=utf-8', 'csv'); });
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-xk-json]'); if (!b) return; var d = REG[b.getAttribute('data-xk-json')], P = App.state.packets; if (!d || !P || !P.length) return; save(d, toJson(d, P), 'application/json', 'json'); });
  function cellText(tr, i) { var c = tr.cells && tr.cells[i]; return c ? String(c.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function numOf(s) { return /^-?\d+(\.\d+)?%?$/.test(s) ? parseFloat(s) : null; }
  function sortRows(list, i, dir) {
    list.sort(function (a, b) {
      var x = cellText(a, i), y = cellText(b, i), nx = numOf(x), ny = numOf(y);
      var r = (nx !== null && ny !== null) ? nx - ny : (x < y ? -1 : x > y ? 1 : 0);
      return dir === 'desc' ? -r : r;
    });
    return list;
  }
  function matchRow(tr, q) {
    if (!q) return true;
    var s = tr.cells ? Array.prototype.map.call(tr.cells, function (c) { return c.textContent || ''; }).join(' ') : '';
    return String(s).toLowerCase().indexOf(q) >= 0;
  }
  document.addEventListener('click', function (e) {
    var th = e.target.closest && e.target.closest('[data-xk-sort]'); if (!th) return;
    var tbl = th.closest && th.closest('table'); var tb = tbl && tbl.tBodies && tbl.tBodies[0]; if (!tb) return;
    var i = Number(th.getAttribute('data-xk-sort')), key = (tbl.getAttribute('data-xk-tbl') || '') + ':' + i;
    SORT[key] = SORT[key] === 'desc' ? 'asc' : 'desc';
    var rows = Array.prototype.slice.call(tb.rows);
    sortRows(rows, i, SORT[key]);
    rows.forEach(function (r) { tb.appendChild(r); });
  });
  document.addEventListener('input', function (e) {
    var box = e.target.closest && e.target.closest('[data-xk-search]'); if (!box) return;
    var id = box.getAttribute('data-xk-search'), tbl = document.querySelector('[data-xk-tbl="' + id + '"]'), tb = tbl && tbl.tBodies && tbl.tBodies[0];
    if (!tb) return;
    var q = String(box.value || '').trim().toLowerCase();
    Array.prototype.forEach.call(tb.rows, function (r) { if (matchRow(r, q)) r.removeAttribute('hidden'); else r.setAttribute('hidden', ''); });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-xk-more]'); if (!b) return;
    var id = b.getAttribute('data-xk-more'), cached = MORE[id], tbl = document.querySelector('[data-xk-tbl="' + id + '"]'), tb = tbl && tbl.tBodies && tbl.tBodies[0];
    if (!cached || !tb) return;
    tb.insertAdjacentHTML('beforeend', cached.rows.map(function (r) { return rowHtml(r, cached.any); }).join(''));
    MORE[id] = null; var p = b.parentNode; if (p && p.parentNode) p.parentNode.removeChild(p);
    var nt = tbl.parentNode && tbl.parentNode.querySelector && tbl.parentNode.querySelector('[data-xk-trunc]'); if (nt && nt.parentNode) nt.parentNode.removeChild(nt);
  });
  function copyText(b, txt, label) {
    function done() { b.textContent = t('Copied'); setTimeout(function () { b.textContent = t(label); }, 1500); }
    function fallback() { var ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); document.body.appendChild(ta); ta.select(); try { if (document.execCommand('copy')) done(); } catch (err) {} ta.remove(); }
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(done, fallback); return; } } catch (err) {}
    fallback();
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-xk-copy]'); if (!b) return;
    var d = REG[b.getAttribute('data-xk-copy')], P = App.state.packets; if (!d || !P || !P.length) return;
    copyText(b, toTsv(d, P), 'Copy table');
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-xk-sum]'); if (!b) return;
    var d = REG[b.getAttribute('data-xk-sum')], P = App.state.packets; if (!d || !P || !P.length) return;
    copyText(b, toSummary(d, P), 'Copy summary');
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-xk-md]'); if (!b) return;
    var d = REG[b.getAttribute('data-xk-md')], P = App.state.packets; if (!d || !P || !P.length) return;
    copyText(b, toMd(d, P), 'Copy Markdown');
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-xk-txt]'); if (!b) return;
    var d = REG[b.getAttribute('data-xk-txt')], P = App.state.packets; if (!d || !P || !P.length) return;
    save(d, toText(d, P), 'text/plain;charset=utf-8', 'txt');
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-xk-all]'); if (!b) return;
    var P = App.state.packets; if (!P || !P.length) return;
    save({ id: 'p34all' }, allJson(P), 'application/json', 'json');
  });
  window.TabSharkKit = { define: define, toCsv: function (id, P) { return toCsv(REG[id], P); }, toTsv: function (id, P) { return toTsv(REG[id], P); }, toJson: function (id, P) { return toJson(REG[id], P); }, toText: function (id, P) { return toText(REG[id], P); }, toSummary: function (id, P) { return toSummary(REG[id], P); }, counts: counts, allJson: allJson, rows: rows, list: list, sortRows: sortRows, matchRow: matchRow, toMd: function (id, P) { return toMd(REG[id], P); } };
})();
