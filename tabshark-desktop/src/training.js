/* The training library: the shelf of files, each file's guide and notes, and solving a file in the analyzer.
   The same file runs on the site (/training and /app/) and in the desktop app.
   While a file is being solved the camera is on. The pictures are checked here, on this device, once a second;
   a photo goes to the reviewer when the check notices something, and at a few random times the server picks. */
(function () {
  'use strict';
  if (window.TabSharkTraining) return;
  var me = document.currentScript, BASE = me ? me.src.replace(/[^/]*$/, '') : '/app/', D = document;
  var ar = function () { return D.documentElement.lang === 'ar'; };
  var L = function (e, a) { return ar() ? a : e; };
  var T = function (p) { return p ? p[ar() ? 1 : 0] : ''; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  var num = function (n) { return '<bdi dir="ltr">' + n + '</bdi>'; };
  var day = function (x) { var d = new Date(x); return isNaN(d) ? '' : d.toLocaleDateString(ar() ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };
  var desktop = !!window.tabshark, app = function () { return window.TabSharkApp; };
  var cover = function (n) { return BASE + 'training/' + two(n) + (ar() ? '-ar' : '-en') + '.webp?v=3'; };
  var LEVEL = { 1: ['Start here', 'ابدأ من هنا'], 2: ['Getting practical', 'خطوة لقدام'], 3: ['Real investigations', 'تحقيقات حقيقية'] };

  if (!D.getElementById('tr-css')) { var css = D.createElement('link'); css.id = 'tr-css'; css.rel = 'stylesheet'; css.href = BASE + 'training.css?v=3'; D.head.appendChild(css); }

  /* ---- talking to the server ---- */
  async function api(path, body) {
    var A = window.TabSharkAccount, W = window.TabSharkWebSession;
    try {
      if (desktop) return A && A.training ? await A.training(path, body) : { ok: false, error: 'unauthorized' };
      var h = W && W.headers && await W.headers(); if (!h) return { ok: false, error: 'unauthorized' };
      var head = new Headers(h); if (body) head.set('content-type', 'application/json');
      var r = await fetch('/v1/training' + path, { method: body ? 'POST' : 'GET', headers: head, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
      return await r.json();
    } catch (e) { return null; }
  }
  function why(j) {
    return {
      unauthorized: L('Sign in first to open the training library.', 'سجّل دخولك الأول علشان تفتح المكتبة العلمية.'),
      plan_required: L('The training library is for the student plan.', 'المكتبة العلمية لباقة الطلاب.'),
      off: L('The files open for solving very soon. Until then you can read every guide and keep notes on this device.', 'الحل بيفتح قريب جدًا. لحد ما يفتح، تقدر تقرا شرح كل الملفات وتكتب ملاحظاتك على الجهاز ده.'),
      locked: L('Finish the file before this one first.', 'خلّص الملف اللي قبله الأول.'),
      used: L('This file was already opened. Each file opens once.', 'الملف ده اتفتح قبل كده. كل ملف بيفتح مرة واحدة.'),
      late: L('The time ran out.', 'الوقت خلص.'), closed: L('This attempt is closed.', 'المحاولة دي اتقفلت.'),
      elsewhere: L('This file was opened in another window or computer, so it is closed here.', 'الملف ده اتفتح في نافذة أو جهاز تاني، فاتقفل هنا.'),
      camera: L('The file does not open without the camera.', 'الملف مش بيفتح من غير كاميرا.'),
      update: L('A newer version is needed to open files. Update the app, or reload the page.', 'محتاج نسخة أحدث علشان تفتح الملفات. حدّث التطبيق، أو اعمل تحديث للصفحة.'),
      slow_down: L('Too many requests. Wait a minute.', 'طلبات كتير. استنى دقيقة.')
    }[j && j.error] || L('No answer from the server. Check your connection and try again.', 'مفيش رد من السيرفر. اتأكد من النت وجرّب تاني.');
  }

  /* ---- the shelf ---- */
  var root = null, data = null;
  var STATE = {
    ready: ['Ready to open', 'جاهز يتفتح'], open: ['Open now', 'مفتوح دلوقتي'], solved: ['Solved', 'اتحل'], finished: ['Finished', 'خلص'],
    review: ['Under review', 'تحت المراجعة'], violation: ['Report stands', 'مخالفة مؤكدة'], locked: ['Locked', 'مقفول'], off: ['Opens soon', 'قريب']
  };
  async function shelf(el) {
    if (el) root = el; if (!root) return;
    root.innerHTML = '<div class="tr"><section class="tr-hero" role="status"><h1>' + L('Training library', 'المكتبة العلمية') + '</h1><p>' + L('Opening the shelf...', 'بنفتح الرف...') + '</p></section></div>';
    var j = await api('');
    if (!j || !j.ok) {
      var need = j && (j.error === 'plan_required' || j.error === 'unauthorized');
      root.innerHTML = '<div class="tr"><section class="tr-hero"><h1>' + L('Training library', 'المكتبة العلمية') + '</h1><p role="alert">' + esc(why(j)) + '</p><p>' + (need ? '<a class="tr-b tr-p" ' + (desktop ? 'href="#" data-url="https://tabshark.cv/students"' : 'href="/students"') + '>' + L('See the student plan', 'شوف باقة الطلاب') + '</a>' : '<button class="tr-p" type="button" data-again>' + L('Try again', 'جرّب تاني') + '</button>') + '</p></section></div>';
      var g = root.querySelector('[data-again]'); if (g) g.onclick = function () { shelf(); };
      return links(root);
    }
    data = j; draw();
  }
  function links(el) {
    [].forEach.call(el.querySelectorAll('[data-url]'), function (a) { a.onclick = function (e) { e.preventDefault(); window.tabshark.openExternal(a.getAttribute('data-url')); }; });
  }
  function draw() {
    var j = data, next = j.items.filter(function (i) { return i.state === 'ready' || i.state === 'open'; })[0], lv = {};
    j.items.forEach(function (i) { (lv[i.level] = lv[i.level] || []).push(i); });
    var h = '<div class="tr"><section class="tr-hero"><h1>' + L('Training library', 'المكتبة العلمية') + '</h1><p>' +
      L('Twenty captures, from the first ping to a full investigation. Read the guide, open the file in the analyzer, and answer from what you see.', 'عشرين ملف التقاط، من أول بينج لحد تحقيق كامل. اقرا الشرح، افتح الملف في المحلل، وجاوب من اللي شايفه قدامك.') + '</p>' +
      '<ol class="tr-path">' + j.items.map(function (i) { return '<li class="' + i.state + '"><button type="button" data-read="' + i.n + '" title="' + esc(T(i.title)) + '" aria-label="' + i.n + ' ' + esc(T(i.title)) + ', ' + esc(T(STATE[i.state])) + '">' + i.n + '</button></li>'; }).join('') + '</ol>' +
      '<p class="tr-count">' + (j.solved ? L('Solved ' + num(j.solved) + ' of ' + num(j.total) + '. ', 'حليت ' + num(j.solved) + ' من ' + num(j.total) + '. ') : '') + (j.until ? L('Your student pass runs until ' + esc(day(j.until)) + '.', 'باقتك شغالة لحد ' + esc(day(j.until)) + '.') : '') + '</p></section>' +
      '<div class="tr-deal"><div><b>' + L('A file solved, a month added', 'ملف اتحل، شهر زيادة') + '</b><span>' + L('At least 3 right answers of 5 add a month to your student pass.', '3 إجابات صح من 5 على الأقل بيزوّدوا باقتك شهر.') + '</span></div><div><b>' + L('All twenty: Student Pro', 'العشرين كلهم: برو') + '</b><span>' + L('Solve all twenty that way and your account moves up to Pro for the length of your pass, with two gift links for four people.', 'حل العشرين بنفس الشرط، وحسابك بيترقى لبرو طول مدة باقتك، ومعاه لينكين هدية لأربع أشخاص.') + '</span></div><div><b>' + L('One opening, camera on', 'فتحة واحدة والكاميرا شغالة') + '</b><span>' + L('Each file opens once, in full screen, after the one before it.', 'كل ملف بيفتح مرة واحدة، ملء الشاشة، وبعد الملف اللي قبله.') + '</span></div></div>';
    if (!j.solving) h += '<div class="tr-note"><span>' + esc(why({ error: 'off' })) + '</span></div>';
    else if (next) h += '<div class="tr-note"><span><b>' + (next.state === 'open' ? L('You have a file open: ', 'عندك ملف مفتوح: ') : L('Next: ', 'اللي عليه الدور: ')) + esc(T(next.title)) + '</b></span><button class="tr-p" type="button" data-open="' + next.n + '">' + (next.state === 'open' ? L('Go back to it', 'ارجع له') : L('Open the file', 'افتح الملف')) + '</button></div>';
    if (j.waiting) h += '<div class="tr-note"><span><b>' + L(j.waiting === 1 ? 'One month is kept for you' : num(j.waiting) + ' months are kept for you', j.waiting === 1 ? 'لك شهر محفوظ' : j.waiting === 2 ? 'لك شهرين محفوظين' : 'لك ' + num(j.waiting) + (j.waiting <= 10 ? ' شهور محفوظة' : ' شهر محفوظ')) + '</b><br>' + L('They are added by themselves when your student plan runs again.', 'هيتضافوا لوحدهم أول ما باقة الطلاب ترجع تشتغل.') + '</span></div>';
    if (j.complete) h += giftsHtml(j);
    Object.keys(lv).forEach(function (k) {
      h += '<div class="tr-lv"><h2>' + esc(T(LEVEL[k]) || L('Level ', 'المستوى ') + k) + '</h2><span>' + L('Level ', 'المستوى ') + num(k) + '</span></div><div class="tr-grid">' + lv[k].map(cardHtml).join('') + '</div>';
    });
    root.innerHTML = h + '</div>';
    root.querySelectorAll('[data-read]').forEach(function (b) { b.onclick = function () { read(+b.getAttribute('data-read')); }; });
    root.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { go(+b.getAttribute('data-open')); }; });
    if (j.complete) gifts(j);
  }
  function cardHtml(i) {
    var can = i.state === 'ready' || i.state === 'open';
    return '<article class="tr-card ' + i.state + '"><div class="tr-pic"><img src="' + cover(i.n) + '" alt="" loading="lazy" draggable="false" width="480" height="300"><i>' + i.n + '</i><em>' + esc(T(STATE[i.state])) + (i.score != null ? ' <bdi dir="ltr">' + i.score + '/' + i.questions + '</bdi>' : '') + '</em></div><div class="tr-in"><h3>' + esc(T(i.title)) + '</h3><p>' + esc(T(i.text)) + '</p><small>' +
      L(num(i.packets) + ' packets, ' + num(i.questions) + ' questions, about ' + num(i.minutes) + ' minutes', num(i.packets) + ' حزمة، ' + num(i.questions) + ' أسئلة، حوالي ' + num(i.minutes) + ' دقيقة') + '</small><div class="tr-act">' +
      (can ? '<button class="tr-p" type="button" data-open="' + i.n + '">' + (i.state === 'open' ? L('Go back to it', 'ارجع له') : L('Open the file', 'افتح الملف')) + '</button>' : '') + '<button class="tr-s" type="button" data-read="' + i.n + '">Read me</button></div></div></article>';
  }

  /* ---- a file's guide ---- */
  var NOTE = 'tabshark.training.note.';
  function guide(f) {
    return '<h3>' + L('What is in the file', 'إيه اللي في الملف') + '</h3><p>' + esc(T(f.about)) + '</p><h3>' + L('What happens in it', 'اللي بيحصل فيه') + '</h3>' + f.story.map(function (s) { return '<p>' + esc(T(s)) + '</p>'; }).join('') +
      '<h3>' + L('Filters to try', 'فلاتر جرّبها') + '</h3><ul class="tr-f">' + f.look.map(function (x) { return '<li><code>' + esc(x[0]) + '</code><span>' + esc(ar() ? x[2] : x[1]) + '</span></li>'; }).join('') + '</ul><h3>' + L('Keep in mind', 'خلي بالك') + '</h3><ul>' + f.notes.map(function (s) { return '<li>' + esc(T(s)) + '</li>'; }).join('') + '</ul>';
  }
  function noteBox(f) { return '<textarea rows="6" maxlength="8000" aria-label="' + L('Your notes on this file', 'ملاحظاتك على الملف') + '" placeholder="' + L('Write what you noticed', 'اكتب اللي لاحظته') + '"></textarea><span class="tr-save" role="status"></span>'; }
  function noteWire(el, f) {
    var t = el.querySelector('textarea'), s = el.querySelector('.tr-save'), timer = 0, local = NOTE + f.n;
    try { t.value = f.note || localStorage.getItem(local) || ''; } catch (e) { t.value = f.note || ''; }
    var save = async function () {
      clearTimeout(timer); timer = 0; f.note = t.value;
      try { if (t.value) localStorage.setItem(local, t.value); else localStorage.removeItem(local); } catch (e) { }
      if (!f.note_saved) { s.textContent = L('Kept on this device.', 'محفوظة على الجهاز ده.'); return; }
      var j = await api('/' + f.n + '/note', { text: t.value });
      s.textContent = j && j.ok ? L('Saved to your account.', 'اتحفظت في حسابك.') : L('Kept on this device; not saved to your account yet.', 'محفوظة على الجهاز ده، ولسه متحفظتش في حسابك.');
    };
    t.addEventListener('input', function () { s.textContent = L('Saving...', 'بيتحفظ...'); clearTimeout(timer); timer = setTimeout(save, 900); });
    t.addEventListener('blur', function () { if (timer) save(); });
  }
  function dialog(html, label) {
    var last = D.activeElement, d = D.createElement('div'); d.className = 'tr-dlg'; d.dir = ar() ? 'rtl' : 'ltr';
    d.innerHTML = '<div class="tr-box" role="dialog" aria-modal="true" aria-label="' + esc(label) + '" tabindex="-1">' + html + '</div>';
    d.end = function () { D.removeEventListener('keydown', key, true); d.remove(); if (d.onend) d.onend(); if (last && last.isConnected) last.focus(); };
    function key(e) {
      if (e.key === 'Escape' && !d.stay) { e.preventDefault(); e.stopPropagation(); return d.end(); }
      if (e.key !== 'Tab') return;
      var f = [].filter.call(d.querySelectorAll('button,a[href],input,textarea'), function (x) { return !x.disabled && x.offsetParent; }); if (!f.length) return;
      if (e.shiftKey && (D.activeElement === f[0] || !d.contains(D.activeElement))) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (D.activeElement === f[f.length - 1] || !d.contains(D.activeElement))) { e.preventDefault(); f[0].focus(); }
    }
    D.addEventListener('keydown', key, true);
    d.addEventListener('mousedown', function (e) { if (e.target === d && !d.stay) d.end(); });
    D.body.appendChild(d); d.firstChild.focus(); return d;
  }
  async function read(n) {
    var f = await api('/' + n); if (!f || !f.ok) return toast(why(f));
    var can = f.may && f.may.ok;
    var d = dialog('<button class="tr-x" type="button" aria-label="' + L('Close', 'اقفل') + '">×</button><img class="tr-rd-pic" src="' + cover(n) + '" alt="" draggable="false"><div class="tr-rd"><h2>' + esc(T(f.title)) + '</h2><p class="tr-meta">' +
      L(num(f.packets) + ' packets in ' + num(f.seconds) + ' seconds, ' + num(f.questions) + ' questions', num(f.packets) + ' حزمة في ' + num(f.seconds) + ' ثانية، ' + num(f.questions) + ' أسئلة') + '</p>' + guide(f) + '<h3>' + L('Your notes', 'ملاحظاتك') + '</h3>' + noteBox(f) + '<div class="tr-foot">' + (can ? '<button class="tr-p" type="button" data-go>' + (f.may.open ? L('Go back to the file', 'ارجع للملف') : L('Open the file', 'افتح الملف')) + '</button>' : '<p>' + esc(why({ error: f.may ? f.may.reason : '' })) + '</p>') + '</div></div>', T(f.title));
    d.querySelector('.tr-x').onclick = d.end; noteWire(d, f);
    var g = d.querySelector('[data-go]'); if (g) g.onclick = function () { d.end(); go(n); };
  }
  function toast(t) {
    var o = D.querySelector('.tr-toast'); if (o) o.remove();
    var e = D.createElement('div'); e.className = 'tr-toast'; e.setAttribute('role', 'alert'); e.dir = ar() ? 'rtl' : 'ltr'; e.textContent = t; D.body.appendChild(e); setTimeout(function () { e.remove(); }, 6500);
  }

  /* ---- opening a file: the deal, the camera, then full screen ---- */
  /* the students' app keeps the shelf and the analyzer in two frames: the shelf hands the file over, and the
     analyzer says when it is finished */
  var host = function () { return window.TabSharkHost || {}; };
  function go(n) { if (host().begin) host().begin(n); else if (app() && app().loadBuffer) begin(n); else location.href = '/app/?training=' + n; }
  function loadScript(src) { return new Promise(function (ok, no) { var s = D.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('script')); }; D.head.appendChild(s); }); }
  /* The check is about 7 MB the first time. It starts coming down when the deal opens, not after the camera is on;
     it says how far it got; a line that goes quiet for 20 seconds is asked again, three times; and a file that
     arrived is kept for the next try. */
  var eye = null, making = null, kept = {}, SIZE = { 'detector.tflite?v=1': 4602795, 'vision_wasm_internal.wasm?v=1': 9574032 }, got = {}, onload = null;
  function share() { var a = 0, b = 0; Object.keys(SIZE).forEach(function (u) { b += SIZE[u]; a += Math.min(SIZE[u], got[u] || 0); }); return Math.floor(a / b * 100); }
  var coming = {};
  function pull(u) {
    if (kept[u]) return Promise.resolve(kept[u]);
    return coming[u] || (coming[u] = pull1(u).finally(function () { delete coming[u]; }));
  }
  async function pull1(u) {
    for (var turn = 0; ; turn++) {
      var stop = new AbortController(), timer = 0, quiet = function () { clearTimeout(timer); timer = setTimeout(function () { stop.abort(); }, 20000); };
      try {
        got[u] = 0; quiet();
        var r = await fetch(BASE + 'vision/' + u, { signal: stop.signal }); if (!r.ok && r.status) throw new Error(u + ' ' + r.status);
        var parts = [], n = 0;
        if (r.body && r.body.getReader) { for (var rd = r.body.getReader(), x; !(x = await rd.read()).done;) { parts.push(x.value); n += x.value.length; got[u] = n; quiet(); if (onload) onload(share()); } }
        else { parts.push(new Uint8Array(await r.arrayBuffer())); n = parts[0].length; }
        clearTimeout(timer);
        if (n !== SIZE[u]) throw new Error(u + ' came short: ' + n);
        var all = new Uint8Array(n), at = 0; parts.forEach(function (b) { all.set(b, at); at += b.length; });
        got[u] = n; return (kept[u] = all);
      } catch (e) { clearTimeout(timer); if (turn >= 2) throw e; await new Promise(function (ok) { setTimeout(ok, 1500 * (turn + 1)); }); }
    }
  }
  function fetchCheck() { return Promise.all(Object.keys(SIZE).map(pull)); }
  function detector() {
    if (eye) return Promise.resolve(eye);
    if (!making) making = build().catch(function (e) { making = null; throw e; });
    return making;
  }
  async function build() {
    var b = await fetchCheck();
    if (!window.TabSharkVision) await loadScript(BASE + 'vision/vision.js?v=1');
    await loadScript(BASE + 'vision/vision_wasm_internal.js?v=1');
    /* the engine reads its own binary from memory: no second download, and nothing from another host */
    var F = window.ModuleFactory; window.ModuleFactory = function (o) { o = o || {}; o.wasmBinary = b[1].buffer; return F(o); };
    eye = await window.TabSharkVision.ObjectDetector.createFromOptions({ wasmBinaryPath: 'vision_wasm_internal.wasm' }, { baseOptions: { modelAssetBuffer: b[0], delegate: 'CPU' }, runningMode: 'IMAGE', scoreThreshold: 0.3, maxResults: 10 });
    kept = {}; return eye;
  }
  var pad = D.createElement('canvas'); pad.width = 480; pad.height = 360;
  function frame(video) {
    var c = pad.getContext('2d', { willReadFrequently: true }), w = video.videoWidth, h = video.videoHeight; if (!w || !h) return false;
    var k = Math.max(480 / w, 360 / h); c.drawImage(video, (480 - w * k) / 2, (360 - h * k) / 2, w * k, h * k); return true;
  }
  /* a live camera never gives the same picture twice: how much changed since the last look, as a yes or no */
  var before = null, glow = 255;
  function still() {
    var d = pad.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, 480, 360).data, now = new Uint8Array(4800), sum = 0, lit = 0;
    for (var i = 0; i < 4800; i++) { now[i] = d[i * 144 + 1]; lit += now[i]; if (before) sum += Math.abs(now[i] - before[i]); }
    var same = !!before && sum < 48; before = now; glow = lit / 4800; return same;
  }
  /* who and what is in the picture; null when there was no picture to look at */
  function look(video) {
    if (!eye || !frame(video)) return null;
    var r = { person: false, phone: false, people: false, still: still(), dark: glow < 24 }, seen = [];
    eye.detect(pad).detections.forEach(function (d) { var c = d.categories[0]; if (c.categoryName === 'person' && c.score > 0.35) { r.person = true; if (c.score > 0.55) seen.push(d.boundingBox); } if (c.categoryName === 'cell phone' && c.score > 0.42) r.phone = true; });
    /* two people: two clear outlines, neither tiny nor mostly the same place as the other */
    seen = seen.filter(function (b) { return b.width * b.height > pad.width * pad.height * 0.05; });
    r.people = seen.some(function (a, i) { return seen.slice(i + 1).some(function (b) { var w = Math.min(a.originX + a.width, b.originX + b.width) - Math.max(a.originX, b.originX), h = Math.min(a.originY + a.height, b.originY + b.height) - Math.max(a.originY, b.originY), both = w > 0 && h > 0 ? w * h : 0; return both < 0.5 * Math.min(a.width * a.height, b.width * b.height); }); });
    return r;
  }
  function photo() { try { var q = 0.7, s; do { s = pad.toDataURL('image/jpeg', q); q -= 0.15; } while (s.length > 178000 && q > 0.1); return s.length > 178000 ? '' : s; } catch (e) { return ''; } }
  /* programs that play a file or a scene as if it were a camera; a phone used as a webcam is a real one */
  var FAKE = /\b(obs|virtual|manycam|splitcam|xsplit|snap camera|mmhmm|vcam|e2esoft|webcamoid|cyberlink youcam)\b/i;
  async function camera() {
    var M = navigator.mediaDevices; if (!M || !M.getUserMedia) throw new Error('none');
    var size = { width: { ideal: 640 }, height: { ideal: 480 } }, get = function (x) { return M.getUserMedia({ audio: false, video: Object.assign({}, size, x) }); };
    var s = await get({ facingMode: 'user' });
    if (!FAKE.test(s.getVideoTracks()[0].label)) return s;
    shut(s);
    var real = (await M.enumerateDevices()).filter(function (d) { return d.kind === 'videoinput' && d.label && !FAKE.test(d.label); })[0];
    if (!real) { var e = new Error('fake'); e.name = 'FakeCamera'; throw e; }
    return get({ deviceId: { exact: real.deviceId } });
  }
  function screens() { try { return !!window.screen.isExtended; } catch (e) { return false; } }
  /* While a side panel or an assistant is reading the tab, "full screen" fills the tab only and the panel stays beside
     the file. The page is then a different shape from the screen. A laptop's camera notch makes it a little wider. */
  function whole() { var W = window.screen.width, H = window.screen.height; if (!W || !H || !innerWidth || !innerHeight) return true; var k = (innerWidth / innerHeight) / (W / H); return k > 0.985 && k < 1.06; }
  /* The student's own screen, for the reviewer. On the site the browser asks first and only the whole screen will do;
     the desktop app takes the picture itself. */
  var sheet = D.createElement('canvas');
  async function shareScreen() {
    var M = navigator.mediaDevices; if (!M || !M.getDisplayMedia) throw new Error('none');
    var s = await M.getDisplayMedia({ audio: false, video: { displaySurface: 'monitor', frameRate: { ideal: 5 } }, monitorTypeSurfaces: 'include', selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude' });
    var x = s.getVideoTracks()[0].getSettings(), W = window.screen, k = x.width && x.height ? (x.width / x.height) / (W.width / W.height) : 1;
    /* a browser that does not name what was shared is judged by the shape of the picture */
    if (x.displaySurface ? x.displaySurface !== 'monitor' : Math.abs(k - 1) > 0.02) { shut(s); var e = new Error('part'); e.name = 'NotWhole'; throw e; }
    var v = D.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = s; v.play().catch(function () { });
    return { stream: s, video: v };
  }
  async function screenshot(scr) {
    try {
      if (desktop) return window.tabshark.screenshot ? String(await window.tabshark.screenshot() || '') : '';
      if (!scr || scr.stream.getVideoTracks()[0].readyState !== 'live') return '';
      var src = scr.video, pic = null, wait = function (p) { return Promise.race([p, new Promise(function (ok) { setTimeout(ok, 1200); })]); };
      if (window.ImageCapture) try { pic = await wait(new window.ImageCapture(scr.stream.getVideoTracks()[0]).grabFrame()); } catch (e) { }
      var w = pic ? pic.width : src.videoWidth, h = pic ? pic.height : src.videoHeight; if (!w || !h) return '';
      var k = Math.min(1, 1280 / w); sheet.width = Math.round(w * k); sheet.height = Math.round(h * k); sheet.getContext('2d').drawImage(pic || src, 0, 0, sheet.width, sheet.height);
      var q = 0.65, s; do { s = sheet.toDataURL('image/jpeg', q); q -= 0.15; } while (s.length > 350000 && q > 0.1); return s.length > 350000 ? '' : s;
    } catch (e) { return ''; }
  }
  function shut(stream) { if (stream) stream.getTracks().forEach(function (t) { t.onended = null; t.stop(); }); }
  /* the browser can be told by the site's own settings to refuse the camera; asking would only fail without a prompt */
  function barred() { var p = D.permissionsPolicy || D.featurePolicy; try { return !desktop && !!p && !p.allowsFeature('camera'); } catch (e) { return false; } }

  var busy = false;
  async function begin(n) {
    if (busy) return; busy = true;
    var f = await api('/' + n);
    if (!f || !f.ok || !f.may.ok) { busy = false; return toast(why(f && f.ok ? { error: f.may.reason } : f)); }
    var stream = null, scr = null, timer = 0, started = false; fetchCheck().catch(function () { });
    var d = dialog('<button class="tr-x" type="button" aria-label="' + L('Close', 'اقفل') + '">×</button><div class="tr-rd"><h2>' + esc(T(f.title)) + '</h2><p class="tr-meta">' + (f.may.open ? L('This file is already open. You go back to the same questions, and the time kept running.', 'الملف ده مفتوح خلاص. هترجع لنفس الأسئلة، والوقت كان ماشي.') : L('Read this before you open it. The file opens once.', 'اقرا ده قبل ما تفتحه. الملف بيفتح مرة واحدة.')) + '</p>' +
      '<ul class="tr-rules"><li><b>' + L('The camera stays on until you send your answers', 'الكاميرا شغالة لحد ما تبعت إجاباتك') + '</b>' + L('The picture is checked on this device and no video is recorded. A few photos are also taken at random times for the reviewer, up to 5. Before the reviewer, an AI model on our hosting service looks at each photo and writes them a note. When it clearly sees a phone, another person or an empty chair, a review opens and you get an email.', 'الصورة بتتفحص على جهازك ومفيش فيديو بيتسجل. وكمان بتتاخد كام صورة في أوقات عشوائية للمراجع، بحد أقصى 5. وقبل المراجع، ذكاء اصطناعي على خدمة الاستضافة بتاعتنا بيبص على كل صورة ويكتب له ملاحظة. ولو شاف بوضوح موبايل أو شخص تاني أو مكانك فاضي، بتتفتح مراجعة وبيوصلك إيميل.') + '</li>' +
      '<li><b>' + L('A picture of your screen goes with each photo', 'صورة لشاشتك بتروح مع كل صورة') + '</b>' + L('The whole screen, as it is at that moment. Close your messages and anything private first. The same AI model looks at it for another program, a chat or an assistant, and writes a note. No video of the screen is recorded.', 'الشاشة كلها زي ما هي في اللحظة دي. اقفل رسايلك وأي حاجة خاصة الأول. نفس الذكاء الاصطناعي بيبص عليها يشوف فيه برنامج تاني أو شات أو مساعد، ويكتب ملاحظة. مفيش فيديو للشاشة بيتسجل.') + '</li><li><b>' + L('What counts as an incident', 'إيه اللي بيتحسب مخالفة') + '</b>' + L('Leaving the camera, a phone or another person in view, a camera that stops or shows a still picture, a second screen, a side panel or an assistant beside the file, the screenshot key, leaving full screen, another window, or opening the file in two places. A photo goes to a TabShark reviewer, and you get an email.', 'لو سبت الكاميرا، أو ظهر موبايل أو شخص تاني، أو الكاميرا وقفت أو صورتها ثابتة، أو وصّلت شاشة تانية، أو فتحت لوحة جانبية أو مساعد جنب الملف، أو دوست زرار تصوير الشاشة، أو خرجت من ملء الشاشة، أو رحت لنافذة تانية، أو فتحت الملف في مكانين. بتروح صورة لمراجع في تابشارك، وبيوصلك إيميل.') + '</li><li><b>' + L('The third incident closes the file', 'المخالفة التالتة بتقفل الملف') + '</b>' + L('What you answered by then is sent as it is, and the file does not open again unless the reviewer allows it.', 'اللي جاوبته لحد وقتها بيتبعت زي ما هو، والملف مش بيفتح تاني إلا لو المراجع سمح.') + '</li>' +
      '<li><b>' + L('Your rights', 'حقك') + '</b>' + L('A person decides, not the check and not the AI. You can see your photos and appeal from the link in the email. Photos are deleted after 3 days.', 'القرار لإنسان، مش للفحص ولا للذكاء الاصطناعي. تقدر تشوف صورك وتتظلم من اللينك اللي في الإيميل. الصور بتتمسح بعد 3 أيام.') + '</li></ul>' +
      '<label class="tr-ok"><input type="checkbox" data-agree><span>' + L('I agree to the camera check, and that photos of me and pictures of my screen are looked at by the AI model and the reviewer in these cases and at random times.', 'موافق على فحص الكاميرا، وإن صور ليا ولشاشتي يشوفها الذكاء الاصطناعي والمراجع في الحالات دي وفي أوقات عشوائية.') + '</span></label>' +
      '<div class="tr-cam" hidden><video muted playsinline autoplay></video><ul class="tr-chk"><li data-c="cam">' + L('The camera is on', 'الكاميرا شغالة') + '</li><li data-c="eye"><span>' + L('The check is ready', 'الفحص جاهز') + '</span></li><li data-c="you">' + L('You are in the picture', 'إنت ظاهر في الصورة') + '</li><li data-c="phone">' + L('No phone in view', 'مفيش موبايل ظاهر') + '</li><li data-c="alone">' + L('Nobody else in view', 'مفيش حد تاني ظاهر') + '</li><li data-c="one">' + L('Only one screen', 'شاشة واحدة بس') + '</li><li data-c="scr">' + L('Your screen is shared', 'شاشتك متشاركة') + '</li></ul></div><p class="tr-tip" role="status" hidden></p><p class="tr-err" role="alert" hidden></p>' +
      '<div class="tr-foot"><button class="tr-p" type="button" data-cam disabled>' + L('Turn the camera on', 'شغّل الكاميرا') + '</button><button class="tr-p" type="button" data-start hidden disabled>' + L('Start in full screen', 'ابدأ بملء الشاشة') + '</button></div></div>', T(f.title));
    var q = function (s) { return d.querySelector(s); }, err = q('.tr-err'), v = q('video'), bc = q('[data-cam]'), bs = q('[data-start]'), agree = q('[data-agree]');
    var tick = function (k, on) { q('[data-c=' + k + ']').className = on ? 'y' : ''; };
    var fail = function (t) { err.hidden = false; err.textContent = t; };
    d.onend = function () { clearInterval(timer); onload = null; if (!started) { shut(stream); if (scr) shut(scr.stream); busy = false; } };
    q('.tr-x').onclick = d.end;
    agree.onchange = function () { bc.disabled = !agree.checked; if (!agree.checked) bs.disabled = true; };
    bc.onclick = async function () {
      err.hidden = true; bc.disabled = true;
      if (barred()) return fail(L('The camera is switched off for this site, so files do not open here. Open them from the TabShark desktop app.', 'الكاميرا مقفولة على الموقع، فالملفات مش هتفتح من هنا. افتحها من تطبيق تابشارك على الكمبيوتر.'));
      try { stream = await camera(); } catch (e) {
        bc.disabled = false;
        return fail(e && e.name === 'FakeCamera' ? L('This is a virtual camera. Close it and use the real one, then try again.', 'دي كاميرا وهمية. اقفلها واستخدم الكاميرا الحقيقية، وجرّب تاني.') : e && e.name === 'NotAllowedError' ? L('The camera was not allowed, so the file stays closed. Allow it from the address bar or your system settings, then try again.', 'مسمحتش بالكاميرا، فالملف هيفضل مقفول. اسمح بيها من شريط العنوان أو إعدادات الجهاز، وجرّب تاني.') : L('No camera was found, or another program is using it. The file does not open without one.', 'ملقيناش كاميرا، أو برنامج تاني بيستخدمها. الملف مش بيفتح من غيرها.'));
      }
      if (!d.isConnected) return shut(stream);
      q('.tr-cam').hidden = false; bc.hidden = true; v.srcObject = stream; try { await v.play(); } catch (e) { } tick('cam', true);
      if (desktop) { bs.hidden = false; tick('scr', true); } else { bc.hidden = false; bc.disabled = false; bc.textContent = L('Share your screen', 'شارك شاشتك'); bc.onclick = share1; }
      await ready();
    };
    async function share1() {
      err.hidden = true; bc.disabled = true;
      try { scr = await shareScreen(); } catch (e) {
        bc.disabled = false;
        return fail(e && e.name === 'NotWhole' ? L('You shared a tab or a window. Choose "Entire screen", then share.', 'انت شاركت تبويب أو نافذة. اختار «الشاشة كلها» وبعدين شارك.') : e && e.name === 'NotAllowedError' ? L('The screen was not shared, so the file stays closed. Press the button again and choose "Entire screen". On a Mac, allow the browser under Screen Recording in System Settings.', 'الشاشة متشاركتش، فالملف هيفضل مقفول. دوس الزرار تاني واختار «الشاشة كلها». على الماك، اسمح للمتصفح من تسجيل الشاشة في إعدادات النظام.') : L('This browser cannot share the screen. Use the TabShark desktop app, or a current Chrome, Edge or Firefox.', 'المتصفح ده مش بيعرف يشارك الشاشة. استخدم تطبيق تابشارك على الكمبيوتر، أو كروم أو إيدج أو فايرفوكس حديث.'));
      }
      if (!d.isConnected) return shut(scr.stream);
      scr.stream.getVideoTracks()[0].onended = function () { scr = null; if (started || !d.isConnected) return; tick('scr', false); bs.hidden = true; bc.hidden = false; bc.disabled = false; };
      tick('scr', true); bc.hidden = true; bs.hidden = false; see();
    }
    var tip = q('.tr-tip'), hint = function (t) { tip.hidden = !t; if (tip.textContent !== t) tip.textContent = t; };
    /* getting the check up: how far it is, and a way to try again without the camera going off */
    async function ready() {
      var row = q('[data-c=eye]'), word = row.firstChild, name = L('The check is ready', 'الفحص جاهز');
      err.hidden = true; row.className = 'w'; bs.onclick = begin1; bs.disabled = true; bs.textContent = L('Start in full screen', 'ابدأ بملء الشاشة');
      onload = function (p) { word.textContent = p < 100 ? L('Getting the check ready: ', 'بنجهّز الفحص: ') + p + '%' : L('Starting the check', 'بنشغّل الفحص'); };
      if (!eye) { onload(share()); hint(L('The first time, the check is downloaded to this device, about 7 MB. The picture stays here.', 'أول مرة بس الفحص بينزل على جهازك، حوالي 7 ميجا. الصورة بتفضل عندك.')); }
      try { await new Promise(function (ok) { setTimeout(ok, 60); }); await detector(); } catch (e) {
        console.error('training check:', e); if (!d.isConnected) return;
        onload = null; row.className = 'n'; word.textContent = L('The check did not start', 'الفحص مشتغلش'); hint('');
        fail(navigator.onLine === false || /came short|abort|fetch|network|\.(tflite|wasm)/i.test(String(e && (e.name + ' ' + e.message))) ? L('The check did not finish downloading. Look at your connection and try again.', 'الفحص منزلش كله. اتأكد من النت وجرّب تاني.') : L('The check could not start on this device. Close other programs, turn on hardware acceleration in the browser settings, and try again.', 'الفحص معرفش يشتغل على الجهاز ده. اقفل البرامج التانية، وشغّل تسريع الأجهزة من إعدادات المتصفح، وجرّب تاني.'));
        bs.disabled = false; bs.textContent = L('Try the check again', 'جرّب الفحص تاني'); bs.onclick = ready; return;
      }
      if (!d.isConnected) return;
      onload = null; word.textContent = name; tick('eye', true); hint(L('Looking at the picture...', 'بنبص على الصورة...'));
      clearInterval(timer); see(); timer = setInterval(see, 700);
    }
    function see() {
      if (started) return;
      var r = null; try { r = look(v); } catch (e) { console.error('training check:', e); }
      if (!r) return hint(L('Waiting for a picture from the camera...', 'مستنيين صورة من الكاميرا...'));
      var one = !screens(), live = stream.getVideoTracks()[0].readyState === 'live', mark = function (k, on) { q('[data-c=' + k + ']').className = on ? 'y' : 'n'; };
      mark('cam', live); mark('you', r.person && !r.dark); mark('phone', !r.phone); mark('alone', !r.people); mark('one', one);
      hint(!live ? L('The camera stopped. Close this window and open the file again.', 'الكاميرا وقفت. اقفل النافذة وافتح الملف تاني.') : r.dark ? L('The picture is too dark to see your face. Turn a light on.', 'الصورة ضلمة ووشك مش باين. افتح نور قدامك.') : !r.person ? L('We cannot see you. Sit facing the camera, with light on your face.', 'مش شايفينك. اقعد قدام الكاميرا، والنور على وشك.') : r.phone ? L('A phone is in view. Put it away.', 'فيه موبايل ظاهر. شيله بعيد.') : r.people ? L('Somebody else is in view. You need to be alone.', 'فيه حد تاني ظاهر. لازم تكون لوحدك.') : !one ? L('A second screen is connected. Disconnect it.', 'فيه شاشة تانية متوصلة. افصلها.') : !desktop && !scr ? L('Now share your screen and choose "Entire screen".', 'دلوقتي شارك شاشتك واختار «الشاشة كلها».') : !agree.checked ? L('Tick the agreement to start.', 'علّم على الموافقة علشان تبدأ.') : L('Everything is ready.', 'كله جاهز.'));
      bs.disabled = !(agree.checked && r.person && !r.dark && !r.phone && !r.people && one && live && (desktop || !!scr));
    }
    var begin1 = async function () {
      bs.disabled = true; started = true;
      try { await D.documentElement.requestFullscreen(); } catch (e) { started = false; return fail(L('Full screen was refused, so the file stays closed.', 'المتصفح رفض ملء الشاشة، فالملف هيفضل مقفول.')); }
      /* asked before the file is opened, so an open panel costs the student nothing */
      await new Promise(function (ok) { setTimeout(ok, 900); });
      if (D.fullscreenElement && !whole()) { started = false; D.exitFullscreen().catch(function () { }); bs.disabled = false; return fail(L('Something is open beside the page: a side panel, or an assistant that is reading this tab. Close it, stop sharing the tab, then start.', 'فيه حاجة مفتوحة جنب الصفحة: لوحة جانبية، أو مساعد بيقرا التبويب ده. اقفلها ووقّف مشاركة التبويب، وبعدين ابدأ.')); }
      var a = await api('/' + n + '/start', { agree: true, camera: true, watch: 2 });
      if (!a || !a.ok) { started = false; if (D.fullscreenElement) D.exitFullscreen(); return fail(why(a)); }
      d.end(); exam(f, a, stream, scr);
    };
    bs.onclick = begin1;
  }

  /* ---- solving ---- */
  var KIND = {
    away: ['Nobody is in front of the camera.', 'مفيش حد قدام الكاميرا.'], phone: ['A phone is in view.', 'فيه موبايل ظاهر.'], fullscreen: ['You left full screen.', 'خرجت من ملء الشاشة.'],
    window: ['You moved to another window.', 'رحت لنافذة تانية.'], camera: ['The camera stopped.', 'الكاميرا اتقفلت.'], people: ['Another person is in view.', 'فيه شخص تاني ظاهر.'],
    panel: ['Something is open beside the file.', 'فيه حاجة مفتوحة جنب الملف.'], screen: ['A second screen is connected.', 'فيه شاشة تانية متوصلة.'], still: ['The camera picture is not moving.', 'صورة الكاميرا ثابتة.'], capture: ['The screenshot key was pressed.', 'زرار تصوير الشاشة اتداس.']
  };
  async function exam(f, a, stream, scr) {
    var H = D.documentElement, done = false, skew = Date.now() - a.now, picked = {}, KEY = 'tabshark.training.picks.' + a.attempt;
    try { picked = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { }
    H.classList.add('ts-exam'); if (desktop && window.tabshark.exam) window.tabshark.exam(true);
    var AI = window.TabSharkAssistant, wasAllowed = AI && AI.allowed; if (AI) AI.allowed = function () { return false; };
    var over = D.querySelector('.tr-over'); if (over) over.remove();
    var w = D.createElement('section'); w.className = 'tr-win'; w.dir = ar() ? 'rtl' : 'ltr'; w.setAttribute('aria-label', L('Questions', 'الأسئلة'));
    w.innerHTML = '<div class="tr-hd"><video muted playsinline autoplay></video><b>' + esc(T(f.title)) + '</b><span class="tr-st" role="status"></span><time></time><button type="button" data-min aria-label="' + L('Fold the window', 'اطوي النافذة') + '">–</button></div>' +
      '<div class="tr-tabs" role="tablist">' + [['q', L('Questions', 'الأسئلة')], ['r', 'Read me'], ['n', L('Notes', 'ملاحظات')]].map(function (x, i) { return '<button type="button" role="tab" data-tab="' + x[0] + '" aria-selected="' + !i + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="tr-pane" data-p="q"><form>' + a.questions.map(function (q, i) { return '<fieldset class="tr-q"><legend>' + (i + 1) + '. ' + esc(T(q.q)) + '</legend>' + q.o.map(function (o, k) { return '<label><input type="radio" name="q' + q.id + '" value="' + k + '"' + (picked[q.id] === k ? ' checked' : '') + '><span dir="auto">' + esc(T(o)) + '</span></label>'; }).join('') + '</fieldset>'; }).join('') + '</form></div>' +
      '<div class="tr-pane" data-p="r" hidden>' + guide(f) + '</div><div class="tr-pane" data-p="n" hidden>' + noteBox(f) + '</div><div class="tr-send"></div>';
    D.body.appendChild(w); noteWire(w.querySelector('[data-p=n]'), f);
    var c = D.createElement('div'); c.className = 'tr-cover'; c.hidden = true; c.dir = w.dir; D.body.appendChild(c);
    var v = w.querySelector('video'), send = w.querySelector('.tr-send'), clock = w.querySelector('time');
    v.srcObject = stream; v.play().catch(function () { });
    w.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { w.querySelectorAll('[data-tab]').forEach(function (x) { x.setAttribute('aria-selected', x === b); }); w.querySelectorAll('.tr-pane').forEach(function (p) { p.hidden = p.getAttribute('data-p') !== b.getAttribute('data-tab'); }); }; });
    w.querySelector('[data-min]').onclick = function () { w.classList.toggle('min'); };
    var hd = w.querySelector('.tr-hd'), g = null;
    hd.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; var r = w.getBoundingClientRect(); g = [e.clientX - r.left, e.clientY - r.top]; hd.setPointerCapture(e.pointerId); });
    hd.addEventListener('pointermove', function (e) { if (!g) return; w.style.insetInlineEnd = 'auto'; w.style.left = Math.max(0, Math.min(innerWidth - w.offsetWidth, e.clientX - g[0])) + 'px'; w.style.right = 'auto'; w.style.top = Math.max(0, Math.min(innerHeight - 60, e.clientY - g[1])) + 'px'; });
    hd.addEventListener('pointerup', function () { g = null; });
    w.querySelector('form').addEventListener('change', function (e) { picked[e.target.name.slice(1)] = +e.target.value; try { sessionStorage.setItem(KEY, JSON.stringify(picked)); } catch (x) { } ask(); });
    function ask(sure) {
      var n = Object.keys(picked).length, all = a.questions.length;
      send.innerHTML = sure ? '<p>' + (n < all ? L('You left ' + (all - n) + ' without an answer. Send anyway?', 'سايب ' + (all - n) + ' من غير إجابة. تبعت برضه؟') : L('Send your answers? You cannot change them after that.', 'تبعت إجاباتك؟ مش هتقدر تغيّرها بعد كده.')) + '</p><div class="tr-act"><button class="tr-p" type="button" data-yes>' + L('Send', 'ابعت') + '</button><button class="tr-s" type="button" data-no>' + L('Keep working', 'كمّل حل') + '</button></div>'
        : '<button class="tr-p" type="button" data-sure>' + L('Send the answers', 'ابعت الإجابات') + ' <bdi dir="ltr">' + n + '/' + all + '</bdi></button>';
      var y = send.querySelector('[data-yes]'); if (y) { y.onclick = function () { finish(); }; send.querySelector('[data-no]').onclick = function () { ask(); }; } else send.firstChild.onclick = function () { ask(true); };
    }
    ask();

    /* what the check noticed: one photo for each moment. The server counts the incidents and closes the file. */
    var last = {}, strikes = a.strikes || 0, over = false;
    function count(n) { strikes = n; var el = w.querySelector('.tr-st'); el.innerHTML = n ? '<bdi dir="ltr">' + n + '/' + a.max + '</bdi>' : ''; el.title = L('Incidents', 'المخالفات'); el.setAttribute('aria-label', n ? L('Incidents: ', 'المخالفات: ') + n + '/' + a.max : ''); }
    count(strikes);
    async function noticed(kind) {
      if (done || over || Date.now() - (last[kind] || 0) < 20000) return; last[kind] = Date.now();
      if (kind !== 'camera') frame(v);
      var body = { attempt: a.attempt, run: a.run, kind: kind, ai: true, photo: kind === 'camera' ? '' : photo() }, j = null;
      toast(T(KIND[kind]) + ' ' + L('A photo and your screen were sent to the reviewer.', 'اتبعتت صورتك وصورة شاشتك للمراجع.'));
      body.screen = await screenshot(scr);
      for (var k = 0; k < 4 && !done; k++) { j = await api('/attempt/seen', body); if (j) break; await new Promise(function (r) { setTimeout(r, 3000); }); }
      if (j && j.ok) heard(j);
    }
    /* the server's word on the attempt: how many incidents, and whether it ends here */
    function heard(j) {
      if (done || over) return;
      if (j.strikes > strikes) { count(j.strikes); if (!j.closed) toast(j.strikes === a.max - 1 ? L('One more incident closes the file.', 'مخالفة كمان والملف هيتقفل.') : L('Incident ' + j.strikes + ' of ' + a.max + '.', 'مخالفة ' + j.strikes + ' من ' + a.max + '.')); }
      if (j.closed) { over = true; hold('over', true, L('The file is closed', 'الملف اتقفل'), L('That was incident ' + a.max + '. Your answers are being sent as they are, and a reviewer will look at the photos.', 'دي المخالفة رقم ' + a.max + '. إجاباتك بتتبعت زي ما هي، ومراجع هيبص على الصور.'), L('Send now', 'ابعت دلوقتي'), function () { finish(); }); finish(); }
    }
    /* every 15 seconds: still here, still watching. No answer from the server for a minute covers the file. */
    var spoke = Date.now(), asking = false;
    async function report() {
      if (asking || done || over) return; asking = true;
      var j = await api('/attempt/beat', { attempt: a.attempt, run: a.run }); asking = false; if (done || over) return;
      if (!j || (!j.ok && j.error === 'slow_down')) { if (Date.now() - spoke > 60000) hold('net', true, L('No connection', 'مفيش اتصال'), L('The file is covered until the connection is back. The time is still running.', 'الملف متغطي لحد ما النت يرجع. الوقت لسه ماشي.'), L('Try again', 'جرّب تاني'), report); return; }
      if (!j.ok) { if (j.error === 'elsewhere' || j.error === 'closed') { close(); result(f, a, j); } return; }
      spoke = Date.now(); hold('net', false); heard(j);
      if (j.snap && !done && frame(v)) { var p = photo(); api('/attempt/snap', { attempt: a.attempt, run: a.run, ai: true, photo: p, screen: await screenshot(scr) }); }
    }
    var talk = setInterval(report, 15000);
    var held = {};
    function hold(kind, on, title, text, label, act) {
      if (!!on === !!held[kind]) return;
      if (on) held[kind] = [title, text, label, act]; else delete held[kind];
      var k = held.over ? 'over' : Object.keys(held)[0]; c.hidden = !k; if (!k) return;
      c.innerHTML = '<div><h2>' + held[k][0] + '</h2><p>' + held[k][1] + '</p>' + (held[k][2] ? '<button class="tr-p" type="button">' + held[k][2] + '</button>' : '') + '</div>'; var b = c.querySelector('button'); if (b) { b.onclick = held[k][3]; b.focus(); }
    }
    function fs() {
      if (done) return;
      if (D.fullscreenElement) return hold('fs', false);
      if (!asked) noticed('fullscreen');
      hold('fs', true, L('The file is covered', 'الملف متغطي'), L('Go back to full screen to continue. The time is still running.', 'ارجع لملء الشاشة علشان تكمّل. الوقت لسه ماشي.'), L('Back to full screen', 'ارجع لملء الشاشة'), function () { H.requestFullscreen().catch(function () { }); });
    }
    function camOff() {
      if (done) return; noticed('camera');
      hold('cam', true, L('The camera stopped', 'الكاميرا اتقفلت'), L('Turn it on again to continue. The time is still running.', 'شغّلها تاني علشان تكمّل. الوقت لسه ماشي.'), L('Turn the camera on', 'شغّل الكاميرا'), async function () { try { var s = await camera(); if (done) return shut(s); shut(stream); stream = s; watch(); v.srcObject = s; v.play().catch(function () { }); hold('cam', false); } catch (e) { toast(why({ error: 'camera' })); } });
    }
    /* sharing that stops covers the file. The browser's own question about the screen takes the focus, and is not an incident. */
    var asked = false;
    function scrOff() {
      if (done) return; scr = null;
      hold('scr', true, L('Your screen is not shared any more', 'شاشتك مبقتش متشاركة'), L('Share the whole screen again to continue. The time is still running.', 'شارك الشاشة كلها تاني علشان تكمّل. الوقت لسه ماشي.'), L('Share your screen', 'شارك شاشتك'), async function () {
        if (asked) return; asked = true;
        try { var s = await shareScreen(); if (done) return shut(s.stream); scr = s; scrWatch(); hold('scr', false); } catch (e) { toast(L('The whole screen was not shared.', 'الشاشة كلها متشاركتش.')); }
        setTimeout(function () { asked = false; if (!D.fullscreenElement) hold('fs', true, L('The file is covered', 'الملف متغطي'), L('Go back to full screen to continue. The time is still running.', 'ارجع لملء الشاشة علشان تكمّل. الوقت لسه ماشي.'), L('Back to full screen', 'ارجع لملء الشاشة'), function () { H.requestFullscreen().catch(function () { }); }); }, 1500);
      });
    }
    function scrWatch() { if (scr) scr.stream.getVideoTracks()[0].onended = scrOff; }
    if (!desktop) { scrWatch(); if (!scr) scrOff(); }
    function watch() { var t = stream.getVideoTracks()[0]; t.onended = camOff; t.onmute = function () { setTimeout(function () { if (!done && t.muted) camOff(); }, 3000); }; }
    watch();
    D.addEventListener('fullscreenchange', fs);
    /* the analyzer's own keys and links that would take the file, or the student, elsewhere */
    var stop = function (e) { e.preventDefault(); e.stopImmediatePropagation(); };
    var keys = function (e) {
      if (e.key === 'PrintScreen' || (e.metaKey && e.shiftKey && /^[345s]$/i.test(e.key))) { stop(e); return noticed('capture'); }
      if (((e.ctrlKey || e.metaKey) && /^[acfghjopsu]$/i.test(e.key) && !(/^[ac]$/i.test(e.key) && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) || ((e.ctrlKey || e.metaKey) && (e.shiftKey || e.altKey) && /^[ijck]$/i.test(e.key)) || /^F(1|3|7|12)$/.test(e.key)) stop(e);
    };
    /* Windows tells the page about the screenshot key only when it is let go */
    var up = function (e) { if (e.key === 'PrintScreen') noticed('capture'); };
    var clicks = function (e) { var t = e.target.closest && e.target.closest('a[target=_blank],a[download],#xb-pcap,#xb-csv,[data-tool="saveview"],#btn-ai'); if (t) stop(e); };
    var leave = function (e) { e.preventDefault(); e.returnValue = ''; };
    D.addEventListener('keydown', keys, true); D.addEventListener('keyup', up, true); D.addEventListener('contextmenu', stop, true); D.addEventListener('copy', stop, true); D.addEventListener('click', clicks, true); D.addEventListener('drop', stop, true); D.addEventListener('dragover', stop, true); window.addEventListener('beforeunload', leave);
    if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(function () { });
    /* a phone in the hand comes and goes from one look to the next: three looks without it is what clears it */
    var gone = 0, phone = 0, miss = 9, slim = 0, out = 0, dead = 0, crowd = 0, froze = 0, cov = [L('The file is covered', 'الملف متغطي'), L('It comes back by itself. The time is still running.', 'هيرجع لوحده. الوقت لسه ماشي.')], beat = setInterval(function () {
      if (done) return;
      var left = a.ends + skew - Date.now(), m = Math.max(0, Math.floor(left / 1000));
      clock.textContent = Math.floor(m / 60) + ':' + two(m % 60); clock.className = m < 300 ? 'low' : '';
      if (left <= 3000) return finish();
      out = !asked && (D.visibilityState === 'hidden' || !D.hasFocus()) ? out + 1 : 0; if (out === 2 || (out && D.visibilityState === 'hidden')) noticed('window');
      slim = D.fullscreenElement && !whole() ? slim + 1 : 0; if (slim > 60) slim = 1;
      if (slim === 2) { noticed('panel'); hold('panel', true, L('Close what is beside the file', 'اقفل اللي مفتوح جنب الملف'), L('A side panel or an assistant is open. Close it and stop sharing the tab. The time is still running.', 'فيه لوحة جانبية أو مساعد مفتوح. اقفله ووقّف مشاركة التبويب. الوقت لسه ماشي.')); } else if (!slim) hold('panel', false);
      if (screens()) { noticed('screen'); hold('screen', true, L('Disconnect the second screen', 'افصل الشاشة التانية'), cov[1]); } else hold('screen', false);
      if (held.cam) return;
      var r = null; try { r = look(v); } catch (e) { }
      /* a check that sees no picture at all is a camera that stopped */
      dead = r ? 0 : dead + 1; if (dead === 6) return camOff(); if (!r) return;
      gone = r.person ? 0 : gone + 1; phone = r.phone ? phone + 1 : miss < 3 ? phone : 0; miss = r.phone ? 0 : miss + 1;
      crowd = r.people ? crowd + 1 : 0; froze = r.still ? froze + 1 : 0;
      if (gone === 4) { noticed('away'); hold('away', true, L('Come back in front of the camera', 'ارجع قدام الكاميرا'), cov[1]); } else if (!gone) hold('away', false);
      if (phone === 2 && r.phone) { noticed('phone'); hold('phone', true, L('Put the phone away', 'ابعد الموبايل'), cov[1]); } else if (!phone) hold('phone', false);
      if (crowd === 3) { noticed('people'); hold('people', true, L('You need to be alone', 'لازم تكون لوحدك'), cov[1]); } else if (!crowd) hold('people', false);
      if (froze === 25) { noticed('still'); hold('still', true, L('The camera picture is not moving', 'صورة الكاميرا ثابتة'), cov[1]); } else if (!froze) hold('still', false);
      /* still there a minute later is a new incident */
      if (gone > 60) gone = 3; if (phone > 60) phone = 1; if (crowd > 60) crowd = 2; if (froze > 90) froze = 24;
    }, 1000);
    function close() {
      done = true; clearInterval(beat); clearInterval(talk); if (desktop && window.tabshark.exam) window.tabshark.exam(false); shut(stream); if (scr) shut(scr.stream); D.removeEventListener('fullscreenchange', fs); D.removeEventListener('keydown', keys, true); D.removeEventListener('keyup', up, true); D.removeEventListener('contextmenu', stop, true); D.removeEventListener('copy', stop, true); D.removeEventListener('click', clicks, true); D.removeEventListener('drop', stop, true); D.removeEventListener('dragover', stop, true); window.removeEventListener('beforeunload', leave);
      if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock();
      if (AI) AI.allowed = wasAllowed; H.classList.remove('ts-exam'); w.remove(); c.remove(); try { sessionStorage.removeItem(KEY); } catch (e) { }
      if (app().closeCapture) app().closeCapture(); if (D.fullscreenElement) D.exitFullscreen().catch(function () { }); busy = false;
    }
    var sending = false;
    async function finish() {
      if (sending || done) return; sending = true; send.innerHTML = '<p role="status">' + L('Sending your answers...', 'بنبعت إجاباتك...') + '</p>';
      var j = await api('/attempt/submit', { attempt: a.attempt, run: a.run, answers: picked });
      if (!j || j.error === 'slow_down') { sending = false; if (over) setTimeout(finish, 5000); ask(); return toast(why(null) + ' ' + L('Your answers are still here.', 'إجاباتك لسه موجودة.')); }
      close(); result(f, a, j);
    }
    try {
      var bin = atob(a.capture), buf = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      if (AI && D.getElementById('asst')) D.getElementById('asst').hidden = true;
      await app().loadBuffer(buf.buffer, 'training-' + two(f.n) + '.pcap');
    } catch (e) { toast(L('The file could not be shown. Reload the page: you go back to the same attempt.', 'الملف معرفش يتعرض. اعمل تحديث للصفحة وهترجع لنفس المحاولة.')); }
  }
  function result(f, a, j) {
    if (!j.ok) { var x = dialog('<div class="tr-rd"><h2>' + esc(why(j)) + '</h2><div class="tr-foot"><button class="tr-p" type="button">' + L('Back to the shelf', 'ارجع للرف') + '</button></div></div>', ''); x.querySelector('button').onclick = function () { x.end(); back(); }; return; }
    var by = {}; a.questions.forEach(function (q) { by[q.id] = q; });
    var line = j.over ? L('The file was closed at the third incident. A reviewer will look at the photos, and you get an email with the decision.', 'الملف اتقفل عند المخالفة التالتة. مراجع هيبص على الصور، وهيوصلك إيميل بالقرار.') : j.kept ? L('You solved the file. Your plan is not running now, so the month is kept for you and is added when it does.', 'حليت الملف. باقتك مش شغالة دلوقتي، فالشهر محفوظ لك وهيتضاف أول ما ترجع.') : j.review ? (j.passed ? L('You solved the file. The month waits until a reviewer looks at the photos; you get an email with the decision.', 'حليت الملف. الشهر مستني مراجعة الصور، وهيوصلك إيميل بالقرار.') : L('A reviewer will look at the photos, and you get an email with the decision.', 'مراجع هيبص على الصور، وهيوصلك إيميل بالقرار.'))
      : j.finished ? L('That was the last one. Your account is now Pro, and your two gift links are on the shelf.', 'ده كان آخر ملف. حسابك بقى برو، واللينكين الهدية موجودين على الرف.')
      : j.month ? L('A month was added: your pass runs until ' + day(j.until) + '.', 'باقتك زادت شهر: شغالة لحد ' + day(j.until) + '.')
      : j.passed ? L('You solved the file.', 'حليت الملف.') : L('A month needs ' + (j.need || 3) + ' right answers here, so there is none this time. The next file is open for you.', 'الشهر محتاج ' + (j.need || 3) + ' إجابات صح هنا، فمفيش شهر المرة دي. الملف اللي بعده اتفتح لك.');
    var d = dialog('<div class="tr-rd"><h2>' + esc(T(f.title)) + '</h2><p class="tr-res"><bdi dir="ltr">' + j.score + '/' + j.total + '</bdi></p><p><b>' + esc(line) + '</b></p><ul class="tr-rl">' + j.results.map(function (r) { return '<li class="' + (r.ok ? 'y' : '') + '"><b>' + (r.ok ? L('Right: ', 'صح: ') : L('Wrong: ', 'غلط: ')) + '</b>' + esc(T(by[r.id].q)) + (r.why ? '<span>' + esc(T(r.why)) + '</span>' : '') + '</li>'; }).join('') + '</ul><div class="tr-foot"><button class="tr-p" type="button">' + L('Back to the shelf', 'ارجع للرف') + '</button></div></div>', T(f.title));
    d.stay = true; d.querySelector('button').onclick = function () { d.end(); back(); };
  }
  function back() { if (host().done) host().done(); else if (desktop) open(); else location.href = '/training'; }

  /* ---- the gifts and the certificate, drawn here and saved as pictures ---- */
  var PN = { basic: ['Plus', 'بلس'], pro: ['Pro', 'برو'] };
  var monthsAr = function (m) { return m === 1 ? 'شهر' : m === 6 ? 'ست شهور' : m + ' شهور'; };
  function giftsHtml(j) {
    return '<section class="tr-gifts"><h2>' + L('You finished all twenty', 'خلّصت العشرين كلهم') + '</h2><p>' + L('Two gifts to pass on. Each link works for two people, once each. A gift account has smaller daily limits, no API keys and no invites of its own.', 'هديتين توزّعهم. كل لينك لشخصين، مرة واحدة لكل شخص. حساب الهدية له ليميت يومي أقل، ومن غير مفاتيح API، ومش بيدعي حد.') + '</p><div class="tr-gg">' +
      j.gifts.map(function (g, i) { return '<div><canvas data-gift="' + i + '" role="img" aria-label="' + esc(L(T(PN[g.plan]) + ' gift card, ' + g.months + ' months', 'بطاقة هدية ' + T(PN[g.plan]) + '، ' + monthsAr(g.months))) + '"></canvas><div class="tr-act"><button class="tr-p" type="button" data-save="' + i + '">' + L('Save the card', 'نزّل البطاقة') + '</button><button class="tr-s" type="button" data-copy="' + i + '">' + L('Copy the link', 'انسخ اللينك') + '</button>' + (g.over && g.left ? '<button class="tr-s" type="button" data-renew="' + g.plan + '">' + L('Get a new link', 'اعمل لينك جديد') + '</button>' : '') + '</div><small>' + (g.over ? L('This link has expired. ', 'اللينك ده انتهى. ') + (g.left ? L('A new one opens for the ' + num(g.left) + ' free places.', 'تقدر تعمل واحد جديد للأماكن الفاضية: ' + num(g.left) + '.') : '') : L(num(g.left) + ' of ' + num(g.seats) + ' places left. The link ends on ' + esc(day(g.until)) + '.', 'فاضل ' + num(g.left) + ' من ' + num(g.seats) + '. اللينك بينتهي يوم ' + esc(day(g.until)) + '.')) + '</small></div>'; }).join('') +
      '</div>' + certHtml(j) + '</section>';
  }
  function down(cv, name) { cv.toBlob(function (b) { var u = URL.createObjectURL(b), a = D.createElement('a'); a.href = u; a.download = name; D.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); }, 'image/png'); }
  function pen(cv, W, H) {
    cv.width = W; cv.height = H; var c = cv.getContext('2d'), rtl = ar(), UI = '"RB","Segoe UI",sans-serif', BIG = rtl ? '"Khalaya","RB",sans-serif' : UI;
    return {
      c: c, rtl: rtl, UI: UI, BIG: BIG,
      box: function (x, y, w, h, r, f) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = f; c.fill(); },
      text: function (s, x, y, z, o) { o = o || {}; c.direction = o.ltr ? 'ltr' : rtl ? 'rtl' : 'ltr'; c.textAlign = o.mid ? 'center' : rtl ? 'right' : 'left'; do { c.font = (o.w || 700) + ' ' + z + 'px ' + (o.f || UI); } while (o.max && c.measureText(s).width > o.max && (z -= 2) > 14); c.fillStyle = o.c || '#fff'; c.fillText(s, x, y); },
      dots: function (col, fx, fy, R) { for (var y = 12; y < H; y += 24) for (var x = 12; x < W; x += 24) { var a = Math.max(0, 1 - Math.hypot(x - fx, y - fy) / R); if (a > .02) { c.globalAlpha = a * .4; c.fillStyle = col; c.fillRect(x, y, 2.4, 2.4); } } c.globalAlpha = 1; },
      qr: function (t, x, y, s) { var q = window.TabSharkQR && window.TabSharkQR(t); if (!q) return; this.box(x, y, s, s, 22, '#fff'); var k = Math.floor((s - 32) / q.length), o = (s - k * q.length) / 2; c.fillStyle = '#0B1020'; q.forEach(function (r, i) { r.forEach(function (d, j) { if (d) c.fillRect(x + o + j * k, y + o + i * k, k, k); }); }); }
    };
  }
  function giftCard(cv, g) {
    var W = 1200, H = 750, p = pen(cv, W, H), c = p.c, pro = g.plan === 'pro', r = p.rtl, X = r ? W - 70 : 70, Q = 250, qx = r ? 70 : W - 70 - Q;
    var bg = c.createLinearGradient(r ? W : 0, 0, r ? 0 : W, H); (pro ? ['#0B1020', '#1A2C72', '#2E6BFF'] : ['#2E6BFF', '#1B4BD6', '#0B1020']).forEach(function (x, i) { bg.addColorStop(i / 2, x); }); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    p.dots('#fff', r ? 200 : W - 200, 120, 700);
    /* a ribbon across the corner, tied where the two strips meet */
    c.save(); c.globalAlpha = .96; var gold = pro ? '#FFC53D' : '#fff', rx = r ? 195 : W - 195; c.fillStyle = gold; c.fillRect(rx - 13, 0, 26, 172); c.translate(rx, 178); [-1, 1].forEach(function (s) { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 30, -78, s * 142, -74, s * 112, 2); c.bezierCurveTo(s * 98, 44, s * 40, 34, 0, 0); c.fill(); c.beginPath(); c.moveTo(0, 0); c.lineTo(s * 62, 92); c.lineTo(s * 34, 84); c.lineTo(s * 22, 104); c.closePath(); c.fill(); }); c.fillStyle = pro ? '#E09E00' : '#C9D8F8'; c.beginPath(); c.arc(0, 0, 22, 0, 7); c.fill(); c.restore();
    p.text('TabShark', X, 104, 40, { ltr: 1 });
    p.text(L('A gift for you', 'هدية ليك'), X, 262, 46, { c: pro ? '#FFD873' : '#DCE6FA' });
    p.text(r ? monthsAr(g.months) + ' ' + PN[g.plan][1] : g.months + (g.months === 1 ? ' month' : ' months') + ' of ' + PN[g.plan][0], X, 392, r ? 122 : 98, { f: p.BIG, w: r ? 400 : 700, max: 730 });
    p.text(L('Two people can use this card, once each.', 'البطاقة لشخصين، مرة واحدة لكل شخص.'), X, 484, 32, { c: '#E6EDFF', w: 400, max: 730 });
    p.text(L('Scan the code, or open the link:', 'امسح الكود أو افتح اللينك:'), X, 590, 28, { c: '#E6EDFF', w: 400 });
    p.text(g.url.replace(/^https:\/\//, ''), X, 634, 27, { ltr: 1, max: 730 });
    p.text(L('Valid until ' + day(g.until), 'صالحة لحد ' + day(g.until)), X, 686, 25, { c: '#C9D8F8', w: 400 });
    p.qr(g.url, qx, H - 70 - Q, Q);
  }
  /* one certificate, with a number and a code anyone can check at tabshark.cv/verify/certificate */
  function certHtml(j) {
    var c = j.certificate;
    if (c && c.revoked) return '<div class="tr-cert"><p>' + L('Your certificate was cancelled after a review.', 'شهادتك اتلغت بعد مراجعة.') + '</p></div>';
    if (c) return '<div class="tr-cert has"><canvas data-certv role="img" aria-label="' + esc(L('Certificate number ', 'شهادة رقم ') + c.code) + '"></canvas><div><p><b>' + L('Your certificate', 'شهادتك') + '</b><br><bdi dir="ltr">' + esc(c.code) + '</bdi></p><p>' + L('Anyone with the code or the number can see your name, the date and that it is valid.', 'أي حد معاه الكود أو الرقم يقدر يشوف اسمك والتاريخ وإنها سارية.') + '</p><div class="tr-act"><button class="tr-p" type="button" data-cert>' + L('Save the certificate', 'نزّل الشهادة') + '</button><button class="tr-s" type="button" data-certl>' + L('Copy the check link', 'انسخ لينك التحقق') + '</button></div></div></div>';
    return '<div class="tr-cert">' + (j.card_name ? '<p>' + L('The certificate carries the name on your student application: ', 'الشهادة بتطلع بالاسم اللي في طلب الطلاب: ') + '<b>' + esc(j.card_name) + '</b></p>' : '<label>' + L('Your name on the certificate. It cannot be changed later.', 'اسمك على الشهادة. مش هيتغيّر بعد كده.') + '<input type="text" maxlength="60" data-name></label>') + '<button class="tr-p" type="button" data-issue' + (j.card_name ? '' : ' disabled') + '>' + L('Issue the certificate', 'طلّع الشهادة') + '</button></div>';
  }
  function certificate(x) {
    var name = x.name;
    var cv = D.createElement('canvas'), W = 1600, H = 1130, p = pen(cv, W, H), c = p.c, M = W / 2;
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); p.box(0, 0, W, 300, 0, '#0B1020'); c.save(); c.beginPath(); c.rect(0, 0, W, 300); c.clip(); p.dots('#fff', M, 150, 900); c.restore(); c.fillStyle = '#2E6BFF'; c.fillRect(0, 300, W, 14);
    p.text('TabShark', M, 128, 46, { ltr: 1, mid: 1 }); p.text(L('Certificate of completion', 'شهادة إتمام'), M, 232, p.rtl ? 92 : 72, { mid: 1, f: p.BIG, w: p.rtl ? 400 : 700 });
    p.text(L('This is to say that', 'نشهد إن'), M, 440, 36, { mid: 1, c: '#51607F', w: 400 }); p.text(name, M, 560, 88, { mid: 1, c: '#111A2E', max: W - 260 }); c.fillStyle = '#C9D8F8'; c.fillRect(M - 330, 596, 660, 3);
    p.text(L('solved all twenty files of the TabShark training library,', 'حل العشرين ملف في المكتبة العلمية من تابشارك،'), M, 690, 38, { mid: 1, c: '#111A2E' }); p.text(L('from the first ping to a full network investigation.', 'من أول بينج لحد تحقيق شبكة كامل.'), M, 750, 38, { mid: 1, c: '#111A2E' });
    for (var i = 0; i < 20; i++) p.box(M - 398 + i * 40, 820, 30, 30, 15, ['#2E6BFF', '#12A594', '#7C5CFF', '#FF7A3D', '#0EA5E9', '#E5487E'][i % 6]);
    p.text(day(x.issued), M, 930, 34, { mid: 1, c: '#111A2E' }); p.text(x.code, M, 990, 34, { mid: 1, ltr: 1, c: '#111A2E' }); p.text(L('Check it: scan the code, or tabshark.cv/verify/certificate', 'للتحقق: امسح الكود أو افتح tabshark.cv/verify/certificate'), M, 1046, 26, { mid: 1, c: '#51607F', w: 400 });
    p.qr(x.url, p.rtl ? 70 : W - 70 - 210, H - 70 - 210, 210);
    return cv;
  }
  function gifts(j) {
    var paint = function () { root.querySelectorAll('[data-gift]').forEach(function (cv) { giftCard(cv, j.gifts[+cv.getAttribute('data-gift')]); }); };
    paint(); if (D.fonts && D.fonts.load) Promise.all([D.fonts.load('700 40px RB', 'هa'), D.fonts.load('400 40px RB', 'هa'), D.fonts.load('400 40px Khalaya', 'ه')]).then(paint, function () { });
    root.querySelectorAll('[data-save]').forEach(function (b) { b.onclick = function () { var g = j.gifts[+b.getAttribute('data-save')]; down(root.querySelector('[data-gift="' + b.getAttribute('data-save') + '"]'), 'tabshark-gift-' + (g.plan === 'pro' ? 'pro' : 'plus') + '.png'); }; });
    var copy = function (b, u, name) { var ok = function () { b.textContent = L('Copied', 'اتنسخ'); setTimeout(function () { b.textContent = name; }, 2000); }; if (desktop) window.tabshark.copyText(u).then(ok); else navigator.clipboard.writeText(u).then(ok, function () { toast(u); }); };
    root.querySelectorAll('[data-copy]').forEach(function (b) { var g = j.gifts[+b.getAttribute('data-copy')]; b.disabled = !!g.over; b.onclick = function () { copy(b, g.url, L('Copy the link', 'انسخ اللينك')); }; });
    root.querySelectorAll('[data-renew]').forEach(function (b) { b.onclick = async function () { b.disabled = true; var r = await api('/gift', { plan: b.getAttribute('data-renew') }); if (r && r.ok) return shelf(); b.disabled = false; toast(r && r.error === 'gift_full' ? L('Both places are taken.', 'المكانين اتاخدوا.') : why(r)); }; });
    var q = function (x) { return root.querySelector(x); }, n = q('[data-name]'), is = q('[data-issue]'), x = j.certificate;
    if (n) n.oninput = function () { is.disabled = n.value.trim().length < 2; };
    if (is) is.onclick = async function () { is.disabled = true; var r = await api('/certificate', { name: n ? n.value.trim() : '' }); if (r && r.ok) return shelf(); is.disabled = false; toast(why(r)); };
    if (x && !x.revoked) {
      var show = function () { var a = certificate(x), b = q('[data-certv]'); if (!b) return; b.width = a.width; b.height = a.height; b.getContext('2d').drawImage(a, 0, 0); };
      show(); if (D.fonts && D.fonts.load) Promise.all([D.fonts.load('700 40px RB', 'هa'), D.fonts.load('400 40px Khalaya', 'ه')]).then(show, function () { });
      q('[data-cert]').onclick = function () { down(certificate(x), 'tabshark-certificate-' + x.code + '.png'); };
      q('[data-certl]').onclick = function () { copy(this, x.url, L('Copy the check link', 'انسخ لينك التحقق')); };
    }
  }

  /* ---- where it lives ---- */
  function open() {
    var o = D.querySelector('.tr-over'); if (o) o.remove();
    o = D.createElement('div'); o.className = 'tr-over'; o.dir = ar() ? 'rtl' : 'ltr'; o.innerHTML = '<div class="tr-top tr" style="padding-bottom:0"><button class="tr-s" type="button">' + L('Close the library', 'اقفل المكتبة') + '</button></div><div></div>';
    o.querySelector('button').onclick = function () { o.remove(); }; D.body.appendChild(o); shelf(o.lastChild);
  }
  window.TabSharkTraining = { shelf: shelf, open: open, begin: begin, _: { look: look, detector: detector } };
  function boot() {
    var page = D.getElementById('tr-root'), m = /[?&]training=(\d{1,2})(?:&|$)/.exec(location.search);
    if (page) return shelf(page);
    var bar = D.querySelector('#topbar .actions');
    if (bar && !D.getElementById('btn-training')) {
      var b = D.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.id = 'btn-training'; b.innerHTML = '<svg class="ic ts-mi" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2 9l10 5 10-5zM6 11.5V17c3 2.6 9 2.6 12 0v-5.500M22 9v6"/></svg><span></span>';
      var name = function () { b.lastChild.textContent = L('Training library', 'المكتبة العلمية'); }; name(); new MutationObserver(name).observe(D.documentElement, { attributes: true, attributeFilter: ['lang'] });
      b.onclick = function () { if (desktop) open(); else location.href = '/training'; }; bar.appendChild(b);
    }
    if (m && !desktop) { var t = 0, iv = setInterval(function () { if (app() && app().loadBuffer) { clearInterval(iv); begin(+m[1]); } else if (++t > 80) clearInterval(iv); }, 150); }
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
})();
