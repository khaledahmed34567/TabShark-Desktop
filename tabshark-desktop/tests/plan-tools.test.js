'use strict';
/* The three tools added for the plans, the plans page, the ordered top bar, and the rule that opening a file
   from the system asks for an account just like the buttons in the window. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const FILES = ['app.js', 'toolkit.js', 'kit.js', 'extras.js', 'toolbox-more.js', 'share.js', 'explain.js', 'pack51.js', 'share-summary.js', 'share-entry.js', 'pack-guided-walkthrough.js', 'pack-compare-captures.js', 'inapp-pages.js',
  'pack-watch-rules.js', 'pack-evidence.js', 'pack-lab-quiz.js', 'plans-page.js', 'plan.js', 'desktop.js', 'shell.js'];

async function boot(o = {}) {
  const html = read('index.html').replace(/<script[^>]*\bsrc="[^"]+"[^>]*><\/script>/g, '').replace(/<html lang="en">/, '<html lang="' + (o.lang || 'en') + '"' + (o.lang === 'ar' ? ' class="ar"' : '') + '>');
  const bridge = { file: null, menu: [] };
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.localStorage.setItem('tabshark.lang', o.lang || 'en');
    w.fetch = () => Promise.reject(new Error('blocked'));
    Object.defineProperty(w, 'crypto', { value: crypto.webcrypto, configurable: true });
    w.tabshark = { isDesktop: true, openFile() {}, openExternal() {}, onFileOpened: (f) => { bridge.file = f; }, onMenu: (f) => { bridge.menu.push(f); } };
  } });
  const w = dom.window;
  const who = { s: o.signedOut ? null : { uid: 'u1', refreshToken: 'r', email: 'a@example.com' } };
  const plan = { a: o.plan || { ok: true, plan: 'pro', plan_name: 'Pro', capabilities: { compare: true, lab: false } } };
  w.TabSharkAccount = { session: () => who.s, entitlements: async () => plan.a, isVerified: () => true, deviceId: () => 'abcdef12' };
  for (const f of FILES) w.eval(read(f));
  await tick(30);
  if (o.sample !== false) await w.TabSharkApp.loadSample();
  return { w, d: w.document, who, plan, bridge };
}
const FREE = { ok: true, plan: 'free', plan_name: 'Free' };
const PLUS = { ok: true, plan: 'basic', plan_name: 'Plus', capabilities: { compare: false, lab: false } };
const STUDENT = { ok: true, plan: 'student5', plan_name: 'Student Plus', capabilities: { compare: false, lab: true } };
const outOf = (w, id) => w.TabSharkToolbox.tools.filter((t) => t.id === id)[0].out({});

test('each new tool opens on the plans it is sold with and nowhere else', async () => {
  for (const [plan, rules, quiz, evidence] of [[FREE, 0, 0, 0], [PLUS, 0, 0, 1], [undefined, 1, 0, 1], [STUDENT, 0, 1, 1]]) {
    const { w } = await boot({ plan });
    assert.equal(/data-wr-add/.test(outOf(w, 'watchrules')), !!rules);
    assert.equal(/data-qz-pick/.test(outOf(w, 'labquiz')), !!quiz);
    assert.equal(/data-ev="html"/.test(outOf(w, 'evidence')), !!evidence);
    if (plan === PLUS) {
      assert.match(outOf(w, 'watchrules'), /Watch rules are on the Pro plan[\s\S]*data-ts-upgrade="rules"/);
      assert.match(outOf(w, 'labquiz'), /comes with the student pass[\s\S]*data-ts-upgrade="quiz"/);
    }
    await tick(80); w.close();
  }
});

test('the plans service has the last word when it names a new capability', async () => {
  const { w } = await boot({ plan: { ok: true, plan: 'pro', plan_name: 'Pro', capabilities: { compare: true, lab: false, rules: false } } });
  assert.equal(w.TabSharkPlan.can('rules'), false);
  assert.equal(w.TabSharkPlan.can('compare'), true);
  w.close();
});

test('a plan leaves with the person who has it', async () => {
  const { w, who, plan } = await boot();
  assert.equal(w.TabSharkPlan.allows(), true);
  who.s = null;
  assert.equal(w.TabSharkPlan.allows(), false, 'signed out');
  assert.equal(w.TabSharkPlan.name(), '');
  who.s = { uid: 'u2', refreshToken: 'r' };
  assert.equal(w.TabSharkPlan.allows(), false, 'another account does not inherit it');
  plan.a = FREE; await w.TabSharkPlan.refresh(true);
  assert.equal(w.TabSharkPlan.name(), 'Free');
  assert.equal(JSON.parse(w.localStorage.getItem('tabshark.plan.v1')).uid, 'u2');
  w.close();
});

test('the lock panel uses the theme colours, so it can be read in the dark theme', async () => {
  const { w } = await boot({ plan: FREE });
  const html = outOf(w, 'evidence');
  assert.match(html, /background:var\(--elevated\);color:var\(--text\)/);
  assert.ok(!/#FAF7F2/i.test(html));
  w.close();
});

test('watch rules: refuse what cannot work, count correctly, survive a broken stored rule', async () => {
  const { w } = await boot(); const R = w.TabSharkWatchRules, P = w.TabSharkInternals.state.packets;
  assert.match(R.add('', 'dns', 1), /name/);
  assert.match(R.add('x', 'tcp.port ==', 1), /does not work/);
  assert.match(R.add('x', 'dns', 0), /1 packet or more/);
  assert.equal(R.add('Resets', 'tcp.flags.rst', 1), '');
  assert.match(R.add('Again', 'tcp.flags.rst', 1), /already/);
  assert.equal(R.add('Lots of DNS', 'dns', 9999), '');
  const [a, b] = R.check(P);
  assert.equal(a.count, P.filter((p) => p.m.tcp && (p.m.flags & 4)).length); assert.equal(a.hit, true);
  assert.ok(b.count > 0); assert.equal(b.hit, false, 'below the minimum is not a match');
  w.localStorage.setItem(R.KEY, JSON.stringify([{ name: 'bad', filter: 'nope ==', min: 1 }, null, 5]));
  assert.equal(R.check(P)[0].bad, true); assert.match(R.panel(), /Filter does not work/);
  w.close();
});

test('watch rules: every ready-made rule is a filter that works', async () => {
  const { w } = await boot();
  w.TabSharkWatchRules.presets.forEach((p) => assert.ok(w.TabSharkInternals.compileFilter(p[2]), p[2]));
  w.close();
});

test('watch rules: opening a capture reports the match once, and only on a plan that has them', async () => {
  for (const [plan, n] of [[undefined, 1], [PLUS, 0]]) {
    const { w, d } = await boot({ plan, sample: false });
    w.TabSharkWatchRules.add('<b>Resets</b>', 'tcp.flags.rst', 1);
    await w.TabSharkApp.loadSample(); await tick(30);
    const t = [...d.querySelectorAll('.toast')].filter((x) => /Watch rules matched: <b>Resets<\/b>/.test(x.textContent));
    assert.equal(t.length, n);
    w.close();
  }
});

test('watch rules: add from the form, keep what was typed on an error, delete', async () => {
  const { w, d } = await boot();
  w.TabSharkToolbox.open('watchrules');
  const f = (k) => d.querySelector('[data-wr="' + k + '"]'), press = (s) => d.querySelector(s).click();
  f('name').value = 'Mine'; f('filter').value = 'ip.addr =='; press('[data-wr-add]');
  assert.equal(f('name').value, 'Mine'); assert.match(d.querySelector('.wr-err').textContent, /does not work/);
  f('filter').value = 'dns'; press('[data-wr-add]');
  assert.equal(d.querySelectorAll('.wr-list li.hit').length, 1);
  press('[data-wr-del="0"]'); assert.equal(w.TabSharkWatchRules.read().length, 0);
  w.close();
});

test('evidence: the hash is the hash of the file, and notes and marks are listed and escaped', async () => {
  const { w } = await boot(); const S = w.TabSharkInternals.state, E = w.TabSharkEvidence;
  S.packets[4].marked = true;
  w.localStorage.setItem('tabshark.notes', JSON.stringify({ [S.name]: { 7: '<img src=x onerror=1>' } }));
  const sha = await E.hash();
  assert.equal(sha, crypto.createHash('sha256').update(Buffer.from(S.raw)).digest('hex'));
  const x = E.data({ caseNo: 'C-1', examiner: 'A & B' }, sha);
  assert.deepEqual([...x.rows].map((r) => r.no), [5, 7]);
  const doc = E.doc(x);
  assert.ok(doc.includes(sha) && doc.includes('A &amp; B') && doc.includes('&lt;img src=x'));
  assert.ok(!doc.includes('<img'));
  w.close();
});

test('quiz: every right answer is right, every question has one, and options never repeat', async () => {
  const { w } = await boot({ plan: STUDENT }); const P = w.TabSharkInternals.state.packets;
  for (let seed = 1; seed < 40; seed++) {
    const qs = w.TabSharkLabQuiz.build(P, seed);
    assert.ok(qs.length >= 5);
    qs.forEach((q) => {
      assert.equal([...q.opts].filter((o) => o === q.right).length, 1, q.q);
      assert.equal(new Set(q.opts).size, q.opts.length); assert.ok(q.opts.length >= 3);
      if (q.filter) assert.ok(P.some(w.TabSharkInternals.compileFilter(q.filter)), 'the filter shows something: ' + q.filter);
      if (/ask to open a TCP|TCP retransmissions/.test(q.q)) assert.equal(String(P.filter(w.TabSharkInternals.compileFilter(q.filter)).length), q.right);
    });
  }
  assert.equal(w.TabSharkLabQuiz.build([], 1).length, 0);
  w.close();
});

test('quiz: play it to the end', async () => {
  const { w, d } = await boot({ plan: STUDENT });
  w.TabSharkToolbox.open('labquiz');
  let n = 0;
  while (d.querySelector('[data-qz-pick]') && n < 20) {
    d.querySelector('[data-qz-pick]').click();
    assert.equal(d.querySelectorAll('.qz-opts .right').length, 1);
    d.querySelector('[data-qz="next"]').click(); n++;
  }
  assert.match(d.querySelector('.qz-score').textContent, new RegExp('^\\d+ / ' + n + '$'));
  d.querySelector('[data-qz="again"]').click(); assert.ok(d.querySelector('[data-qz-pick]'));
  w.close();
});

test('plans page marks the plan the account is on, in both languages, and shows no price', async () => {
  for (const [plan, id, lang] of [[FREE, 'free', 'ar'], [PLUS, 'basic', 'en'], [undefined, 'pro', 'en'], [STUDENT, 'student', 'ar']]) {
    const { w, d } = await boot({ plan, lang, sample: false });
    d.getElementById('ts-plan').click();
    const now = d.querySelectorAll('.pl-now');
    assert.equal(now.length, 1); assert.equal(now[0].closest('.pl-card').getAttribute('data-plan'), id);
    assert.ok(!/\$|EGP|جنيه/.test(d.getElementById('xp-body').textContent));
    w.close();
  }
});

test('top bar: every button survives the tidy-up exactly once and the menus work from the keyboard', async () => {
  const { w, d } = await boot();
  await tick(30);
  ['btn-open', 'btn-sample', 'btn-report', 'btn-clear', 'btn-lang', 'btn-help', 'btn-info', 'btn-contact', 'btn-home', 'btn-dl-win', 'btn-findings', 'btn-secreport', 'btn-sharesum']
    .forEach((id) => assert.equal(d.querySelectorAll('#topbar #' + id).length, 1, id));
  assert.equal(d.getElementById('ts-reports').hidden, false, 'reports show up with a capture');
  const b = d.getElementById('ts-more-btn'), m = d.getElementById('ts-more-menu');
  const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  key(b, 'ArrowDown'); assert.equal(m.hidden, false); assert.equal(b.getAttribute('aria-expanded'), 'true');
  assert.ok(m.contains(d.activeElement));
  key(d.activeElement, 'Escape'); assert.equal(m.hidden, true); assert.equal(d.activeElement, b);
  w.TabSharkApp.closeCapture(); await tick(30);
  assert.equal(d.getElementById('ts-reports').hidden, true, 'and leave with it');
  w.close();
});

test('the Share button says share in Arabic, not the word for a percentage', async () => {
  const { w, d } = await boot({ lang: 'ar' });
  assert.equal(w.TabSharkToolbox.t('Share'), 'الحصة', 'the column heading keeps its own word');
  assert.equal(d.getElementById('btn-sharesum').textContent.trim(), 'مشاركة');
  w.close();
});

test('a file opened from the system waits for an account and then opens by itself', async () => {
  const { w, who, bridge } = await boot({ signedOut: true, sample: false });
  const S = w.TabSharkInternals.state, data = new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'samples', 'tabshark-sample.pcap')));
  bridge.menu.forEach((f) => f('sample')); bridge.file({ name: 'x.pcap', data }); await tick(150);
  assert.equal(S.packets.length, 0, 'nothing is read while signed out');
  who.s = { uid: 'u1', refreshToken: 'r' }; await tick(1400);
  assert.equal(S.name, 'x.pcap'); assert.ok(S.packets.length > 0);
  w.close();
});

test('Arabic packet lines: technical text is left alone, ARP answers read as a sentence', async () => {
  const { w } = await boot({ lang: 'ar', sample: false }); w.eval(read('pack36b.js'));
  const info = w.TabSharkTreeAr.info;
  assert.equal(info('80 → 49722 [SYN, ACK] Seq=0'), null);
  assert.equal(info('192.168.1.1 is at a4:2b:b0:11:c3:90'), '192.168.1.1 موجود على a4:2b:b0:11:c3:90');
  w.close();
});
