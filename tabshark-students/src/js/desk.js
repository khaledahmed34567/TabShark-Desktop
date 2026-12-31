/* The study desk: the tools that are in this app alone. Everything here is kept on this computer. */
(function () {
  'use strict';
  var S = window.S, L = S.L, E = S.esc, K = window.TabSharkDesk, $ = S.$, $$ = S.$$, timer = 0;
  var DAYS = [6, 0, 1, 2, 3, 4, 5], dayName = function (d) { return new Date(Date.UTC(2027, 0, 3 + d)).toLocaleDateString(S.ar ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', timeZone: 'UTC' }); };
  var F = function (id, label, x, v) { return '<div class="fld"><label for="' + id + '">' + label + '</label><input id="' + id + '" value="' + E(v == null ? '' : v) + '" ' + (x || '') + '></div>'; };
  var del = function (k) { return '<button class="btn sm" type="button" data-del="' + E(k) + '" aria-label="' + L('Delete', 'امسح') + '">×</button>'; };
  function wipe(el, fn) { $$('[data-del]', el).forEach(function (b) { b.onclick = function () { fn(b.dataset.del); }; }); }

  /* 1. the week */
  function week(el) {
    var l = S.get('week', []), n = l.length ? K.next(l, new Date()) : null, bad = '';
    function wait(m) { var h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? L(d + ' d ' + h % 24 + ' h', d + ' ي ' + h % 24 + ' س') : h ? L(h + ' h ' + m % 60 + ' min', h + ' س ' + m % 60 + ' د') : L(m + ' min', m + ' د'); }
    el.innerHTML = (n ? '<section class="card dark"><span class="track">' + (n.on ? 'NOW' : 'NEXT') + '</span><h2 dir="auto">' + E(n.row.name) + '</h2><p>' + (n.on ? L('It is on now, until ', 'شغالة دلوقتي لحد ') + S.n(n.row.to) : L('Starts in ', 'بتبدأ بعد ') + '<b>' + wait(n.wait) + '</b>') + (n.row.room ? L(', ', '، ') + E(n.row.room) : '') + '</p></section>' : '') +
      '<form class="card dk-form" novalidate>' + F('w-n', L('Subject', 'المادة'), 'maxlength="60" dir="auto"') + '<div class="fld"><label for="w-d">' + L('Day', 'اليوم') + '</label><select id="w-d">' + DAYS.map(function (d) { return '<option value="' + d + '">' + dayName(d) + '</option>'; }).join('') + '</select></div>' + F('w-f', L('From', 'من'), 'type="time"', '09:00') + F('w-t', L('To', 'لحد'), 'type="time"', '11:00') + F('w-r', L('Room', 'المكان'), 'maxlength="40" dir="auto"') + '<button class="btn blue" type="submit">' + L('Add', 'ضيف') + '</button><p class="msg" role="alert"></p></form>' +
      (l.length ? '<div class="dk-week">' + DAYS.filter(function (d) { return l.some(function (x) { return x.day === d; }); }).map(function (d) { return '<section class="card"><h3>' + dayName(d) + '</h3><ul>' + l.filter(function (x) { return x.day === d; }).sort(function (a, b) { return K.mins(a.from) - K.mins(b.from); }).map(function (x) { return '<li><span>' + S.n(x.from + ' – ' + x.to) + '</span><b dir="auto">' + E(x.name) + '</b><small dir="auto">' + E(x.room) + '</small>' + del(x.id) + '</li>'; }).join('') + '</ul></section>'; }).join('') + '</div>' : '');
    if (l.length) { el.insertAdjacentHTML('beforeend', '<label class="ck"><input type="checkbox" data-quiet' + (S.get('quiet', 0) ? '' : ' checked') + '> ' + L('Remind me ten minutes before, while the app is open', 'نبّهني قبلها بعشر دقايق والتطبيق مفتوح') + '</label>'); $('[data-quiet]', el).onchange = function (e) { S.set('quiet', e.target.checked ? 0 : 1); }; }
    $('form', el).onsubmit = function (e) {
      e.preventDefault(); var x = { id: Date.now(), name: $('#w-n', el).value.trim(), day: +$('#w-d', el).value, from: $('#w-f', el).value, to: $('#w-t', el).value, room: $('#w-r', el).value.trim() }, c;
      bad = !x.name ? L('Write the subject.', 'اكتب المادة.') : K.mins(x.from) == null || K.mins(x.to) == null || K.mins(x.from) >= K.mins(x.to) ? L('The end has to be after the start.', 'النهاية لازم تكون بعد البداية.') : (c = K.clash(l, x)) ? L('It overlaps with ', 'متعارضة مع ') + c.name + '.' : '';
      if (bad) { $('.msg', el).textContent = bad; return; } l.push(x); if (S.set('week', l)) week(el);
    };
    wipe(el, function (k) { S.set('week', l.filter(function (x) { return String(x.id) !== k; })); week(el); });
  }

  /* 2. what is due */
  function due(el) {
    var l = S.get('due', []), today = S.dayKey(), left = function (d) { return Math.round((Date.parse(d) - Date.parse(today)) / 86400000); };
    l.sort(function (a, b) { return a.done - b.done || (a.at < b.at ? -1 : 1); });
    el.innerHTML = '<form class="card dk-form" novalidate>' + F('d-n', L('Assignment or exam', 'واجب أو امتحان'), 'maxlength="80" dir="auto"') + F('d-d', L('Date', 'اليوم'), 'type="date" min="' + today + '"') + '<button class="btn blue" type="submit">' + L('Add', 'ضيف') + '</button><p class="msg" role="alert"></p></form><ul class="dk-due">' + l.map(function (x) { var n = left(x.at); return '<li class="card' + (x.done ? ' off' : n < 0 ? ' late' : n < 3 ? ' soon' : '') + '"><label><input type="checkbox" data-ok="' + x.id + '"' + (x.done ? ' checked' : '') + '><b dir="auto">' + E(x.name) + '</b></label><span>' + S.date(x.at + 'T12:00') + '</span><strong>' + (x.done ? L('Done', 'خلص') : n < 0 ? L('Late', 'فات معاده') : n === 0 ? L('Today', 'النهارده') : n === 1 ? L('Tomorrow', 'بكرة') : S.count(n, 'day', 'days', 'يوم', 'يومين', 'أيام', 'يوم')) + '</strong>' + del(x.id) + '</li>'; }).join('') + '</ul>';
    $('form', el).onsubmit = function (e) { e.preventDefault(); var n = $('#d-n', el).value.trim(), d = $('#d-d', el).value; if (!n || !/^\d{4}-\d\d-\d\d$/.test(d)) { $('.msg', el).textContent = L('Write a name and choose a day.', 'اكتب الاسم واختار اليوم.'); return; } l.push({ id: Date.now(), name: n, at: d, done: 0 }); if (S.set('due', l)) due(el); };
    $$('[data-ok]', el).forEach(function (b) { b.onchange = function () { l.forEach(function (x) { if (String(x.id) === b.dataset.ok) x.done = b.checked ? 1 : 0; }); S.set('due', l); due(el); }; });
    wipe(el, function (k) { S.set('due', l.filter(function (x) { return String(x.id) !== k; })); due(el); });
  }

  /* 3. the average */
  function gpa(el) {
    var g = S.get('gpa', { max: 4, rows: [{ n: '', h: 3, p: '' }, { n: '', h: 3, p: '' }, { n: '', h: 3, p: '' }], target: '', more: '' });
    el.innerHTML = '<div class="two"><section class="card"><div class="fld"><label for="g-m">' + L('Your college counts out of', 'كليتك بتحسب من') + '</label><select id="g-m">' + [4, 5, 100].map(function (m) { return '<option' + (g.max === m ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></div><div class="dk-rows"></div><button class="btn sm" type="button" data-add>' + L('Another course', 'مادة كمان') + '</button></section><section class="card dark"><span class="track">AVERAGE</span><div class="huge"><b dir="ltr"></b></div><p class="hrs"></p><div class="dk-form in">' + F('g-t', L('I want to reach', 'عاوز أوصل لـ'), 'type="number" step="0.01" min="0"', g.target) + F('g-h', L('Hours left', 'الساعات اللي فاضلة'), 'type="number" min="0"', g.more) + '</div><p class="need" role="status"></p></section></div>';
    var box = $('.dk-rows', el);
    function sum() {
      var r = K.gpa(g.rows.filter(function (x) { return Number(x.p) <= g.max; })), t = Number(g.target), m = Number(g.more), n = g.target !== '' && m > 0 ? K.need(r, t, m) : null;
      $('.huge b', el).textContent = r.value == null ? '-' : r.value.toFixed(2); $('.hrs', el).textContent = L('Hours counted: ', 'ساعات محسوبة: ') + r.hours;
      $('.need', el).textContent = n == null ? '' : n > g.max ? L('Not possible in those hours: it needs an average of ', 'مش ممكن في الساعات دي: محتاج متوسط ') + n.toFixed(2) + '.' : n <= 0 ? L('You are there already.', 'انت وصلت بالفعل.') : L('You need an average of ', 'محتاج متوسط ') + n.toFixed(2) + L(' in the hours left.', ' في الساعات اللي فاضلة.');
      S.set('gpa', g);
    }
    function rows() {
      box.innerHTML = g.rows.map(function (x, i) { return '<div><input aria-label="' + L('Course', 'المادة') + '" placeholder="' + L('Course', 'المادة') + '" data-f="n" data-i="' + i + '" value="' + E(x.n) + '" maxlength="50" dir="auto"><input aria-label="' + L('Hours', 'الساعات') + '" placeholder="' + L('Hours', 'الساعات') + '" data-f="h" data-i="' + i + '" type="number" min="0" value="' + E(x.h) + '"><input aria-label="' + L('Points', 'النقاط') + '" placeholder="' + L('Points', 'النقاط') + '" data-f="p" data-i="' + i + '" type="number" step="0.01" min="0" max="' + g.max + '" value="' + E(x.p) + '">' + del(i) + '</div>'; }).join('');
      $$('[data-f]', box).forEach(function (b) { b.oninput = function () { g.rows[b.dataset.i][b.dataset.f] = b.value; b.setAttribute('aria-invalid', b.dataset.f === 'p' && Number(b.value) > g.max); sum(); }; }); wipe(box, function (k) { g.rows.splice(+k, 1); rows(); });
      sum();
    }
    $('#g-m', el).onchange = function (e) { g.max = +e.target.value; rows(); }; $('#g-t', el).oninput = function (e) { g.target = e.target.value; sum(); }; $('#g-h', el).oninput = function (e) { g.more = e.target.value; sum(); };
    $('[data-add]', el).onclick = function () { g.rows.push({ n: '', h: 3, p: '' }); rows(); var a = $$('[data-f=n]', box); a[a.length - 1].focus(); }; rows();
  }

  /* 4. cards of your own, on the same calendar as the app's cards */
  function decks(el) {
    var l = S.get('mine', []), ready = l.filter(function (c) { return (c.due || 0) <= Date.now(); });
    el.innerHTML = '<div class="two"><section class="card dark"><span class="track">MY CARDS</span><div class="huge"><b>' + ready.length + '</b></div><p>' + L('ready to review, of ', 'جاهزة للمراجعة، من ') + S.n(l.length) + '</p><button class="btn blue" type="button" data-go1' + (ready.length ? '' : ' disabled') + '>' + L('Review', 'راجع') + '</button></section><form class="card" novalidate><div class="fld"><label for="c-t">' + L('One card on each line: question = answer', 'بطاقة في كل سطر: السؤال = الإجابة') + '</label><textarea id="c-t" rows="7" dir="auto" placeholder="' + L('What does ARP ask for? = The MAC address of an IP', 'الـARP بيسأل عن إيه؟ = عنوان MAC بتاع IP معين') + '"></textarea></div><div class="row"><button class="btn blue" type="submit">' + L('Add the cards', 'ضيف البطاقات') + '</button><button class="btn" type="button" data-ex' + (l.length ? '' : ' disabled') + '>' + L('Save as a file', 'احفظها في ملف') + '</button></div><p class="msg" role="alert"></p></form></div>' +
      (l.length ? '<ul class="dk-cards">' + l.map(function (c, i) { return '<li class="card"><b dir="auto">' + E(c.q) + '</b><span dir="auto">' + E(c.a) + '</span>' + del(i) + '</li>'; }).join('') + '</ul>' : '');
    $('form', el).onsubmit = function (e) { e.preventDefault(); var x = K.lines($('#c-t', el).value); if (!x.length) { $('.msg', el).textContent = L('Put = between the question and its answer.', 'حط = بين السؤال وإجابته.'); return; } if (l.length + x.length > 2000) { $('.msg', el).textContent = L('2000 cards at most.', '2000 بطاقة بالكتير.'); return; } if (S.set('mine', l.concat(x.map(function (c) { return { q: c.q, a: c.a, at: 0, due: 0 }; })))) { S.toast(L('Cards added: ', 'بطاقات اتضافت: ') + x.length); decks(el); } };
    $('[data-ex]', el).onclick = function () { S.save('my-cards.txt', l.map(function (c) { return c.q + '\t' + c.a; }).join('\n')); };
    wipe(el, function (k) { l.splice(+k, 1); S.set('mine', l); decks(el); });
    $('[data-go1]', el).onclick = function () {
      var q = ready.slice(0, 20), n = 0;
      (function show() {
        if (!q.length) { el.innerHTML = '<section class="card dark result"><span class="track">DONE</span><div class="huge"><b>' + n + '</b></div><h2>' + L('cards reviewed', 'بطاقة اتراجعت') + '</h2><button class="btn blue" type="button">' + L('Back', 'رجوع') + '</button></section>'; $('button', el).onclick = function () { decks(el); }; return; }
        var c = q[0]; el.innerHTML = '<section class="card dk-one"><span class="track">' + L('LEFT ', 'فاضل ') + q.length + '</span><h2 dir="auto">' + E(c.q) + '</h2><button class="btn blue" type="button" data-s>' + L('Show the answer', 'ورّيني الإجابة') + '</button><div hidden><p class="a" dir="auto">' + E(c.a) + '</p><div class="row"><button class="btn" type="button" data-r="0">' + L('I forgot it', 'نسيتها') + '</button><button class="btn blue" type="button" data-r="1">' + L('I knew it', 'عارفها') + '</button></div></div></section>';
        $('[data-s]', el).focus(); $('[data-s]', el).onclick = function (e) { e.target.hidden = true; $('div[hidden]', el).hidden = false; $('[data-r="1"]', el).focus(); };
        $$('[data-r]', el).forEach(function (b) { b.onclick = function () { var ok = b.dataset.r === '1'; c.at = ok ? Math.min(5, (c.at || 0) + 1) : 0; c.due = ok ? Date.now() + window.TabSharkStudy.boxes[c.at] * 86400000 - 3 * 3600000 : 0; S.set('mine', l); q.shift(); if (ok) { n++; S.log('cards'); } else q.push(c); show(); }; });
      })();
    };
  }

  /* 5. a header, bit by bit */
  function header(el) {
    var ex = K.samples();
    el.innerHTML = '<section class="card"><div class="fld"><label for="h-x">' + L('The bytes of a packet, in hex', 'بايتات الحزمة بالـhex') + '</label><textarea id="h-x" rows="4" dir="ltr" spellcheck="false"></textarea></div><div class="row">' + ex.map(function (x, i) { return '<button class="btn sm" type="button" data-e="' + i + '">' + x[0] + '</button>'; }).join('') + '</div><p class="msg" role="alert"></p></section><div class="dk-head"></div>';
    var t = $('textarea', el), out = $('.dk-head', el);
    function draw() {
      var b = K.bytes(t.value), h = b ? K.read(b.slice(0, 1600)) : []; $('.msg', el).textContent = t.value.trim() && !b ? L('Write pairs of hex digits only.', 'اكتب أزواج hex بس.') : b && (!h.length || h[0].name === 'Data') ? L('Too short, or not an Ethernet or IPv4 packet.', 'قصيرة، أو مش حزمة Ethernet ولا IPv4.') : '';
      out.innerHTML = h.map(function (x) { return '<section class="card"><h3>' + x.name + ' <small>' + S.count(x.size, 'byte', 'bytes', 'بايت واحد', 'بايتين', 'بايت', 'بايت') + '</small></h3>' + (x.fields.length ? '<div class="bits" dir="ltr">' + x.fields.map(function (f) { return '<div style="grid-column:span ' + Math.min(32, f[2]) + '"' + (f[4] === false ? ' class="bad"' : '') + ' title="' + f[2] + ' bits"><small>' + E(f[0]) + (S.ar && f[1] !== f[0] ? '<i dir="rtl">' + E(f[1]) + '</i>' : '') + '</small><b>' + E(f[3]) + '</b>' + (f[4] === undefined ? '' : '<em>' + (f[4] ? L('correct', 'صح') : L('wrong', 'غلط')) + '</em>') + '</div>'; }).join('') + '</div>' : '') + '</section>'; }).join('');
    }
    t.oninput = draw; $$('[data-e]', el).forEach(function (b) { b.onclick = function () { t.value = ex[b.dataset.e][1]; draw(); }; }); t.value = ex[0][1]; draw();
  }

  /* 6. a connection, one packet at a time */
  function talk(el) {
    el.innerHTML = '<form class="card dk-form">' + F('t-u', L('Bytes sent', 'بايتات بتتبعت'), 'type="number" min="1" max="1460"', 300) + F('t-d', L('Bytes answered', 'بايتات الرد'), 'type="number" min="1" max="1460"', 1200) + '<label class="ck"><input type="checkbox" id="t-l"> ' + L('Lose a packet', 'ضيّع حزمة') + '</label><button class="btn blue" type="submit">' + L('Start again', 'ابدأ من الأول') + '</button></form><section class="card dk-talk"><div class="ends"><b>' + L('Client', 'الجهاز') + '<small dir="ltr"></small></b><b>' + L('Server', 'السيرفر') + '<small dir="ltr"></small></b></div><ol></ol><div class="row"><button class="btn blue" type="button" data-n></button></div></section>';
    var l, at;
    function start() { var cl = function (v) { return Math.max(1, Math.min(1460, Math.round(+v) || 1)); }; l = K.talk({ c: 1000 + Math.floor(Math.random() * 8000), s: 20000 + Math.floor(Math.random() * 8000), up: cl($('#t-u', el).value), down: cl($('#t-d', el).value), lost: $('#t-l', el).checked }); at = 0; $('ol', el).innerHTML = ''; ends('CLOSED', 'LISTEN'); step(); }
    function ends(a, b) { var s = $$('.ends small', el); s[0].textContent = a; s[1].textContent = b; }
    function step() {
      var p = l[at++]; $('ol', el).insertAdjacentHTML('beforeend', '<li class="' + (p.from === 'c' ? 'out' : 'in') + (p.lost ? ' lost' : '') + '"><div class="wire" dir="ltr"><b>' + p.flags + '</b><code>seq=' + p.seq + (p.ack === null ? '' : ' ack=' + p.ack) + (p.len ? ' len=' + p.len : '') + '</code></div><p>' + S.T(p.why) + '</p></li>'); ends(p.client, p.server);
      var b = $('[data-n]', el); b.disabled = at === l.length; b.textContent = at === l.length ? L('The connection is closed', 'الاتصال اتقفل') : L('Next packet', 'الحزمة اللي بعدها'); b.scrollIntoView({ block: 'nearest' });
    }
    $('form', el).onsubmit = function (e) { e.preventDefault(); start(); }; $('[data-n]', el).onclick = step; start();
  }

  /* 7. the layers, against the clock */
  function layers(el) {
    var best = S.get('layers', 0), end, q, right, had;
    el.innerHTML = '<section class="card dk-one"><span class="track">60 S</span><h2>' + L('Which layer does it belong to?', 'تبع أنهي طبقة؟') + '</h2><p>' + L('Your best: ', 'أحسن نتيجة: ') + S.n(best) + '</p><button class="btn blue" type="button">' + L('Start', 'ابدأ') + '</button></section>';
    $('button', el).onclick = function () { end = Date.now() + 60000; right = 0; had = -1; ask(); timer = setInterval(function () { var s = Math.max(0, Math.ceil((end - Date.now()) / 1000)), t = $('.dk-t', el); if (!t) return clearInterval(timer); t.textContent = s; if (!s) over(); }, 250); };
    function ask() { var i; do i = Math.floor(Math.random() * K.belongs.length); while (i === had); had = i; q = K.belongs[i]; el.innerHTML = '<section class="card dk-one"><span class="track"><b class="dk-t">' + Math.ceil((end - Date.now()) / 1000) + '</b></span><h2>' + E(S.ar && q[2] ? q[2] : q[0]) + '</h2><div class="dk-lay">' + K.layers.map(function (x, k) { return '<button class="btn big" type="button" data-k="' + k + '">' + S.T(x) + '</button>'; }).join('') + '</div><p>' + L('Right: ', 'صح: ') + S.n(right) + '</p></section>'; $$('[data-k]', el).forEach(function (b) { b.onclick = function () { var ok = +b.dataset.k === q[1]; S.log('asked'); if (ok) { right++; S.log('right'); return ask(); } end -= 3000; b.classList.add('no'); b.disabled = true; $$('[data-k]', el)[q[1]].classList.add('yes'); setTimeout(function () { if (b.isConnected) ask(); }, 900); $$('[data-k]', el).forEach(function (x) { x.disabled = true; }); }; }); }
    function over() { clearInterval(timer); if (right > best) { S.set('layers', right); S.party(); } el.innerHTML = '<section class="card dark result"><span class="track">TIME</span><div class="huge"><b>' + right + '</b></div><h2>' + (right > best ? L('A new best.', 'رقم جديد ليك.') : L('right answers', 'إجابة صح')) + '</h2><button class="btn blue" type="button">' + L('Again', 'تاني') + '</button></section>'; $('button', el).onclick = function () { layers(el); }; }
  }

  /* 8. the lab report */
  var PARTS = [['aim', 'Aim', 'الهدف'], ['tools', 'Tools and the capture', 'الأدوات والملف'], ['steps', 'Steps', 'الخطوات'], ['found', 'What I found, with packet numbers', 'اللي لقيته، بأرقام الحزم'], ['end', 'Conclusion', 'الخلاصة']];
  function report(el) {
    var r = S.get('report', {}), save = function () { S.set('report', r); };
    el.innerHTML = '<form class="card" novalidate><div class="two">' + F('r-t', L('Title', 'العنوان'), 'maxlength="120" dir="auto"', r.t) + F('r-c', L('Course and teacher', 'المادة والمدرس'), 'maxlength="120" dir="auto"', r.c) + '</div>' + PARTS.map(function (p) { return '<div class="fld"><label for="r-' + p[0] + '">' + L(p[1], p[2]) + '</label><textarea id="r-' + p[0] + '" rows="4" dir="auto" maxlength="6000">' + E(r[p[0]]) + '</textarea></div>'; }).join('') + '<div class="row"><button class="btn blue" type="submit">' + L('Save for Word', 'احفظه لـWord') + '</button><button class="btn" type="button" data-md>Markdown</button><button class="btn" type="button" data-clear>' + L('Start a new one', 'ابدأ واحد جديد') + '</button></div><p class="msg" role="alert"></p></form>';
    [['t', 'r-t'], ['c', 'r-c']].concat(PARTS.map(function (p) { return [p[0], 'r-' + p[0]]; })).forEach(function (x) { $('#' + x[1], el).oninput = function (e) { r[x[0]] = e.target.value; clearTimeout(timer); timer = setTimeout(save, 400); }; });
    var me = function () { var a = S.status.application || {}; return [a.name || '', a.university || '', a.faculty || ''].filter(Boolean); }, ok = function () { if ((r.t || '').trim()) return true; $('.msg', el).textContent = L('Write the title first.', 'اكتب العنوان الأول.'); return false; }, full = function () { return PARTS.filter(function (p) { return (r[p[0]] || '').trim(); }); };
    $('form', el).onsubmit = function (e) { e.preventDefault(); if (!ok()) return; save(); S.save('lab-report-' + S.dayKey() + '.doc', '\ufeff<html lang="' + (S.ar ? 'ar' : 'en') + '" dir="' + (S.ar ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8"><title>' + E(r.t) + '</title><style>body{font:12pt/1.7 Arial,sans-serif}h1{font-size:22pt}h2{font-size:14pt;border-bottom:1pt solid #999}p{white-space:pre-wrap}</style></head><body><h1>' + E(r.t) + '</h1><p>' + me().concat([r.c || '', S.date(new Date())]).filter(Boolean).map(E).join('<br>') + '</p>' + full().map(function (p) { return '<h2>' + L(p[1], p[2]) + '</h2><p>' + E(r[p[0]]).replace(/\n/g, '<br>') + '</p>'; }).join('') + '</body></html>', 'application/msword'); };
    $('[data-md]', el).onclick = function () { if (ok()) S.save('lab-report-' + S.dayKey() + '.md', '# ' + r.t + '\n\n' + me().concat([r.c || '', S.date(new Date())]).filter(Boolean).join('  \n') + '\n\n' + full().map(function (p) { return '## ' + L(p[1], p[2]) + '\n\n' + r[p[0]] + '\n'; }).join('\n'), 'text/markdown'); };
    $('[data-clear]', el).onclick = function () { S.ask(L('Start a new report?', 'تبدأ تقرير جديد؟'), L('What is written here is cleared. Save it first if you need it.', 'الكلام اللي هنا هيتمسح. احفظه الأول لو محتاجه.'), L('Clear it', 'امسحه'), function () { S.set('report', {}); report(el); }); };
  }

  /* 9. two players, one computer */
  function duel(el) {
    el.innerHTML = '<form class="card dk-form" novalidate>' + F('p-1', L('First player', 'اللاعب الأول'), 'maxlength="20" dir="auto"', L('First', 'الأول')) + F('p-2', L('Second player', 'اللاعب التاني'), 'maxlength="20" dir="auto"', L('Second', 'التاني')) + '<button class="btn blue" type="submit">' + L('Start', 'ابدأ') + '</button></form><p class="lead">' + L('Ten questions. Each one is for the player whose name is above it, and a wrong answer gives the other one the chance.', '10 أسئلة. كل سؤال للي اسمه فوقه، ولو غلط الفرصة بتروح للتاني.') + '</p>';
    $('form', el).onsubmit = function (e) {
      e.preventDefault(); var who = [$('#p-1', el).value.trim() || '1', $('#p-2', el).value.trim() || '2'], pts = [0, 0], qs = window.TabSharkStudy.set('all', 10, Math.floor(Math.random() * 1e9)), at = 0;
      (function show() {
        if (at === qs.length) { var w = pts[0] === pts[1] ? -1 : pts[0] > pts[1] ? 0 : 1; if (w >= 0) S.party(); el.innerHTML = '<section class="card dark result"><span class="track">' + S.n(pts[0] + ' : ' + pts[1]) + '</span><h2 dir="auto">' + (w < 0 ? L('A draw.', 'تعادل.') : L('The winner: ', 'الفايز: ') + E(who[w])) + '</h2><button class="btn blue" type="button">' + L('Again', 'تاني') + '</button></section>'; $('button', el).onclick = function () { duel(el); }; return; }
        var q = qs[at], turn = at % 2, tries = 0, lock = false;
        el.innerHTML = '<div class="dk-vs">' + who.map(function (n, i) { return '<div' + (i === turn ? ' class="on"' : '') + '><b dir="auto">' + E(n) + '</b><span>' + pts[i] + '</span></div>'; }).join('') + '</div><section class="card"><span class="track">' + (at + 1) + ' / 10</span><h2 dir="auto">' + E(S.T(q.q)) + '</h2>' + (q.hex ? '<pre dir="ltr">' + E(q.hex) + '</pre>' : '') + '<div class="dk-lay">' + q.o.map(function (o, i) { return '<button class="btn big" type="button" data-o="' + i + '" dir="auto">' + E(Array.isArray(o) ? S.T(o) : o) + '</button>'; }).join('') + '</div><p class="why" role="status"></p></section>';
        function done(t) { lock = true; $$('[data-o]', el).forEach(function (b) { b.disabled = true; }); $$('[data-o]', el)[q.a].classList.add('yes'); $('.why', el).innerHTML = '<b dir="auto">' + E(t) + '</b> ' + E(S.T(q.why)) + ' <button class="btn blue" type="button">' + L('Next', 'اللي بعده') + '</button>'; $('.why button', el).onclick = function () { at++; show(); }; $('.why button', el).focus(); }
        $$('[data-o]', el).forEach(function (b) { b.onclick = function () { if (lock) return; if (+b.dataset.o === q.a) { pts[turn]++; return done(who[turn] + ' +1'); } b.disabled = true; b.classList.add('no'); if (tries++) return done(L('Nobody.', 'محدش.')); turn = 1 - turn; $$('.dk-vs>div', el).forEach(function (d, i) { d.classList.toggle('on', i === turn); }); }; });
      })();
    };
  }

  /* 10. the week as a picture */
  function mine(el) {
    var days = S.get('days', {}), d = new Date(), l = []; d.setDate(d.getDate() - 6);
    for (var i = 0; i < 7; i++) { var x = days[S.dayKey(d)] || {}; l.push({ d: new Date(d), focus: x.focus || 0, right: x.right || 0, cards: x.cards || 0 }); d.setDate(d.getDate() + 1); }
    var sum = function (k) { return l.reduce(function (a, x) { return a + x[k]; }, 0); };
    el.innerHTML = '<div class="two"><canvas class="dk-pic" width="1080" height="1080" role="img" aria-label="' + L('Your week', 'أسبوعك') + '"></canvas><section class="card"><h2>' + L('Your week', 'أسبوعك') + '</h2><p>' + L('Minutes of focus: ', 'دقايق تركيز: ') + S.n(sum('focus')) + '<br>' + L('Right answers: ', 'إجابات صح: ') + S.n(sum('right')) + '<br>' + L('Cards reviewed: ', 'بطاقات اتراجعت: ') + S.n(sum('cards')) + '</p><button class="btn blue" type="button">' + L('Save the picture', 'احفظ الصورة') + '</button></section></div>';
    var cv = $('canvas', el), c = cv.getContext('2d'), img = new Image(); img.src = 'logo.png';
    Promise.all([document.fonts.load('80px Khalaya', 'أ'), document.fonts.load('700 40px RB', 'أA'), img.decode().catch(function () { })]).then(function () {
      var X = S.ar ? 1000 : 80, al = S.ar ? 'right' : 'left', T = function (t, x, y, f, col, a) { c.font = f; c.fillStyle = col; c.textAlign = a || al; c.direction = /[\u0600-\u06ff]/.test(t) ? 'rtl' : 'ltr'; c.fillText(t, x, y); };
      c.fillStyle = '#FAF7F2'; c.fillRect(0, 0, 1080, 1080); c.strokeStyle = 'rgba(38,35,53,.07)'; c.lineWidth = 2; for (var g = 0; g <= 1080; g += 45) { c.beginPath(); c.moveTo(g, 0); c.lineTo(g, 1080); c.moveTo(0, g); c.lineTo(1080, g); c.stroke(); }
      if (img.width) c.drawImage(img, S.ar ? 720 : 80, 70, 280, 280 * img.height / img.width);
      T(L('My week', 'أسبوعي'), X, 270, S.ar ? '120px Khalaya' : '700 100px RB', '#262335');
      [[sum('focus'), L('minutes of focus', 'دقيقة تركيز')], [sum('right'), L('right answers', 'إجابة صح')], [sum('cards'), L('cards reviewed', 'بطاقة اتراجعت')]].forEach(function (x, i) { var at = S.ar ? 1000 - i * 310 : 80 + i * 310; T(String(x[0]), at, 420, '700 84px RB', '#2563EB'); T(x[1], at, 470, '700 28px RB', '#5A5668'); });
      var top = Math.max.apply(null, l.map(function (x) { return x.focus + x.right + x.cards; }).concat([1]));
      l.forEach(function (x, i) { var k = S.ar ? 6 - i : i, at = 80 + k * 133, h = Math.round((x.focus + x.right + x.cards) / top * 330); c.fillStyle = '#E4DED2'; c.fillRect(at, 560, 120, 330); c.fillStyle = '#2563EB'; c.fillRect(at, 890 - h, 120, h); T(x.d.toLocaleDateString(S.ar ? 'ar-EG' : 'en-GB', { weekday: 'short' }), at + 60, 935, '700 26px RB', '#262335', 'center'); });
      T('tabshark.cv/student-app', 540, 1020, '700 30px RB', '#5A5668', 'center');
    });
    $('button', el).onclick = function () { cv.toBlob(function (b) { var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'my-week.png'; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); }); };
  }

  /* 11. absences */
  function absent(el) {
    var l = S.get('absent', []), save = function () { if (S.set('absent', l)) absent(el); };
    el.innerHTML = '<form class="card dk-form" novalidate>' + F('a-n', L('Subject', 'المادة'), 'maxlength="60" dir="auto"') + F('a-t', L('Lectures in the term', 'عدد محاضرات الترم'), 'type="number" min="1" max="500"', 24) + F('a-l', L('Absence allowed, %', 'نسبة الغياب المسموحة %'), 'type="number" min="0" max="100"', 25) + '<button class="btn blue" type="submit">' + L('Add', 'ضيف') + '</button><p class="msg" role="alert"></p></form>' +
      (l.length ? '<div class="dk-week">' + l.map(function (x) { var r = K.absent(x); return '<section class="card dk-abs' + (r.left < 0 ? ' over' : r.left < 2 ? ' near' : '') + '"><h3><bdi>' + E(x.name) + '</bdi></h3><div class="huge"><b>' + Math.max(0, r.left) + '</b></div><p>' + (r.left < 0 ? L('Over the limit by ', 'عدّيت الحد بـ') + S.n(-r.left) : L('left to miss, of ', 'باقي لك، من ') + S.n(r.can)) + '</p><div class="row"><button class="btn sm" type="button" data-m="' + (+x.id) + '">' + L('I missed one', 'غبت واحدة') + '</button><button class="btn sm" type="button" data-u1="' + (+x.id) + '"' + (x.missed ? '' : ' disabled') + '>' + L('Undo', 'رجّعها') + '</button>' + del(x.id) + '</div></section>'; }).join('') + '</div>' : '') + '<p>' + L('Your college decides the percentage and what counts as an absence.', 'كليتك هي اللي بتحدد النسبة وإيه اللي بيتحسب غياب.') + '</p>';
    $('form', el).onsubmit = function (e) { e.preventDefault(); var n = $('#a-n', el).value.trim(), t = +$('#a-t', el).value, p = $('#a-l', el).value; if (!n || !(t > 0) || p === '' || !(+p >= 0 && +p <= 100)) { $('.msg', el).textContent = L('Write the subject, the lectures and the percentage.', 'اكتب المادة وعدد المحاضرات والنسبة.'); return; } l.push({ id: Date.now(), name: n, total: t, limit: +p, missed: 0 }); save(); };
    function by(k, d) { l.forEach(function (x) { if (String(x.id) === k) x.missed = Math.max(0, (+x.missed || 0) + d); }); save(); }
    $$('[data-m]', el).forEach(function (b) { b.onclick = function () { by(b.dataset.m, 1); }; }); $$('[data-u1]', el).forEach(function (b) { b.onclick = function () { by(b.dataset.u1, -1); }; });
    wipe(el, function (k) { l = l.filter(function (x) { return String(x.id) !== k; }); save(); });
  }

  /* 12. the final */
  function finals(el) {
    var g = S.get('finals', { rows: [{ n: L('Midterm', 'ميدتيرم'), got: '', out: 20 }, { n: L('Practical', 'عملي'), got: '', out: 20 }], out: 60 });
    el.innerHTML = '<div class="two"><section class="card"><h2>' + L('What you have', 'اللي معاك') + '</h2><div class="dk-rows"></div><button class="btn sm" type="button" data-add>' + L('Another mark', 'درجة كمان') + '</button>' + F('f-o', L('The final is out of', 'الفاينل من كام'), 'type="number" min="1" step="any"', g.out) + '</section><section class="card dark"><span class="track">FINAL</span><p class="hrs"></p><ul class="dk-need"></ul><p>' + L('Some colleges also ask for a lowest mark in the final itself. Check yours.', 'فيه كليات بتشترط كمان درجة أقل حاجة في الفاينل نفسه. اتأكد من كليتك.') + '</p></section></div>';
    var box = $('.dk-rows', el);
    function sum() { var r = K.finals(g.rows, g.out, [50, 60, 65, 75, 85, 90]); $('.hrs', el).textContent = L('You have ', 'معاك ') + r.got + L(' of ', ' من ') + r.of + L(', and the whole is ', '، والكل ') + r.all; $('.dk-need', el).innerHTML = r.list.map(function (x) { return '<li><b>' + S.n(x.want + '%') + '</b><span>' + (!x.ok ? L('Out of reach', 'مش ممكنة') : !x.need ? L('Yours already', 'ضمنتها') : S.n(x.need + ' / ' + g.out)) + '</span></li>'; }).join(''); S.set('finals', g); }
    function rows() {
      box.innerHTML = g.rows.map(function (x, i) { var I = function (f, t, more) { return '<input aria-label="' + t + '" placeholder="' + t + '" data-f="' + f + '" data-i="' + i + '" value="' + E(x[f]) + '" ' + more + '>'; }; return '<div>' + I('n', L('Name', 'الاسم'), 'maxlength="40" dir="auto"') + I('got', L('Got', 'جبت'), 'type="number" min="0" step="any"') + I('out', L('Out of', 'من'), 'type="number" min="0" step="any"') + del(i) + '</div>'; }).join('');
      $$('[data-f]', box).forEach(function (b) { b.oninput = function () { g.rows[b.dataset.i][b.dataset.f] = b.value; var r = g.rows[b.dataset.i]; b.setAttribute('aria-invalid', b.dataset.f !== 'n' && +r.got > +r.out); sum(); }; }); wipe(box, function (k) { g.rows.splice(+k, 1); rows(); }); sum();
    }
    $('#f-o', el).oninput = function (e) { g.out = e.target.value; sum(); }; $('[data-add]', el).onclick = function () { g.rows.push({ n: '', got: '', out: 10 }); rows(); }; rows();
  }

  /* 13. a calendar file */
  function calendar(el) {
    var w = S.get('week', []), d = S.get('due', []).filter(function (x) { return !x.done; }), end = new Date(); end.setMonth(end.getMonth() + 4);
    el.innerHTML = '<form class="card" novalidate><p>' + L('Your calendar opens this file on the phone or the computer. Lectures come every week with a reminder ten minutes before, and deadlines a day before.', 'التقويم على الموبايل أو الكمبيوتر بيفتح الملف ده. المحاضرات بتتكرر كل أسبوع وبتنبهك قبلها بعشر دقايق، والمواعيد قبلها بيوم.') + '</p><p><b>' + S.count(w.length, 'lecture', 'lectures', 'محاضرة واحدة', 'محاضرتين', 'محاضرات', 'محاضرة') + '</b>' + L(', ', '، ') + '<b>' + S.count(d.length, 'deadline', 'deadlines', 'ميعاد واحد', 'ميعادين', 'مواعيد', 'ميعاد') + '</b></p><div class="dk-form">' + F('i-s', L('Term starts', 'الترم بيبدأ'), 'type="date"', S.dayKey()) + F('i-e', L('Term ends', 'الترم بيخلص'), 'type="date"', S.dayKey(end)) + '<button class="btn blue" type="submit"' + (w.length + d.length ? '' : ' disabled') + '>' + L('Save the file', 'احفظ الملف') + '</button></div><p class="msg" role="alert"></p>' + (w.length + d.length ? '' : '<p class="row"><button class="btn sm" type="button" data-w="week">' + L('Add the timetable', 'ضيف الجدول') + '</button><button class="btn sm" type="button" data-w="due">' + L('Add a deadline', 'ضيف ميعاد') + '</button></p>') + '</form>';
    $$('[data-w]', el).forEach(function (b) { b.onclick = function () { S.go('desk', b.dataset.w); }; });
    $('form', el).onsubmit = function (e) { e.preventDefault(); var a = $('#i-s', el).value, b = $('#i-e', el).value; if (!a || !b || b <= a) { $('.msg', el).textContent = L('The end has to be after the start.', 'النهاية لازم تكون بعد البداية.'); return; } S.save('tabshark-term.ics', K.ics(w, d, a, b, new Date().toISOString().replace(/[-:]|\.\d+/g, '')), 'text/calendar'); S.toast(L('Saved. Send it to your phone and open it.', 'اتحفظ. ابعته لموبايلك وافتحه.')); };
  }

  /* 14. side by side */
  function compare(el) {
    var at = 0, hide = false, nm = function (x) { return Array.isArray(x) ? S.T(x) : x; };
    (function show() {
      var p = K.pairs[at];
      el.innerHTML = '<div class="tabs dk-tabs" role="tablist">' + K.pairs.map(function (x, i) { return '<button type="button" role="tab" aria-selected="' + (i === at) + '" data-p="' + i + '">' + E(nm(x.a)) + ' / ' + E(nm(x.b)) + '</button>'; }).join('') + '</div><div class="dk-scroll"><table class="dk-cmp' + (hide ? ' quiz' : '') + '"><thead><tr><th></th><th>' + E(nm(p.a)) + '</th><th>' + E(nm(p.b)) + '</th></tr></thead><tbody>' + p.rows.map(function (r) { return '<tr><th scope="row">' + E(L(r[0], r[1])) + '</th>' + [L(r[2], r[3]), L(r[4], r[5])].map(function (t) { return '<td>' + (hide ? '<button type="button" data-t="' + E(t) + '">' + L('Say it, then press', 'قولها، وبعدها دوس') + '</button>' : E(t)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div><button class="btn blue" type="button" data-h>' + (hide ? L('Show everything', 'ورّيني الكل') : L('Hide the answers and test me', 'اخفي الإجابات واختبرني')) + '</button>';
      $$('[data-p]', el).forEach(function (b) { b.onclick = function () { at = +b.dataset.p; show(); }; }); $('[data-h]', el).onclick = function () { hide = !hide; show(); };
      $$('[data-t]', el).forEach(function (b) { b.onclick = function () { b.parentNode.textContent = b.dataset.t; }; });
    })();
  }

  /* 15. an exam to print */
  function paper(el) {
    var D = window.TabSharkStudy;
    el.innerHTML = '<form class="card" novalidate><p>' + L('The same number makes the same sheet, so a friend who writes your number gets your questions.', 'نفس الرقم بيطلع نفس الورقة. فلو صاحبك كتب رقمك هيطلع له نفس أسئلتك.') + '</p><div class="dk-form"><div class="fld"><label for="e-t">' + L('Topic', 'الموضوع') + '</label><select id="e-t">' + ['all'].concat(Object.keys(D.topics).filter(function (k) { return k !== 'all'; })).map(function (k) { return '<option value="' + k + '">' + E(k === 'all' ? L('Mixed', 'من كله') : S.T(D.topics[k])) + '</option>'; }).join('') + '</select></div><div class="fld"><label for="e-n">' + L('Questions', 'عدد الأسئلة') + '</label><select id="e-n"><option>10</option><option selected>20</option><option>30</option></select></div>' + F('e-s', L('Sheet number', 'رقم الورقة'), 'type="number" min="1" max="999999"', 1 + Math.floor(Math.random() * 999999)) + '<button class="btn blue" type="submit">' + L('Save for Word', 'احفظه لـWord') + '</button></div><p class="msg" role="alert"></p></form>';
    $('form', el).onsubmit = function (e) {
      e.preventDefault(); var s = +$('#e-s', el).value, t = $('#e-t', el).value; if (!(s >= 1 && s <= 999999)) { $('.msg', el).textContent = L('A number from 1 to 999999.', 'رقم من 1 لـ999999.'); return; }
      var q = D.set(t, +$('#e-n', el).value, s), A = ['A', 'B', 'C', 'D'], T = function (o) { return Array.isArray(o) ? S.T(o) : String(o); }, title = L('Networks exam, sheet ', 'امتحان شبكات، ورقة ') + s;
      S.save('tabshark-exam-' + s + '.doc', '\ufeff<html lang="' + (S.ar ? 'ar' : 'en') + '" dir="' + (S.ar ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8"><title>' + title + '</title><style>body{font:12pt/1.6 Arial,sans-serif}h1{font-size:20pt}.q{font-weight:bold;margin:14pt 0 4pt}p{margin:2pt 0}pre{font:10pt Consolas,monospace;direction:ltr;text-align:left}</style></head><body><h1>' + title + '</h1><p>' + L('Name: ', 'الاسم: ') + '______________________ &nbsp; ' + L('Mark: ', 'الدرجة: ') + '______ / ' + q.length + '</p>' + q.map(function (x, i) { return '<p class="q">' + (i + 1) + '. ' + E(S.T(x.q)) + '</p>' + (x.hex ? '<pre>' + E(x.hex) + '</pre>' : '') + x.o.map(function (o, k) { return '<p>' + A[k] + ') ' + E(T(o)) + '</p>'; }).join(''); }).join('') + '<br clear="all" style="page-break-before:always"><h1>' + L('Answers, sheet ', 'الإجابات، ورقة ') + s + '</h1>' + q.map(function (x, i) { return '<p><b>' + (i + 1) + '. ' + A[x.a] + '</b> ' + E(S.T(x.why)) + '</p>'; }).join('') + '</body></html>', 'application/msword');
      S.toast(q.length + L(' questions saved.', ' سؤال اتحفظوا.'));
    };
  }

  /* 16. a copy of everything */
  function backup(el) {
    var a = S.keep(), n = (a.notes || []).length, m = (a.mine || []).length;
    el.innerHTML = '<div class="two"><section class="card"><h2>' + L('Save a copy', 'احفظ نسخة') + '</h2><p>' + L('Notes: ', 'ملاحظات: ') + S.n(n) + L(', your cards: ', '، بطاقاتك: ') + S.n(m) + L(', with the timetable, the marks, the streak and your Orca programs.', '، ومعاهم الجدول والدرجات والأيام وبرامج أوركا.') + '</p><button class="btn blue" type="button" data-s>' + L('Save the file', 'احفظ الملف') + '</button></section><section class="card"><h2>' + L('Bring it back', 'رجّعها') + '</h2><p>' + L('Open a file saved here before, on this computer or another. Your account and password are not in it.', 'افتح ملف اتحفظ من هنا قبل كده، على الجهاز ده أو غيره. حسابك وكلمة السر مش جواه.') + '</p><input type="file" accept=".json" id="b-f" hidden><button class="btn" type="button" data-o>' + L('Choose the file', 'اختار الملف') + '</button><p class="msg" role="alert"></p></section></div>';
    $('[data-s]', el).onclick = function () { S.save('tabshark-students-' + S.dayKey() + '.json', K.pack(S.keep(), S.dayKey()), 'application/json'); };
    $('[data-o]', el).onclick = function () { $('#b-f', el).click(); };
    $('#b-f', el).onchange = async function (e) {
      var f = e.target.files[0], j = f && f.size < 2e7 ? K.unpack(await f.text()) : null; e.target.value = ''; if (!f) return; if (!j) { $('.msg', el).textContent = L('This is not a copy saved from here.', 'الملف ده مش نسخة محفوظة من هنا.'); return; } $('.msg', el).textContent = '';
      S.ask(L('Bring this copy back?', 'ترجّع النسخة دي؟'), L('It takes the place of what is on this computer now, for each part that is in the file.', 'هتاخد مكان اللي على الجهاز دلوقتي، في كل حاجة موجودة في الملف.'), L('Bring it back', 'رجّعها'), function () { if (Object.keys(j).every(function (k) { return S.set(k, j[k]); })) S.toast(L('Everything is back.', 'كله رجع.')); backup(el); });
    };
  }

  var ALL = [['week', 'WEEK', 'Timetable', 'جدول المحاضرات', 'What is on now and what comes next', 'إيه اللي شغال دلوقتي وإيه اللي بعده', week], ['due', 'DUE', 'Assignments and exams', 'الواجبات والامتحانات', 'How many days are left for each', 'فاضل كام يوم على كل واحد', due], ['gpa', 'GPA', 'Your average', 'حاسبة المعدل', 'And what you need to reach a target', 'ومحتاج كام علشان توصل لهدفك', gpa], ['decks', 'CARDS', 'Your own cards', 'بطاقاتك انت', 'Paste your questions and review them on time', 'الصق أسئلتك وراجعها في وقتها', decks], ['header', 'BITS', 'Header reader', 'قارئ الهيدر', 'Paste the bytes and see every field', 'الصق البايتات وشوف كل خانة', header],
    ['talk', 'TCP', 'A connection, step by step', 'اتصال خطوة بخطوة', 'The numbers and the states of both sides', 'الأرقام وحالة الطرفين', talk], ['layers', '60 S', 'Layers against the clock', 'سباق الطبقات', 'As many as you can in a minute', 'أكبر عدد في دقيقة', layers], ['report', 'LAB', 'Lab report', 'تقرير المعمل', 'Write it in parts and save it for Word', 'اكتبه على أجزاء واحفظه لـWord', report], ['duel', '1 V 1', 'Challenge a friend', 'تحدّى صاحبك', 'Two players on one computer', 'لاعبين على جهاز واحد', duel], ['mine', 'POST', 'Your week in a picture', 'أسبوعك في صورة', 'Ready to share', 'جاهزة للمشاركة', mine],
    ['absent', 'MISSED', 'Absences', 'حاسبة الغياب', 'How many lectures you can still miss', 'فاضل لك كام محاضرة تغيبها', absent], ['finals', 'FINAL', 'What the final needs', 'محتاج كام في الفاينل', 'The mark for every percentage you could want', 'الدرجة المطلوبة لكل نسبة', finals], ['calendar', 'ICS', 'On your calendar', 'على التقويم بتاعك', 'The timetable and the deadlines in one file', 'الجدول والمواعيد في ملف واحد', calendar],
    ['compare', 'A OR B', 'Two that get mixed up', 'اتنين بيتلخبطوا', 'TCP and UDP, IPv4 and IPv6, and more, side by side', 'TCP وUDP، وIPv4 وIPv6، وغيرهم، جنب بعض', compare], ['paper', 'PAPER', 'An exam on paper', 'امتحان على ورق', 'New questions to print, with the answers on their own page', 'أسئلة جديدة تطبعها، والإجابات في صفحة لوحدها', paper], ['backup', 'COPY', 'Keep a copy', 'نسخة من شغلك', 'Notes, cards and progress in a file, for another computer', 'ملاحظاتك وبطاقاتك وتقدمك في ملف، لجهاز تاني', backup]];
  var GROUPS = [['The term', 'الترم', ['week', 'due', 'absent', 'calendar']], ['Marks', 'الدرجات', ['gpa', 'finals', 'report']], ['Revision', 'المراجعة', ['decks', 'compare', 'paper', 'header', 'talk']], ['Play and share', 'لعب ومشاركة', ['layers', 'duel', 'mine']], ['Your work', 'شغلك', ['backup']]];
  S.page({
    id: 'desk', name: ['Study desk', 'عدّة المذاكرة'], icon: '<path d="M3 9h18M5 9v11M19 9v11M8 9V4h8v5M9 14h6"/>', leave: function () { clearInterval(timer); clearTimeout(timer); },
    draw: function (el, arg) {
      clearInterval(timer); var t = ALL.filter(function (x) { return x[0] === arg; })[0];
      if (!t) {
        el.innerHTML = S.head(S.track('desk'), 'DESK', L('Your study', 'عدّة'), L('desk', 'المذاكرة'), 'Everything for the term.', L('The timetable, the marks, the revision and the games. Everything stays on this computer.', 'الجدول والدرجات والمراجعة واللعب. وكله بيفضل على الجهاز ده.')) + GROUPS.map(function (g) { return '<section class="grp" data-in><h2>' + L(g[0], g[1]) + '</h2><div class="tiles">' + g[2].map(function (k) { var x = ALL.filter(function (t) { return t[0] === k; })[0]; return '<button class="tile" type="button" data-d="' + x[0] + '"><span class="track">' + x[1] + '</span><b>' + L(x[2], x[3]) + '</b><span>' + L(x[4], x[5]) + '</span></button>'; }).join('') + '</div></section>'; }).join('');
        S.words(el); $$('[data-d]', el).forEach(function (b) { b.onclick = function () { S.go('desk', b.dataset.d); }; }); return;
      }
      el.innerHTML = '<div class="dk"><div class="run-h"><button class="btn sm" type="button" data-x>' + L('All the tools', 'كل الأدوات') + '</button><h1>' + L(t[2], t[3]) + '</h1></div><div class="dk-b"></div></div>'; $('[data-x]', el).onclick = function () { S.go('desk'); }; S.used('desk', t[0]); t[6]($('.dk-b', el));
    }
  });
  S.deskTools = ALL;
})();
