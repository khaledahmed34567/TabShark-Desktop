/* GitHub: open a capture from a repository, and save the open capture, a report or its packet list to one.
   For the student pass, Pro and the plans above it; the server checks that on every request. The account is
   linked with GitHub's own code screen. What is kept on this device is a sealed note only TabShark's server
   can read, and only for this account. Nothing goes to GitHub until Save is pressed, a file that is already
   there is never replaced, and a public repository asks first. */
(function () {
  'use strict';
  var T = window.TabSharkPlanTools, App = window.TabSharkInternals; if (!T || !App) return;
  var L = T.L, esc = T.esc, KEY = 'ts-github', ID = 'github', MAX_OUT = 15 * 1048576;
  var MARK = '<svg class="gh-mark" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>';
  var link = T.load(KEY, null), s = { tab: 'open', scope: 'all', repos: null, page: 0, more: false, repo: '', files: null, busy: '', err: '', ok: null, wait: null, what: 'capture' }, timer = 0, turn = 0;
  function exam() { return document.documentElement.classList.contains('ts-exam'); }
  function draw(focus) { T.redraw(ID, focus); }
  function forget() { link = null; try { localStorage.removeItem(KEY); } catch (e) { /* nothing kept */ } s.repos = null; s.files = null; s.repo = ''; s.page = 0; s.more = false; s.ok = null; }

  /* an object, or the bytes of a file; null when nobody answered */
  async function api(act, body) {
    try {
      var A = window.TabSharkAccount, W = window.TabSharkWebSession;
      if (window.tabshark) return A && A.github ? await A.github(act, body) : null;
      var h = W && W.headers && await W.headers(); if (!h) return { ok: false, error: 'unauthorized' };
      var head = new Headers(h); head.set('content-type', 'application/json');
      var r = await fetch('/v1/github/' + act, { method: 'POST', headers: head, body: JSON.stringify(body), cache: 'no-store' });
      return /octet-stream/.test(r.headers.get('content-type') || '') ? await r.arrayBuffer() : await r.json();
    } catch (e) { return null; }
  }
  function why(j) {
    return {
      unauthorized: L('Sign in to TabShark first.', 'الدخول بحساب تابشارك الأول.'),
      plan_required: L('GitHub comes with Pro, the student pass and the company packages.', 'GitHub بييجي مع برو وباقة الطلاب وباقات الشركات.'),
      reconnect: L('The link to GitHub has ended. Connect again.', 'الربط مع GitHub انتهى. محتاج ربط من جديد.'),
      denied: L('GitHub says this was cancelled.', 'GitHub بيقول إن الطلب اتلغى.'), expired: L('The code has ended. Ask for a new one.', 'الكود انتهى. اطلب واحد جديد.'),
      not_there: L('There is no repository or file with this name that your account can see.', 'مفيش مستودع أو ملف بالاسم ده حسابك يقدر يشوفه.'),
      no_access: L('GitHub does not let this link write here. An organization may need to approve TabShark first.', 'GitHub مش سامح للربط ده بالكتابة هنا. ممكن المؤسسة محتاجة توافق على تابشارك الأول.'),
      empty: L('This repository is empty.', 'المستودع ده فاضي.'), exists: L('There is already something with this name. It was not replaced: choose another name.', 'فيه حاجة بالاسم ده بالفعل، وما اتبدّلتش. اختار اسم تاني.'),
      'public': L('This repository is public. Confirm it first.', 'المستودع ده عام. لازم تأكيد الأول.'), path: L('This name cannot be used for a file here.', 'الاسم ده ماينفعش لملف هنا.'),
      name: L('Use English letters, numbers, dots and dashes.', 'حروف إنجليزي وأرقام ونقط وشرط بس.'), repo: L('Write it as owner/name.', 'الاسم بيتكتب كده: owner/name.'),
      too_large: L('This file is too big: 20 MB to open, 15 MB to save.', 'الملف كبير: 20 ميجا للفتح، و15 ميجا للحفظ.'), slow_down: L('Too many requests. Try again in a minute.', 'طلبات كتير. التجربة تاني بعد دقيقة.')
    }[(j || {}).error] || L('No answer from GitHub. Check your connection and try again.', 'مفيش رد من GitHub. راجع النت وجرّب تاني.');
  }
  /* one request at a time; an answer that comes after the person moved on is dropped */
  async function ask(act, body, words) {
    var me = ++turn; s.busy = words; s.err = ''; draw();
    var j = await api(act, Object.assign({ link: link && link.link }, body)); if (me !== turn) return undefined;
    s.busy = '';
    if (!j || (j.ok === false)) { s.err = why(j); if (j && j.error === 'reconnect') forget(); draw(); return null; }
    return j;
  }

  /* ---- linking ---- */
  async function start(scope) {
    var j = await ask('start', { scope: scope }, L('Asking GitHub for a code...', 'بنطلب كود من GitHub...')); if (!j) return;
    s.wait = { code: j.code, url: j.url, poll: j.poll, every: j.every, end: Date.now() + j.life * 1000 }; draw('[data-pa="github:go"]'); tick();
  }
  function tick() { clearTimeout(timer); var w = s.wait; if (w) timer = setTimeout(function () { look(w); }, w.every * 1000); }
  async function look(w) {
    if (s.wait !== w) return;
    if (Date.now() > w.end) { s.wait = null; s.err = why({ error: 'expired' }); return draw(); }
    var j = await api('poll', { poll: w.poll }); if (s.wait !== w) return;
    if (j === null || (j && j.error === 'slow_down')) return tick();
    if (j.ok && j.wait) { w.every = Math.max(w.every, j.every || 5); return tick(); }
    s.wait = null;
    if (!j.ok) { s.err = why(j); return draw(); }
    link = { link: j.link, login: j.login, all: !!j.all }; T.store(KEY, link); repos();
  }

  /* ---- repositories and files ---- */
  async function repos(more) {
    var page = more ? s.page + 1 : 1, j = await ask('repos', { page: page }, L('Reading your repositories...', 'بنقرا مستودعاتك...')); if (!j) return;
    s.repos = (more ? s.repos : []).concat(j.repos); s.page = page; s.more = j.more; draw();
  }
  async function files(name) {
    s.repo = name; s.files = null; var j = await ask('files', { repo: name }, L('Looking for captures...', 'بندوّر على ملفات الالتقاط...')); if (!j) return;
    s.repo = j.repo.name; s.files = j.files; s.cut = j.cut; if (s.repos && !s.repos.some(function (r) { return r.name === j.repo.name; })) s.repos.unshift(j.repo); draw();
  }
  async function open(path) {
    var b = await ask('open', { repo: s.repo, path: path }, L('Bringing the file...', 'بنجيب الملف...')); if (!b) return;
    if (!(b instanceof ArrayBuffer)) { s.err = why(null); return draw(); }
    draw(); var name = path.split('/').pop(), A = window.TabSharkApp, G = window.TabSharkGate;
    var admit = A.requireAccount || (G && G.admit) || function (f) { return f(); };
    await admit(function () { [].forEach.call(document.querySelectorAll('.xdlg'), function (d) { var x = d.querySelector('.close'); if (x) x.click(); else d.remove(); }); return A.loadBuffer(b, name); }, { file: new File([b], name) });
  }

  /* ---- what is saved ---- */
  function kindOf(raw) { var h = new Uint8Array(raw, 0, Math.min(4, raw.byteLength)); return h[0] === 10 && h[1] === 13 && h[2] === 13 && h[3] === 10 ? '.pcapng' : '.pcap'; }
  function cell(v) { return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').replace(/([\\|<>`*_[\]])/g, '\\$1'); }
  function rows(head, list) { return list.length ? '| ' + head.join(' | ') + ' |\n|' + head.map(function () { return ' --- |'; }).join('') + '\n' + list.map(function (r) { return '| ' + r.map(cell).join(' | ') + ' |'; }).join('\n') + '\n' : L('Nothing to show.', 'مفيش حاجة تتعرض.') + '\n'; }
  function report() {
    var f = T.facts(), by = function (o, n) { return T.values(o).sort(function (a, b) { return b.n - a.n; }).slice(0, n); };
    var protos = Object.keys(f.protos).map(function (k) { return [k, f.protos[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 15);
    return '# ' + cell(App.state.name) + '\n\n' + rows([L('What', 'البند'), L('Value', 'القيمة')], [[L('Packets', 'الحزم'), f.n], [L('Size', 'الحجم'), T.mb(f.bytes)], [L('Duration, seconds', 'المدة بالثواني'), f.secs.toFixed(3)], [L('Devices inside the network', 'أجهزة جوه الشبكة'), Object.keys(f.hosts).length], [L('Addresses outside', 'عناوين بره'), Object.keys(f.out).length]]) +
      '\n## ' + L('Findings', 'النتايج') + '\n\n' + rows([L('Severity', 'الخطورة'), L('Finding', 'النتيجة'), L('Packets', 'الحزم')], f.findings.slice(0, 60).map(function (x) { return [T.sevName(x.sev), T.say(x.t), x.pkts.slice(0, 8).join(', ')]; })) +
      '\n## ' + L('Protocols', 'البروتوكولات') + '\n\n' + rows([L('Protocol', 'البروتوكول'), L('Packets', 'الحزم')], protos) +
      '\n## ' + L('Devices', 'الأجهزة') + '\n\n' + rows([L('Address', 'العنوان'), 'MAC', L('Packets', 'الحزم'), L('Size', 'الحجم')], by(f.hosts, 30).map(function (h) { return [h.ip, h.mac, h.n, T.mb(h.bytes)]; })) +
      '\n## ' + L('Names asked for', 'الأسماء المطلوبة') + '\n\n' + rows([L('Name', 'الاسم'), L('Packets', 'الحزم')], by(f.names, 30).map(function (n) { return [n.name, n.n]; })) +
      '\n' + L('Made with TabShark on ', 'اتعمل بـTabShark يوم ') + new Date().toISOString().slice(0, 10) + '\n';
  }
  function list() { return T.csv(['No.', 'Time', 'Source', 'Destination', 'Protocol', 'Length', 'Info'], T.packets().map(function (p) { var m = p.m; return [p.no, p.rel_t.toFixed(6), m.ipSrc || m.ethSrc || '', m.ipDst || m.ethDst || '', m.proto, p.origLen, m.info || '']; })); }
  function has() { return !!(App.state.raw && T.packets().length); }
  function ending() { return s.what === 'capture' ? kindOf(App.state.raw) : s.what === 'report' ? '-report.md' : '-packets.csv'; }
  function named() { return 'captures/' + T.base() + ending(); }
  function b64(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = no; r.readAsDataURL(blob); }); }
  function chosen() { return (s.repos || []).filter(function (r) { return r.name === s.repo; })[0]; }
  async function save(v) {
    var r = chosen(); if (!r || !has()) return; s.path = String(v.path || '').trim(); s.sure = !!v.sure; s.ok = null;
    if (!r.private && !s.sure) { s.err = why({ error: 'public' }); return draw('[data-sure]'); }
    var blob = new Blob([s.what === 'capture' ? App.state.raw : s.what === 'report' ? report() : list()]);
    if (blob.size > MAX_OUT) { s.err = why({ error: 'too_large' }); return draw(); }
    var j = await ask('save', { repo: r.name, path: s.path, data: await b64(blob), open: s.sure }, L('Saving to GitHub...', 'بنحفظ على GitHub...')); if (!j) return;
    s.ok = { path: j.path, url: /^https:\/\/github\.com\//.test(j.url) ? j.url : 'https://github.com/' + r.name }; s.path = ''; draw();
  }

  /* ---- the screen ---- */
  function out(u) { if (window.tabshark && window.tabshark.openExternal) window.tabshark.openExternal(u); else window.open(u, '_blank', 'noopener'); }
  function tag(r) { return r.private ? L('private', 'خاص') : L('public', 'عام'); }
  function notes() { return (s.busy ? '<p role="status" class="gh-busy">' + esc(s.busy) + '</p>' : '') + (s.err ? '<p role="alert"><b class="pt-bad">' + esc(s.err) + '</b></p>' : ''); }
  function pick(can) {
    var list = (s.repos || []).filter(function (r) { return !can || r.write; });
    return '<label class="xfield gh-pick"><span>' + esc(L('Repository', 'المستودع')) + '</span><select data-pa="github:repo" data-f-key="repo"><option value="">' + esc(L('Choose one', 'اختيار مستودع')) + '</option>' + list.map(function (r) { return '<option value="' + esc(r.name) + '"' + (r.name === s.repo ? ' selected' : '') + '>' + esc('\u2066' + r.name + '\u2069 · ' + tag(r)) + '</option>'; }).join('') + '</select></label>' + (s.more ? T.btn(ID, 'more', L('More repositories', 'مستودعات أكتر')) : '');
  }
  function screen() {
    if (exam()) return '<p class="note">' + esc(L('GitHub is closed while a training file is open.', 'GitHub مقفول طول ما ملف تدريب مفتوح.')) + '</p>';
    if (s.wait) return '<div class="gh-code"><p>' + esc(L('Write this code on GitHub\'s page, then come back here.', 'الكود ده بيتكتب في صفحة GitHub، وبعدها الرجوع هنا.')) + '</p><b dir="ltr">' + esc(s.wait.code) + '</b><div class="xactions">' + T.btn(ID, 'go', L('Copy the code and open GitHub', 'نسخ الكود وفتح GitHub'), 1) + T.btn(ID, 'cancel', L('Cancel', 'إلغاء')) + '</div><p class="note" role="status">' + esc(L('Waiting for GitHub...', 'مستنيين GitHub...')) + '</p></div>';
    if (!link) return notes() + '<div class="gh-card"><h4>' + MARK + esc(L('Connect your GitHub account', 'ربط حساب GitHub')) + '</h4><ul><li>' + esc(L('Open any pcap or pcapng file from your repositories.', 'فتح أي ملف pcap أو pcapng من مستودعاتك.')) + '</li><li>' + esc(L('Save the capture, a report or the packet list, only when you press Save.', 'حفظ الملف أو تقرير أو جدول الحزم، ولما تضغط حفظ بس.')) + '</li><li>' + esc(L('A file that is already there is never replaced or deleted.', 'مفيش ملف موجود بيتبدّل أو بيتمسح.')) + '</li><li>' + esc(L('The file passes through TabShark\'s server on its way, and is not kept there.', 'الملف بيعدّي على سيرفر تابشارك في طريقه، ومش بيتحفظ عليه.')) + '</li></ul><div class="pt-form">' +
      T.field('scope', L('What TabShark can reach', 'تابشارك يوصل لإيه'), s.scope, { opts: [['all', L('Private and public repositories', 'المستودعات الخاصة والعامة')], ['public', L('Public repositories only', 'المستودعات العامة بس')]] }) + '</div><p class="note">' + esc(L('GitHub has one permission for this, and its page describes it as full control of repositories. TabShark uses it only for what is written above.', 'GitHub عنده إذن واحد للموضوع ده، وصفحته بتوصفه بإنه تحكم كامل في المستودعات. تابشارك بيستخدمه للي مكتوب فوق بس.')) + '</p><div class="xactions">' + T.btn(ID, 'link', L('Connect GitHub', 'ربط GitHub'), 1, s.busy ? ' disabled' : '') + '</div></div>';
    var h = '<div class="gh-top"><span>' + MARK + '<b dir="ltr">' + esc(link.login) + '</b></span><span class="gh-end">' + T.btn(ID, 'manage', L('Manage on GitHub', 'الإدارة من GitHub')) + T.btn(ID, 'unlink', L('Disconnect', 'فصل الحساب')) + '</span></div>' +
      '<div class="gh-tabs" role="tablist">' + [['open', L('Open a capture', 'فتح ملف')], ['save', L('Save to GitHub', 'حفظ على GitHub')]].map(function (t) { return '<button type="button" role="tab" data-pa="github:tab" data-t="' + t[0] + '" aria-selected="' + (s.tab === t[0]) + '">' + esc(t[1]) + '</button>'; }).join('') + '</div>' + notes();
    if (!s.repos) { if (!s.busy && !s.err) setTimeout(function () { if (link && !s.repos && !s.busy) repos(); }, 0); return h + (s.err ? '<div class="xactions">' + T.btn(ID, 'again', L('Try again', 'جرّب تاني'), 1) + '</div>' : ''); }
    var dis = s.busy ? ' disabled' : '';
    if (s.tab === 'open') return h + '<div class="gh-row">' + pick(false) + '</div><div class="gh-row">' + T.field('any', L('Or any public repository by its name', 'أو أي مستودع عام باسمه'), s.any || '', { dir: 'ltr', ph: 'owner/name', enter: 'github:any', max: 140 }) + T.btn(ID, 'any', L('Look', 'عرض'), 0, dis) + '</div>' +
      (!s.files ? '' : !s.files.length ? '<p class="note">' + esc(L('There are no pcap, pcapng or cap files in this repository.', 'مفيش ملفات pcap أو pcapng أو cap في المستودع ده.')) + '</p>' : '<ul class="gh-files">' + s.files.map(function (f, i) { return '<li><bdi dir="ltr">' + esc(f.path) + '</bdi><small dir="ltr">' + esc(T.mb(f.size)) + '</small>' + (f.big ? '<em>' + esc(L('over 20 MB', 'أكبر من 20 ميجا')) + '</em>' : T.btn(ID, 'open', L('Open', 'فتح'), 0, dis + ' data-i="' + i + '" aria-label="' + esc(L('Open ', 'فتح ') + f.path) + '"')) + '</li>'; }).join('') + '</ul>' + (s.cut ? '<p class="note">' + esc(L('This repository is large, so the list is not complete.', 'المستودع كبير، فالقايمة مش كاملة.')) + '</p>' : ''));
    var r = chosen();
    if (!has()) return h + '<p class="note">' + esc(L('Open a capture first, then save it from here.', 'افتح ملف التقاط الأول، وبعدها الحفظ من هنا.')) + '</p>';
    return h + (s.ok ? '<div class="gh-ok" role="status"><b>' + esc(L('Saved.', 'اتحفظ.')) + '</b> <bdi dir="ltr">' + esc(s.ok.path) + '</bdi> ' + T.btn(ID, 'see', L('See it on GitHub', 'عرضه على GitHub')) + '</div>' : '') +
      '<div class="gh-row">' + pick(true) + '</div>' + (link.all ? '<div class="gh-row">' + T.field('fresh', L('Or make a new private repository', 'أو مستودع خاص جديد'), s.fresh || 'tabshark-captures', { dir: 'ltr', enter: 'github:make', max: 100 }) + T.btn(ID, 'make', L('Make it', 'إنشاء'), 0, dis) + '</div>' : '') +
      (!r ? '' : '<div class="pt-form"><label class="xfield"><span>' + esc(L('What to save', 'إيه اللي يتحفظ')) + '</span><select data-pa="github:what" data-f-key="what">' + [['capture', L('The capture file', 'ملف الالتقاط نفسه')], ['report', L('A report', 'تقرير')], ['list', L('The packet list, for a spreadsheet', 'جدول الحزم، لبرنامج جداول')]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === s.what ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>' +
        T.field('path', L('Folder and file name', 'الفولدر واسم الملف'), s.path || named(), { dir: 'ltr', enter: 'github:save', max: 300 }) + '</div>' +
        (r.private ? '<p class="note">' + esc(L('This repository is private.', 'المستودع ده خاص.')) + '</p>' : '<label class="gh-sure"><input type="checkbox" data-sure' + (s.sure ? ' checked' : '') + '><span>' + esc(L('This repository is public. I know anyone can read what I save there, addresses and unencrypted data too.', 'المستودع ده عام. عارف إن أي حد يقدر يقرا اللي بيتحفظ فيه، ومعاه العناوين والبيانات غير المشفرة.')) + '</span></label>') +
        '<div class="xactions">' + T.btn(ID, 'save', L('Save', 'حفظ'), 1, dis) + '</div>');
  }
  function keep(h) { var v = T.read(h); if (v.any !== undefined) s.any = v.any; if (v.fresh !== undefined) s.fresh = v.fresh; if (v.path !== undefined) s.path = v.path === named() ? '' : v.path; var c = h && h.querySelector('[data-sure]'); if (c) s.sure = c.checked; return v; }
  function act(fn) { return function (b, h) { if (exam() || (s.busy && b.tagName === 'BUTTON')) return; fn(b, h, keep(h)); }; }
  T.define({ id: 'github', group: 'git', capture: false, n: ['GitHub', 'GitHub'], about: ['Open a capture from your GitHub repositories, and save the capture, a report or the packet list to one of them. A file that is already there is never replaced.', 'فتح ملف التقاط من مستودعاتك على GitHub، وحفظ الملف أو تقرير أو جدول الحزم في واحد منها. ومفيش ملف موجود بيتبدّل.'],
    draw: screen,
    on: {
      link: function (b, h) { if (exam() || s.busy) return; s.scope = T.read(h).scope; start(s.scope); },
      go: function () { var w = s.wait; if (!w) return; try { navigator.clipboard.writeText(w.code).catch(function () { }); } catch (e) { /* it is on the screen */ } out(w.url); },
      cancel: function () { clearTimeout(timer); s.wait = null; draw(); },
      unlink: function () { turn++; s.busy = ''; s.err = ''; forget(); draw(); },
      manage: function () { out('https://github.com/settings/applications'); },
      again: act(function () { s.err = ''; repos(); }), more: act(function () { repos(true); }),
      tab: act(function (b) { s.tab = b.getAttribute('data-t'); s.err = ''; s.ok = null; draw('[data-t="' + s.tab + '"]'); }),
      repo: act(function (b) { s.sure = false; s.ok = null; s.err = ''; if (!b.value) { s.repo = ''; s.files = null; return draw(); } if (s.tab === 'open') files(b.value); else { s.repo = b.value; s.files = null; draw('[data-f-key="path"]'); } }),
      any: act(function (b, h, v) { var n = v.any.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').split('/').slice(0, 2).join('/'); if (!/^[^\/\s]+\/[^\/\s]+$/.test(n)) { s.err = why({ error: 'repo' }); return draw(); } files(n); }),
      open: act(function (b) { var f = s.files && s.files[+b.getAttribute('data-i')]; if (f) open(f.path); }),
      make: act(async function (b, h, v) { var j = await ask('create', { name: v.fresh.trim() }, L('Making the repository...', 'بننشئ المستودع...')); if (!j) return; s.repos.unshift(j.repo); s.repo = j.repo.name; draw('[data-f-key="path"]'); }),
      what: act(function (b) { s.what = b.value; s.path = ''; draw(); }),
      save: act(function (b, h, v) { save({ path: v.path, sure: s.sure }); }),
      see: function () { if (s.ok) out(s.ok.url); }
    }, report: report, list: list, state: s });

  /* ---- where it is opened from ---- */
  function button(id, cls) {
    var b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = cls; b.innerHTML = '<span>GitHub</span>' + MARK;
    b.addEventListener('click', function () { if (!exam() && window.TabSharkFree) window.TabSharkFree.open(ID); }); return b;
  }
  function place() {
    var row = document.getElementById('xbtns'), menu = document.getElementById('ts-more-menu');
    if (row && !document.getElementById('gh-tool')) row.appendChild(button('gh-tool', 'btn ghost'));
    if (menu && !document.getElementById('gh-menu')) menu.appendChild(button('gh-menu', 'btn ghost'));
  }
  place(); window.addEventListener('load', place); setTimeout(place, 1500);

  var st = document.createElement('style');
  st.textContent = 'html.ts-exam #gh-tool,html.ts-exam #gh-menu,html.ts-exam [data-tool="github"]{display:none!important}#gh-tool .gh-mark{order:-1}#xbtns #gh-tool::before{display:none}' +
    '.gh-mark{flex:none;vertical-align:-2px}.gh-card{border:1px solid var(--border);border-radius:14px;background:var(--elevated);padding:18px 20px}.gh-card h4{display:flex;align-items:center;gap:9px;margin:0 0 10px;font-size:17px}.gh-card .gh-mark{width:20px;height:20px}.gh-card ul{margin:0 0 14px;padding-inline-start:20px;line-height:1.9}' +
    '.gh-code{text-align:center;border:1px solid var(--border);border-radius:14px;background:var(--elevated);padding:22px}.gh-code b{display:block;font:700 34px/1.5 var(--mono);letter-spacing:.12em;margin:4px 0 12px;user-select:all;-webkit-user-select:all}.gh-code .xactions{justify-content:center}' +
    '.gh-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 12px}.gh-top>span:first-child{display:flex;align-items:center;gap:8px}.gh-end{display:flex;gap:8px}.gh-tabs{display:flex;gap:4px;border-bottom:1px solid var(--border);margin:0 0 16px}.gh-tabs button{font:inherit;color:var(--text-2);background:none;border:0;border-bottom:2px solid transparent;padding:9px 14px;cursor:pointer}.gh-tabs [aria-selected="true"]{color:var(--text);border-bottom-color:var(--accent);font-weight:700}' +
    '.gh-row{display:flex;align-items:flex-end;gap:10px;margin:0 0 12px}.gh-row .xfield{flex:1;min-width:0;margin:0}.gh-row .btn{flex:none}.gh-files{list-style:none;margin:0;padding:0;border:1px solid var(--border);border-radius:12px;overflow:hidden}.gh-files li{display:flex;align-items:center;gap:12px;padding:9px 14px;background:var(--elevated)}.gh-files li+li{border-top:1px solid var(--border)}.gh-files bdi{flex:1;min-width:0;overflow-wrap:anywhere;font-family:var(--mono);font-size:13px;text-align:start}.gh-files small,.gh-files em{color:var(--text-2);font-style:normal;font-size:12.5px;white-space:nowrap}' +
    '.gh-sure{display:flex;gap:10px;align-items:flex-start;border:1px solid #E0A100;border-radius:10px;padding:11px 14px;margin:0 0 12px;line-height:1.7;cursor:pointer}.gh-sure input{margin-top:6px;flex:none}.gh-ok{display:flex;align-items:center;gap:10px;flex-wrap:wrap;border:1px solid #22A06B;border-radius:12px;padding:10px 14px;margin:0 0 14px}.gh-ok bdi{font-family:var(--mono);font-size:13px;overflow-wrap:anywhere;flex:1;min-width:0}';
  document.head.appendChild(st);
})();
