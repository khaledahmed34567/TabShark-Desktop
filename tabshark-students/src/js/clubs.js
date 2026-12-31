/* The ambassadors programme: the club this account is in, what is coming, and every other club. What a member does most
   is done here: say "I am going", and say "I am here" with the code on the ambassador's screen. The rest opens in the
   window of the app. */
(function () {
  'use strict';
  var S = window.S, L = S.L, DAY = 86400000, d = null;
  var place = function (p) { return window.tabshark.openSite('page/ambassadors' + p); };
  var at = function (t) { return new Date(t).toLocaleString(S.ar ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }); };
  var WHY = { door: ['The door is not open yet, or it has closed.', 'التسجيل لسه مفتحش أو اتقفل.'], code: ['That is not the code on the screen.', 'ده مش الكود اللي على الشاشة.'], notin: ['This event belongs to another club.', 'الحدث ده بتاع نادي تاني.'], slow: ['Too many tries. Wait ten minutes.', 'محاولات كتير. استنى عشر دقايق.'] };
  /* one event in the form every calendar reads */
  function ics(e) {
    var t = function (x) { return new Date(x).toISOString().replace(/[-:]|\.\d+/g, ''); }, s = function (x) { return String(x || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'); };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TabShark//Students//EN', 'BEGIN:VEVENT', 'UID:' + e.id + '@tabshark.cv', 'DTSTAMP:' + t(Date.now()), 'DTSTART:' + t(e.at), 'DTEND:' + t(e.at + 3600000), 'SUMMARY:' + s(e.title), 'LOCATION:' + s(e.place || e.link), 'DESCRIPTION:' + s(e.club), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }
  S.clubIcs = ics;
  function event(e, own) {
    var past = e.at < d.now - 3600000, near = d.now >= e.at - 1800000 && d.now <= e.at + 3600000, x = new Date(e.at);
    return '<li class="card ev" data-in><div class="ev-d" aria-hidden="true"><b>' + x.getDate() + '</b><small>' + x.toLocaleDateString(S.ar ? 'ar-EG' : 'en-GB', { month: 'short' }) + '</small></div><div><small>' + S.esc(S.T(e.kind)) + (own ? '' : ' · ' + S.esc(e.club)) + '</small><h3 dir="auto">' + S.esc(e.title) + '</h3><p>' + S.esc(at(e.at)) + (e.place ? ' · <bdi>' + S.esc(e.place) + '</bdi>' : '') + '</p><small>' + S.n(e.going) + ' ' + L('going', 'هيحضروا') + '</small></div><div class="ev-a">' +
      (own && d.role === 'member' && near ? '<button class="btn sm blue" type="button" data-here="' + e.id + '">' + L('I am here', 'أنا هنا') + '</button>' : '') + (own && !past ? '<button class="btn sm' + (e.mine ? '' : ' blue') + '" type="button" data-going="' + e.id + '">' + (e.mine ? L('Not going', 'مش هحضر') : L('I am going', 'هحضر')) + '</button>' : '') +
      (!past ? '<button class="btn sm" type="button" data-ics="' + e.id + '">' + L('Add to my calendar', 'ضيفه لتقويمي') + '</button>' : '') + (own && e.link && !past ? '<button class="btn sm" type="button" data-u="' + S.esc(e.link) + '">' + L('Open the link', 'افتح اللينك') + '</button>' : '') + '</div></li>';
  }
  function club() {
    var c = d.club, left = Math.max(0, Math.ceil((c.window - d.now) / DAY)), end = Math.max(0, Math.ceil((d.until - d.now) / DAY)), h;
    h = '<section class="card dark cl" data-in><small>' + (d.role === 'owner' ? L('You are the ambassador', 'إنت السفير') : L('You are a member', 'إنت عضو')) + '</small><h2 dir="auto">' + S.esc(c.name) + '</h2>' + (c.level ? '<div class="cl-lv">' + fin(c.level) + '<b>' + S.esc(S.T(c.level_name)) + '</b></div>' : '') + '<p dir="auto">' + S.esc([c.faculty, c.university].filter(Boolean).join('، ')) + '</p>' + (d.running ? '' : '<p class="msg">' + L('This club has closed.', 'النادي ده اتقفل.') + '</p>') +
      '<div class="row"><button class="btn sm blue" type="button" data-p="/c/' + S.esc(c.slug) + '">' + L('The club’s page', 'صفحة النادي') + '</button><button class="btn sm" type="button" data-p="/me">' + (d.role === 'owner' ? L('Run the club', 'إدارة النادي') : L('My settings', 'إعداداتي')) + '</button>' + (d.role === 'owner' ? '<button class="btn sm" type="button" data-p="/me/events">' + L('Add an event', 'ضيف حدث') + '</button><button class="btn sm" type="button" data-p="/me/kit">' + L('The kit', 'عدّة السفير') + '</button><button class="btn sm" type="button" data-p="/me/talk">' + L('News and votes', 'أخبار وتصويت') + '</button><button class="btn sm" type="button" data-p="/me/report">' + L('The report', 'التقرير') + '</button>' : '') + '</div></section>';
    h += '<section class="card" data-in><h2>' + L('Where it stands', 'الوضع دلوقتي') + '</h2><dl class="cl-k"><dt>' + L('Members', 'الأعضاء') + '</dt><dd>' + S.n(c.members + '/' + c.seats) + '</dd>' + (d.role === 'owner' ? '<dt>' + L('To hold the next event', 'لحد الحدث الجاي') + '</dt><dd class="' + (left < 8 && !d.held ? 'msg' : '') + '">' + (d.held ? L('Done for this period', 'اتعمل في الفترة دي') : S.count(left, 'day', 'days', 'يوم واحد', 'يومين', 'أيام', 'يوم')) + '</dd>' : '<dt>' + L('Events you attended', 'أحداث حضرتها') + '</dt><dd>' + S.n(d.came) + '</dd>') + '<dt>' + L('Your plan runs for', 'باقتك مستمرة') + '</dt><dd>' + S.count(end, 'day', 'days', 'يوم واحد', 'يومين', 'أيام', 'يوم') + '</dd></dl>' +
      (d.ai && d.ai.meter ? '<div class="goal"><div class="bar"><i style="width:' + Math.max(0, Math.min(100, d.ai.left)) + '%"></i></div><span>' + S.n(d.ai.left + '%') + '</span></div><small>' + L('What is left of Layth today', 'الباقي من ليث النهارده') + '</small>' : '') + '</section>';
    return '<div class="two">' + h + '</div>';
  }
  /* the club's level: the fin, and one wave for each step */
  function fin(n) {
    var w = ''; for (var i = 0; i < 4; i++) w += '<path d="M' + (3 + i % 2 * 2) + ' ' + (35 + i * 5.4) + 'c5-3.4 8-3.4 13 0s8 3.4 13 0 8-3.4 13 0" fill="none" stroke="' + (i < n ? '#5C8DFF' : 'currentColor') + '" stroke-opacity="' + (i < n ? 1 : 0.25) + '" stroke-width="2.6" stroke-linecap="round"/>';
    return '<svg viewBox="0 0 48 56" width="52" height="61" aria-hidden="true"><path d="M11 30C14 17 23 7 38 3c-5 7-5.4 16-1.4 26.4-7-3-17.5-3-25.6.6Z" fill="' + (n === 4 ? '#FFB020' : 'currentColor') + '"/>' + w + '</svg>';
  }
  var STAR = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M12 2.8c.7 2.3 1.6 4.5 2.9 6.3 2.1.2 4.4.3 6.4 1-1.6 1.7-3.4 3-4.9 4.7.4 2.2 1.1 4.3 1.3 6.5-2-.8-3.8-2.1-5.7-3.1-1.9 1-3.7 2.3-5.7 3.1.2-2.2.9-4.3 1.3-6.5-1.5-1.7-3.3-3-4.9-4.7 2-.7 4.3-.8 6.4-1C10.4 7.3 11.3 5.1 12 2.8Z"/></svg>';
  /* what is waiting inside the club: the question that is up, the sessions to rate, the certificate and the news */
  function inside() {
    var p = d.poll, c = d.certificate, h = '', own = d.role === 'owner', one = L('One thing to keep or to change', 'حاجة واحدة تفضل أو تتغيّر');
    if (p) h += '<section class="card" data-in><small>' + (own ? L('Your question to the members', 'سؤالك للأعضاء') : L('Your ambassador is asking', 'السفير بيسألكم')) + '</small><h2 dir="auto">' + S.esc(p.q) + '</h2><div class="pol">' + p.options.map(function (o, i) {
      var seen = own || p.mine >= 0 || !p.open;
      return '<button type="button" class="' + (p.mine === i ? 'on' : '') + '" data-vote="' + i + '" aria-pressed="' + (p.mine === i) + '"' + (p.open ? '' : ' disabled') + '><i style="width:' + (seen && p.total ? Math.round(p.n[i] / p.total * 100) : 0) + '%"></i><b dir="auto">' + S.esc(o) + '</b>' + (seen ? '<span>' + S.n(p.n[i]) + '</span>' : '') + '</button>';
    }).join('') + '</div><small>' + (p.open ? L('You can change your answer while it is open.', 'تقدر تغيّر إجابتك طول ما السؤال مفتوح.') : L('The vote is closed.', 'التصويت اتقفل.')) + '</small></section>';
    (d.rate || []).forEach(function (e) {
      h += '<section class="card" data-in data-rate="' + S.esc(e.id) + '"><small>' + L('How was it?', 'كانت إزاي؟') + '</small><h2 dir="auto">' + S.esc(e.title) + '</h2><div class="strs" role="group" aria-label="' + L('Stars', 'النجوم') + '">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-n="' + n + '" aria-label="' + L(n + ' of 5', n + ' من 5') + '">' + STAR + '</button>'; }).join('') + '</div><input type="text" maxlength="300" placeholder="' + one + '" aria-label="' + one + '"><div class="row"><button class="btn sm blue" type="button" data-send disabled>' + L('Send', 'ابعت') + '</button><small>' + L('The ambassador reads it without your name.', 'السفير بيقراها من غير اسمك.') + '</small></div></section>';
    });
    if (c) h += '<section class="card" data-in><small>' + (own ? L('Leadership certificate', 'شهادة القيادة') : L('Attendance certificate', 'شهادة الحضور')) + '</small><h2>' + (c.code ? '<bdi>' + S.esc(c.code) + '</bdi>' : c.n >= c.need ? L('Yours is ready to make', 'شهادتك جاهزة تتعمل') : L(c.n + ' of ' + c.need + ' sessions', S.n(c.n) + ' من ' + S.n(c.need) + ' سيشنات')) + '</h2>' +
      (c.n < c.need ? '<div class="goal"><div class="bar"><i style="width:' + Math.round(c.n / c.need * 100) + '%"></i></div></div>' : '<div class="row"><button class="btn sm blue" type="button" data-p="' + (c.code ? '/certificate/' + S.esc(c.code) : '/me') + '">' + (c.code ? L('Open it', 'افتحها') : L('Make it', 'اعملها')) + '</button></div>') + '</section>';
    if (d.news && d.news.length) h += '<section class="card" data-in><small>' + L('News from the club', 'أخبار النادي') + '</small>' + d.news.slice(0, 3).map(function (n) { return '<div class="nws"><h3 dir="auto">' + S.esc(n.title) + '</h3><p dir="auto">' + S.esc(n.body) + '</p></div>'; }).join('') + '</section>';
    return h ? '<div class="cl-in">' + h + '</div>' : '';
  }
  function none() {
    var a = d.applied, w = d.role === 'pending' ? [L('Your request is waiting', 'طلبك مستني الرد'), L('The ambassador of the club will answer it.', 'سفير النادي هيرد عليه.')] : a && a.state === 'pending' ? [L('Your application is with us', 'طلبك عندنا'), L('The answer comes by email.', 'الرد هيجيلك على الإيميل.')] : null;
    return '<div class="two"><section class="card dark" data-in><h2>' + (w ? w[0] : L('Be the ambassador of your college', 'كن سفير كليتك')) + '</h2><p>' + (w ? w[1] : L('A year of the Pro features with the programme’s limits, a club of twenty people, a kit with your name, and a certificate code.', 'سنة بمميزات برو بحدود البرنامج، ونادي من 20 شخص، وعدّة باسمك، وكود للتحقق.')) + '</p><div class="row"><button class="btn blue" type="button" data-p="' + (w ? '/me' : '/apply') + '">' + (w ? L('Follow it', 'تابعه') : L('Apply', 'قدّم')) + '</button></div></section>' +
      '<section class="card" data-in><h2>' + L('Join a club', 'انضم لنادي') + '</h2><p>' + L('Members get Plus for six months, the calendar and the forum. One club for each person.', 'العضو بياخد بلس 6 شهور، والتقويم والمنتدى. ونادي واحد لكل شخص.') + '</p></section></div>';
  }
  function draw(b) {
    var own = d.role === 'owner' || d.role === 'member', soon = d.events.filter(function (e) { return e.at > d.now - 3 * 3600000; }), ids = {}; soon.forEach(function (e) { ids[e.id] = 1; });
    var other = d.calendar.filter(function (e) { return !ids[e.id]; }), H = function (t) { return '<h2 class="cl-h">' + t + '</h2>'; };
    b.innerHTML = (own ? club() + inside() + H(L('Your club’s events', 'أحداث ناديك')) + (soon.length ? '<ul class="evs">' + soon.map(function (e) { return event(e, 1); }).join('') + '</ul>' : '<p class="wait">' + L('Nothing is planned yet.', 'لسه مفيش حاجة متحددة.') + '</p>') : none()) +
      (own && d.topics.length ? H(L('In the club’s forum', 'في منتدى النادي')) + '<ul class="topics">' + d.topics.map(function (t) { return '<li><button type="button" class="topic card" data-p="/c/' + S.esc(d.club.slug) + '/t/' + S.esc(t.id) + '"><b dir="auto">' + S.esc(t.title) + '</b><span dir="auto">' + S.esc(t.name) + '</span><i>' + S.n(t.replies) + '<small>' + L('replies', 'رد') + '</small></i></button></li>'; }).join('') + '</ul>' : '') +
      (d.members.length ? H(L('Your members', 'أعضاء ناديك')) + '<ul class="people card">' + d.members.map(function (m) { return '<li><span class="face" aria-hidden="true">' + S.esc((m.name || '?').charAt(0)) + '</span><span><b dir="auto">' + S.esc(m.name) + '</b><small>' + (m.state === 'pending' ? L('Waiting for your answer', 'مستني ردك') : L('Attended ', 'حضر ') + S.n(m.came)) + '</small></span>' + (m.state === 'pending' ? '<button class="btn sm blue" type="button" data-p="/me/members">' + L('Answer', 'رد عليه') + '</button>' : '') + '</li>'; }).join('') + '</ul>' : '') +
      (other.length ? H(L('Coming in every club', 'الجاي في كل النوادي')) + '<ul class="evs">' + other.map(function (e) { return event(e); }).join('') + '</ul>' : '') +
      H(L('All the clubs', 'كل النوادي')) + (d.clubs.length ? '<div class="tiles">' + d.clubs.map(function (c) { return '<button class="tile" type="button" data-p="/c/' + S.esc(c.slug) + '" data-in><span class="track">' + S.esc(c.members + '/' + c.seats) + '</span><b dir="auto">' + S.esc(c.name) + '</b><span dir="auto">' + S.esc(c.university) + '</span></button>'; }).join('') + '</div>' : '<p class="wait">' + L('No club has opened yet. Yours can be the first.', 'لسه مفيش نادي فتح. ناديك ممكن يكون الأول.') + '</p>');
    S.enter(b);
    var find = function (id) { return d.events.concat(d.calendar).filter(function (e) { return e.id === id; })[0]; };
    S.$$('[data-p]', b).forEach(function (x) { x.onclick = async function () { x.disabled = true; try { await place(x.dataset.p); } finally { x.disabled = false; } }; });
    S.$$('[data-ics]', b).forEach(function (x) { x.onclick = function () { S.save('tabshark-event.ics', ics(find(x.dataset.ics)), 'text/calendar'); }; });
    S.$$('[data-going]', b).forEach(function (x) { x.onclick = async function () { x.disabled = true; var r = await S.A.program('club/going', { id: x.dataset.going }); if (!r || !r.ok) { x.disabled = false; return S.toast(L('That did not work. Try again.', 'منفعش. جرّب تاني.'), 1); } if (b.isConnected) open(b); }; });
    S.$$('[data-vote]', b).forEach(function (x) { x.onclick = async function () { x.disabled = true; var r = await S.A.program('club/vote', { id: d.poll.id, choice: +x.dataset.vote }); if (!r || !r.ok) { x.disabled = false; return S.toast(L('That did not work. Try again.', 'منفعش. جرّب تاني.'), 1); } if (b.isConnected) open(b); }; });
    S.$$('[data-rate]', b).forEach(function (x) {
      var n = 0, go = S.$('[data-send]', x), st = S.$$('[data-n]', x);
      st.forEach(function (s) { s.onclick = function () { n = +s.dataset.n; go.disabled = false; st.forEach(function (y) { y.classList.toggle('on', +y.dataset.n <= n); y.setAttribute('aria-pressed', +y.dataset.n === n); }); }; });
      go.onclick = async function () { go.disabled = true; var r = await S.A.program('club/rate', { id: x.dataset.rate, stars: n, words: S.$('input', x).value }); if (!r || !r.ok) { go.disabled = false; return S.toast(L('That did not work. Try again.', 'منفعش. جرّب تاني.'), 1); } S.toast(L('Thank you', 'شكرًا ليك')); if (b.isConnected) open(b); };
    });
    S.$$('[data-here]', b).forEach(function (x) { x.onclick = function () {
      var g = S.dialog(L('I am here', 'أنا هنا'), '<p>' + L('Type the code on the ambassador’s screen.', 'اكتب الكود اللي على شاشة السفير.') + '</p><form class="inline-f"><input dir="ltr" maxlength="6" autocomplete="off" autofocus aria-label="' + L('The code', 'الكود') + '"><button class="btn blue" type="submit">' + L('Send', 'ابعت') + '</button></form><p class="msg" role="alert"></p>');
      S.$('form', g).onsubmit = async function (e) { e.preventDefault(); var f = S.$('[type=submit]', g); f.disabled = true; var r = await S.A.program('club/here', { id: x.dataset.here, code: S.$('input', g).value }); f.disabled = false; if (r && r.ok) { g.end(); S.toast(L('You are on the list', 'اتسجّل حضورك')); if (b.isConnected) open(b); } else S.$('.msg', g).textContent = S.T(WHY[r && r.error] || ['That did not work. Try again.', 'منفعش. جرّب تاني.']); };
    }; });
  }
  async function open(b) {
    var r = await S.A.program('club'); if (!b.isConnected) return;
    if (!r || !r.ok || !r.on) { b.innerHTML = '<p class="msg">' + (r && r.ok ? L('The programme is closed for now.', 'البرنامج مقفول دلوقتي.') : r && r.error === 'suspended' ? L('This account is stopped. Write to support.', 'الحساب ده موقوف. كلّم الدعم.') : L('This page needs the internet. Check the connection.', 'الصفحة دي محتاجة إنترنت. اتأكد من الاتصال.')) + '</p><button class="btn" type="button" data-go="clubs">' + L('Try again', 'جرّب تاني') + '</button>'; return; }
    d = r; draw(b);
  }
  S.page({
    id: 'clubs', name: ['Ambassadors', 'السفراء'], icon: '<path d="M5 21V3M5 4c5-3 9 3 14 0v10c-5 3-9-3-14 0"/>',
    draw: function (el) {
      el.innerHTML = S.head(S.track('clubs'), 'CLUB', L('TabShark', 'سفراء'), L('ambassadors', 'تابشارك'), 'Bring TabShark to your campus.', L('Your club, its events and its forum, and what is coming at other colleges.', 'ناديك وأحداثه ومنتداه، والجاي في الكليات التانية.')) + '<div data-box><p class="wait">' + L('Loading', 'بنحمّل') + '</p></div>';
      S.words(el); open(S.$('[data-box]', el));
    }
  });
})();
