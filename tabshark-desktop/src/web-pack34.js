/* TabShark pack 34 (web): one export that gathers every tool's results for this capture. Kit adds Copy summary and Text report on every table. */
(function () {
  'use strict';
  var TB = window.TabSharkToolbox, KIT = window.TabSharkKit; if (!TB || !KIT) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({
    'Export everything': 'تصدير كل النتائج',
    'One file with every tool that found something in this capture, so a whole review can be kept or shared in one go.': 'ملف واحد يحوي كل أداة وجدت شيئاً في هذا الالتقاط، حتى تُحفظ مراجعة كاملة أو تُشارك دفعة واحدة.',
    'Tools with results': 'أدوات لها نتائج', 'Total rows': 'إجمالي الصفوف',
    'Name': 'الاسم', 'Rows': 'الصفوف',
    'Download all (JSON)': 'تنزيل الكل (JSON)',
    'No tool found anything in this capture.': 'لا توجد أداة وجدت شيئاً في هذا الالتقاط.'
  });
  TB.register({ id: 'p34exportall', g: 'h', n: 'Export everything', form: [], out: function () {
    var App = window.TabSharkInternals, P = App && App.state.packets;
    if (!P || !P.length) return TB.needCap()();
    var list = KIT.counts(P).filter(function (x) { return x.rows > 0; }).sort(function (a, b) { return b.rows - a.rows; });
    if (!list.length) return '<p>' + esc(t('No tool found anything in this capture.')) + '</p>';
    var total = list.reduce(function (s, x) { return s + x.rows; }, 0);
    var h = '<p class="note">' + esc(t('One file with every tool that found something in this capture, so a whole review can be kept or shared in one go.')) + '</p>';
    h += '<p>' + esc(t('Tools with results')) + ': <b>' + list.length + '</b> &middot; ' + esc(t('Total rows')) + ': <b>' + total + '</b></p>';
    h += '<table class="xtable"><thead><tr><th>' + esc(t('Name')) + '</th><th>' + esc(t('Rows')) + '</th></tr></thead><tbody>';
    h += list.map(function (x) { return '<tr><td>' + esc(t(x.n)) + '</td><td class="num">' + x.rows + '</td></tr>'; }).join('');
    h += '</tbody></table>';
    return h + '<p><button class="btn ghost sm" type="button" data-xk-all="1">' + esc(t('Download all (JSON)')) + '</button></p>';
  } });
  window.TabSharkPack34 = { id: 'p34exportall' };
})();
