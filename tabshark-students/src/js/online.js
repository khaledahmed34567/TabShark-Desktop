/* The workspace and every other part of TabShark's site: its own pages, opened in a window of the app and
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
    id: 'space', place: 'workspace', name: ['Workspace', 'المساحة'], icon: '<path d="M3 4h18v16H3zM9 4v16M12 9h6M12 13h4"/>', word: 'SPACE',
    small: ['Your', 'مساحتك'], big: ['workspace', 'في تابشارك'], tag: 'Pages, tables and boards.', open: ['Open the workspace', 'افتح المساحة'],
    lead: ['Pages inside pages, tables, boards, calendars and mind maps. Share any page with a link.', 'صفحات جوه صفحات، وجداول وبوردات وتقويم وخرايط ذهنية. وشارك أي صفحة بلينك.'],
    cards: [[['The same everywhere', 'نفسها في كل مكان'], ['What you write here is on workspace.tabshark.cv too, with the same account.', 'اللي بتكتبه هنا موجود على workspace.tabshark.cv بنفس الحساب.']],
      [['Tools for studying', 'أدوات للمذاكرة'], ['Flashcards out of your own lines, a calendar of your tasks, a subnet calculator, and the page read aloud.', 'كروت مراجعة من سطورك، وتقويم لمهامك، وحاسبة شبكات، وقراية الصفحة بصوت.']],
      [['Links open here', 'اللينكات بتفتح هنا'], ['A shared workspace link offers to open in this app or stay in the browser. You choose.', 'أي لينك مساحة بيعرض عليك تفتحه في التطبيق أو تكمّل في المتصفح. انت اللي بتختار.']]]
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
