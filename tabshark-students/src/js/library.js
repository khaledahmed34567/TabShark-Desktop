/* The library: covers from the site, and each page fetched for this account while it is read. */
(function () {
  'use strict';
  var S = window.S, L = S.L, SITE = 'https://tabshark.cv/library/', books = null, lang = S.ar ? 'ar' : 'en', open = null;
  var two = function (n) { return ('0' + n).slice(-2); }, id = function (b) { return b.lang + '/' + two(b.n); };
  async function shelf(el) {
    el.innerHTML = S.head(S.track('library'), 'READ', L('The TabShark', 'مكتبة'), L('library', 'تابشارك'), 'Read a page. Then see it move.', L('Booklets on captures, protocols and TabShark itself.', 'كتيبات عن الالتقاط والبروتوكولات وتابشارك نفسه.')) + '<div class="bar-row" data-in><div class="tabs"><button type="button" data-l="ar" aria-selected="' + (lang === 'ar') + '">العربية</button><button type="button" data-l="en" aria-selected="' + (lang === 'en') + '">English</button></div><input class="find" type="search" placeholder="' + L('Find a booklet', 'دوّر على كتيب') + '" aria-label="' + L('Find a booklet', 'دوّر على كتيب') + '"></div><div class="books"></div>';
    S.words(el); S.$$('[data-l]', el).forEach(function (b) { b.onclick = function () { lang = b.dataset.l; S.$$('[data-l]', el).forEach(function (x) { x.setAttribute('aria-selected', x === b); }); list(); }; });
    var f = S.$('.find', el), box = S.$('.books', el); f.oninput = list;
    if (!books) { box.innerHTML = '<p class="wait">' + L('Opening the shelf', 'بنفتح الرف') + '</p>'; try { var r = await fetch(SITE + 'books.json'); books = (await r.json()).books; } catch (e) { box.innerHTML = '<p class="msg">' + L('The library did not answer. Check your connection.', 'المكتبة مردتش. اتأكد من النت.') + '</p><button class="btn" type="button" data-go="library">' + L('Try again', 'جرّب تاني') + '</button>'; return; } }
    function list() {
      if (!box.isConnected) return; var q = f.value.trim().toLowerCase(), at = S.get('read', {}), l = books.filter(function (b) { return b.lang === lang && (!q || (b.title + ' ' + b.sub + ' ' + (b.toc || []).map(function (t) { return t[0]; }).join(' ')).toLowerCase().indexOf(q) >= 0); });
      box.innerHTML = l.length ? l.map(function (b) { var p = at[id(b)]; return '<button class="book" type="button" data-b="' + id(b) + '" data-in dir="' + (b.lang === 'ar' ? 'rtl' : 'ltr') + '"><img src="' + SITE + 'cover/' + id(b) + '" alt="" loading="lazy" draggable="false"><b>' + S.esc(b.title) + '</b><small>' + S.esc(b.sub) + '</small><span class="bar"><i style="width:' + (p ? p / b.pages * 100 : 0) + '%"></i></span></button>'; }).join('') : '<p class="wait">' + L('Nothing matches.', 'مفيش حاجة بالاسم ده.') + '</p>';
      S.enter(box); S.$$('[data-b]', box).forEach(function (x) { x.onclick = function () { reader(books.filter(function (b) { return id(b) === x.dataset.b; })[0]); }; });
    }
    list();
  }
  function reader(b) {
    close(); var el = S.$('#view'), at = Math.min(b.pages, S.get('read', {})[id(b)] || 1), got = {}, turn = 0, rtl = b.lang === 'ar';
    el.innerHTML = '<div class="reader" dir="' + (rtl ? 'rtl' : 'ltr') + '"><div class="run-h"><button class="btn sm" type="button" data-x>' + L('Shelf', 'الرف') + '</button><b>' + S.esc(b.title) + '</b><label>' + L('Page', 'صفحة') + ' <input type="number" min="1" max="' + b.pages + '" dir="ltr"> ' + L('of ', 'من ') + S.n(b.pages) + '</label><button class="btn sm" type="button" data-z aria-pressed="false">' + L('Larger', 'أكبر') + '</button></div><div class="r-body"><aside><h3>' + L('Contents', 'المحتويات') + '</h3><ol>' + (b.toc || []).map(function (t) { return '<li><button type="button" data-p="' + t[1] + '"><span>' + S.esc(t[0]) + '</span><i>' + t[1] + '</i></button></li>'; }).join('') + '</ol></aside><div class="r-page"><button type="button" class="r-n" data-s="-1" aria-label="' + L('Previous page', 'الصفحة اللي قبلها') + '">' + (rtl ? '→' : '←') + '</button><div class="r-pic"></div><button type="button" class="r-n" data-s="1" aria-label="' + L('Next page', 'الصفحة اللي بعدها') + '">' + (rtl ? '←' : '→') + '</button></div></div></div>';
    var pic = S.$('.r-pic', el), num = S.$('input', el);
    var load = function (p) { if (p < 1 || p > b.pages) return Promise.resolve(''); return got[p] || (got[p] = S.A.libraryPage(id(b) + '/' + p).catch(function (e) { delete got[p]; throw e; })); };
    async function show(p, dir) {
      at = Math.max(1, Math.min(b.pages, p)); num.value = at; var my = ++turn, r = S.get('read', {}); r[id(b)] = at; S.set('read', r);
      S.$$('[data-p]', el).forEach(function (x, i, l) { x.classList.toggle('on', +x.dataset.p <= at && (!l[i + 1] || +l[i + 1].dataset.p > at)); });
      pic.classList.add('wait');
      try { var u = await load(at); if (my !== turn || !pic.isConnected) return; pic.innerHTML = '<img alt="' + L('Page ', 'صفحة ') + at + '" draggable="false" src="' + u + '" class="' + (S.calm ? '' : dir < 0 ? 'back' : 'fwd') + '">'; load(at + 1).catch(function () { }); }
      catch (e) { if (my !== turn || !pic.isConnected) return; pic.innerHTML = '<p class="msg">' + (e.code === '403' ? L('This booklet is for the student plan.', 'الكتيب ده لباقة الطلاب.') : L('The page did not load. Check your connection.', 'الصفحة محملتش. اتأكد من النت.')) + '</p><button class="btn" type="button">' + L('Try again', 'جرّب تاني') + '</button>'; S.$('button', pic).onclick = function () { show(at, 1); }; }
      pic.classList.remove('wait');
    }
    open = { key: function (e) { if (e.target === num) return; var d = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, PageDown: 1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); show(at + d, d); } }, got: got };
    document.addEventListener('keydown', open.key);
    S.$('[data-x]', el).onclick = function () { close(); shelf(el); }; num.onchange = function () { show(+num.value || 1, 1); };
    S.$('[data-z]', el).onclick = function (e) { var on = el.firstChild.classList.toggle('big'); e.target.setAttribute('aria-pressed', on); e.target.textContent = on ? L('Fit', 'على قد الشاشة') : L('Larger', 'أكبر'); };
    S.$$('[data-s]', el).forEach(function (x) { x.onclick = function () { show(at + +x.dataset.s, +x.dataset.s); }; }); S.$$('[data-p]', el).forEach(function (x) { x.onclick = function () { show(+x.dataset.p, 1); }; });
    el.scrollTop = 0; show(at, 1);
  }
  function close() { if (!open) return; document.removeEventListener('keydown', open.key); Object.keys(open.got).forEach(function (k) { open.got[k].then(function (u) { if (u) URL.revokeObjectURL(u); }, function () { }); }); open = null; }
  S.page({ id: 'library', name: ['Library', 'المكتبة'], icon: '<path d="M4 4h6v16H4zM10 4h5v16h-5zM16 5l4-1 1 15-4 1z"/>', draw: shelf, leave: close });
})();
