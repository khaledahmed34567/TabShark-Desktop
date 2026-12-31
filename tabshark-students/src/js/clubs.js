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
    h = '<section class="card dark cl" data-in><small>' + (d.role === 'owner' ? L('You are the ambassador', 'إنت السفير') : L('You are a member', 'إنت عضو')) + '</small><h2 dir="auto">' + S.esc(c.name) + '</h2><p dir="auto">' + S.esc([c.faculty, c.university].filter(Boolean).join('، ')) + '</p>' + (d.running ? '' : '<p class="msg">' + L('This club has closed.', 'النادي ده اتقفل.') + '</p>') +
      '<div class="row"><button class="btn sm blue" type="button" data-p="/c/' + S.esc(c.slug) + '">' + L('The club’s page', 'صفحة النادي') + '</button><button class="btn sm" type="button" data-p="/me">' + (d.role === 'owner' ? L('Run the club', 'إدارة النادي') : L('My settings', 'إعداداتي')) + '</button>' + (d.role === 'owner' ? '<button class="btn sm" type="button" data-p="/me/events">' + L('Add an event', 'ضيف حدث') + '</button><button class="btn sm" type="button" data-p="/me/kit">' + L('The kit', 'عدّة السفير') + '</button>' : '') + '</div></section>';
    h += '<section class="card" data-in><h2>' + L('Where it stands', 'الوضع دلوقتي') + '</h2><dl class="cl-k"><dt>' + L('Members', 'الأعضاء') + '</dt><dd>' + S.n(c.members + '/' + c.seats) + '</dd>' + (d.role === 'owner' ? '<dt>' + L('To hold the next event', 'لحد الحدث الجاي') + '</dt><dd class="' + (left < 8 && !d.held ? 'msg' : '') + '">' + (d.held ? L('Done for this period', 'اتعمل في الفترة دي') : S.count(left, 'day', 'days', 'يوم واحد', 'يومين', 'أيام', 'يوم')) + '</dd>' : '<dt>' + L('Events you attended', 'أحداث حضرتها') + '</dt><dd>' + S.n(d.came) + '</dd>') + '<dt>' + L('Your plan runs for', 'باقتك مستمرة') + '</dt><dd>' + S.count(end, 'day', 'days', 'يوم واحد', 'يومين', 'أيام', 'يوم') + '</dd></dl>' +
      (d.ai && d.ai.meter ? '<div class="goal"><div class="bar"><i style="width:' + Math.max(0, Math.min(100, d.ai.left)) + '%"></i></div><span>' + S.n(d.ai.left + '%') + '</span></div><small>' + L('What is left of Layth today', 'الباقي من ليث النهارده') + '</small>' : '') + '</section>';
    return '<div class="two">' + h + '</div>';
  }
  function none() {
    var a = d.applied, w = d.role === 'pending' ? [L('Your request is waiting', 'طلبك مستني الرد'), L('The ambassador of the club will answer it.', 'سفير النادي هيرد عليه.')] : a && a.state === 'pending' ? [L('Your application is with us', 'طلبك عندنا'), L('The answer comes by email.', 'الرد هيجيلك على الإيميل.')] : null;
    return '<div class="two"><section class="card dark" data-in><h2>' + (w ? w[0] : L('Be the ambassador of your college', 'كن سفير كليتك')) + '</h2><p>' + (w ? w[1] : L('A year of the Pro features with the programme’s limits, a club of twenty people, a kit with your name, and a certificate code.', 'سنة بمميزات برو بحدود البرنامج، ونادي من 20 شخص، وعدّة باسمك، وكود للتحقق.')) + '</p><div class="row"><button class="btn blue" type="button" data-p="' + (w ? '/me' : '/apply') + '">' + (w ? L('Follow it', 'تابعه') : L('Apply', 'قدّم')) + '</button></div></section>' +
      '<section class="card" data-in><h2>' + L('Join a club', 'انضم لنادي') + '</h2><p>' + L('Members get Plus for six months, the calendar and the forum. One club for each person.', 'العضو بياخد بلس 6 شهور، والتقويم والمنتدى. ونادي واحد لكل شخص.') + '</p></section></div>';
  }
  function draw(b) {
    var own = d.role === 'owner' || d.role === 'member', soon = d.events.filter(function (e) { return e.at > d.now - 3 * 3600000; }), ids = {}; soon.forEach(function (e) { ids[e.id] = 1; });
    var other = d.calendar.filter(function (e) { return !ids[e.id]; }), H = function (t) { return '<h2 class="cl-h">' + t + '</h2>'; };
    b.innerHTML = (own ? club() + H(L('Your club’s events', 'أحداث ناديك')) + (soon.length ? '<ul class="evs">' + soon.map(function (e) { return event(e, 1); }).join('') + '</ul>' : '<p class="wait">' + L('Nothing is planned yet.', 'لسه مفيش حاجة متحددة.') + '</p>') : none()) +
      (own && d.topics.length ? H(L('In the club’s forum', 'في منتدى النادي')) + '<ul class="topics">' + d.topics.map(function (t) { return '<li><button type="button" class="topic card" data-p="/c/' + S.esc(d.club.slug) + '/t/' + S.esc(t.id) + '"><b dir="auto">' + S.esc(t.title) + '</b><span dir="auto">' + S.esc(t.name) + '</span><i>' + S.n(t.replies) + '<small>' + L('replies', 'رد') + '</small></i></button></li>'; }).join('') + '</ul>' : '') +
      (d.members.length ? H(L('Your members', 'أعضاء ناديك')) + '<ul class="people card">' + d.members.map(function (m) { return '<li><span class="face" aria-hidden="true">' + S.esc((m.name || '?').charAt(0)) + '</span><span><b dir="auto">' + S.esc(m.name) + '</b><small>' + (m.state === 'pending' ? L('Waiting for your answer', 'مستني ردك') : L('Attended ', 'حضر ') + S.n(m.came)) + '</small></span>' + (m.state === 'pending' ? '<button class="btn sm blue" type="button" data-p="/me/members">' + L('Answer', 'رد عليه') + '</button>' : '') + '</li>'; }).join('') + '</ul>' : '') +
      (other.length ? H(L('Coming in every club', 'الجاي في كل النوادي')) + '<ul class="evs">' + other.map(function (e) { return event(e); }).join('') + '</ul>' : '') +
      H(L('All the clubs', 'كل النوادي')) + (d.clubs.length ? '<div class="tiles">' + d.clubs.map(function (c) { return '<button class="tile" type="button" data-p="/c/' + S.esc(c.slug) + '" data-in><span class="track">' + S.esc(c.members + '/' + c.seats) + '</span><b dir="auto">' + S.esc(c.name) + '</b><span dir="auto">' + S.esc(c.university) + '</span></button>'; }).join('') + '</div>' : '<p class="wait">' + L('No club has opened yet. Yours can be the first.', 'لسه مفيش نادي فتح. ناديك ممكن يكون الأول.') + '</p>');
    S.enter(b);
    var find = function (id) { return d.events.concat(d.calendar).filter(function (e) { return e.id === id; })[0]; };
    S.$$('[data-p]', b).forEach(function (x) { x.onclick = async function () { x.disabled = true; try { await place(x.dataset.p); } finally { x.disabled = false; } }; });
    S.$$('[data-ics]', b).forEach(function (x) { x.onclick = function () { S.save('tabshark-event.ics', ics(find(x.dataset.ics)), 'text/calendar'); }; });
    S.$$('[data-going]', b).forEach(function (x) { x.onclick = async function () { x.disabled = true; var r = await S.A.program('club/going', { id: x.dataset.going }); if (!r || !r.ok) { x.disabled = false; return S.toast(L('That did not work. Try again.', 'منفعش. جرّب تاني.'), 1); } if (b.isConnected) open(b); }; });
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
