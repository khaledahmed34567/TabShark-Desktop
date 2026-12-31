/* Layth, the tutor. The same assistant as in the analyzer, asked here about networks in general. */
(function () {
  'use strict';
  var S = window.S, L = S.L, talk = [], left = null;
  /* the day's share comes back at midnight UTC: until then the box is shut and the time runs down on it */
  var clock = 0, togo = function () { var s = Math.max(0, Math.ceil((86400000 - Date.now() % 86400000) / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(function (v) { return ('0' + v).slice(-2); }).join(':'); };
  var FACE = 'engine/assistant.webp', START = [['Why does TCP need three steps to start?', 'ليه TCP محتاج تلات خطوات علشان يبدأ؟'], ['Explain subnetting with one example', 'اشرح لي تقسيم الشبكات بمثال واحد'], ['How do I spot a slow server in a capture?', 'أعرف منين من الالتقاط إن السيرفر بطيء؟'], ['What is the difference between a switch and a router?', 'إيه الفرق بين السويتش والراوتر؟']];
  S.page({
    id: 'layth', name: ['Ask Layth', 'اسأل ليث'], icon: '<path d="M4 4h16v12H10l-5 4v-4H4zM8 9h8M8 12h5"/>',
    draw: function (el) {
      if (!S.get('layth', 0)) {
        el.innerHTML = '<div class="run"><section class="card meet" data-in><img src="' + FACE + '" alt="" width="120" height="120"><span class="track">LAYTH</span><h1>' + L('This is Layth', 'ده ليث') + '</h1><p>' + L('He explains networks in your language, with an example and something to try in the analyzer. Ask him about a lesson, a protocol or a word you did not get.', 'بيشرح لك الشبكات بلغتك، بمثال وحاجة تجرّبها في المحلل. اسأله عن درس أو بروتوكول أو كلمة مفهمتهاش.') + '</p><p class="fine">' + L('Your question goes to an outside AI provider. Do not write passwords or private details. AI can be wrong, so check what matters.', 'سؤالك بيروح لمزوّد ذكاء اصطناعي خارجي. متكتبش كلمات سر أو بيانات خاصة. الذكاء الاصطناعي ممكن يغلط، فاتأكد من المهم.') + '</p><button class="btn blue big" type="button">' + L('Start', 'يلا نبدأ') + '</button></section></div>';
        S.$('button', el).onclick = function () { S.set('layth', 1); S.go('layth'); }; return;
      }
      el.innerHTML = '<div class="chat"><header class="run-h"><img src="' + FACE + '" alt="" width="40" height="40"><b>' + L('Layth', 'ليث') + '</b><span class="limit" role="status"></span><button class="btn sm" type="button" data-new>' + L('New chat', 'محادثة جديدة') + '</button></header><div class="log" role="log" aria-live="polite"></div><form class="say"><textarea rows="2" maxlength="500" placeholder="' + L('Ask about networks', 'اسأل عن الشبكات') + '" aria-label="' + L('Your question', 'سؤالك') + '"></textarea><button class="btn blue" type="submit">' + L('Ask', 'اسأل') + '</button></form></div>';
      var log = S.$('.log', el), f = S.$('form', el), t = S.$('textarea', el), b = S.$('[type=submit]', f), lim = S.$('.limit', el);
      function limit(j) { if (j && j.limit) left = [j.left, j.limit]; if (left) lim.innerHTML = '<span class="bar"><i style="width:' + left[0] / left[1] * 100 + '%"></i></span>' + L('Left today: ', 'باقي لك النهارده: ') + S.n(left[0] + '/' + left[1]); shut(); }
      function shut() {
        var on = !!left && left[0] <= 0, box = S.$('.shut', el), day = Math.floor(Date.now() / 86400000); f.hidden = on; S.$$('.starts button', log).forEach(function (x) { x.disabled = on; }); clearInterval(clock);
        if (!on) { if (box) box.remove(); return; }
        if (!box) { box = document.createElement('div'); box.className = 'shut card dark'; box.setAttribute('role', 'status'); box.innerHTML = '<b>' + L('Layth is closed for today', 'ليث قفل النهارده') + '</b><span>' + L('He opens again in ', 'بيفتح تاني بعد ') + '<bdi dir="ltr"></bdi></span>'; f.parentNode.insertBefore(box, f); }
        S.$('bdi', box).textContent = togo();
        clock = setInterval(function () { if (!box.isConnected) return clearInterval(clock); if (Math.floor(Date.now() / 86400000) !== day) { clearInterval(clock); left = null; f.hidden = false; box.remove(); S.A.askAssistant({ tool: 'status' }).then(function (j) { if (lim.isConnected) limit(j); }); return; } S.$('bdi', box).textContent = togo(); }, 1000);
      }
      /* commands and filters in an answer get their own look; everything else stays plain text */
      var text = function (s) { return S.esc(s).replace(/`([^`\n]{1,120})`/g, '<code dir="ltr">$1</code>'); };
      function bubble(who, s) { var d = document.createElement('div'); d.className = 'b ' + who; d.innerHTML = who === 'me' ? '<p dir="auto">' + S.esc(s) + '</p>' : '<p dir="auto">' + text(s) + '</p><div class="row"><button class="btn sm" type="button" data-c>' + L('Copy', 'انسخ') + '</button><button class="btn sm" type="button" data-k>' + L('Keep in notes', 'احفظه في الملاحظات') + '</button></div>'; log.appendChild(d); return d; }
      function paint() {
        log.innerHTML = ''; if (!talk.length) { log.innerHTML = '<div class="starts">' + START.map(function (x) { return '<button class="tile" type="button" data-in><span>' + S.esc(S.T(x)) + '</span></button>'; }).join('') + '</div>'; S.enter(log); S.$$('button', log).forEach(function (x, i) { x.onclick = function () { ask(S.T(START[i])); }; }); return; }
        talk.forEach(function (x) { bubble('me', x.q); keep(bubble('ai', x.a), x); }); log.scrollTop = log.scrollHeight;
      }
      function keep(d, x) { S.$('[data-c]', d).onclick = function (e) { S.copy(x.a, e.target); }; S.$('[data-k]', d).onclick = function (e) { S.addNote(x.q.slice(0, 80), x.a); e.target.textContent = L('Kept', 'اتحفظ'); e.target.disabled = true; }; }
      async function ask(q) {
        q = q.trim(); if (q.length < 2 || b.disabled || (left && left[0] <= 0)) return; if (!talk.length) log.innerHTML = '';
        t.value = ''; b.disabled = true; bubble('me', q); var w = document.createElement('div'); w.className = 'b ai think'; w.innerHTML = '<i></i><i></i><i></i>'; w.setAttribute('aria-label', L('Layth is writing', 'ليث بيكتب')); log.appendChild(w); log.scrollTop = log.scrollHeight;
        var j = await S.A.askAssistant({ tool: 'tutor', q: q, lang: S.ar ? 'ar' : 'en', turns: talk.slice(-3) }); w.remove(); b.disabled = false; if (j && j.error === 'daily_limit' && !j.limit && left) left[0] = 0; limit(j);
        if (j && j.ok) { var x = { q: q, a: j.text }; talk.push(x); if (log.isConnected) keep(bubble('ai', j.text), x); S.log('layth'); }
        else if (log.isConnected) { var e = document.createElement('p'); e.className = 'msg'; e.setAttribute('role', 'alert'); e.textContent = { daily_limit: L('That was the last answer for today. More tomorrow.', 'دي آخر إجابة النهارده. نكمّل بكرة.'), slow_down: L('Too fast. Wait a minute.', 'واحدة واحدة. استنى دقيقة.'), plan_required: L('Layth is for the student plan.', 'ليث لباقة الطلاب.') }[j && j.error] || L('Layth did not answer, and this did not count. Try again.', 'ليث مردش، ومتحسبتش عليك. جرّب تاني.'); log.appendChild(e); t.value = q; }
        log.scrollTop = log.scrollHeight; t.focus();
      }
      f.onsubmit = function (e) { e.preventDefault(); ask(t.value); }; t.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(t.value); } };
      S.$('[data-new]', el).onclick = function () { talk = []; paint(); if (left) shut(); t.focus(); };
      paint(); limit(); S.A.askAssistant({ tool: 'status' }).then(function (j) { if (lim.isConnected) limit(j); });
    }
  });
})();
