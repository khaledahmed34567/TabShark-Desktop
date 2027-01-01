/* TabShark Link: what this computer shares with the person's phone, browser and other apps. Signing in with the phone (a QR
   code and a number), the pages sent between devices, and where each device stopped. Only addresses of TabShark's own
   pages and their titles travel; captures, filters and names inside them never do. The same file is in TabShark and in
   TabShark Students. */
(function () {
  'use strict';
  /* loaded before account.js, whose sign-in screen draws a button from here: the account is looked up when it is used */
  var D = document, B = window.tabshark; if (!B || !window.crypto || !crypto.subtle) return; var acc = function () { return window.TabSharkAccount; };
  var framed = window.parent !== window, NAME = framed || window.S ? 'students' : 'desktop', ver = ''; /* in the students' app the analyzer sits in a frame of it */
  var ar = function () { return D.documentElement.lang === 'ar'; }, L = function (e, a) { return ar() ? a : e; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var css = D.createElement('style'); css.textContent = '.xg-alt .xg-gh{width:100%}.lkd{display:grid;grid-template-columns:184px minmax(0,1fr);gap:22px;align-items:center;text-align:start;margin:14px 0}.lkd .q{background:#fff;border:2px solid #262335;border-radius:10px;padding:10px;aspect-ratio:1;transition:opacity .3s}.lkd .q svg{display:block;width:100%;height:100%}.lkd.seen .q{opacity:.25}.lkd p{margin:0 0 6px;line-height:1.7}.lkd .n{display:block;font:700 46px/1.25 TSMono,Consolas,monospace;direction:ltr}[dir=rtl] .lkd .n{text-align:right}.lkd-b{display:inline-flex;align-items:center;justify-content:center;gap:9px}.lkd-b svg{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}@media(max-width:560px){.lkd{grid-template-columns:1fr;justify-items:center;text-align:center}.lkd .q{width:184px}}' +
    '.lkp{text-align:start}.lkp h4{margin:22px 0 6px;font:inherit;font-weight:700;font-size:16px}.lkp ul{list-style:none;margin:0;padding:0}.lkp .ap{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}.lkp .ap li{border:1px solid color-mix(in srgb,currentColor 24%,transparent);border-radius:10px;padding:12px 14px;display:grid;gap:3px;align-content:start}.lkp .ap li.on{border-color:#2563EB;box-shadow:inset 0 3px 0 #2563EB}.lkp .ap b{font-size:15px}.lkp .ap span{font-size:13.500px;opacity:.78}.lkp .ls li{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;padding:12px 0;border-bottom:1px solid color-mix(in srgb,currentColor 16%,transparent)}.lkp .ls li>span{flex:1 1 200px;min-width:0}.lkp .ls b{display:block;overflow-wrap:anywhere}.lkp .ls small{font-size:13.500px;opacity:.75}.lkp .ls i{display:flex;gap:8px;font-style:normal}.lkp form{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0 0}.lkp form input{flex:1 1 240px;min-width:0;min-height:40px;font:inherit;padding:6px 12px;border:1px solid color-mix(in srgb,currentColor 40%,transparent);border-radius:9px;background:transparent;color:inherit}.lkp .say{min-height:1.6em;margin:8px 0 0}'; D.head.appendChild(css);
  var PHONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.500" y="2.500" width="11" height="19" rx="2.500"/><path d="M10.500 18.500h3"/></svg>';
  function qr(t) { var m = window.TabSharkQR(t), n = m.length, d = ''; for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (+m[y][x]) d += 'M' + x + ' ' + y + 'h1v1h-1z'; return '<svg viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges" role="img" aria-label="QR"><path fill="#262335" d="' + d + '"/></svg>'; }

  /* ---- the door: a phone that is signed in lets this computer in ---- */
  var run = 0;
  function door(el, done, back) {
    var me = ++run, live = function () { return me === run && el.isConnected; };
    function stop(text) { if (!live()) return; el.innerHTML = '<p role="alert">' + esc(text) + '</p><p><button type="button" class="btn primary blue" data-a>' + L('Get a new code', 'هات كود جديد') + '</button> <button type="button" class="btn ghost" data-b>' + L('Another way', 'طريقة تانية') + '</button></p>'; el.querySelector('[data-a]').onclick = function () { door(el, done, back); }; el.querySelector('[data-b]').onclick = shut; }
    function shut() { run++; el.innerHTML = ''; if (back) back(); }
    el.innerHTML = '<p role="status">' + L('Getting a code', 'بنجهّز الكود') + '</p>';
    (async function () {
      var d; try { d = await acc().door.start(); } catch (e) { return stop(e && e.code === 'slow' ? L('Many codes in a short time. Wait a few minutes.', 'أكواد كتير في وقت قصير. استنى كام دقيقة.') : L('No answer. Check the connection.', 'مفيش رد. اتأكد من النت.')); }
      if (!live()) return;
      el.innerHTML = '<div class="lkd"><div class="q">' + qr(d.url) + '</div><div><p>' + L('In the TabShark app on your phone press Scan and point at the code. Then choose this number:', 'في تطبيق تابشارك على موبايلك دوس «امسح كود» ووجّه الكاميرا. وبعدها اختار الرقم ده:') + '</p><b class="n">' + esc(d.n) + '</b><p data-s role="status">' + L('Waiting for your phone', 'مستنيين موبايلك') + '</p><button type="button" class="btn ghost sm" data-b>' + L('Another way', 'طريقة تانية') + '</button></div></div>';
      el.querySelector('[data-b]').onclick = shut; var end = Date.now() + d.life * 1000, say = el.querySelector('[data-s]');
      while (live() && Date.now() < end) {
        await new Promise(function (r) { setTimeout(r, 1800); }); if (!live()) return; var k; try { k = await acc().door.poll(d); } catch (e) { continue; } if (!live()) return;
        if (k.state === 'in') { run++; el.innerHTML = ''; done(); return; }
        if (k.state === 'seen') { el.querySelector('.lkd').classList.add('seen'); say.textContent = L('Your phone sees it. Choose the number there.', 'موبايلك شافه. اختار الرقم من هناك.'); }
        if (k.state === 'denied') return stop(L('The phone refused.', 'الموبايل رفض.'));
        if (k.state === 'gone' || k.state === 'shut') break;
      }
      stop(L('This code has ended.', 'الكود ده خلص.'));
    })();
  }

  /* ---- the shared list ---- */
  function call(b) { return Promise.resolve(ver || (B && B.version ? B.version() : '')).then(function (v) { ver = String((v && v.version) || (typeof v === 'string' ? v : '')); return acc().link(Object.assign({ app: NAME, v: ver }, b)); }).catch(function () { return null; }); }
  /* a page of ours opens in the app's own window; Orca, Apex and what signs in or pays open in the browser */
  function place(u) {
    var x; try { x = new URL(u); } catch (e) { return ''; } var h = x.hostname, p = x.pathname.replace(/^\/ar(?=\/|$)/, '').replace(/\/$/, '');
    if (h === 'workspace.tabshark.cv') { var w = /^#\/p\/([\w-]{6,80})/.exec(x.hash); return w ? 'workspace/p/' + w[1] : 'workspace'; }
    if (h === 'ambassadors.tabshark.cv') return 'ambassadors'; if (h === 'tabshark.cv') return /^\/learn(\/|$)/.test(p) ? p.slice(1) : p ? 'page/site' + p : '';
    var s = /^(class|ctf|docs|detect|status|support)\.tabshark\.cv$/.exec(h); return s ? 'page/' + s[1] + p : '';
  }
  function open(u) { if (!/^https:\/\/(?:[a-z]+\.)?tabshark\.cv(?:\/|$)/.test(u)) return; var p = place(u); if (!p || !B.openSite) return B.openExternal(u); Promise.resolve(B.openSite(p)).then(function (ok) { if (ok === false && acc().session && acc().session()) B.openExternal(u); }); }
  var WHO = { site: [L, 'The site', 'الموقع'], android: [L, 'Android app', 'تطبيق أندرويد', 'https://tabshark.cv/android'], desktop: [L, 'TabShark for computers', 'تابشارك للكمبيوتر', 'https://tabshark.cv/install/'], students: [L, 'Students\' app', 'تطبيق الطلاب', 'https://tabshark.cv/install/'], extension: [L, 'Browser extension', 'إضافة المتصفح', 'https://tabshark.cv/extension'] };
  var who = function (k) { return WHO[k] ? L(WHO[k][1], WHO[k][2]) : ''; };
  function ago(t) { var R = new Intl.RelativeTimeFormat(ar() ? 'ar-EG-u-nu-latn' : 'en', { numeric: 'auto' }), m = Math.min(0, Math.round((t - Date.now()) / 60000)); return m > -60 ? R.format(m, 'minute') : m > -1440 ? R.format(Math.round(m / 60), 'hour') : R.format(Math.round(m / 1440), 'day'); }
  function line(x) { return '<li><span><b dir="auto">' + esc((x.t && x.t[ar() ? 1 : 0]) || x.u) + '</b><small>' + esc(who(x.by)) + ' · ' + ago(x.at) + '</small></span><i><button type="button" class="btn sm primary blue" data-u="' + esc(x.u) + '">' + L('Open', 'افتح') + '</button>' + (x.id ? '<button type="button" class="btn sm ghost" data-x="' + esc(x.id) + '">' + L('Remove', 'شيله') + '</button>' : '') + '</i></li>'; }
  /* the week's dates from every site: homework, the club's events, the contest */
  var KIND = { class: ['Homework', 'واجب'], club: ['Your club', 'ناديك'], contest: ['The contest closes', 'المسابقة بتقفل'] };
  function dates() { return acc().day ? acc().day().then(function (j) { return j && j.ok ? j.rows.filter(function (r) { return KIND[r.kind] && r.at > Date.now(); }).slice(0, 5) : []; }).catch(function () { return []; }) : Promise.resolve([]); }
  function dated(r) { var k = L(KIND[r.kind][0], KIND[r.kind][1]), w = new Date(r.at).toLocaleString(ar() ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }); return { title: r.title || k, sub: (r.title ? k + ' · ' : '') + w }; }
  function week(el) { dates().then(function (l) { if (!l.length || !el.isConnected) return; el.innerHTML = '<h4>' + L('Your week', 'أسبوعك') + '</h4><ul class="ls">' + l.map(function (r, i) { var d = dated(r); return '<li><span><b dir="auto">' + esc(d.title) + '</b><small>' + esc(d.sub) + '</small></span><i><button type="button" class="btn sm" data-n="' + i + '">' + L('Open', 'افتح') + '</button></i></li>'; }).join('') + '</ul>'; [].forEach.call(el.querySelectorAll('[data-n]'), function (b) { b.onclick = function () { open(l[+b.dataset.n].url); }; }); }); }
  /* what was kept for later, on any device */
  function kept(el, l) {
    if (!el) return; el.innerHTML = l.length ? '<h4>' + L('Kept for later', 'المحفوظات') + '</h4><ul class="ls">' + l.slice(0, 30).map(function (x) { return line({ u: x.u, t: x.t, by: x.by, at: x.at, id: x.id }).replace('data-x=', 'data-k='); }).join('') + '</ul>' : '';
    [].forEach.call(el.querySelectorAll('[data-u]'), function (b) { b.onclick = function (e) { e.stopPropagation(); open(b.getAttribute('data-u')); }; });
    [].forEach.call(el.querySelectorAll('[data-k]'), function (b) { b.onclick = function () { b.disabled = true; call({ unkeep: b.getAttribute('data-k'), want: ['keep'] }).then(function (k) { if (k && k.ok) kept(el, k.keep || []); else b.disabled = false; }); }; });
  }
  /* the review cards, the same ones as on the phone and the site */
  var ROOT = (D.currentScript && D.currentScript.src || '').replace(/applink\.js.*$/, ''), deck = null, whose = '';
  function store() { var s = acc() && acc().session && acc().session(), u = s ? s.uid : 'none'; if (!deck || whose !== u) { whose = u; deck = window.TabSharkCards.store({ uid: u, app: NAME, call: call }); } return deck; }
  function review(el, o) {
    return window.TabSharkReview(el, Object.assign({ store: store(), ar: ar(), art: ROOT + 'art/' }, o || {}));
  }
  function panel(el) {
    el.classList.add('lkp'); el.innerHTML = '<p role="status">' + L('Asking your devices', 'بنسأل أجهزتك') + '</p>';
    function draw(j) {
      if (!el.isConnected) return;
      if (!j || !j.ok) { el.innerHTML = '<p role="alert">' + L('Your devices did not answer. Check the connection.', 'أجهزتك مردتش. اتأكد من النت.') + '</p><button type="button" class="btn" data-r>' + L('Try again', 'جرّب تاني') + '</button>'; el.querySelector('[data-r]').onclick = function () { panel(el); }; return; }
      var far = j.spots.filter(function (x) { return x.by !== NAME; }).slice(0, 4);
      el.innerHTML = '<div data-box></div><div data-day></div><h4>' + L('Your apps', 'تطبيقاتك') + '</h4><ul class="ap">' + Object.keys(WHO).map(function (k) { var a = j.apps[k]; return '<li' + (a ? ' class="on"' : '') + '><b>' + esc(who(k)) + '</b><span>' + (k === NAME ? L('This one', 'ده') + (a && a.v ? ' · <bdi>' + esc(a.v) + '</bdi>' : '') : a ? (a.v ? '<bdi>' + esc(a.v) + '</bdi> · ' : '') + ago(a.at) : L('Not opened yet', 'لسه متفتحش')) + '</span>' + (a || k === NAME || !WHO[k][3] ? '' : '<span><button type="button" class="btn sm ghost" data-w="' + WHO[k][3] + '">' + L('Get it', 'نزّله') + '</button></span>') + '</li>'; }).join('') + '</ul>' +
        (far.length ? '<h4>' + L('Go on from another device', 'كمّل من جهاز تاني') + '</h4><ul class="ls">' + far.map(line).join('') + '</ul>' : '') + '<div data-keep></div>' + (j.sent.length ? '<h4>' + L('Sent between your devices', 'اتبعت بين أجهزتك') + '</h4><ul class="ls">' + j.sent.map(line).join('') + '</ul>' : '') +
        '<h4>' + L('A page to your phone, or for later', 'صفحة لموبايلك، أو لبعدين') + '</h4><form novalidate><input dir="ltr" inputmode="url" aria-label="' + L('Address', 'العنوان') + '" placeholder="https://tabshark.cv/learn"><button class="btn primary blue" type="submit">' + L('Send', 'ابعت') + '</button><button class="btn" type="button" data-later>' + L('Keep for later', 'احفظها') + '</button></form><p class="say" role="status"></p>'; kept(el.querySelector('[data-keep]'), j.keep || []);
      if (window.TabSharkAppBox) window.TabSharkAppBox.panel(el.querySelector('[data-box]')); week(el.querySelector('[data-day]'));
      var all = function (q, f) { [].forEach.call(el.querySelectorAll(q), f); };
      all('[data-u]', function (b) { b.onclick = function (e) { e.stopPropagation(); open(b.getAttribute('data-u')); }; }); all('[data-w]', function (b) { b.onclick = function () { B.openExternal(b.getAttribute('data-w')); }; });
      all('[data-x]', function (b) { b.onclick = function () { b.disabled = true; call({ drop: b.getAttribute('data-x') }).then(function (k) { if (k && k.ok) b.closest('li').remove(); else b.disabled = false; }); }; });
      el.querySelector('[data-later]').onclick = function () {
        var g = this, i = el.querySelector('form:not(.bx-f) input'), u = i.value.trim(); if (!u) { i.focus(); return; } if (!/^https?:/.test(u)) u = 'https://' + u; g.disabled = true;
        call({ keep: { u: u, t: '' }, want: ['keep'] }).then(function (k) { g.disabled = false; var yes = k && k.ok; if (yes) { i.value = ''; kept(el.querySelector('[data-keep]'), k.keep || []); } el.querySelector('form:not(.bx-f)').nextElementSibling.textContent = yes ? L('Kept. You find it on every device.', 'اتحفظت، وهتلاقيها على كل أجهزتك.') : k && k.error === 'not_ours' ? L('Only a page of TabShark that carries nothing private can be kept.', 'بتتحفظ بس صفحات تابشارك اللي مفيهاش حاجة خاصة.') : L('Not kept. Check the connection.', 'متحفظتش. اتأكد من النت.'); });
      };
      var f = el.querySelector('form:not(.bx-f)'), say = f.nextElementSibling; f.onsubmit = function (e) {
        e.preventDefault(); var i = f.querySelector('input'), u = i.value.trim(), g = f.querySelector('button'); if (!u) { i.focus(); return; } if (!/^https?:/.test(u)) u = 'https://' + u; g.disabled = true;
        call({ send: { u: u, t: '' } }).then(function (k) { if (k && k.ok) { i.value = ''; g.disabled = false; say.textContent = L('Sent. Open the app on your phone.', 'اتبعت. افتح التطبيق على موبايلك.'); return; } g.disabled = false; say.textContent = k && k.error === 'not_ours' ? L('Only a page of TabShark that carries nothing private can be sent.', 'بتتبعت بس صفحات تابشارك اللي مفيهاش حاجة خاصة.') : L('Not sent. Check the connection.', 'متبعتتش. اتأكد من النت.'); });
      };
    }
    call({ want: ['keep'] }).then(draw);
  }
  /* "send to my phone" in the menu of the window that shows the site's pages */
  if (B && B.onSiteSend) B.onSiteSend(function (o) { return call({ send: { u: String(o && o.u || ''), t: String(o && o.t || '') } }).then(function (k) { return k && k.ok ? L('Sent. Open the app on your phone.', 'اتبعت. افتح التطبيق على موبايلك.') : k && k.error === 'not_ours' ? L('This page carries something private, so it is not sent.', 'الصفحة دي فيها حاجة خاصة، فمبتتبعتش.') : L('Not sent. Check the connection.', 'متبعتتش. اتأكد من النت.'); }); });
  /* the speed of this computer's line, beside what the phone measured */
  function speed(el) { window.TabSharkSpeedPanel(el, { app: NAME, base: acc().speedBase, ar: ar, ticket: function () { return acc().speedTicket(); }, link: call }); }
  window.TabSharkAppLink = { review: review, deck: store, speed: speed, dates: dates, dated: dated, door: door, panel: panel, call: call, open: open, place: place, icon: PHONE, stop: function () { run++; }, label: function () { return L('Sign in with the phone app', 'ادخل بتطبيق الموبايل'); } };
  /* once a day the list learns that this app is here */
  if (!framed) setTimeout(function () { try { if (!acc() || !acc().session || !acc().session()) return; var k = 'ts.link.hi', d = new Date().toISOString().slice(0, 10); if (localStorage.getItem(k) === d) return; call({}).then(function (j) { if (j && j.ok) localStorage.setItem(k, d); }); } catch (e) { /* later then */ } }, 9000);
})();
