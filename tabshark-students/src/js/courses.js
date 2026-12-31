/* The courses: all of them on one page, with their lessons, the exams that were passed and the certificates. A lesson and
   an exam open in the window of the app, where the camera and the order of the lessons are the site's. */
(function () {
  'use strict';
  var S = window.S, L = S.L, all = null, mine = null, pick = 'all', q = '';
  var TRACKS = [['tabs', 'Networks with TabShark', 'الشبكات بتابشارك'], ['net1', 'Network analysis: start', 'تحليل الشبكات: البداية'], ['net2', 'Network analysis: next', 'تحليل الشبكات: متوسط'], ['net3', 'Network analysis: advanced', 'تحليل الشبكات: متقدم'], ['sec', 'Cyber security', 'الأمن السيبراني'], ['netsec', 'Network security', 'أمن الشبكات'], ['orca', 'Orca', 'أوركا'], ['py', 'Python', 'Python'], ['java', 'Java', 'Java'], ['js', 'JavaScript and React', 'JavaScript وReact'], ['ts', 'TypeScript', 'TypeScript'], ['c', 'C', 'C'], ['cpp', 'C++', 'C++'], ['csharp', 'C#', 'C#'], ['go', 'Go', 'Go'], ['rs', 'Rust', 'Rust'], ['php', 'PHP', 'PHP'], ['sql', 'SQL', 'SQL'], ['sh', 'Bash', 'Bash']];
  var name = function (g) { var t = TRACKS.filter(function (x) { return x[0] === g; })[0]; return t ? L(t[1], t[2]) : g; };
  var plain = function (t) { return String(t).toLowerCase().replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي'); };
  async function load() {
    if (!all) { var r = await (await fetch('https://tabshark.cv/library/courses.json')).json(); if (!r || !r.courses || !r.courses.length) throw new Error('empty'); all = r.courses; }
    var m = await S.A.program('learn'); mine = m && m.ok ? m : null;
  }
  var STATE = { solved: ['Passed', 'نجحت'], open: ['The exam is open now', 'الامتحان مفتوح دلوقتي'], ready: ['Exam ready', 'الامتحان جاهز'], review: ['With the reviewer', 'عند المراجع'], wait: ['Opens again soon', 'بيفتح تاني قريب'], violation: ['Closed by a review', 'مقفول بمراجعة'], locked: ['After the one before it', 'بعد اللي قبله'], used: ['Finished', 'خلص'] };
  function exams(c) { return mine ? mine.items.filter(function (x) { return c.exams.indexOf(x.n) >= 0; }) : []; }
  function stateOf(c) { var e = exams(c); if (!e.length || !mine.solving) return ''; if (e.every(function (x) { return x.state === 'solved'; })) return 'solved'; var o = ['open', 'review', 'violation', 'wait', 'ready']; for (var i = 0; i < o.length; i++) if (e.some(function (x) { return x.state === o[i]; })) return o[i]; return e[0].state; }
  function box(c) {
    var s = stateOf(c), e = exams(c), won = e.filter(function (x) { return x.state === 'solved'; }).length, min = c.lessons.reduce(function (a, l) { return a + (l.min || 0); }, 0), h = Math.max(1, Math.round(min / 60));
    return '<article class="card co' + (s === 'solved' ? ' won' : '') + '" data-in><div class="co-h"><i dir="ltr" aria-hidden="true">' + S.esc(c.icon) + '</i><div><h2>' + S.esc(S.T(c.t)) + '</h2><small>' + S.esc(name(c.g)) + '</small></div></div><p>' + S.esc(S.T(c.d)) + '</p>' +
      (s ? '<p class="co-s" data-s="' + s + '">' + S.T(STATE[s] || STATE.ready) + (e.length > 1 ? ' ' + S.n(won + '/' + e.length) : '') + (s === 'solved' && e.length === 1 && e[0].score != null ? ' ' + S.n(e[0].score + '/' + e[0].questions) : '') + '</p>' : '') +
      '<details><summary>' + S.count(c.lessons.length, 'lesson', 'lessons', 'درس واحد', 'درسين', 'دروس', 'درس') + L(', about ', '، حوالي ') + S.count(h, 'hour', 'hours', 'ساعة', 'ساعتين', 'ساعات', 'ساعة') + '</summary><ol>' + c.lessons.map(function (l) { return '<li><button class="link" type="button" data-l="' + c.id + '/' + l.id + '">' + S.esc(S.T(l.t)) + '</button> <small>' + S.n(l.min) + L(' min', ' د') + '</small></li>'; }).join('') + '</ol></details>' +
      '<div class="row"><button class="btn sm blue" type="button" data-l="' + c.id + '">' + L('Open the course', 'افتح الدورة') + '</button></div></article>';
  }
  function certs() {
    var l = mine ? (mine.certificates || []).filter(function (x) { return !x.revoked; }) : [], x = mine && mine.certificate && !mine.certificate.revoked ? [Object.assign({ title: ['Data Structures', 'هياكل البيانات'] }, mine.certificate)] : [];
    l = x.concat(l); if (!l.length) return '';
    return '<section class="card dark" data-in><h2>' + L('Your certificates', 'شهاداتك') + ' ' + S.n(l.length) + '</h2><ul class="co-c">' + l.map(function (c) { return '<li><span><b>' + S.esc(S.T(c.title)) + '</b><small>' + S.n(c.code) + ' · ' + S.date(c.issued) + '</small></span><button class="btn sm" type="button" data-u="' + S.esc(c.url) + '">' + L('Open it', 'افتحها') + '</button><button class="btn sm" type="button" data-copy="' + S.esc(c.url) + '">' + L('Copy the link', 'انسخ اللينك') + '</button></li>'; }).join('') + '</ul></section>';
  }
  function list(el) {
    var w = plain(q).split(/\s+/).filter(Boolean), l = all.filter(function (c) {
      if (pick === 'done' ? stateOf(c) !== 'solved' : pick !== 'all' && c.g !== pick) return false;
      var t = plain(c.t.join(' ') + ' ' + c.d.join(' ') + ' ' + name(c.g) + ' ' + c.lessons.map(function (x) { return x.t.join(' '); }).join(' ')); return w.every(function (x) { return t.indexOf(x) >= 0; });
    }), b = S.$('[data-list]', el);
    S.$('[data-n]', el).textContent = S.count(l.length, 'course', 'courses', 'دورة واحدة', 'دورتين', 'دورات', 'دورة');
    b.innerHTML = l.map(box).join('') || '<p class="wait">' + L('Nothing matches.', 'مفيش نتيجة.') + '</p>';
    S.$$('[data-l]', b).forEach(function (x) { x.onclick = async function () { x.disabled = true; S.set('course', x.dataset.l); try { await window.tabshark.openSite('learn/' + x.dataset.l); } finally { x.disabled = false; } }; });
  }
  /* the finder opens a course by its name */
  S.courseFinds = function () { return (S.status && S.status.training && all || []).map(function (c) { return [S.T(c.t), function () { window.tabshark.openSite('learn/' + c.id); }, name(c.g)]; }); };
  S.page({
    id: 'learn', hidden: function () { return !(S.status && S.status.training); }, name: ['Courses', 'الدورات'], icon: '<path d="M8 7 3 12l5 5M16 7l5 5-5 5M14 4l-4 16"/>',
    draw: async function (el) {
      el.innerHTML = S.head(S.track('learn'), 'CODE', L('Learn', 'اتعلّم'), L('programming and networks', 'برمجة وشبكات'), 'One lesson at a time.', L('Lessons you take part in, an exam, and a certificate anybody can check.', 'دروس بتشارك فيها، وامتحان، وشهادة أي حد يقدر يتأكد منها.'), '<div class="row"><button class="btn blue big" type="button" data-place>' + L('Goals and review', 'الأهداف والمراجعة') + '</button></div>') + '<div data-box><p class="wait">' + L('Loading', 'بنحمّل') + '</p></div>';
      S.words(el); var b = S.$('[data-box]', el), go = S.$('[data-place]', el);
      go.onclick = function () { window.tabshark.openSite('learn'); };
      try { await load(); } catch (e) { if (b.isConnected) { b.innerHTML = '<p class="msg">' + L('The list needs the internet. Check the connection.', 'القايمة محتاجة إنترنت. اتأكد من الاتصال.') + '</p><button class="btn" type="button" data-go="learn">' + L('Try again', 'جرّب تاني') + '</button>'; } return; }
      if (!b.isConnected) return;
      var on = TRACKS.filter(function (t) { return all.some(function (c) { return c.g === t[0]; }); }), last = S.get('course', ''), lc = last && all.filter(function (c) { return c.id === last.split('/')[0]; })[0], done = all.filter(function (c) { return stateOf(c) === 'solved'; }).length;
      b.innerHTML = '<section class="band co-b" data-in><div><b>' + all.length + '</b><span>' + L('courses', 'دورة') + '</span></div><div><b>' + all.reduce(function (a, c) { return a + c.lessons.length; }, 0) + '</b><span>' + L('lessons', 'درس') + '</span></div><div><b>' + (mine ? done : '–') + '</b><span>' + L('passed', 'نجحت فيها') + '</span></div></section>' +
        (lc ? '<section class="card co-last" data-in><span><small>' + L('The last one you opened', 'آخر حاجة فتحتها') + '</small><b>' + S.esc(S.T(lc.t)) + '</b></span><button class="btn blue" type="button" data-again>' + L('Continue', 'كمّل') + '</button></section>' : '') + certs() +
        '<div class="co-f" data-in><input class="find" type="search" aria-label="' + L('Search the courses and lessons', 'دوّر في الدورات والدروس') + '" placeholder="' + L('Search the courses and lessons', 'دوّر في الدورات والدروس') + '"><label>' + L('Field', 'المجال') + ' <select><option value="all">' + L('All of them', 'الكل') + '</option>' + (done ? '<option value="done">' + L('The ones you passed', 'اللي نجحت فيها') + '</option>' : '') + on.map(function (t) { return '<option value="' + t[0] + '">' + S.esc(name(t[0])) + '</option>'; }).join('') + '</select></label><span data-n role="status"></span></div><div class="co-g" data-list></div>';
      S.enter(b); var i = S.$('.find', b), s = S.$('select', b); i.value = q; s.value = pick; if (s.selectedIndex < 0) { pick = 'all'; s.value = pick; }
      i.oninput = function () { q = i.value; list(b); }; s.onchange = function () { pick = s.value; list(b); };
      S.$$('[data-copy]', b).forEach(function (x) { x.onclick = function () { S.copy(x.dataset.copy, x); }; });
      var a = S.$('[data-again]', b); if (a) a.onclick = function () { window.tabshark.openSite('learn/' + last); };
      list(b);
    }
  });
})();
