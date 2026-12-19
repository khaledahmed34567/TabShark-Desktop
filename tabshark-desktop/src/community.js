'use strict';
/* TabShark community: join with a handle, follow people by handle, block, and choose who to send an analysis to.
   Everything goes through the TabShark Worker (/community/*). Only handles and display names are ever shown: no emails, no public list.
   People can be found only if they switch "Let people find me" on. */
(function () {
  var TB = window.TabSharkToolbox, A = window.TabSharkAccount;
  if (!TB || !A) return;
  var esc = TB.esc, t = TB.t;
  var AR = {
    'Community': 'المجتمع', 'Join the community': 'انضم إلى المجتمع', 'Your handle': 'معرّفك', 'Display name': 'الاسم الظاهر',
    'Letters, numbers and _ only, 3 to 20 characters.': 'حروف إنجليزية وأرقام و _ فقط، من 3 إلى 20 حرفًا.',
    'Let people find me by my handle': 'اسمح للناس بالعثور علي عبر معرّفي', 'Email me about community activity': 'راسلني عن نشاط المجتمع',
    'Join': 'انضم', 'Save settings': 'حفظ الإعدادات', 'Following': 'أتابعهم', 'Followers': 'المتابعون', 'Blocked': 'المحظورون',
    'Notifications': 'الإشعارات', 'wants to follow you': 'يريد متابعتك', 'accepted your request': 'قبل طلبك', 'opened your shared analysis': 'فتح التحليل الذي شاركته',
    'Request to follow': 'طلب متابعة', 'Cancel request': 'إلغاء الطلب', 'Accept': 'قبول', 'Reject': 'رفض', 'Requests for you': 'طلبات المتابعة إليك', 'Requests you sent': 'طلبات أرسلتها', 'People': 'أشخاص يمكنك متابعتهم', 'Search people by name or handle': 'ابحث عن الأشخاص بالاسم أو المعرّف', 'Request sent. They need to accept it.': 'تم إرسال الطلب. يجب أن يقبله.', 'No one found.': 'لم يتم العثور على أحد.', 'Accepted.': 'تم القبول.', 'They asked to follow you': 'طلب متابعتك',
    'Find a person by handle': 'ابحث عن شخص بالمعرّف', 'Find': 'بحث', 'Follow': 'متابعة', 'Unfollow': 'إلغاء المتابعة', 'Remove': 'إزالة',
    'Block': 'حظر', 'Unblock': 'إلغاء الحظر', 'Leave community': 'مغادرة المجتمع', 'Nobody yet.': 'لا أحد بعد.',
    'Not found. They may not be findable, or the handle is wrong.': 'غير موجود. قد لا يسمح بالعثور عليه، أو المعرّف خطأ.',
    'That handle is taken.': 'هذا المعرّف مأخوذ.', 'Use 3 to 20 letters, numbers or _ (some names are reserved).': 'استخدم من 3 إلى 20 حرفًا أو رقمًا أو _ (بعض الأسماء محجوزة).',
    'Enter a display name.': 'اكتب الاسم الظاهر.', 'Something went wrong. Try again.': 'حدث خطأ. حاول مرة أخرى.', 'Verify your email first.': 'أكّد بريدك الإلكتروني أولًا.',
    'Sign in first.': 'سجّل الدخول أولًا.', 'Sign in': 'تسجيل الدخول', 'Done.': 'تم.', 'Followed.': 'تمت المتابعة.', 'Open community': 'فتح المجتمع', 'Open the full community page': 'افتح صفحة المجتمع الكاملة',
    'Follow people by handle and send them capture analyses. Your email is never shown to anyone.': 'تابع الناس بمعرّفهم وأرسل لهم تحليلات الالتقاط. لا يظهر بريدك الإلكتروني لأي شخص.',
    'Leave the community and delete your handle and follow links?': 'مغادرة المجتمع وحذف معرّفك وروابط المتابعة؟', 'From my community': 'من مجتمعي',
    'People you follow or who follow you. They get the report invite by email. Your choice only.': 'من تتابعهم أو يتابعونك. تصلهم دعوة التقرير بالبريد. باختيارك فقط.'
  };
  Object.assign(AR, {
    'Discussions': 'النقاشات', 'People': 'أشخاص يمكنك متابعتهم', 'New topic': 'موضوع جديد', 'Title': 'العنوان', 'Write your topic': 'اكتب موضوعك', 'Post': 'نشر', 'Cancel': 'إلغاء',
    'Reply': 'رد', 'Write a reply': 'اكتب ردًا', 'Back': 'رجوع', 'Report': 'إبلاغ', 'Delete': 'حذف', 'Load more': 'عرض المزيد', 'No topics yet. Start the first one.': 'لا توجد مواضيع بعد. ابدأ أول موضوع.',
    'No replies yet.': 'لا توجد ردود بعد.', 'replies': 'ردود', 'Reported. Thank you.': 'تم الإبلاغ. شكرًا لك.', 'Delete this post?': 'حذف هذا المنشور؟',
    'Send me a code': 'أرسل لي رمزًا', 'Email code': 'رمز البريد', 'Code sent to': 'تم إرسال الرمز إلى', 'Wrong code.': 'رمز خاطئ.', 'Code expired. Send a new one.': 'انتهى الرمز. أرسل رمزًا جديدًا.',
    'Too many wrong codes. Send a new one.': 'محاولات خاطئة كثيرة. أرسل رمزًا جديدًا.', 'Wait a minute before sending another code.': 'انتظر دقيقة قبل إرسال رمز آخر.',
    'Join the TabShark community': 'انضم إلى مجتمع TabShark', 'Meet other analysts, share findings and talk shop.': 'تعرّف على محللين آخرين، شارك ما وجدته وتناقشوا.',
    'Follow people by handle': 'تابع الناس بمعرّفهم', 'Send analyses to people you follow': 'أرسل التحليلات لمن تتابعهم', 'Start topics and reply in discussions': 'ابدأ مواضيع وردّ في النقاشات', 'Your email is never shown to anyone': 'لا يظهر بريدك لأي شخص',
    'We email you a code first, so only you can join with your address.': 'نرسل لك رمزًا بالبريد أولًا، فلا ينضم بعنوانك إلا أنت.',
    'Do not post links, passwords or private data.': 'لا تنشر روابط أو كلمات مرور أو بيانات خاصة.', 'Too many posts. Try again later.': 'منشورات كثيرة. حاول لاحقًا.',
    'Title needs at least 3 characters.': 'العنوان 3 أحرف على الأقل.', 'Write something first.': 'اكتب شيئًا أولًا.', 'No links, please (2 at most).': 'بدون روابط من فضلك (رابطان كحد أقصى).',
    'Posting is paused for now. Try again later.': 'النشر متوقف مؤقتًا. حاول لاحقًا.', 'This topic is full.': 'هذا الموضوع امتلأ.', 'Discussions are switched off for now.': 'النقاشات متوقفة مؤقتًا.', 'This post is gone.': 'هذا المنشور غير موجود.'
  });
  TB.addAR(AR);
  var ERR = { taken: 'That handle is taken.', handle: 'Use 3 to 20 letters, numbers or _ (some names are reserved).', name: 'Enter a display name.', notfound: 'Not found. They may not be findable, or the handle is wrong.', verify: 'Verify your email first.', auth: 'Sign in first.' };
  var call = function (path, body) { return A.workerCall(path, body || {}); };
  Object.assign(ERR, { wrong: 'Wrong code.', expired: 'Code expired. Send a new one.', locked: 'Too many wrong codes. Send a new one.', rate: 'Too many posts. Try again later.', links: 'No links, please (2 at most).', title: 'Title needs at least 3 characters.', body: 'Write something first.', busy: 'Posting is paused for now. Try again later.', full: 'This topic is full.', off: 'Discussions are switched off for now.', gone: 'This post is gone.' });
  var errText = function (e) { return t(ERR[e && e.code] || 'Something went wrong. Try again.'); };
  var $ = function (id) { return document.getElementById(id); };
  var cache = null;
  function chip(u, acts) {
    return '<li class="xcm-p"><span class="xcm-a" aria-hidden="true">' + esc((u.name || u.handle || '?').charAt(0).toUpperCase()) + '</span><span class="xcm-n" dir="auto"><b>' + esc(u.name) + '</b> <span dir="ltr" class="xcm-h">@' + esc(u.handle) + '</span></span><span class="xcm-b">' + acts + '</span></li>';
  }
  var btn = function (a, h, label) { return '<button class="btn ghost sm" type="button" data-cm="' + a + '" data-h="' + esc(h) + '">' + esc(t(label)) + '</button>'; };
  var list = function (arr, f) { return arr.length ? '<ul class="xcm-l">' + arr.map(f).join('') + '</ul>' : '<p class="note">' + esc(t('Nobody yet.')) + '</p>'; };
  var tab = 'people';
  function view(d) { return peopleView(d); }
  function peopleView(d) {
    var me = d.me, fo = d.following || [], fr = d.followers || [], bl = d.blocked || [];
    var fset = {}; fo.forEach(function (u) { fset[u.handle] = 1; });
    return '<div class="xcm-me"><span class="xcm-a big" aria-hidden="true">' + esc(me.name.charAt(0).toUpperCase()) + '</span><div><b dir="auto">' + esc(me.name) + '</b><div dir="ltr" class="xcm-h">@' + esc(me.handle) + '</div></div></div>' +
      '<label class="xcheck"><input id="xcm-find" type="checkbox"' + (me.findable ? ' checked' : '') + '> <span>' + esc(t('Let people find me by my handle')) + '</span></label>' +
      '<label class="xcheck"><input id="xcm-mail" type="checkbox"' + (me.notify ? ' checked' : '') + '> <span>' + esc(t('Email me about community activity')) + '</span></label>' +
      '<div class="xrow"><button class="btn sm" type="button" data-cm="save">' + esc(t('Save settings')) + '</button></div>' +
      '<h3>' + esc(t('People')) + '</h3><div class="xrow"><input id="xcm-q" dir="ltr" maxlength="21" placeholder="@handle" aria-label="' + esc(t('Search people by name or handle')) + '" autocomplete="off"><button class="btn sm" type="button" data-cm="find">' + esc(t('Find')) + '</button></div><div id="xcm-res"></div>' +
      ((d.requests || []).length ? '<h3>' + esc(t('Requests for you')) + ' (' + d.requests.length + ')</h3>' + list(d.requests, function (u) { return chip(u, btn('accept', u.handle, 'Accept') + btn('reject', u.handle, 'Reject')); }) : '') +
      ((d.sent || []).length ? '<h3>' + esc(t('Requests you sent')) + ' (' + d.sent.length + ')</h3>' + list(d.sent, function (u) { return chip(u, btn('cancel', u.handle, 'Cancel request')); }) : '') +
      '<h3>' + esc(t('Following')) + ' (' + fo.length + ')</h3>' + list(fo, function (u) { return chip(u, btn('unfollow', u.handle, 'Unfollow') + btn('block', u.handle, 'Block')); }) +
      '<h3>' + esc(t('Followers')) + ' (' + fr.length + ')</h3>' + list(fr, function (u) { return chip(u, (fset[u.handle] ? '' : btn('follow', u.handle, 'Request to follow')) + btn('remove', u.handle, 'Remove') + btn('block', u.handle, 'Block')); }) +
      (bl.length ? '<h3>' + esc(t('Blocked')) + ' (' + bl.length + ')</h3>' + list(bl, function (u) { return chip(u, btn('unblock', u.handle, 'Unblock')); }) : '') +
      '<div class="xrow"><button class="btn ghost sm xdanger" type="button" data-cm="leave">' + esc(t('Leave community')) + '</button></div>';
  }
  var ICON_PEOPLE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.6"/><path d="M17 14.6c2.4.2 4 1.8 4.6 4.4"/></svg>';
  function joinView() {
    return '<div class="xcm-hero"><span class="xcm-badge">' + ICON_PEOPLE + '</span><h3 class="xcm-hl">' + esc(t('Join the TabShark community')) + '</h3><p>' + esc(t('Meet other analysts, share findings and talk shop.')) + '</p></div>' +
      '<ul class="xcm-perks"><li>' + esc(t('Follow people by handle')) + '</li><li>' + esc(t('Send analyses to people you follow')) + '</li><li>' + esc(t('Start topics and reply in discussions')) + '</li><li>' + esc(t('Your email is never shown to anyone')) + '</li></ul>' +
      '<label>' + esc(t('Display name')) + '<input id="xcm-name" maxlength="40" autocomplete="name"></label>' +
      '<label>' + esc(t('Your handle')) + '<input id="xcm-handle" dir="ltr" maxlength="21" placeholder="@handle" autocomplete="off"></label><p class="note">' + esc(t('Letters, numbers and _ only, 3 to 20 characters.')) + '</p>' +
      '<label class="xcheck"><input id="xcm-find" type="checkbox"> <span>' + esc(t('Let people find me by my handle')) + '</span></label>' +
      '<label class="xcheck"><input id="xcm-mail" type="checkbox" checked> <span>' + esc(t('Email me about community activity')) + '</span></label>' +
      '<p class="note">' + esc(t('We email you a code first, so only you can join with your address.')) + '</p>' +
      '<div class="xrow"><button class="btn primary" type="button" data-cm="code">' + esc(t('Send me a code')) + '</button></div>' +
      '<div id="xcm-codebox" hidden><label>' + esc(t('Email code')) + '<input id="xcm-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr"></label><div class="xrow"><button class="btn primary" type="button" data-cm="join">' + esc(t('Join')) + '</button></div></div>';
  }
  function shell(body) {
    var old = $('xcommunity'); if (old) old.remove();
    var el = document.createElement('div'); el.id = 'xcommunity'; el.className = 'xdlg xdlg-full';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog xaccount xcm-full" role="dialog" aria-modal="true" aria-label="' + esc(t('Community')) + '">' +
      '<button class="x close" type="button" data-xclose aria-label="Close"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<img class="xlogo" src="wordmark.png" alt="TabShark" height="28"><h2 class="xtitle">' + esc(t('Community')) + '</h2>' + '<p class="note cm-page-link"><a href="https://tabshark.cv/#/community" target="_blank" rel="noopener">' + esc(t('Open the full community page')) + '</a></p><div id="xcm-body">' + body + '</div><div class="xmsg" id="xcm-msg" role="status"></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-xclose]')) { el.remove(); return; }
      var b = e.target.closest('[data-cm]'); if (b) act(b.getAttribute('data-cm'), b.getAttribute('data-h'), b);
    });
    return el;
  }
  var say = function (m, ok) { var x = $('xcm-msg'); if (x) { x.textContent = m; x.className = 'xmsg ' + (ok ? 'ok' : 'err'); } };
  /* ---- Discussions: topics newest first, replies oldest first. Only handle and display name are ever shown. ---- */
  var tabsHtml = function () { return '<div class="xcm-tabs" role="tablist">' + ['people', 'disc'].map(function (k) { return '<button type="button" role="tab" class="' + (tab === k ? 'on' : '') + '" aria-selected="' + (tab === k) + '" data-cm="tab" data-h="' + k + '">' + esc(t(k === 'people' ? 'People' : 'Discussions')) + '</button>'; }).join('') + '</div>'; };
  var when = function (ms) { try { return '\u2066' + new Date(ms).toLocaleString(document.documentElement.classList.contains('ar') ? 'ar-EG-u-nu-latn' : undefined, { dateStyle: 'medium', timeStyle: 'short' }) + '\u2069'; } catch (e) { return ''; } };
  var who = function (u) { return '<span dir="auto">' + esc(u.name) + '</span> <span dir="ltr" class="xcm-h">@' + esc(u.handle) + '</span>'; };
  var more = '';
  function paint() { var p = $('xcm-pane'); if (!p) return; if (tab === 'people') { p.innerHTML = peopleView(cache); return; } p.innerHTML = '<p class="note">…</p>'; dList(); }
  function threadRow(x) { return '<li class="xcm-t"><button type="button" class="xcm-tb" data-cm="dopen" data-h="' + esc(x.id) + '"><b dir="auto">' + esc(x.title) + '</b><span class="xcm-h">' + who(x) + ' · ' + esc(when(x.created)) + ' · ' + (x.replies || 0) + ' ' + esc(t('replies')) + '</span></button></li>'; }
  async function dList(cursor) {
    var d = await call('/community/d/list', cursor ? { cursor: cursor } : {}), p = $('xcm-pane'); if (!p || tab !== 'disc') return;
    var rows = d.threads.map(threadRow).join('');
    if (cursor) { var ul = p.querySelector('.xcm-tl'); if (ul) ul.insertAdjacentHTML('beforeend', rows); var mb = p.querySelector('[data-cm=dmore]'); if (mb) { if (d.cursor) mb.setAttribute('data-h', d.cursor); else mb.remove(); } return; }
    p.innerHTML = '<div class="xrow"><button class="btn primary sm" type="button" data-cm="dnew">' + esc(t('New topic')) + '</button></div><div id="xcm-new" hidden class="xcm-post"><label>' + esc(t('Title')) + '<input id="xcm-dt" maxlength="100" dir="auto"></label><label>' + esc(t('Write your topic')) + '<textarea id="xcm-db" maxlength="2000" rows="4" dir="auto"></textarea></label><p class="note">' + esc(t('Do not post links, passwords or private data.')) + '</p><div class="xrow"><button class="btn primary sm" type="button" data-cm="dpost">' + esc(t('Post')) + '</button><button class="btn ghost sm" type="button" data-cm="dcancel">' + esc(t('Cancel')) + '</button></div></div>' +
      (rows ? '<ul class="xcm-tl xcm-l">' + rows + '</ul>' : '<p class="note xcm-empty">' + esc(t('No topics yet. Start the first one.')) + '</p>') + (d.cursor ? '<div class="xrow"><button class="btn ghost sm" type="button" data-cm="dmore" data-h="' + esc(d.cursor) + '">' + esc(t('Load more')) + '</button></div>' : '');
  }
  async function dThread(id) {
    var d = await call('/community/d/get', { id: id }), p = $('xcm-pane'); if (!p) return; var th = d.thread;
    var acts = function (rid, mine) { return (mine ? '<button class="btn ghost sm xdanger" type="button" data-cm="ddel" data-h="' + esc(th.id) + '" data-r="' + esc(rid) + '">' + esc(t('Delete')) + '</button>' : '<button class="btn ghost sm" type="button" data-cm="drep" data-h="' + esc(th.id) + '" data-r="' + esc(rid) + '">' + esc(t('Report')) + '</button>'); };
    p.innerHTML = '<div class="xrow"><button class="btn ghost sm" type="button" data-cm="dback">' + esc(t('Back')) + '</button></div><article class="xcm-topic"><h3 dir="auto">' + esc(th.title) + '</h3><div class="xcm-h">' + who(th) + ' · ' + esc(when(th.created)) + '</div><p class="xcm-body" dir="auto">' + esc(th.body) + '</p><div class="xrow">' + acts('', th.mine) + '</div></article>' +
      '<h3>' + esc(t('Reply')) + ' (' + d.replies.length + ')</h3>' + (d.replies.length ? '<ul class="xcm-l xcm-rl">' + d.replies.map(function (r) { return '<li class="xcm-r"><div class="xcm-h">' + who(r) + ' · ' + esc(when(r.created)) + '</div><p class="xcm-body" dir="auto">' + esc(r.body) + '</p><div class="xrow">' + acts(r.id, r.mine) + '</div></li>'; }).join('') + '</ul>' : '<p class="note">' + esc(t('No replies yet.')) + '</p>') +
      '<div class="xcm-post"><label>' + esc(t('Write a reply')) + '<textarea id="xcm-dr" maxlength="1000" rows="3" dir="auto"></textarea></label><div class="xrow"><button class="btn primary sm" type="button" data-cm="dreply" data-h="' + esc(th.id) + '">' + esc(t('Reply')) + '</button></div></div>';
  }
  var DISC = { tab: 1, dnew: 1, dcancel: 1, dpost: 1, dopen: 1, dback: 1, dreply: 1, ddel: 1, drep: 1, dmore: 1 };
  async function discAct(a, h, b) {
    var r = b && b.getAttribute('data-r') || '';
    if (a === 'tab') { tab = h === 'disc' ? 'disc' : 'people'; $('xcm-body').innerHTML = tabsHtml() + '<div id="xcm-pane"></div>'; paint(); return; }
    if (a === 'dnew') { var n = $('xcm-new'); if (n) { n.hidden = false; $('xcm-dt').focus(); } return; }
    if (a === 'dcancel') { $('xcm-new').hidden = true; return; }
    if (a === 'dback') { await dList(); return; }
    if (a === 'dopen') { await dThread(h); return; }
    if (a === 'dmore') { await dList(h); return; }
    if (a === 'dpost') { var d = await call('/community/d/post', { title: $('xcm-dt').value, body: $('xcm-db').value }); say('', true); await dThread(d.thread.id); return; }
    if (a === 'dreply') { await call('/community/d/reply', { id: h, body: $('xcm-dr').value }); await dThread(h); return; }
    if (a === 'drep') { await call('/community/d/report', { id: h, rid: r }); b.disabled = true; say(t('Reported. Thank you.'), true); return; }
    if (a === 'ddel') { if (!window.confirm(t('Delete this post?'))) return; await call('/community/d/delete', { id: h, rid: r }); if (r) await dThread(h); else await dList(); return; }
  }
  var NOTE = { follow: 'wants to follow you', accepted: 'accepted your request', open: 'opened your shared analysis' };
  function notesHtml(items) {
    if (!items || !items.length) return '';
    return '<div class="xcm-notes"><h3>' + esc(t('Notifications')) + '</h3><ul class="xcm-l">' + items.slice(0, 8).map(function (n) {
      return '<li class="xcm-p' + (n.u ? ' unread' : '') + '"><span class="xcm-n" dir="auto"><b>' + esc(n.who) + '</b> ' + esc(t(NOTE[n.k] || '')) + (n.m ? ' <span dir="ltr" class="xcm-h">' + esc(n.m) + '</span>' : '') + '</span><span class="xcm-h">' + when(n.t) + '</span></li>';
    }).join('') + '</ul></div>';
  }
  async function loadNotes(read) { try { var d = await call('/notify/list', read ? { read: true } : {}); return d; } catch (e) { return { items: [], unread: 0 }; } }
  function badge(n) { var b = $('xb-community'); if (!b) return; var x = b.querySelector('.xcm-dot'); if (!n) { if (x) x.remove(); return; } if (!x) { x = document.createElement('span'); x.className = 'xcm-dot'; b.appendChild(x); } x.textContent = n > 9 ? '9+' : String(n); }
  async function refreshBadge() { if (!A.session || !A.session()) return; var d = await loadNotes(false); badge(d.unread || 0); }
  async function load() {
    var nd = await loadNotes(true); badge(0); var nh = notesHtml(nd.items);
    try { cache = await call('/community/me'); $('xcm-body').innerHTML = nh + tabsHtml() + '<div id="xcm-pane"></div>'; paint(); }
    catch (e) { if (e && e.code === 'nojoin') { cache = null; $('xcm-body').innerHTML = nh + joinView(); } else say(errText(e), false); }
  }
  async function act(a, h, b) {
    if (b) b.disabled = true;
    try {
      if (DISC[a]) { await discAct(a, h, b); return; }
      if (a === 'code') { var cr = await call('/community/code'); $('xcm-codebox').hidden = false; $('xcm-code').focus(); say(t('Code sent to') + ' ' + (cr.masked || ''), true); return; }
      if (a === 'join') { await call('/community/join', { handle: $('xcm-handle').value, name: $('xcm-name').value, findable: $('xcm-find').checked, notify: $('xcm-mail').checked, code: $('xcm-code').value, lang: document.documentElement.classList.contains('ar') ? 'ar' : 'en' }); await load(); say(t('Done.'), true); return; }
      if (a === 'save') { await call('/community/update', { findable: $('xcm-find').checked, notify: $('xcm-mail').checked }); say(t('Done.'), true); return; }
      if (a === 'find') {
        var q = $('xcm-q').value, r = $('xcm-res'); r.innerHTML = '';
        try {
          var d = await call('/community/people', { q: q.replace(/^@/, '') });
          var rows = (d.people || []).map(function (u) { return chip(u, u.state === 'following' ? btn('unfollow', u.handle, 'Unfollow') : u.state === 'pending' ? btn('cancel', u.handle, 'Cancel request') : u.state === 'incoming' ? btn('accept', u.handle, 'Accept') + btn('reject', u.handle, 'Reject') : btn('follow', u.handle, 'Request to follow')); });
          r.innerHTML = rows.length ? '<ul class="xcm-l">' + rows.join('') + '</ul>' : '<p class="note">' + esc(t('No one found.')) + '</p>';
        } catch (e) { r.innerHTML = '<p class="xmsg err">' + esc(errText(e)) + '</p>'; }
        return;
      }
      if (a === 'leave') { if (!window.confirm(t('Leave the community and delete your handle and follow links?'))) return; await call('/community/leave'); await load(); return; }
      await call('/community/' + a, { handle: h }); await load(); say(a === 'follow' ? t('Request sent. They need to accept it.') : a === 'accept' ? t('Accepted.') : t('Done.'), true);
    } catch (e) { say(errText(e), false); } finally { if (b) b.disabled = false; }
  }
  function open() {
    if (!A.session || !A.session()) { shell('<p class="note">' + esc(t('Sign in first.')) + '</p><p><button class="btn primary" type="button" data-cm-signin>' + esc(t('Sign in')) + '</button></p>'); return; }
    shell('<p class="note">…</p>'); load();
  }
  /* Entry points: Toolbox > Session and notes, and a button in the Account dialog. */
  TB.register({ id: 'community', g: 's', n: 'Community', form: [], out: function () {
    return '<p>' + esc(t('Follow people by handle and send them capture analyses. Your email is never shown to anyone.')) + '</p><p><button class="btn primary" type="button" data-community-open>' + esc(t('Open community')) + '</button> <a class="btn ghost" href="/#/community" target="_blank" rel="noopener">' + esc(t('Open the full community page')) + '</a></p>';
  } });
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-cm-signin]')) {
      document.querySelectorAll('.xdlg').forEach(function (x) { x.remove(); });
      var ab = document.getElementById('xb-account');
      if (ab) { ab.click(); return; }
      /* One tab, not one per press: a named window reuses the tab it already opened. The address is absolute
         because the app window loads from file://, where a relative one cannot be opened at all. */
      window.open('https://tabshark.cv/#/auth', 'tabshark-auth');
      return;
    }
    if (!e.target.closest || !e.target.closest('[data-community-open]')) return;
    document.querySelectorAll('.xdlg').forEach(function (x) { x.remove(); }); open();
  });
  /* People you follow or who follow you, for the share dialog. Returns [{handle,name}] or []. */
  async function people() { try { var d = await call('/community/me'); var m = {}; (d.following || []).concat(d.followers || []).forEach(function (u) { m[u.handle] = u; }); return Object.keys(m).map(function (k) { return m[k]; }); } catch (e) { return []; } }
  /* Share dialogs: pick people from the community. The Worker turns handles into emails; the dialog never sees an email. */
  function selected(el) { return (el && el._cmSel) || []; }
  async function mountPicker(el, before) {
    if (!el || !before || !before.parentNode || !A.session || !A.session()) return;
    var ppl = await people(); if (!ppl.length || !el.isConnected) return;
    el._cmSel = [];
    var box = document.createElement('div'); box.className = 'xcm-pick';
    box.innerHTML = '<div class="note">' + esc(t('From my community')) + '. ' + esc(t('People you follow or who follow you. They get the report invite by email. Your choice only.')) + '</div><div class="shrow">' +
      ppl.map(function (u) { return '<button type="button" class="btn sm" data-cmpick="' + esc(u.handle) + '" aria-pressed="false" dir="auto">' + esc(u.name) + ' <span dir="ltr">@' + esc(u.handle) + '</span></button>'; }).join('') + '</div>';
    before.parentNode.insertBefore(box, before);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cmpick]'); if (!b) return;
      var h = b.getAttribute('data-cmpick'), i = el._cmSel.findIndex(function (x) { return x.handle === h; });
      if (i >= 0) { el._cmSel.splice(i, 1); b.setAttribute('aria-pressed', 'false'); b.classList.remove('primary'); }
      else if (el._cmSel.length < 3) { var u = ppl.filter(function (x) { return x.handle === h; })[0]; el._cmSel.push(u); b.setAttribute('aria-pressed', 'true'); b.classList.add('primary'); }
    });
  }
  /* Visible Community button in the top bar, next to the profile button. */
  function topButton() {
    var anchor = $('xb-profile') || $('btn-help'); if (!anchor || !anchor.parentNode || $('xb-community')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'xb-community'; b.className = 'btn ghost sm';
    b.innerHTML = ICON_PEOPLE + '<span>' + esc(t('Community')) + '</span>'; b.title = t('Community'); b.setAttribute('aria-label', t('Community'));
    b.addEventListener('click', function () { window.open('/#/community', '_blank', 'noopener'); });
    anchor.parentNode.insertBefore(b, anchor);
    setTimeout(refreshBadge, 2500); setInterval(refreshBadge, 300000);
  }
  topButton();
  window.TabSharkCommunity = { selected: selected, mountPicker: mountPicker, open: open, people: people, view: view, joinView: joinView };
})();
