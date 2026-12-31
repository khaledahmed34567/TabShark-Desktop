/* The phone, the browser and this app, joined: what was sent between them and where each one stopped. */
(function () {
  'use strict';
  var S = window.S, L = S.L, K = window.TabSharkAppLink; if (!K) return;
  S.page({
    id: 'devices', name: ['My devices', 'أجهزتي'], icon: '<rect x="3" y="5" width="12" height="9" rx="1.500"/><path d="M6 18h6M9 14v4"/><rect x="16" y="9" width="5.500" height="11" rx="1.500"/>',
    draw: function (el) {
      el.innerHTML = S.head(S.track('devices'), 'LINK', L('Your phone', 'موبايلك'), L('and this app', 'والتطبيق ده'), 'Start here, finish there.', L('Send a page to your phone, and go on from where another device stopped. Your lessons keep the same place everywhere.', 'ابعت صفحة لموبايلك، وكمّل من مكان ما وقفت على جهاز تاني. ودروسك واقفة في نفس المكان على كل أجهزتك.')) + '<section class="card" data-in><div data-link></div></section>';
      S.words(el); K.panel(S.$('[data-link]', el));
    }
  });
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
