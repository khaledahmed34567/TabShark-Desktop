'use strict';
/* Plans in the app.
   The plan is not decided here. It is read from the API's entitlement endpoint, through the account
   module, which owns the signed-in token: this file never sees the credential, only the answer. One
   field decides everything - whether the account is entitled - and the name shown is derived from
   the same answer, so the badge and the gate cannot tell a person two different stories.

   Free keeps the capture summary only (file name, size, packet count, duration); every tool needs a
   paid plan. Three rules this file is built around:
   - a tool is never hidden, only locked, so nobody thinks the app is broken;
   - a paid account is never locked out by a slow or failed call: the last known plan is remembered
     for a day and used while the check runs or if it fails;
   - a person is never told they are on Free before the app actually knows. */
(function () {
  var KEY = 'tabshark.plan.v1';
  var CACHE_MS = 24 * 60 * 60 * 1000;
  var FRESH_MS = 5 * 60 * 1000;
  var state = { known: false, entitled: false, plan: '', name: '', paidUntil: null, limits: null, at: 0, error: '', source: '' };
  var inflight = null;

  function isAr() { return document.documentElement.classList.contains('ar') || document.documentElement.lang === 'ar'; }
  function label(en, ar) { return isAr() ? ar : en; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function uid() {
    try { var A = window.TabSharkAccount, s = A && typeof A.session === 'function' ? A.session() : null; return (s && s.uid) || ''; } catch (e) { return ''; }
  }
  /* The plan leaves with the person: after a sign-out, or when another account signs in, nothing of the
     previous plan stays on screen or keeps a tool open. */
  function forget() {
    state.known = false; state.entitled = false; state.plan = ''; state.name = ''; state.paidUntil = null;
    state.open = null; state.caps = null; state.blocks = null; state.limits = null; state.student = null; state.at = 0; state.source = ''; state.owner = '';
  }
  function checkOwner() {
    if (state.known && ((state.owner && state.owner !== uid()) || Date.now() - state.at >= CACHE_MS)) forget();
  }

  function loadCache() {
    try {
      var raw = localStorage.getItem(KEY); if (!raw) return false;
      var c = JSON.parse(raw);
      if (!c || !c.plan || !(Date.now() - Number(c.at) < CACHE_MS)) return false;
      if (c.uid && c.uid !== uid()) return false; /* somebody else's plan on a shared device */
      state.caps = c.caps || null; state.open = Array.isArray(c.open) ? c.open : null; state.renews = !!c.renews;
      adopt(c.plan, c.name, c.paidUntil, c.at, 'cache');
      if (c.blocks) state.blocks = c.blocks;
      return true;
    } catch (e) { return false; }
  }
  function saveCache() {
    try { localStorage.setItem(KEY, JSON.stringify({ uid: uid(), plan: state.plan, name: state.name, paidUntil: state.paidUntil, at: state.at, renews: state.renews, open: state.open, caps: state.caps, blocks: state.blocks })); } catch (e) { /* private mode */ }
  }
  function adopt(plan, name, paidUntil, at, source) {
    state.known = true;
    state.plan = plan || 'free';
    /* a plan that is only an API key has no app side: in the app it counts as Free */
    state.entitled = state.plan !== 'free' && !(state.caps && state.caps.captures_per_day === 0);
    /* one source of truth: an account that is not entitled is Free, whatever name came with it */
    state.name = state.entitled ? (name || state.plan) : 'Free';
    state.paidUntil = paidUntil || null;
    state.at = at || Date.now();
    state.source = source || '';
    state.owner = uid();
    state.error = '';
    return state;
  }

  function refresh(force) {
    checkOwner();
    if (inflight) return inflight;
    if (!force && state.known && state.source === 'api' && Date.now() - state.at < FRESH_MS) return Promise.resolve(state);
    var A = window.TabSharkAccount;
    if (!A || typeof A.entitlements !== 'function') { state.error = 'unavailable'; return Promise.resolve(state); }
    var asked = uid();
    inflight = Promise.resolve()
      .then(function () { return A.entitlements(); })
      .then(function (j) {
        inflight = null;
        if (asked !== uid()) { state.error = 'unavailable'; return state; } /* the answer belongs to whoever asked */
        if (!j || j.ok === false) { state.error = 'unavailable'; return state; }
        state.caps = j.capabilities || null; state.open = openList(j); state.renews = !!j.renews;
        adopt(j.plan, j.plan_name, j.paid_until, Date.now(), 'api');
        state.blocks = j.blocks || null;
        state.limits = j.limits || null;
        state.student = j.student_pass || null;
        saveCache();
        announce();
        return state;
      })
      .catch(function () {
        inflight = null;
        /* a failed call never takes a plan away: the cache (or the last answer) stands for a day */
        state.error = 'unavailable';
        return state;
      });
    return inflight;
  }

  /* one event for everything that draws the plan: the top-bar badge and the plans page */
  function announce() { try { document.dispatchEvent(new window.CustomEvent('tabshark:plan')); } catch (e) { /* no events here */ } }
  function allows() { checkOwner(); return state.known && state.entitled; }
  /* The tools and buttons the server says are open. Anything it does not name stays locked. */
  function openList(j) {
    var a = j.limits && j.limits.app; if (!a) return null;
    return [].concat(a.tools || [], a.features || [], a.bar || [], a.plan_tools || []).filter(function (x) { return x && x.open === true; }).map(function (x) { return String(x.id); });
  }
  function opens(id) { return allows() && !!state.open && state.open.indexOf(id) >= 0; }
  function planName() { return state.known ? state.name : ''; }
  /* The plan names the API sends are English. The site keeps Pro and Plus in Latin inside Arabic
     pages, so only the names that are Arabic phrases there are translated here: Free and the
     student pass, which is the one a student reads about in Arabic. */
  var AR_NAME = { free: 'المجاني', student5: 'باقة الطالب', student15: 'باقة الطالب ١٢', teacher: 'باقة المعلم', company5: 'شركة 5', company10: 'شركة 10', company25: 'شركة 25' };
  function displayName() {
    var n = planName();
    if (!isAr()) return n;
    return AR_NAME[state.plan] || n;
  }

  function openUrl(url) {
    try {
      var b = window.tabshark;
      if (b && typeof b.openExternal === 'function') { b.openExternal(url); return; }
    } catch (e) { /* fall through */ }
    window.open(url, '_blank', 'noopener');
  }
  /* Each plan family has its own page, and a locked feature must send a person to the family that
     actually offers it: the student pass is not on the app-plans page, so "See the plans" under the
     lab lock would be a dead end there. */
  var FAMILY_URL = {
    app: 'https://tabshark.cv/pricing',
    student: 'https://api-v1.tabshark.cv/students'
  };
  function upgrade(family) {
    if (familyOf(family) === 'lab') return openUrl(FAMILY_URL.student);
    /* the plans page opens on the plan that was asked about */
    openUrl(FAMILY_URL.app + (family === 'compare' || family === 'rules' ? '?need=pro&from=app' : /^(basic|pro|teacher|company5)$/.test(family || '') ? '?need=' + family + '&from=app' : ''));
  }

  function box(inner, id) {
    return '<div class="xnote" data-ts-tool="' + esc(id || '') + '" style="padding:16px 18px;border:1px solid var(--border);border-radius:12px;background:var(--elevated);color:var(--text);line-height:1.8">' + inner + '</div>';
  }
  function buttons(withUpgrade, cap) {
    var text = cap && familyOf(cap) === 'lab' ? label('See the student pass', 'شوف باقة الطالب') : label('See the plans', 'شوف الباقات');
    return '<div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">'
      + (withUpgrade ? '<button type="button" class="btn" data-ts-upgrade="' + esc(cap || '1') + '">' + text + '</button>' : '')
      + '<button type="button" class="btn ghost" data-ts-plan-refresh="1">' + label('Check again', 'اتأكد تاني') + '</button>'
      + '</div>';
  }

  /* What a tool shows when it cannot run. Three honest cases, never a guess. */
  function panel(id) {
    var cap = TOOL_CAP[id] || "";
    if (capOpen(cap)) return '';
    if (cap && state.known && state.entitled) {
      var why = familyOf(cap) === 'app'
        ? label('Pro lifts the ceilings too: every analysis block, 100 AI notes a day, and no daily request cap.', 'برو بترفع الحدود كمان: كل بلوكات التحليل، و١٠٠ ملاحظة AI في اليوم، ومن غير حد يومي للطلبات.')
        : label('The student pass is Student Plus for four months, granted after the university card check, at no charge.', 'باقة الطالب هي ستودنت بلس لأربع شهور، بتتفعل بعد التحقق من كارنيه الجامعة، وببلاش.');
      var need = CAP_TITLE[cap] || CAP_TITLE.compare;
      return box('<b>' + label(need[0], need[1]) + '</b><br>' + label('Your account is on ', 'حسابك على ') + '<b>' + esc(displayName()) + '</b>. ' + why + buttons(true, cap), id);
    }
    if (allows()) return '';
    if (!state.known) {
      var head = state.error
        ? label('Your plan could not be checked', 'مش قادرين نتأكد من باقتك')
        : label('Checking your plan', 'بنتأكد من باقتك');
      var body = state.error
        ? label('The app could not reach the plans service. Your captures and the app itself are unaffected.', 'التطبيق مش قادر يوصل لخدمة الباقات. الالتقاطات والتطبيق نفسه مش متأثرين.')
        : label('One moment while the app reads your plan.', 'لحظة واحدة بنقرأ باقتك.');
      return box('<b>' + head + '</b><br>' + body + buttons(false), id);
    }
    return box('<b>' + label('This tool is on a paid plan', 'الأداة دي على باقة مدفوعة') + '</b><br>'
      + label('Your account is on ', 'حسابك على ') + '<b>' + esc(displayName()) + '</b>. '
      + label('Free shows the capture summary only: the file name, its size, the packet count and the duration. Every tool needs a paid plan, and every paid plan includes the API.',
              'المجاني بيعرض خلاصة الالتقاط بس: اسم الملف وحجمه وعدد الحزم والمدة. كل الأدوات محتاجة باقة مدفوعة، وكل باقة مدفوعة شاملة الواجهة.')
      + buttons(true), id);
  }

  /* Which capability a tool needs, by tool id. Anything not listed needs the general paid plan. */
  var TOOL_CAP = { comparecaps: "compare", watchrules: "rules", guidedwalk: "lab", labquiz: "quiz" };
  /* A capability the plans service does not name yet follows the one it is sold with: watch rules go with
     Pro's compare, the quiz with the student lab. If the service starts sending the name, its answer wins. */
  var CAP_WITH = { rules: "compare", quiz: "lab" };
  var CAP_TITLE = {
    compare: ['Compare is on the Pro plan', 'المقارنة على باقة برو'],
    rules: ['Watch rules are on the Pro plan', 'قواعد المراقبة على باقة برو'],
    lab: ['Lab mode comes with the student pass', 'المعمل بيجي مع باقة الطالب'],
    quiz: ['The packet quiz comes with the student pass', 'اختبار الحزم بيجي مع باقة الطالب']
  };
  function familyOf(cap) { return cap === 'lab' || cap === 'quiz' ? 'lab' : 'app'; }
  function capOf(tool) { return tool && TOOL_CAP[tool.id] ? TOOL_CAP[tool.id] : ""; }
  function capOpen(cap) {
    if (!cap) return allows();
    if (!allows()) return false;
    if (!state.caps) return true; /* an older API answer: do not take a paid feature away on a guess */
    return !!(cap in state.caps ? state.caps[cap] : state.caps[CAP_WITH[cap] || cap]);
  }
  function wrap(tool) {
    if (!tool || tool.__planGated || typeof tool.out !== 'function') return tool;
    var orig = tool.out;
    tool.out = function (v) { return capOpen(capOf(tool)) ? orig(v) : panel(tool.id); };
    tool.__planGated = true;
    return tool;
  }
  /* Tools keep registering as later packs load, so the gate goes on at registration as well as on the
     ones already in the list - otherwise a tool added after boot would be a way in. */
  function installGate() {
    var T = window.TabSharkToolbox;
    if (!T) return;
    if (Array.isArray(T.tools)) T.tools.forEach(wrap);
    if (!T.__planGatePatched && typeof T.register === 'function') {
      var reg = T.register;
      T.register = function (tool) { return reg(wrap(tool)); };
      T.__planGatePatched = true;
    }
  }

  /* The plan, by name, in the toolbox header: the same field the gate reads, so they agree. */
  function chip() {
    var el = document.getElementById('xtoolbox');
    if (!el) return;
    var head = el.querySelector('.xtitle');
    if (!head) return;
    var tag = el.querySelector('.xtbplan');
    if (!tag) { tag = document.createElement('span'); tag.className = 'xtbplan'; head.parentNode.insertBefore(tag, head.nextSibling); }
    var until = '';
    if (state.known && state.paidUntil) {
      var d = new Date(state.paidUntil);
      if (!isNaN(d.getTime())) {
        try { until = ' · ' + label('until ', 'لحد ') + d.toLocaleDateString(isAr() ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { until = ' · ' + String(state.paidUntil).slice(0, 10); }
      }
    }
    tag.textContent = state.known ? label('Plan: ', 'الباقة: ') + displayName() + until : state.error ? label('Plan not checked', 'الباقة لم تُفحص') : label('Checking plan…', 'بنتأكد من الباقة…');
    tag.style.cssText = 'display:inline-block;margin-inline-start:10px;padding:3px 10px;border-radius:999px;font-size:12px;background:var(--elevated);color:var(--text);border:1px solid var(--border)';
  }
  function watchToolbox() {
    if (!window.MutationObserver || !document.body) return;
    new MutationObserver(chip).observe(document.body, { childList: true, subtree: false });
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var up = t.closest('[data-ts-upgrade]');
    if (up) { e.preventDefault(); upgrade(up.getAttribute('data-ts-upgrade')); return; }
    if (t.closest('[data-ts-plan-refresh]')) {
      e.preventDefault();
      var host = t.closest('.xtbout');
      var id = host && host.querySelector('[data-ts-tool]');
      id = id ? id.getAttribute('data-ts-tool') : '';
      if (host) host.innerHTML = panel(id);
      refresh(true).then(function () {
        chip();
        if (!host) return;
        var tool = (window.TabSharkToolbox && window.TabSharkToolbox.tools || []).filter(function (x) { return x.id === id; })[0];
        /* the plan came back: run the tool the person asked for instead of leaving an empty pane */
        host.innerHTML = capOpen(TOOL_CAP[id] || '') && tool ? tool.out({}) : panel(id);
      });
    }
  });

  function boot() { loadCache(); installGate(); watchToolbox(); refresh().then(function () { chip(); announce(); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.TabSharkPlan = { refresh: refresh, allows: allows, opens: opens, openUrl: openUrl, name: planName, display: displayName, plan: function () { return state.plan; }, upgrade: upgrade, can: capOpen, state: state, panel: panel };
})();
