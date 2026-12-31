/* Notes that stay on this computer, and a focus timer beside them that keeps running on every page. */
(function () {
  'use strict';
  var S = window.S, L = S.L, cur = 0, run = null;
  var all = function () { return S.get('notes', []); }, put = function (l) { return S.set('notes', l); };
  S.addNote = function (title, body) { var l = all(), n = { id: Date.now(), t: title || '', b: body || '', at: Date.now() }; l.unshift(n); put(l); return n.id; };
  /* the timer: work, then a break. A minute counts once it is over. */
  function tick() {
    if (!run) return; var s = Math.max(0, Math.round((run.end - Date.now()) / 1000)), m = Math.floor((run.len * 60 - s) / 60);
    if (run.work && m > run.said) { S.log('focus', m - run.said); run.said = m; }
    var t = ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + s % 60).slice(-2); S.$('#bar-note').innerHTML = '<button type="button" data-go="notes">' + (run.work ? L('Focus ', 'تركيز ') : L('Break ', 'راحة ')) + S.n(t) + '</button>';
    var big = S.$('#clock'); if (big) big.textContent = t;
    if (!s) { var w = run.work, l = run.len; stop(); window.tabshark.attention(); S.toast(w ? L('Time for a break: five minutes.', 'وقت الراحة: خمس دقايق.') : L('Break is over.', 'الراحة خلصت.')); if (w) go(5, false, l); else ring(); }
  }
  function go(len, work) { stop(); run = { end: Date.now() + len * 60000, len: len, work: work !== false, said: 0 }; run.t = setInterval(tick, 1000); tick(); ring(); }
  function stop() { if (run) clearInterval(run.t); run = null; S.$('#bar-note').innerHTML = ''; ring(); }
  function ring() { var b = S.$('#focus'); if (!b) return; b.innerHTML = run ? '<div id="clock" dir="ltr"></div><button class="btn" type="button" data-stop>' + L('Stop', 'وقف') + '</button>' : '<div id="clock" dir="ltr">25:00</div><div class="row">' + [15, 25, 50].map(function (m) { return '<button class="btn' + (m === 25 ? ' blue' : '') + '" type="button" data-m="' + m + '">' + S.count(m, 'minute', 'minutes', '', '', 'دقايق', 'دقيقة') + '</button>'; }).join('') + '</div>'; S.$$('[data-m]', b).forEach(function (x) { x.onclick = function () { go(+x.dataset.m); }; }); var s = S.$('[data-stop]', b); if (s) { s.onclick = stop; } if (run && run.t) { var t = Math.max(0, Math.round((run.end - Date.now()) / 1000)); S.$('#clock').textContent = ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2); } }
  S.page({
    id: 'notes', name: ['Notes and focus', 'ملاحظات وتركيز'], icon: '<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h3"/>',
    draw: function (el, arg) {
      if (typeof arg === 'number') cur = arg;
      el.innerHTML = S.head(S.track('notes'), 'NOTE', L('Write it', 'اكتبها'), L('down', 'بإيدك'), 'What you write, you keep.', L('Notes stay on this computer. Export them any time.', 'الملاحظات بتفضل على الجهاز ده. وتقدر تصدّرها في أي وقت.')) + '<div class="notes" data-in><aside class="card"><div class="row"><button class="btn blue sm" type="button" data-new>' + L('New note', 'ملاحظة جديدة') + '</button><button class="btn sm" type="button" data-ex>' + L('Export', 'تصدير') + '</button></div><input class="find" type="search" placeholder="' + L('Find', 'دوّر') + '" aria-label="' + L('Find in notes', 'دوّر في الملاحظات') + '"><ul></ul></aside><section class="card ed"></section><section class="card dark" ><h2>' + L('Focus timer', 'مؤقت التركيز') + '</h2><div id="focus"></div><p>' + L('Every minute counts in your day.', 'كل دقيقة بتتحسب في يومك.') + '</p></section></div>';
      S.words(el); ring(); var ul = S.$('ul', el), ed = S.$('.ed', el), f = S.$('.find', el), timer = 0;
      function list() { var q = f.value.toLowerCase(), l = all().filter(function (n) { return !q || (n.t + ' ' + n.b).toLowerCase().indexOf(q) >= 0; }); ul.innerHTML = l.map(function (n) { return '<li><button type="button" data-n="' + n.id + '" class="' + (n.id === cur ? 'on' : '') + '"><b dir="auto">' + S.esc(n.t || L('No title', 'من غير عنوان')) + '</b><small>' + S.date(n.at) + '</small></button></li>'; }).join('') || '<li class="wait">' + L('No notes here.', 'مفيش ملاحظات هنا.') + '</li>'; S.$$('[data-n]', ul).forEach(function (b) { b.onclick = function () { cur = +b.dataset.n; list(); edit(); }; }); }
      function edit() {
        var n = all().filter(function (x) { return x.id === cur; })[0]; if (!n) { ed.innerHTML = '<p class="wait">' + L('Pick a note, or start a new one.', 'اختار ملاحظة، أو ابدأ واحدة جديدة.') + '</p>'; return; }
        ed.innerHTML = '<input class="nt" maxlength="120" dir="auto" placeholder="' + L('Title', 'العنوان') + '" aria-label="' + L('Title', 'العنوان') + '"><textarea dir="auto" maxlength="20000" placeholder="' + L('What did you learn?', 'اتعلمت إيه؟') + '" aria-label="' + L('Note', 'الملاحظة') + '"></textarea><div class="row"><small role="status"></small><button class="btn sm" type="button" data-cards title="' + L('Each line written as: question = answer', 'كل سطر مكتوب: السؤال = الإجابة') + '">' + L('Make cards', 'حوّلها لبطاقات') + '</button><button class="btn sm" type="button" data-d>' + L('Delete', 'امسح') + '</button></div>';
        var t = S.$('.nt', ed), b = S.$('textarea', ed), s = S.$('small', ed); t.value = n.t; b.value = n.b;
        var id = n.id, save = function () { var l = all(), x = l.filter(function (q) { return q.id === id; })[0]; if (!x) return; x.t = t.value; x.b = b.value; x.at = Date.now(); if (put(l)) s.textContent = L('Saved', 'اتحفظت'); list(); };
        t.oninput = b.oninput = function () { s.textContent = ''; clearTimeout(timer); timer = setTimeout(save, 500); }; t.onblur = b.onblur = function () { clearTimeout(timer); save(); };
        S.$('[data-cards]', ed).onclick = function () {
          var l = window.TabSharkDesk.lines(b.value), have = S.get('mine', []), fresh = l.filter(function (c) { return !have.some(function (h) { return h.q === c.q; }); });
          if (!l.length) return S.toast(L('Write a line as: question = answer, then press again.', 'اكتب سطر كده: السؤال = الإجابة، ودوس تاني.')); if (!fresh.length) return S.toast(L('These cards are there already.', 'البطاقات دي موجودة بالفعل.')); if (have.length + fresh.length > 2000) return S.toast(L('2000 cards at most.', '2000 بطاقة بالكتير.'), 1);
          if (S.set('mine', have.concat(fresh.map(function (c) { return { q: c.q, a: c.a, at: 0, due: 0 }; })))) S.toast(L('Cards added: ', 'بطاقات اتضافت: ') + fresh.length);
        };
        S.$('[data-d]', ed).onclick = function () { S.ask(L('Delete this note?', 'تمسح الملاحظة دي؟'), n.t || L('No title', 'من غير عنوان'), L('Delete', 'امسح'), function () { clearTimeout(timer); t.onblur = b.onblur = null; put(all().filter(function (x) { return x.id !== id; })); cur = 0; list(); edit(); }); };
      }
      f.oninput = list; S.$('[data-new]', el).onclick = function () { f.value = ''; cur = S.addNote('', ''); list(); edit(); S.$('.nt', ed).focus(); };
      S.$('[data-ex]', el).onclick = function () { var l = all(); if (!l.length) return S.toast(L('There is nothing to export yet.', 'مفيش حاجة تتصدّر لسه.')); S.save('tabshark-notes-' + S.dayKey() + '.md', l.map(function (n) { return '# ' + (n.t || L('No title', 'من غير عنوان')) + '\n\n' + n.b + '\n'; }).join('\n---\n\n'), 'text/markdown'); };
      if (!cur && all()[0]) cur = all()[0].id; list(); edit();
    }
  });
})();
