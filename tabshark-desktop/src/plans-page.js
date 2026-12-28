'use strict';
/* The plans, side by side, inside the app. It says what each plan opens here and which one the account is
   on; prices live on the website and are never written into the app, where they would go stale. */
(function () {
  var TB = window.TabSharkToolbox; if (!TB) return;
  var esc = TB.esc;
  function L(en, ar) { return document.documentElement.lang === 'ar' ? ar : en; }
  var TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

  /* the tools of one kind of plan, by the names the toolbox gives them */
  function own(g) {
    var T = window.TabSharkPlanTools; if (!T) return [];
    return Object.keys(T.tools).filter(function (k) { return T.tools[k].group === g; }).map(function (k) { return [L(T.tools[k].n[0], T.tools[k].n[1]), 1]; });
  }
  function plans() {
    var n = TB.tools.filter(function (t) { return t.g !== 'x'; }).length;
    return [
      { id: 'free', name: L('Free', 'المجاني'), sub: L('See what a file is before you analyse it.', 'اعرف الملف ده إيه قبل ما تحلله.'), items: [
        [L('One capture a day, up to 5 MB', 'التقاط واحد في اليوم، لحد 5 ميجا')],
        [L('File details: name, size, packets, duration', 'بيانات الملف: الاسم والحجم وعدد الحزم والمدة')]].concat(own('all')) },
      { id: 'basic', name: 'Plus', need: 'basic', sub: L('The analyzer and the toolbox, for daily work.', 'المحلل وصندوق الأدوات للشغل اليومي.'), items: [
        [L('Packet list, protocol tree, filters and search', 'قائمة الحزم وشجرة البروتوكول والفلاتر والبحث')],
        [L('The toolbox: ' + n + ' tools', 'صندوق الأدوات: ' + n + ' أداة')],
        [L('Saved filters, time format, go to packet and marks', 'الفلاتر المحفوظة وشكل الوقت والذهاب لحزمة والعلامات')],
        [L('Security report and PDF with a verification code', 'تقرير الأمان وPDF بكود تحقق')],
        [L('The TabShark API', 'واجهة TabShark البرمجية (API)')]] },
      { id: 'pro', top: true, name: 'Pro', need: 'pro', sub: L('For people who check captures again and again.', 'للي بيراجع ملفات التقاط باستمرار.'), items: [
        [L('Everything in Plus', 'كل اللي في Plus')],
        [L('Statistics, problems list and insights', 'الإحصائيات وقائمة المشاكل والتحليلات')],
        [L('Follow stream, CSV export and save as pcap', 'تتبع الجلسة وتصدير CSV والحفظ كملف pcap')],
        [L('Watch rules that check every capture you open', 'قواعد مراقبة بتفحص كل ملف تفتحه')],
        [L('Compare two captures', 'مقارنة ملفين')],
        [L('The TabShark library', 'مكتبة تابشارك')]].concat(own('git'), own('pro')) },
      { id: 'student', family: 'lab', name: L('Student', 'الطالب'), sub: L('Four months at no charge after the university card check.', 'أربع شهور ببلاش بعد التحقق من كارنيه الجامعة.'), items: [
        [L('Everything in Plus', 'كل اللي في Plus')],
        [L('Packet quiz made from your own capture', 'اختبار على الحزم من ملفك أنت')],
        [L('Lab: read a capture step by step', 'المعمل: اقرأ الملف خطوة بخطوة')],
        [L('The TabShark library', 'مكتبة تابشارك')]].concat(own('git'), own('lab')) },
      { id: 'teacher', name: L('Teacher', 'المعلم'), need: 'teacher', sub: L('Pro for teachers, after a work ID check.', 'برو للمعلمين، بعد التحقق من بطاقة العمل.'), items: [
        [L('Everything in Pro', 'كل اللي في Pro')],
        [L('Exam in four versions, and marking the answers', 'امتحان بأربع نماذج، وتصحيح الإجابات')],
        [L('Lesson plan from a capture', 'خطة درس من ملف التقاط')],
        [L('Class-safe copy, and one file for each topic', 'نسخة آمنة للفصل، وملف لكل موضوع')]] },
      { id: 'company', name: L('Company', 'الشركات'), need: 'company5', sub: L('For a team of 5, 10 or 25.', 'لفريق من 5 أو 10 أو 25.'), items: [
        [L('The whole analyzer, as in Pro', 'المحلل كامل زي Pro')],
        [L('Ten captures at once, and a device inventory', 'عشر ملفات مرة واحدة، وجرد الأجهزة')],
        [L('Policy check and SIEM export', 'فحص السياسة وتصدير لـSIEM')],
        [L('Usage by key', 'الاستهلاك لكل مفتاح')]].concat(own('team')) }
    ];
  }
  function currentId() {
    var P = window.TabSharkPlan, id = P && P.state && P.state.known ? P.plan() : '';
    return /^student/.test(id) ? 'student' : /^company/.test(id) ? 'company' : id;
  }
  function html() {
    var cur = currentId();
    return '<h2 id="xp-title">' + esc(L('Plans', 'الباقات')) + '</h2><p class="pl-lead">' + esc(cur
      ? L('Your plan is marked. The same plan works here and on the site.', 'باقتك متعلّم عليها. نفس الباقات بتشتغل هنا وعلى الموقع.')
      : L('Your plan could not be read yet, so none is marked.', 'لسه ما قدرناش نقرأ باقتك، فمفيش باقة متعلّم عليها.')) + '</p>' +
      '<div class="pl-grid">' + plans().map(function (p) {
        return '<section class="pl-card' + (p.top ? ' top' : '') + '" data-plan="' + p.id + '"><h3>' + esc(p.name) + '</h3><p>' + esc(p.sub) + '</p><ul>' +
          p.items.map(function (i) { return '<li>' + TICK + '<span>' + esc(i[0]) + '</span>' + (i[1] ? '<span class="pl-new">' + esc(L('New', 'جديد')) + '</span>' : '') + '</li>'; }).join('') + '</ul>' +
          (p.id === cur ? '<div class="pl-now">' + esc(L('Your plan', 'باقتك الحالية')) + '</div>'
            : p.id === 'free' ? '' : '<button class="btn' + (p.top ? '' : ' ghost') + '" type="button" data-pl-go="' + (p.family || p.need) + '">' +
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
