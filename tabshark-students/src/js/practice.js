/* Practice: cards that come back when they are about to be forgotten, quizzes made on the spot, one challenge a
   day that is the same for everyone, and filters to try on a real capture. */
(function () {
  'use strict';
  var S = window.S, L = S.L, K = window.TabSharkStudy, DAY = 86400000, keys = null;
  var tabs = [['quiz', ['Quizzes', 'اختبارات']], ['cards', ['Cards', 'بطاقات']], ['filters', ['Filters', 'فلاتر']], ['shop', ['Workshop', 'الورشة']], ['tools', ['On a capture', 'على ملف']]];
  function due(deck) { var b = S.get('box', {}), now = Date.now(); return K.cards.map(function (c, i) { return i; }).filter(function (i) { return (!deck || K.cards[i][0] === deck) && (!b[i] || b[i][1] <= now); }); }
  var score = function (t) { var s = S.get('score', {})[t]; return s ? S.n(Math.round(s[0] / s[1] * 100) + '%') : L('New', 'جديد'); };
  /* a question missed here joins the same notebook the analyzer's drills write to (miss() in plan-tools.js) */
  function miss(q) {
    try {
      var k = 'quiz|' + S.T(q.q) + '|' + S.T(q.o[q.a]), l = JSON.parse(localStorage.getItem('tabshark.mistakes.v1') || '[]').filter(function (x) { return x.k !== k; });
      l.unshift({ k: k, src: 'quiz', q: S.T(q.q), pre: q.hex || '', right: S.T(q.o[q.a]), opts: q.o.map(function (o) { return S.T(o); }), why: S.T(q.why), ar: S.ar, at: Date.now(), n: 0, due: 0 });
      localStorage.setItem('tabshark.mistakes.v1', JSON.stringify(l.slice(0, 150)));
    } catch (e) { /* no room: the quiz goes on without it */ }
  }
  /* these run in the analyzer, on the file that is open there or on the sample */
  var TOOLS = [
    ['studyplan', 'PLAN', 'Study plan', 'جدول المذاكرة', 'From today to the exam, day by day, and onto your calendar', 'من النهارده لحد الامتحان، يوم بيوم، وعلى التقويم'],
    ['mistakes', 'RETRY', 'My mistakes', 'كراسة الأخطاء', 'Every question missed comes back until it is right', 'كل سؤال غلط بيرجع لحد ما يتحل صح'],
    ['filterdrill', 'FILTER', 'Filter drills', 'تدريب الفلاتر', 'Write the filter, and it is checked by the packets it finds', 'اكتب الفلتر، والتصحيح على الحزم اللي بيطلعها'],
    ['nextpacket', 'TCP', 'What comes next?', 'إيه اللي هيحصل بعد كده؟', 'Follow a real conversation and say what the next packet is', 'امشي مع محادثة حقيقية وقول الحزمة اللي بعدها إيه'],
    ['headertrainer', 'HEX', 'Header trainer', 'مدرّب الهيدر', 'Some bytes are marked. Name the field', 'بايتات متعلّم عليها. قول اسم الخانة'],
    ['packethunt', 'HUNT', 'Packet hunt', 'صيد الحزم', 'Six packets to find in the capture, by their number', '6 حزم تدوّر عليهم في الملف وتكتب أرقامهم'],
    ['labreport', 'REPORT', 'Lab report', 'تقرير المعمل', 'Tables filled from your capture, and you write the rest', 'الجداول بتتملي من ملفك، وإنت تكتب الباقي']
  ];
  /* these need no file at all */
  var SHOP = [
    ['mockexam', 'EXAM', 'Mock exam', 'امتحان تجريبي', 'Twenty questions, 25 minutes, and a mark for each topic', '20 سؤال في 25 دقيقة، ودرجة لكل موضوع'],
    ['findfault', 'FAULT', 'Find the fault', 'اكتشاف العطل', 'A real complaint, checks to run, and one cause', 'شكوى حقيقية وفحوصات وسبب واحد'],
    ['subnetgym', 'SUBNET', 'Subnetting gym', 'جيم الشبكات الفرعية', 'Typed answers on three levels, with the working', 'إجابات مكتوبة على 3 مستويات، والحل خطوة بخطوة'],
    ['vlsmplan', 'VLSM', 'VLSM planner', 'تقسيم VLSM', 'One network shared out, drawn to scale', 'شبكة واحدة متقسمة ومرسومة بمقياسها'],
    ['tcplab', 'TCP', 'TCP round by round', 'TCP لفة بلفة', 'Lose a segment and watch the window recover', 'سيجمنت بيضيع والنافذة بترجع قدام العين'],
    ['packetbuilder', 'BYTES', 'Build a packet', 'بناء حزمة', 'Real bytes with real checksums, saved as pcap', 'بايتات حقيقية بـchecksum محسوب، وبتتحفظ pcap'],
    ['packetjourney', 'HOPS', 'Journey of a packet', 'رحلة الحزمة', 'What changes at every hop, and why', 'إيه اللي بيتغيّر في كل محطة وليه'],
    ['routepick', 'ROUTE', 'Pick the route', 'اختيار المسار', 'A routing table and a packet: which next hop?', 'جدول توجيه وحزمة: المحطة اللي بعدها مين؟'],
    ['ipv6gym', 'IPV6', 'IPv6 gym', 'جيم IPv6', 'Shorten, find the network, and EUI-64 from a MAC', 'اختصار العنوان والشبكة بتاعته وEUI-64 من الـMAC'],
    ['ospflab', 'OSPF', 'The shortest path', 'أقصر طريق', 'Dijkstra on a drawn network, with the exam table', 'Dijkstra على شبكة مرسومة، ومعاه جدول الامتحان'],
    ['switchlab', 'SWITCH', 'What the switch learns', 'السويتش بيتعلم إيه', 'Frames arrive one by one. Where does the last one go?', 'فريمات بتوصل ورا بعض. الأخير هيروح فين؟'],
    ['natlab', 'NAT', 'Behind the NAT', 'ورا الـNAT', 'Many devices, one address: who gets the answer?', 'أجهزة كتير وعنوان واحد: الرد بيرجع لمين؟'],
    ['acllab', 'ACL', 'Read the access list', 'اقرا قايمة الوصول', 'Which rule decides, and which can never be reached', 'أنهي قاعدة بتقرر، وأنهي مستحيل يتوصلها'],
    ['fraglab', 'MTU', 'Cut to fit', 'تقسيم الحزمة', 'Fragments, the offset field and the MF flag', 'الأجزاء وخانة الـoffset وعلم MF'],
    ['checksumlab', 'SUM', 'The checksum by hand', 'الـchecksum بالإيد', 'Two bytes at a time, with every carry shown', '2 بايت في كل مرة، وكل حمل بيبان'],
    ['crclab', 'CRC', 'CRC by hand', 'الـCRC بالإيد', 'The long division, line by line', 'القسمة المطوّلة سطر سطر'],
    ['delaylab', 'DELAY', 'Delay workshop', 'ورشة التأخير', 'Transmission, propagation, and bandwidth × delay', 'زمن الإرسال والانتشار وbandwidth × delay'],
    ['arqlab', 'ARQ', 'What is sent again', 'إيه اللي بيتبعت تاني', 'Go-Back-N and Selective Repeat with a lost frame', 'Go-Back-N وSelective Repeat مع فريم ضايع'],
    ['keylab', 'KEYS', 'Keys by hand', 'المفاتيح بالإيد', 'RSA and Diffie-Hellman small enough for paper', 'RSA وDiffie-Hellman بأرقام تتحل على ورقة'],
    ['filterread', 'READ', 'A filter in plain words', 'الفلتر بكلام عادي', 'Read what any filter asks for, part by part', 'أي فلتر بيطلب إيه، جزء جزء'],
    ['binrace', '60 SEC', 'Number race', 'سباق الأرقام', 'Binary, hex and masks against the clock', 'ثنائي وست عشري وأقنعة ضد الوقت'],
    ['explainit', 'WORDS', 'In my own words', 'بكلامي أنا', 'Explain an idea and see what was missed', 'شرح الفكرة، وبعدها بيبان اللي نقص'],
    ['linkcheck', 'LINK', 'Check a link', 'فحص لينك', 'What the parts of a link say, before it is opened', 'أجزاء اللينك بتقول إيه قبل ما يتفتح'],
    ['github', 'GITHUB', 'GitHub', 'GitHub', 'Open a capture from your repositories, or save one there', 'فتح ملف من مستودعاتك أو حفظه فيها'],
    ['netexplain', 'NETWORK', 'Explain my network', 'شرح شبكتي', 'Paste ipconfig, ping or tracert and read it in plain words', 'ناتج ipconfig أو ping أو tracert بكلام بسيط']
  ];
  S.practiceTools = SHOP.concat(TOOLS); S.cardsDue = function () { return due().length; };
  function draw(el, tab) {
    el.innerHTML = S.head(S.track('practice'), 'SYN', L('A few minutes', 'كام دقيقة'), L('of practice', 'تدريب'), 'Small steps, every day.', L('Every question explains its answer, right or wrong.', 'كل سؤال بيشرح إجابته، صح أو غلط.')) +
      '<div class="tabs" role="tablist" data-in>' + tabs.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (t[0] === tab) + '" data-tab="' + t[0] + '">' + S.T(t[1]) + '</button>'; }).join('') + '</div><div id="pane"></div>';
    S.words(el); S.$$('[data-tab]', el).forEach(function (b) { b.onclick = function () { S.$$('[data-tab]', el).forEach(function (x) { x.setAttribute('aria-selected', x === b); }); pane(b.dataset.tab); }; }); pane(tab);
  }
  function pane(tab) {
    stop(); var p = S.$('#pane');
    if (tab === 'quiz') {
      var today = S.get('day', {})[S.dayKey()];
      p.innerHTML = '<section class="card dark" data-in><span class="track">' + S.dayKey() + '</span><h2>' + L('Today\'s challenge', 'تحدي النهارده') + '</h2><p>' + (today ? L('Done: ', 'خلصته: ') + S.n(today[0] + '/' + today[1]) + L('. A new one comes tomorrow.', '. بكرة فيه واحد جديد.') : L('Ten mixed questions, the same for every student today.', 'عشر أسئلة من كله، ونفسها عند كل الطلاب النهارده.')) + '</p><button class="btn blue" type="button" data-q="day">' + (today ? L('Do it again', 'عيده') : L('Start', 'ابدأ')) + '</button></section><div class="tiles">' +
        Object.keys(K.topics).map(function (t) { return '<button class="tile" type="button" data-q="' + t + '" data-in><span class="track">' + score(t) + '</span><b>' + S.T(K.topics[t]) + '</b><span>' + L('Ten questions', 'عشر أسئلة') + '</span></button>'; }).join('') + '</div>';
      S.$$('[data-q]', p).forEach(function (b) { b.onclick = function () { quiz(b.dataset.q); }; });
    } else if (tab === 'cards') {
      var n = due().length;
      p.innerHTML = '<section class="card dark" data-in><span class="track">' + L('DUE', 'عليك دلوقتي') + '</span><h2>' + S.count(n, 'card', 'cards', 'بطاقة واحدة', 'بطاقتين', 'بطاقات', 'بطاقة') + '</h2><p>' + L('A card you know comes back after 1, 3, 7, 16, then 35 days. One you missed comes back now.', 'البطاقة اللي تعرفها بترجع بعد يوم، وبعدها 3 و7 و16 و35 يوم. واللي نسيتها بترجع دلوقتي.') + '</p>' + (n ? '<button class="btn blue" type="button" data-d="">' + L('Review twenty', 'راجع عشرين') + '</button>' : '') + '</section><div class="tiles">' +
        Object.keys(K.decks).map(function (d) { var all = K.cards.filter(function (c) { return c[0] === d; }).length, m = due(d).length; return '<button class="tile" type="button" data-d="' + d + '" data-in' + (m ? '' : ' disabled') + '><span class="track">' + S.n(m + '/' + all) + '</span><b>' + S.T(K.decks[d]) + '</b><span>' + (m ? L('Review', 'راجع') : L('Nothing due', 'مفيش عليك حاجة')) + '</span></button>'; }).join('') + '</div>';
      S.$$('[data-d]', p).forEach(function (b) { b.onclick = function () { cards(b.dataset.d); }; });
    } else if (tab === 'tools' || tab === 'shop') {
      p.innerHTML = '<div class="tiles">' + (tab === 'shop' ? SHOP : TOOLS).map(function (t) { return '<button class="tile" type="button" data-k="' + t[0] + '" data-in><span class="track">' + t[1] + '</span><b>' + L(t[2], t[3]) + '</b><span>' + L(t[4], t[5]) + '</span></button>'; }).join('') + '</div>';
      S.$$('[data-k]', p).forEach(function (b) { b.onclick = function () { S.used('tool', b.dataset.k); S.tool(b.dataset.k); }; });
    } else {
      p.innerHTML = '<ul class="filters">' + K.filters.map(function (f, i) { return '<li class="card" data-in><span class="track">' + f[0].toUpperCase() + '</span><b>' + L(f[2], f[3]) + '</b><code dir="ltr">' + S.esc(f[1]) + '</code><div class="row"><button class="btn sm" type="button" data-c="' + i + '">' + L('Copy', 'انسخ') + '</button><button class="btn sm blue" type="button" data-t="' + i + '">' + L('Try it', 'جرّبه') + '</button></div></li>'; }).join('') + '</ul>';
      S.$$('[data-c]', p).forEach(function (b) { b.onclick = function () { S.copy(K.filters[b.dataset.c][1], b); }; }); S.$$('[data-t]', p).forEach(function (b) { b.onclick = function () { S.lab(K.filters[b.dataset.t][1]); }; });
    }
    S.enter(p);
  }
  function stop() { if (keys) document.removeEventListener('keydown', keys); keys = null; }
  function hot(fn) { stop(); keys = function (e) { if (e.target.closest && e.target.closest('input,textarea,.dlg')) return; if (e.ctrlKey || e.altKey || e.metaKey) return; fn(e); }; document.addEventListener('keydown', keys); }

  function quiz(topic) {
    var daily = topic === 'day', seed = daily ? +S.dayKey().replace(/-/g, '') : Math.floor(Math.random() * 1e9), qs = K.set(daily ? 'all' : topic, 10, seed), at = 0, right = 0, el = S.$('#view');
    (function show() {
      var q = qs[at], done = false;
      el.innerHTML = '<div class="run"><div class="run-h"><button class="btn sm" type="button" data-x>' + L('Leave', 'خروج') + '</button><div class="bar"><i style="width:' + at * 10 + '%"></i></div><span>' + S.n(at + 1 + ' / 10') + '</span></div><section class="card q" data-in><span class="track">' + S.T(K.topics[q.topic]) + '</span><h2 tabindex="-1">' + S.esc(S.T(q.q)) + '</h2>' + (q.hex ? '<pre dir="ltr">' + q.hex + '</pre>' : '') + '<div class="opts">' + q.o.map(function (o, i) { return '<button type="button" data-o="' + i + '"><kbd>' + (i + 1) + '</kbd><span dir="auto">' + S.esc(Array.isArray(o) ? S.T(o) : o) + '</span></button>'; }).join('') + '</div><div class="why" role="status"></div></section></div>';
      S.enter(el); S.$('h2', el).focus({ preventScroll: true }); S.$('[data-x]', el).onclick = function () { S.go('practice'); };
      function pick(i) {
        if (done || i >= q.o.length) return; done = true; var ok = i === q.a; if (ok) right++;
        S.$$('[data-o]', el).forEach(function (b, k) { b.disabled = true; if (k === q.a) b.classList.add('yes'); else if (k === i) b.classList.add('no'); });
        S.log('asked'); if (ok) S.log('right'); else miss(q); var s = S.get('score', {}), x = s[q.topic] || [0, 0]; x[0] += ok ? 1 : 0; x[1]++; if (x[1] > 100) { x[0] *= .5; x[1] *= .5; } s[q.topic] = x; S.set('score', s);
        S.$('.why', el).innerHTML = '<b>' + (ok ? L('Right.', 'صح.') : L('Not this one.', 'مش دي.')) + '</b> <span>' + S.esc(S.T(q.why)) + '</span><button class="btn blue" type="button" data-n>' + (at < 9 ? L('Next', 'اللي بعده') : L('See the result', 'شوف النتيجة')) + '</button>';
        var n = S.$('[data-n]', el); n.onclick = function () { at++; if (at < 10) show(); else end(); }; n.focus();
      }
      S.$$('[data-o]', el).forEach(function (b, i) { b.onclick = function () { pick(i); }; });
      hot(function (e) { if (/^[1-4]$/.test(e.key)) pick(+e.key - 1); });
    })();
    function end() {
      stop(); if (daily) { var d = S.get('day', {}), k = S.dayKey(); if (!d[k] || d[k][0] < right) d[k] = [right, 10]; S.set('day', d); }
      el.innerHTML = '<div class="run"><section class="card dark result" data-in><span class="track">' + (daily ? S.dayKey() : S.T(K.topics[topic])) + '</span><div class="huge"><b data-to="' + right + '">0</b><span>/10</span></div><h2>' + (right === 10 ? L('Every one of them.', 'كلهم صح.') : right >= 7 ? L('Solid.', 'ممتاز.') : right >= 4 ? L('Getting there.', 'ماشي كويس.') : L('Worth another round.', 'محتاجة لفة كمان.')) + '</h2><div class="row"><button class="btn blue" type="button" data-r>' + L('Another ten', 'عشرة كمان') + '</button><button class="btn" type="button" data-b>' + L('Back to practice', 'ارجع للتدريب') + '</button></div></section></div>';
      S.numbers(el); S.enter(el); if (right === 10) S.party();
      S.$('[data-r]', el).onclick = function () { quiz(daily ? 'all' : topic); }; S.$('[data-b]', el).onclick = function () { S.go('practice'); }; S.$('[data-r]', el).focus();
    }
  }
  K.topics.all = ['Mixed', 'من كله'];
  function cards(deck) {
    var q = due(deck || null).sort(function () { return Math.random() - .5; }).slice(0, 20), total = q.length, el = S.$('#view'), n = 0;
    (function show() {
      if (!q.length) {
        stop(); el.innerHTML = '<div class="run"><section class="card dark result" data-in><span class="track">DONE</span><div class="huge"><b data-to="' + n + '">0</b></div><h2>' + L('cards reviewed', 'بطاقة اتراجعت') + '</h2><button class="btn blue" type="button" data-b>' + L('Back to cards', 'ارجع للبطاقات') + '</button></section></div>'; S.numbers(el); S.enter(el);
        S.$('[data-b]', el).onclick = function () { S.go('practice', 'cards'); }; return;
      }
      var i = q[0], c = K.cards[i], open = false;
      el.innerHTML = '<div class="run"><div class="run-h"><button class="btn sm" type="button" data-x>' + L('Leave', 'خروج') + '</button><div class="bar"><i style="width:' + (total - q.length) / total * 100 + '%"></i></div><span>' + L('Left: ', 'فاضل: ') + S.n(q.length) + '</span></div><button class="flip" type="button" data-in aria-live="polite"><span class="side face-a"><span class="track">' + S.T(K.decks[c[0]]) + '</span><b>' + S.esc(S.ar ? c[2] : c[1]) + '</b><small>' + L('Space to turn it over', 'مسافة علشان تقلبها') + '</small></span><span class="side face-b" aria-hidden="true"><span class="track">' + S.T(K.decks[c[0]]) + '</span><b>' + S.esc(S.ar ? c[4] : c[3]) + '</b></span></button><div class="row rate" hidden><button class="btn" type="button" data-r="0">' + L('Missed it', 'نسيتها') + ' <kbd>1</kbd></button><button class="btn blue" type="button" data-r="1">' + L('Knew it', 'عارفها') + ' <kbd>2</kbd></button></div></div>';
      S.enter(el); var f = S.$('.flip', el), r = S.$('.rate', el); f.focus({ preventScroll: true }); S.$('[data-x]', el).onclick = function () { S.go('practice', 'cards'); };
      function turn() { open = !open; f.classList.toggle('over', open); S.$('.face-a', f).setAttribute('aria-hidden', open); S.$('.face-b', f).setAttribute('aria-hidden', !open); if (open) r.hidden = false; }
      function rate(ok) { if (r.hidden) return; var b = S.get('box', {}), at = ok ? Math.min(5, (b[i] ? b[i][0] : 0) + 1) : 0; b[i] = [at, ok ? Date.now() + K.boxes[at] * DAY - 3 * 3600000 : 0]; S.set('box', b); q.shift(); if (!ok) q.push(i); else { n++; S.log('cards'); } show(); }
      f.onclick = turn; S.$$('[data-r]', r).forEach(function (b) { b.onclick = function () { rate(b.dataset.r === '1'); }; });
      hot(function (e) { if (e.key === ' ' && document.activeElement !== f) { e.preventDefault(); turn(); } if (e.key === '1') rate(false); if (e.key === '2') rate(true); });
    })();
  }
  S.page({ id: 'practice', name: ['Practice', 'تدرّب'], icon: '<path d="M4 5h16v14H4zM8 9h8M8 13h5"/>', leave: stop, draw: function (el, arg) { if (arg === 'day') { stop(); return quiz('day'); } draw(el, arg || 'quiz'); } });
})();
