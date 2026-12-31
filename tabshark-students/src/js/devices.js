/* The phone, the browser and this app, joined: what was sent between them and where each one stopped. */
(function () {
  'use strict';
  var S = window.S, L = S.L, K = window.TabSharkAppLink; if (!K) return;
  S.page({
    id: 'devices', name: ['My devices', 'أجهزتي'], icon: '<rect x="3" y="5" width="12" height="9" rx="1.500"/><path d="M6 18h6M9 14v4"/><rect x="16" y="9" width="5.500" height="11" rx="1.500"/>',
    draw: function (el) {
      el.innerHTML = S.head(S.track('devices'), 'LINK', L('Your phone', 'موبايلك'), L('and this app', 'والتطبيق ده'), 'Start here, finish there.', L('Notes, photos and files between your phone and this app, sealed so that only your devices open them. Your lessons keep the same place everywhere.', 'ملاحظات وصور وملفات بين موبايلك والتطبيق ده، مقفولة وأجهزتك بس اللي بتفتحها. ودروسك واقفة في نفس المكان على كل أجهزتك.')) + '<section class="card" data-in><div data-link></div></section>';
      S.words(el); K.panel(S.$('[data-link]', el));
    }
  });
  S.page({
    id: 'speed', name: ['Internet speed', 'سرعة النت'], icon: '<path d="M4.500 18a9 9 0 1 1 15 0M12 14l4.500-5"/><circle cx="12" cy="14" r="1.300"/>',
    draw: function (el) {
      el.innerHTML = S.head(S.track('speed'), 'SPEED', L('How fast', 'خطك سريع'), L('is your line?', 'قد إيه؟'), 'Know it before the lecture.', L('Measure before an online lecture or an exam, and see beside it what your phone got. Your account keeps only the last speed of each device.', 'قيسها قبل محاضرة أونلاين أو امتحان، وشوف جنبها موبايلك وصل لكام. حسابك بيحفظ آخر سرعة لكل جهاز بس.')) + '<section class="card" data-in><div data-sp></div></section>';
      S.words(el); K.speed(S.$('[data-sp]', el));
    }
  });
  /* what the week holds, from the classes, the club and the contest, on the first page */
  S.weekOf = function (el) { K.dates().then(function (l) { var p = l.length && el.isConnected && !S.$('.coming', el) && S.$('.today', el); if (!p) return; var d = document.createElement('section'); d.className = 'card coming'; d.innerHTML = '<h2>' + L('Coming this week', 'جاي الأسبوع ده') + '</h2><ul>' + l.map(function (r, i) { var x = K.dated(r); return '<li><button type="button" data-w="' + i + '"><b dir="auto">' + S.esc(x.title) + '</b><span>' + S.esc(x.sub) + '</span></button></li>'; }).join('') + '</ul>'; S.$$('[data-w]', d).forEach(function (b) { b.onclick = function () { K.open(l[+b.dataset.w].url); }; }); p.insertAdjacentElement('afterend', d); }); };
  /* the first page says where another device stopped, when it did within three days */
  S.elsewhere = function (el) {
    K.call({}).then(function (j) {
      if (!j || !j.ok || !el.isConnected || S.$('.elsewhere', el)) return; var x = j.sent[0] || j.spots.filter(function (y) { return y.by !== 'students'; })[0]; if (!x || Date.now() - x.at > 2592e5) return;
      var p = S.$('.today', el); if (!p) return; var d = document.createElement('div'); d.className = 'notice elsewhere';
      d.innerHTML = '<b>' + (x.id ? L('Sent to you', 'اتبعتلك') : L('Go on', 'كمّل')) + '</b><span dir="auto">' + S.esc((x.t && x.t[S.ar ? 1 : 0]) || x.u) + '</span><button class="btn sm blue" type="button">' + L('Open', 'افتح') + '</button><button class="btn sm" type="button" data-go="devices">' + L('My devices', 'أجهزتي') + '</button>';
      d.querySelector('button').onclick = function () { K.open(x.u); }; p.insertAdjacentElement('beforebegin', d);
    });
  };
})();
