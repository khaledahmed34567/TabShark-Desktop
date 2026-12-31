/* Orca, TabShark's own language: write, run and solve, with no internet. A program runs in a worker that is ended after
   five seconds, and nothing written here leaves the computer. */
(function () {
  'use strict';
  var S = window.S, L = S.L, O = window.TabSharkOrca, job = null, seq = 0, src = null, tab = 'write', busy = false, run = null;
  var wait = {};
  function stop(why) { if (job) { job.terminate(); job = null; } Object.keys(wait).forEach(function (k) { clearTimeout(wait[k].t); wait[k].fn({ late: why, error: { message: why, line: 0 } }); }); wait = {}; }
  function ask(act, text) {
    return new Promise(function (done) {
      var fresh = !job, id = ++seq, send = function () { job.postMessage({ id: id, act: act, src: text, lang: S.ar ? 'ar' : 'en' }); };
      if (fresh) { job = new Worker('orca/worker.js', { type: 'module' }); job.onmessage = function (e) { if (e.data.ready) return; var w = wait[e.data.id]; if (!w) return; clearTimeout(w.t); delete wait[e.data.id]; w.fn(e.data); }; job.onerror = function () { stop(L('The program stopped unexpectedly.', 'البرنامج وقف فجأة.')); }; }
      wait[id] = { fn: done, t: setTimeout(function () { stop(L('Stopped after five seconds. Is there a loop that never ends?', 'وقفناه بعد خمس ثواني. فيه حلقة مش بتخلص؟')); }, fresh ? 9000 : 5000) }; send();
    });
  }
  /* the editor: the coloured text sits under a clear box of the same size */
  function editor(box, text, save) {
    box.innerHTML = '<div class="oc-ed" dir="ltr"><pre class="oc-n" aria-hidden="true"></pre><div class="oc-in"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocomplete="off" wrap="off" aria-label="' + L('The program', 'البرنامج') + '"></textarea></div></div>';
    var D = document, t = S.$('textarea', box), p = S.$('.oc-in pre', box), n = S.$('.oc-n', box), bad = 0;
    function paint() { var l = t.value.split('\n').length, o = ''; for (var i = 1; i <= l; i++) o += (i === bad ? '<b>' + i + '</b>' : i) + '\n'; n.innerHTML = o; p.innerHTML = O.paint(t.value) + '\n'; roll(); }
    function roll() { p.style.transform = 'translate(' + -t.scrollLeft + 'px,' + -t.scrollTop + 'px)'; n.style.transform = 'translateY(' + -t.scrollTop + 'px)'; }
    function put(x) { t.focus(); if (!D.execCommand('insertText', false, x)) { t.setRangeText(x, t.selectionStart, t.selectionEnd, 'end'); t.oninput(); } }
    t.oninput = function () { bad = 0; paint(); if (save) save(t.value); }; t.onscroll = roll;
    t.onkeydown = function (e) {
      if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey) { e.preventDefault(); put('    '); }
      if (e.key === 'Escape') { e.preventDefault(); t.blur(); }
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.isComposing) {
        var line = t.value.slice(t.value.lastIndexOf('\n', t.selectionStart - 1) + 1, t.selectionStart), pad = /^ */.exec(line)[0];
        if (/^\s*(if|else|for|while|fn|match)\b/.test(line) && !/\bthen\b|->.*=\s*\S/.test(line)) pad += '    ';
        if (pad) { e.preventDefault(); put('\n' + pad); }
      }
    };
    t.value = text; paint();
    return { get: function () { return t.value; }, set: function (v) { t.value = v; t.oninput(); }, mark: function (l) { bad = l; paint(); }, go: function (l) { var at = t.value.split('\n').slice(0, l - 1).join('\n').length + (l > 1 ? 1 : 0); t.focus(); t.setSelectionRange(at, at); }, el: t };
  }
  function show(box, r, ed) {
    var x = r.error, h = '';
    if (r.out) h += '<pre dir="ltr">' + S.esc(r.out) + '</pre>';
    if (x) h += '<div class="oc-bad"><b>' + (x.line ? L('Line ', 'سطر ') + S.n(x.line) + (x.code ? ' <span class="track">' + S.esc(x.code) + '</span>' : '') : L('Stopped', 'وقف')) + '</b><p>' + S.esc(x.what || x.message) + '</p>' + (x.fix ? '<p class="fix">' + S.esc(x.fix) + '</p>' : '') + (x.line ? '<button class="btn sm" type="button" data-line>' + L('Go to the line', 'روح للسطر') + '</button>' : '') + '</div>';
    box.innerHTML = h || '<p class="wait">' + L('It ran, and printed nothing.', 'اشتغل، ومطبعش حاجة.') + '</p>';
    ed.mark(x ? x.line : 0); var b = S.$('[data-line]', box); if (b) b.onclick = function () { ed.go(x.line); };
  }
  var clean = function (t) { return String(t || '').replace(/[ \t]+$/gm, '').trim(); };

  function write(p, first) {
    if (first != null) src = first; if (src == null) src = S.get('orca.now', O.examples[0][3]);
    var mine = S.get('orca.mine', []);
    p.innerHTML = '<div class="oc" data-in><section class="oc-l"><div class="oc-bar"><button class="btn blue" type="button" data-run>' + L('Run', 'شغّل') + ' <kbd>Ctrl Enter</kbd></button><button class="btn sm" type="button" data-fmt>' + L('Tidy', 'رتّب الكود') + '</button><button class="btn sm" type="button" data-chk>' + L('Check', 'راجع') + '</button><button class="btn sm" type="button" data-keep>' + L('Keep it', 'احتفظ به') + '</button><button class="btn sm" type="button" data-file>' + L('Save as a file', 'احفظه ملف') + '</button></div><div data-ed></div></section>' +
      '<section class="oc-r card dark"><h2>' + L('Result', 'النتيجة') + '</h2><div data-out aria-live="polite"><p class="wait">' + L('Press Run.', 'دوس شغّل.') + '</p></div></section></div>' +
      '<div class="two"><section class="card" data-in><h2>' + L('Programs to start from', 'برامج تبدأ منها') + '</h2><ul class="oc-list">' + O.examples.map(function (e, i) { return '<li><button type="button" data-ex="' + i + '">' + S.esc(L(e[1], e[2])) + '</button></li>'; }).join('') + '</ul></section>' +
      '<section class="card" data-in><h2>' + L('Your programs', 'برامجك') + '</h2>' + (mine.length ? '<ul class="oc-list">' + mine.map(function (m, i) { return '<li><button type="button" data-my="' + i + '" dir="auto">' + S.esc(m.n) + '</button><button class="link bad" type="button" data-rm="' + i + '">' + L('Delete', 'امسح') + '</button></li>'; }).join('') + '</ul>' : '<p>' + L('Nothing kept yet. They stay on this computer.', 'لسه محتفظتش بحاجة. بيفضلوا على الجهاز ده.') + '</p>') + '<p><button class="btn sm" type="button" data-open>' + L('Open an .orca file', 'افتح ملف .orca') + '</button><input type="file" accept=".orca,.txt" hidden></p></section></div>';
    S.enter(p);
    var out = S.$('[data-out]', p), ed = editor(S.$('[data-ed]', p), src, function (v) { src = v; S.set('orca.now', v); });
    run = async function () { if (busy) return; busy = true; var b = S.$('[data-run]', p); b.disabled = true; var r = await ask('run', ed.get()); busy = false; if (!p.isConnected) return; b.disabled = false; show(out, r, ed); S.log('orca'); };
    S.$('[data-run]', p).onclick = function () { run(); };
    S.$('[data-fmt]', p).onclick = async function () { var r = await ask('format', ed.get()); if (r.src != null) ed.set(r.src); else show(out, r, ed); };
    S.$('[data-chk]', p).onclick = async function () {
      var r = await ask('check', ed.get()); if (r.error) return show(out, r, ed);
      out.innerHTML = r.findings.length ? '<ul class="oc-f">' + r.findings.map(function (f) { return '<li><b>' + L('Line ', 'سطر ') + S.n(f.line) + '</b> <span dir="ltr">' + S.esc(f.message) + '</span></li>'; }).join('') + '</ul>' : '<p class="ok">' + L('Nothing to change.', 'مفيش حاجة تتغيّر.') + '</p>';
    };
    S.$('[data-keep]', p).onclick = function () {
      var d = S.dialog(L('Keep the program', 'احتفظ بالبرنامج'), '<form class="inline-f"><input maxlength="60" dir="auto" autofocus aria-label="' + L('Its name', 'اسمه') + '" placeholder="' + L('Its name', 'اسمه') + '"><button class="btn blue" type="submit">' + L('Keep', 'احتفظ') + '</button></form>');
      S.$('form', d).onsubmit = function (e) { e.preventDefault(); var n = S.$('input', d).value.trim(); if (!n) return; mine = S.get('orca.mine', []).filter(function (m) { return m.n !== n; }); mine.unshift({ n: n, s: ed.get() }); if (S.set('orca.mine', mine.slice(0, 100))) { d.end(); write(p); S.toast(L('Kept', 'اتحفظ')); } };
    };
    S.$('[data-file]', p).onclick = function () { S.save('program.orca', ed.get()); };
    S.$$('[data-ex]', p).forEach(function (b) { b.onclick = function () { load(O.examples[+b.dataset.ex][3]); }; });
    S.$$('[data-my]', p).forEach(function (b) { b.onclick = function () { load(mine[+b.dataset.my].s); }; });
    S.$$('[data-rm]', p).forEach(function (b) { b.onclick = function () { var m = mine[+b.dataset.rm]; S.ask(L('Delete this program?', 'تمسح البرنامج ده؟'), m.n, L('Delete', 'امسح'), function () { S.set('orca.mine', mine.filter(function (x) { return x !== m; })); write(p); }); }; });
    /* another program takes the place of what is written; what was changed is asked about first */
    function load(t) { var now = ed.get(), known = !clean(now) || O.examples.some(function (e) { return e[3] === now; }) || mine.some(function (m) { return m.s === now; }), put = function () { ed.set(t); out.innerHTML = '<p class="wait">' + L('Press Run.', 'دوس شغّل.') + '</p>'; ed.el.scrollIntoView({ block: 'nearest' }); }; if (known) put(); else S.ask(L('Replace what you wrote?', 'نستبدل اللي كتبته؟'), L('It was not kept. Use “Keep it” first if you need it.', 'مش محفوظ. دوس «احتفظ به» الأول لو محتاجه.'), L('Replace it', 'استبدله'), put); }
    var f = S.$('input[type=file]', p); S.$('[data-open]', p).onclick = function () { f.click(); };
    f.onchange = async function () { var x = f.files[0]; f.value = ''; if (!x) return; if (x.size > 200000) return S.toast(L('That file is too large.', 'الملف ده كبير.'), 1); load((await x.text()).replace(/\r\n?/g, '\n')); };
  }
  function solve(p, at) {
    var won = S.get('orca.won', {});
    if (at == null) {
      var n = O.tasks.filter(function (t) { return won[t[0]]; }).length;
      p.innerHTML = '<section class="card" data-in><h2>' + S.n(n + ' / ' + O.tasks.length) + ' ' + L('solved', 'اتحل') + '</h2><div class="bar"><i style="width:' + n / O.tasks.length * 100 + '%"></i></div></section><div class="tiles">' + O.tasks.map(function (t, i) { return '<button class="tile' + (won[t[0]] ? ' won' : '') + '" type="button" data-t="' + i + '" data-in><span class="track">' + (won[t[0]] ? L('SOLVED', 'اتحلت') : ('0' + (i + 1)).slice(-2)) + '</span><b>' + S.T(t[1]) + '</b><span>' + S.T(t[2]) + '</span></button>'; }).join('') + '</div>';
      S.enter(p); S.$$('[data-t]', p).forEach(function (b) { b.onclick = function () { solve(p, +b.dataset.t); }; }); return;
    }
    var t = O.tasks[at], keep = S.get('orca.try', {});
    p.innerHTML = '<button class="btn sm" type="button" data-b>' + L('All problems', 'كل المسائل') + '</button><section class="card" data-in><h2>' + S.T(t[1]) + '</h2><p>' + S.T(t[2]) + '</p><details><summary>' + L('What it must print', 'المفروض يطبع إيه') + '</summary><pre class="oc-want" dir="ltr">' + S.esc(t[4]) + '</pre></details></section>' +
      '<div class="oc" data-in><section class="oc-l"><div class="oc-bar"><button class="btn blue" type="button" data-run>' + L('Run and check', 'شغّل واتأكد') + ' <kbd>Ctrl Enter</kbd></button><button class="btn sm" type="button" data-new>' + L('Start again', 'ابدأ من الأول') + '</button><button class="btn sm" type="button" data-ans>' + L('Show an answer', 'اعرض حل') + '</button></div><div data-ed></div></section><section class="oc-r card dark"><h2>' + L('Result', 'النتيجة') + '</h2><div data-out aria-live="polite"><p class="wait">' + L('Press Run.', 'دوس شغّل.') + '</p></div></section></div>';
    S.enter(p); var out = S.$('[data-out]', p), ed = editor(S.$('[data-ed]', p), keep[t[0]] || t[3], function (v) { var k = S.get('orca.try', {}); k[t[0]] = v; S.set('orca.try', k); }), seen = false;
    S.$('[data-b]', p).onclick = function () { run = null; solve(p); };
    S.$('[data-new]', p).onclick = function () { seen = false; ed.set(t[3]); };
    S.$('[data-ans]', p).onclick = function () { S.ask(L('Show an answer?', 'نعرض حل؟'), L('This problem will not count as solved until you write it again from the start.', 'المسألة مش هتتحسب إلا لو بدأتها من الأول وكتبتها بنفسك.'), L('Show it', 'اعرضه'), function () { seen = true; ed.set(t[5]); }); };
    run = async function () {
      if (busy) return; busy = true; var b = S.$('[data-run]', p), text = ed.get(); b.disabled = true; var r = await ask('run', text); busy = false; if (!p.isConnected) return; b.disabled = false; show(out, r, ed);
      if (r.error) return; var ok = clean(r.out) === t[4], shown = seen || clean(text) === clean(t[5]);
      out.insertAdjacentHTML('beforeend', ok ? '<p class="oc-ok">' + (shown ? L('Right. Now write it yourself to count it.', 'صح. اكتبها بنفسك علشان تتحسب.') : L('Right.', 'صح.')) + '</p>' : '<p class="oc-no">' + L('Not what was asked yet. Compare it with what it must print.', 'لسه مش المطلوب. قارنه باللي المفروض يتطبع.') + '</p>');
      if (ok && !shown) { var w = S.get('orca.won', {}); if (!w[t[0]]) { w[t[0]] = 1; S.set('orca.won', w); S.log('right'); } if (O.tasks[at + 1]) { out.insertAdjacentHTML('beforeend', '<p><button class="btn blue" type="button" data-nx>' + L('Next problem', 'المسألة اللي بعدها') + '</button></p>'); S.$('[data-nx]', out).onclick = function () { solve(p, at + 1); }; } }
    };
    S.$('[data-run]', p).onclick = function () { run(); };
  }
  function sheet(p) {
    p.innerHTML = '<div class="tiles oc-sheet">' + O.sheet.map(function (x) { return '<section class="card" data-in><h2>' + S.T(x[0]) + '</h2><pre dir="ltr">' + O.paint(x[1]) + '</pre></section>'; }).join('') + '</div><section class="card" data-in><h2>' + L('Three courses and an exam', '3 دورات وامتحان') + '</h2><p>' + L('Orca from the start, then object-oriented programming, then data structures.', 'أوركا من الأول، وبعدها الـOOP، وبعدها هياكل البيانات.') + '</p><div class="row"><button class="btn blue" type="button" data-l="orca">' + L('Orca from the start', 'أوركا من الأول') + '</button><button class="btn" type="button" data-l="ooporca">OOP</button><button class="btn" type="button" data-l="dsorca">' + L('Data structures', 'هياكل البيانات') + '</button><button class="link" type="button" data-u="https://orca.tabshark.cv/' + (S.ar ? 'ar/' : 'en/') + '">orca.tabshark.cv</button></div></section>';
    S.enter(p); S.$$('[data-l]', p).forEach(function (b) { b.onclick = function () { window.tabshark.openSite('learn/' + b.dataset.l); }; });
  }
  document.addEventListener('keydown', function (e) { if (S.at === 'orca' && run && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !S.$('.dlg')) { e.preventDefault(); run(); } });
  S.page({
    id: 'orca', name: ['Orca', 'أوركا'], icon: '<path d="M3 14c2-6 8-8 13-7l3-3 1 5c1 4-2 9-9 9H4l3-3"/><path d="M15 11h.01"/>', leave: function () { run = null; stop(''); },
    draw: function (el, arg) {
      if (arg === 'solve') tab = 'solve';
      el.innerHTML = S.head(S.track('orca'), 'ORCA', L('Write it in', 'اكتبها بلغة'), L('Orca', 'أوركا'), 'Our own language. No internet needed.', L('Write a program and run it here. An error tells you its line, what happened and what to do.', 'اكتب برنامج وشغّله هنا. ولو فيه غلط هتعرف سطره، وحصل إيه، وتعمل إيه.')) +
        '<div class="tabs" role="tablist">' + [['write', L('Write', 'اكتب')], ['solve', L('Problems', 'مسائل')], ['sheet', L('The language on a page', 'اللغة في صفحة')]].map(function (x) { return '<button type="button" role="tab" data-tab="' + x[0] + '" aria-selected="' + (x[0] === tab) + '">' + x[1] + '</button>'; }).join('') + '</div><div id="pane"></div>';
      S.words(el); var p = S.$('#pane', el), T = { write: write, solve: solve, sheet: sheet }, open = function () { run = null; S.$$('[data-tab]', el).forEach(function (x) { x.setAttribute('aria-selected', x.dataset.tab === tab); }); T[tab](p); };
      S.$$('[data-tab]', el).forEach(function (b) { b.onclick = function () { tab = b.dataset.tab; open(); }; }); open();
    }
  });
})();
