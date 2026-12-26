'use strict';
/* The plans, side by side, inside the app. It says what each plan opens here and which one the account is
   on; prices live on the website and are never written into the app, where they would go stale. */
(function () {
  var TB = window.TabSharkToolbox; if (!TB) return;
  var esc = TB.esc;
  function L(en, ar) { return document.documentElement.lang === 'ar' ? ar : en; }
  var TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

  function plans() {
    var n = TB.tools.length;
    return [
      { id: 'free', name: L('Free', 'المجاني'), sub: L('Open a capture and read it packet by packet.', 'افتح الملف واقرأه حزمة حزمة.'), items: [
        [L('Packet list, protocol tree and raw bytes', 'قائمة الحزم وشجرة البروتوكول والبايتات الخام')],
        [L('Display filters and search', 'الفلاتر والبحث')],
        [L('Capture summary: name, size, packets, duration', 'ملخص الملف: الاسم والحجم وعدد الحزم والمدة')]] },
      { id: 'basic', name: 'Plus', sub: L('Every analysis tool, for daily work.', 'كل أدوات التحليل للشغل اليومي.'), items: [
        [L('The whole toolbox: ' + n + ' tools', 'صندوق الأدوات كامل: ' + n + ' أداة')],
        [L('Evidence file with a SHA-256 fingerprint', 'ملف أدلة ببصمة SHA-256'), 1],
        [L('The TabShark API', 'واجهة TabShark البرمجية (API)')]] },
      { id: 'pro', top: true, name: 'Pro', sub: L('For people who check captures again and again.', 'للي بيراجع ملفات التقاط باستمرار.'), items: [
        [L('Everything in Plus', 'كل اللي في Plus')],
        [L('Watch rules that check every capture you open', 'قواعد مراقبة بتفحص كل ملف تفتحه'), 1],
        [L('Compare two captures', 'مقارنة ملفين')],
        [L('Every analysis block and 100 AI notes a day', 'كل بلوكات التحليل و100 ملاحظة AI في اليوم')],
        [L('No daily request cap', 'من غير حد يومي للطلبات')]] },
      { id: 'student', family: 'lab', name: L('Student', 'الطالب'), sub: L('Four months at no charge after the university card check.', 'أربع شهور ببلاش بعد التحقق من كارنيه الجامعة.'), items: [
        [L('The whole toolbox: ' + n + ' tools', 'صندوق الأدوات كامل: ' + n + ' أداة')],
        [L('Packet quiz made from your own capture', 'اختبار على الحزم من ملفك أنت'), 1],
        [L('Lab: read a capture step by step', 'المعمل: اقرأ الملف خطوة بخطوة')],
        [L('Evidence file with a SHA-256 fingerprint', 'ملف أدلة ببصمة SHA-256'), 1]] }
    ];
  }
  function currentId() {
    var P = window.TabSharkPlan, id = P && P.state && P.state.known ? P.plan() : '';
    return /^student/.test(id) ? 'student' : id;
  }
  function html() {
    var cur = currentId();
    return '<h2 id="xp-title">' + esc(L('Plans', 'الباقات')) + '</h2><p class="pl-lead">' + esc(cur
      ? L('Your plan is marked. The new tools below are already in this version.', 'باقتك متعلّم عليها. الأدوات الجديدة تحت موجودة في الإصدار ده.')
      : L('Your plan could not be read yet, so none is marked.', 'لسه ما قدرناش نقرأ باقتك، فمفيش باقة متعلّم عليها.')) + '</p>' +
      '<div class="pl-grid">' + plans().map(function (p) {
        return '<section class="pl-card' + (p.top ? ' top' : '') + '" data-plan="' + p.id + '"><h3>' + esc(p.name) + '</h3><p>' + esc(p.sub) + '</p><ul>' +
          p.items.map(function (i) { return '<li>' + TICK + '<span>' + esc(i[0]) + '</span>' + (i[1] ? '<span class="pl-new">' + esc(L('New', 'جديد')) + '</span>' : '') + '</li>'; }).join('') + '</ul>' +
          (p.id === cur ? '<div class="pl-now">' + esc(L('Your plan', 'باقتك الحالية')) + '</div>'
            : p.id === 'free' ? '' : '<button class="btn' + (p.top ? '' : ' ghost') + '" type="button" data-pl-go="' + (p.family || 'app') + '">' +
              esc(p.family ? L('See the student pass', 'شوف باقة الطالب') : L('See the price', 'شوف السعر')) + '</button>') + '</section>';
      }).join('') + '</div><p class="pl-foot">' + esc(L('Prices and payment are on tabshark.cv, in your browser. Your captures stay on this device on every plan.', 'الأسعار والدفع على tabshark.cv في المتصفح. ملفاتك بتفضل على جهازك في كل الباقات.')) + '</p>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pl-go]');
    if (b && window.TabSharkPlan) window.TabSharkPlan.upgrade(b.getAttribute('data-pl-go'));
  });
  document.addEventListener('tabshark:plan', function () {
    var el = document.querySelector('.xpage[data-kind="plans"] #xp-body'); if (el) el.innerHTML = html();
  });
  window.TabSharkPlansPage = { html: html, plans: plans };
})();
