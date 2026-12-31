/* The first page: today, the next file, the streak, and the way to everything else. */
(function () {
  'use strict';
  var S = window.S, L = S.L, A = S.A;
  S.files = null;
  S.loadFiles = async function () { var j = await A.training(''); if (j && j.ok) S.files = j; return S.files; };
  var BADGE = [
    ['first', 'First question', 'أول سؤال', function () { return S.total('asked') > 0; }], ['fifty', '50 right answers', '50 إجابة صح', function () { return S.total('right') >= 50; }], ['five', '500 right answers', '500 إجابة صح', function () { return S.total('right') >= 500; }],
    ['week', '7 days in a row', '7 أيام ورا بعض', function () { return S.streak() >= 7; }], ['month', '30 days in a row', '30 يوم ورا بعض', function () { return S.streak() >= 30; }], ['focus', '10 hours of focus', '10 ساعات تركيز', function () { return S.total('focus') >= 600; }],
    ['cards', '100 cards reviewed', '100 بطاقة', function () { return S.total('cards') >= 100; }], ['file', 'First file solved', 'أول ملف اتحل', function () { return !!(S.files && S.files.solved); }], ['all', 'All twenty files', 'العشرين ملف', function () { return !!(S.files && S.files.complete); }]
  ];
  S.badges = function () {
    var had = S.get('badges', []), fresh = BADGE.filter(function (b) { return had.indexOf(b[0]) < 0 && b[3](); }); if (!fresh.length) return;
    S.set('badges', had.concat(fresh.map(function (b) { return b[0]; }))); S.party(); fresh.forEach(function (b) { S.toast(L('New badge: ', 'شارة جديدة: ') + L(b[1], b[2])); });
  };
  S.badgeList = function () { var had = S.get('badges', []); return '<ul class="badges">' + BADGE.map(function (b, i) { var on = had.indexOf(b[0]) >= 0; return '<li class="' + (on ? 'on' : '') + '"><i aria-hidden="true">' + ('0' + (i + 1)).slice(-2) + '</i><b>' + L(b[1], b[2]) + '</b><small>' + (on ? L('Earned', 'معاك') : L('Not yet', 'لسه')) + '</small></li>'; }).join('') + '</ul>'; };
  /* seven weeks of days, darker where more was done */
  S.heat = function (weeks) {
    var days = S.get('days', {}), d = new Date(), out = ''; d.setDate(d.getDate() - (weeks * 7 - 1));
    for (var i = 0; i < weeks * 7; i++) { var x = days[S.dayKey(d)] || {}, n = (x.right || 0) + (x.cards || 0) + (x.focus || 0) + (x.files || 0) * 20, l = !n ? 0 : n < 10 ? 1 : n < 30 ? 2 : 3; out += '<i class="h' + l + '" title="' + S.esc(S.date(d, { day: 'numeric', month: 'short' })) + '"></i>'; d.setDate(d.getDate() + 1); }
    return '<div class="heat" role="img" aria-label="' + L('Your last days', 'أيامك اللي فاتت') + '">' + out + '</div>';
  };
  S.page({
    id: 'home', name: ['Home', 'الرئيسية'], icon: '<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/>',
    draw: function (el) {
      var st = S.status, name = (st.application.name || st.email.split('@')[0]).split(' ')[0], h = new Date().getHours(), n = st.notice, k = S.streak(), day = S.get('days', {})[S.dayKey()] || {}, goal = S.get('goal', 20), done = (day.right || 0) + (day.cards || 0);
      var tile = function (id, track, title, text) { return S.pages[id] && !(S.pages[id].hidden && S.pages[id].hidden()) ? '<button class="tile" type="button" data-go="' + id + '" data-in><span class="track">' + track + '</span><b>' + title + '</b><span>' + text + '</span></button>' : ''; };
      el.innerHTML = S.head(S.track('home'), 'PCAP', (h < 12 ? L('Good morning, ', 'صباح الخير يا ') : L('Good evening, ', 'مساء الخير يا ')) + '<bdi>' + S.esc(name) + '</bdi>', L('What today?', 'هنتعلم إيه؟'), 'Your packets, your pace.', L('Open a capture, answer a few questions, or read a page. A little every day is enough.', 'افتح ملف، جاوب كام سؤال، أو اقرا صفحة. شوية كل يوم كفاية.'),
        '<div class="row"><button class="btn blue big" type="button" data-go="lab">' + L('Open the analyzer', 'افتح المحلل') + '</button><button class="btn big" type="button" data-day>' + L('Today\'s challenge', 'تحدي النهارده') + '</button></div>') +
        (n && S.get('seen', '') !== n.id ? '<div class="notice" data-in><b>TabShark</b><span dir="auto">' + S.esc(n[S.ar ? 'ar' : 'en']) + '</span>' + (n.href ? '<button class="btn sm" type="button" data-u="' + S.esc(n.href) + '">' + L('Open', 'افتح') + '</button>' : '') + '<button class="x" type="button" data-seen aria-label="' + L('Hide', 'اخفي') + '">×</button></div>' : '') +
        '<section class="band" data-in><div><b data-to="' + k + '">0</b><span>' + L(k === 1 ? 'day in a row' : 'days in a row', 'يوم ورا بعض') + '</span></div><div><b data-to="' + S.total('right') + '">0</b><span>' + L('right answers', 'إجابة صح') + '</span></div><div data-files><b>–</b><span>' + L('files solved', 'ملفات اتحلت') + '</span></div><div><b data-to="' + S.total('focus') + '">0</b><span>' + L('minutes of focus', 'دقيقة تركيز') + '</span></div></section>' +
        '<div class="two" data-in><section class="card"><h2>' + L('Today\'s goal', 'هدف النهارده') + '</h2><div class="goal"><div class="bar"><i style="width:' + Math.min(100, done / goal * 100) + '%"></i></div><span>' + S.n(done + ' / ' + goal) + '</span></div><p>' + (done >= goal ? L('Done for today. Anything more is extra.', 'خلّصت هدف النهارده. أي حاجة زيادة مكسب.') : L('Right answers and reviewed cards both count.', 'الإجابات الصح والبطاقات بيتحسبوا مع بعض.')) + '</p><label class="inline">' + L('Goal', 'الهدف') + ' <select data-goal>' + [10, 20, 40, 60].map(function (x) { return '<option' + (x === goal ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label></section>' +
        '<section class="card"><h2>' + L('Your last seven weeks', 'آخر 7 أسابيع') + '</h2>' + S.heat(7) + '</section></div>' +
        '<div class="tiles">' + tile('files', 'CAPTURES', L('Training files', 'ملفات التدريب'), L('Twenty captures, each with a guide and questions', '20 ملف، كل واحد بشرحه وأسئلته')) + tile('desk', 'DESK', L('Study desk', 'عدّة المذاكرة'), L('Timetable, deadlines, average and seven more', 'الجدول والمواعيد والمعدل و7 كمان')) + tile('all', 'ALL', L('All of TabShark', 'كل تابشارك'), L('Classes, the contest, documentation and more', 'الفصول والمسابقة والتوثيق وغيرهم')) + tile('learn', 'CODE', L('Courses', 'الدورات'), L('Programming, networks and security, with a certificate', 'برمجة وشبكات وأمن، بشهادة')) + tile('orca', 'ORCA', L('Orca', 'أوركا'), L('Write our own language and run it here', 'اكتب بلغتنا وشغّلها هنا')) + tile('clubs', 'CLUB', L('Ambassadors', 'السفراء'), L('Your club, its events and its forum', 'ناديك وأحداثه ومنتداه')) + tile('space', 'SPACE', L('Workspace', 'المساحة'), L('Your pages, tables and boards', 'صفحاتك وجداولك وبورداتك')) + tile('practice', 'DRILLS', L('Practice', 'تدرّب'), L('Cards, quizzes and filters', 'بطاقات واختبارات وفلاتر')) + tile('library', 'BOOKLETS', L('Library', 'المكتبة'), L('Booklets in Arabic and English', 'كتيبات بالعربي والإنجليزي')) + tile('layth', 'LAYTH', L('Ask Layth', 'اسأل ليث'), L('A networks tutor that answers in your language', 'مدرّس شبكات بيرد بلغتك')) + tile('community', 'PEOPLE', L('Community', 'المجتمع'), L('Ask, answer and follow other students', 'اسأل، وجاوب، وتابع زمايلك')) + tile('notes', 'NOTES', L('Notes', 'ملاحظات'), L('With a focus timer beside them', 'ومعاها مؤقت للتركيز')) + '</div>';
      S.words(el); S.numbers(el);
      S.$('[data-day]', el).onclick = function () { S.go('practice', 'day'); };
      S.$('[data-goal]', el).onchange = function (e) { S.set('goal', +e.target.value); S.go('home'); };
      var x = S.$('[data-seen]', el); if (x) x.onclick = function () { S.set('seen', n.id); x.parentNode.remove(); };
      /* a newer installer: said once on this page. The Store updates its own copy. */
      window.tabshark.version().then(async function (v) {
        if (!v || v.store) return; var r; try { r = await (await fetch('https://tabshark.cv/students.json')).json(); } catch (e) { return; }
        var num = function (x) { return String(x).split('.').reduce(function (n, y) { return n * 1000 + +y; }, 0); }, p = S.$('.poster', el); if (!p || !/^\d+\.\d+\.\d+$/.test(r && r.version) || num(r.version) <= num(v.version)) return;
        p.insertAdjacentHTML('afterend', '<div class="notice"><b>' + S.n(r.version) + '</b><span>' + L('A newer version of the app is ready.', 'فيه نسخة أحدث من التطبيق.') + '</span><button class="btn sm" type="button" data-u="https://tabshark.cv/student-app">' + L('Get it', 'نزّلها') + '</button></div>');
      });
      S.loadFiles().then(function (j) {
        var b = S.$('[data-files] b', el); if (!b) return; b.innerHTML = j ? S.n(j.solved + '/' + j.total) : '–'; if (!j) return; S.badges();
        var next = j.solving && j.items.filter(function (i) { return i.state === 'open' || i.state === 'ready'; })[0], t = S.$('[data-go=files]', el);
        if (next && t) { t.classList.add('on'); t.lastChild.textContent = L('Next: ', 'اللي عليه الدور: ') + S.T(next.title); }
      });
    }
  });
})();
