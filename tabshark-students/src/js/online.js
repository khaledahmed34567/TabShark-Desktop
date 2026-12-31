/* The workspace, the programming lessons and the ambassadors: TabShark's own pages, opened in a window of the app and
   signed in with this account. Each has a page here that says what it is and opens it. */
(function () {
  'use strict';
  var S = window.S, L = S.L, A = S.A, was = null;
  window.tabshark.onSiteWho(function () { return A.hosted(); });
  /* the window follows the account: signing out closes it, and a link that waited for the sign-in opens */
  function tell() {
    var s = A.session(), uid = s ? (S.status && S.status.open ? s.uid : was || '') : '';
    if (uid !== was) { was = uid; window.tabshark.siteAccount(uid); }
  }
  setInterval(tell, 1500);

  function card(t, x) { return '<section class="card" data-in><h2>' + t + '</h2><p>' + x + '</p></section>'; }
  function page(o) {
    S.page({
      id: o.id, name: o.name, icon: o.icon, hidden: o.hidden,
      draw: function (el) {
        el.innerHTML = S.head(S.track(o.id), o.word, S.T(o.small), S.T(o.big), o.tag, S.T(o.lead), '<div class="row"><button class="btn blue big" type="button" data-place>' + S.T(o.open) + '</button></div>') +
          '<div class="two">' + o.cards.map(function (c) { return card(S.T(c[0]), S.T(c[1])); }).join('') + '</div>';
        S.words(el);
        var b = S.$('[data-place]', el);
        b.onclick = async function () { b.disabled = true; try { await window.tabshark.openSite(o.place); } finally { b.disabled = false; } };
      }
    });
  }
  page({
    id: 'learn', place: 'learn', hidden: function () { return !(S.status && S.status.training); }, name: ['Programming', 'البرمجة'], icon: '<path d="M8 7 3 12l5 5M16 7l5 5-5 5M14 4l-4 16"/>', word: 'CODE',
    small: ['Learn', 'اتعلّم'], big: ['programming', 'البرمجة'], tag: 'One lesson at a time.', open: ['Open the lessons', 'افتح الدروس'],
    lead: ['Lessons explained step by step, with exams and a certificate at the end.', 'دروس بالشرح خطوة خطوة، ومعاها امتحانات وشهادة في الآخر.'],
    cards: [[['Seventy-four courses', '74 دورة'], ['From Python, Java, TypeScript and Orca to Go, Rust and SQL, object-oriented programming and data structures, and long security and networking courses.', 'من Python وJava وTypeScript وOrca لحد Go وRust وSQL، والـOOP وهياكل البيانات، ودورات طويلة في الأمن والشبكات.']],
      [['Your goal', 'هدفك'], ['Choose a goal and the courses line up for it, with a ten-question review and a strip of the days you studied.', 'اختار هدف والدورات بتترتب عليه، ومعاها مراجعة بعشر أسئلة وشريط بالأيام اللي ذاكرت فيها.']],
      [['A certificate', 'الشهادة'], ['Each course ends with one that has a code anybody can check, a PDF, and a picture for LinkedIn.', 'كل دورة آخرها شهادة بكود أي حد يتأكد منه، وPDF، وصورة للينكدإن.']],
      [['The exam', 'الامتحان'], ['It opens here with the camera, like the training files. The app takes the picture of the screen by itself.', 'بيفتح هنا بالكاميرا زي ملفات التدريب، والتطبيق بياخد صورة الشاشة لوحده.']]]
  });
  page({
    id: 'space', place: 'workspace', name: ['Workspace', 'المساحة'], icon: '<path d="M3 4h18v16H3zM9 4v16M12 9h6M12 13h4"/>', word: 'SPACE',
    small: ['Your', 'مساحتك'], big: ['workspace', 'في تابشارك'], tag: 'Pages, tables and boards.', open: ['Open the workspace', 'افتح المساحة'],
    lead: ['Pages inside pages, tables, boards, calendars and mind maps. Share any page with a link.', 'صفحات جوه صفحات، وجداول وبوردات وتقويم وخرايط ذهنية. وشارك أي صفحة بلينك.'],
    cards: [[['The same everywhere', 'نفسها في كل مكان'], ['What you write here is on workspace.tabshark.cv too, with the same account.', 'اللي بتكتبه هنا موجود على workspace.tabshark.cv بنفس الحساب.']],
      [['Tools for studying', 'أدوات للمذاكرة'], ['Flashcards out of your own lines, a calendar of your tasks, a subnet calculator, and the page read aloud.', 'كروت مراجعة من سطورك، وتقويم لمهامك، وحاسبة شبكات، وقراية الصفحة بصوت.']],
      [['Links open here', 'اللينكات بتفتح هنا'], ['A shared workspace link offers to open in this app or stay in the browser. You choose.', 'أي لينك مساحة بيعرض عليك تفتحه في التطبيق أو تكمّل في المتصفح. انت اللي بتختار.']]]
  });
  page({
    id: 'clubs', place: 'ambassadors', name: ['Ambassadors', 'السفراء'], icon: '<path d="M5 21V3M5 4c5-3 9 3 14 0v10c-5 3-9-3-14 0"/>', word: 'CLUB',
    small: ['TabShark', 'سفراء'], big: ['ambassadors', 'تابشارك'], tag: 'Bring TabShark to your campus.', open: ['Open the ambassadors page', 'افتح صفحة السفراء'],
    lead: ['Start a club at your college, plan its events and follow its members.', 'ابدأ نادي في كليتك، ونظّم فعالياته وتابع أعضاءه.'],
    cards: [[['Apply', 'قدّم'], ['The application, its answer and your club are all on that page.', 'التقديم والرد عليه وناديك كلهم في الصفحة دي.']],
      [['Already a member', 'لو انت عضو'], ['Your club, its calendar and its forum open with this account.', 'ناديك والتقويم والمنتدى بيفتحوا بالحساب ده.']]]
  });
  /* every other part of TabShark, each in the window of the app */
  var ALL = [['page/class', 'CLASS', 'Classes', 'الفصول', 'Your teacher\'s files, your marks and what is due', 'ملفات مدرسك ودرجاتك والمطلوب منك'], ['page/site/contest', 'CTF', 'The weekly contest', 'المسابقة الأسبوعية', 'A new capture each week, with a camera and prizes', 'ملف جديد كل أسبوع، بكاميرا وجوايز'],
    ['page/site/library', 'BOOKS', 'The library on the site', 'المكتبة على الموقع', 'Thirty-five booklets to read', '35 كتيب للقراية'], ['page/docs', 'DOCS', 'Documentation', 'التوثيق', 'Each filter and tool explained', 'كل فلتر وأداة بشرحها'],
    ['page/detect', 'DETECT', 'What is this file?', 'الملف ده إيه؟', 'Read a file\'s type from its first bytes', 'اعرف نوع أي ملف من أول بايتاته'], ['page/site/settings', 'SETUP', 'Settings', 'الإعدادات', 'Text size, motion, and where links open', 'حجم الخط والحركة واللينكات تفتح فين'],
    ['page/site/whats-new', 'NEW', 'What\'s new', 'الجديد', 'What changed in TabShark', 'إيه اللي اتغيّر في تابشارك'], ['page/status', 'STATUS', 'Service status', 'حالة الخدمة', 'Is everything running?', 'كل حاجة شغالة؟']];
  S.page({
    id: 'all', name: ['All of TabShark', 'كل تابشارك'], icon: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    draw: function (el) {
      el.innerHTML = S.head(S.track('all'), 'ALL', L('All of', 'كل'), L('TabShark', 'تابشارك'), 'Nothing to open elsewhere.', L('These pages open in a window of the app, with this account.', 'الصفحات دي بتفتح في نافذة جوه التطبيق بنفس الحساب.')) +
        '<div class="tiles">' + ALL.map(function (x) { return '<button class="tile" type="button" data-pl="' + x[0] + '" data-in><span class="track">' + x[1] + '</span><b>' + L(x[2], x[3]) + '</b><span>' + L(x[4], x[5]) + '</span></button>'; }).join('') + '</div>';
      S.words(el); S.$$('[data-pl]', el).forEach(function (b) { b.onclick = async function () { b.disabled = true; try { await window.tabshark.openSite(b.dataset.pl); } finally { b.disabled = false; } }; });
    }
  });
})();
