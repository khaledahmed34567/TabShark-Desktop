'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const R = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(R, f), 'utf8'), list = (d) => fs.readdirSync(path.join(R, d));
const D = require('../src/js/data.js');

test('every script parses', () => { for (const f of [...list('src/js').map((x) => 'src/js/' + x), ...list('engine-extra').filter((x) => /js$/.test(x)).map((x) => 'engine-extra/' + x), 'main.js', 'preload.js']) execFileSync(process.execPath, ['--check', path.join(R, f)]); });
test('every file the page names is there', () => { for (const m of read('src/index.html').matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(fs.existsSync(path.join(R, 'src', m[1])), m[1]); });
test('the analyzer copy has the two additions and the hooks this app uses', () => {
  const h = read('src/engine/index.html'); assert.match(h, /students\.css/); assert.match(h, /students\.js/);
  assert.match(read('src/engine/training.js'), /TabSharkHost/); for (const k of ['student', 'libraryPage', 'words', 'askAssistant', 'training', 'workerCall']) assert.match(read('src/engine/account.js'), new RegExp('TabSharkAccount = \\{.*\\b' + k + ': '));
});
test('questions always have one right answer and no repeats', () => {
  for (const t of Object.keys(D.make)) for (let s = 0; s < 1500; s++) { const q = D.make[t](D.random(s * 7919 + 1)); assert.ok(q.a >= 0 && q.a < q.o.length, t); assert.equal(new Set(q.o.map(String)).size, q.o.length, t); assert.ok(Array.isArray(q.o[0]) || q.o.length === 4, t); assert.ok(q.q[0] && q.q[1] && q.why[0] && q.why[1]); }
});
test('subnet answers agree with a second way of counting', () => {
  const num = (x) => x.split('.').reduce((a, b) => a * 256 + +b, 0); let seen = 0;
  for (let s = 0; s < 4000; s++) { const q = D.make.subnet(D.random(s)), m = /network address of ([\d.]+)\/(\d+)/.exec(q.q[0]), b = /broadcast address of ([\d.]+)\/(\d+)/.exec(q.q[0]), y = /^Are ([\d.]+)\/(\d+) and ([\d.]+)/.exec(q.q[0]), z = (p) => 2 ** (32 - p);
    if (m) { assert.equal(num(q.o[q.a]), Math.floor(num(m[1]) / z(m[2])) * z(m[2])); seen++; } if (b) { assert.equal(num(q.o[q.a]), num(b[1]) + z(b[2]) - 1); seen++; } if (y) { assert.equal(q.a === 0, Math.floor(num(y[1]) / z(y[2])) === Math.floor(num(y[3]) / z(y[2]))); assert.notEqual(y[1], y[3]); seen++; } }
  assert.ok(seen > 1500);
});
test('the challenge of a day is the same everywhere, and has ten different questions', () => { const a = D.set('all', 10, 20270101), b = D.set('all', 10, 20270101); assert.deepEqual(a, b); assert.equal(new Set(a.map((q) => q.q[0] + (q.hex || ''))).size, 10); });
test('cards and filters are complete in both languages', () => { for (const c of D.cards) { assert.equal(c.length, 5); assert.ok(D.decks[c[0]]); c.forEach((x) => assert.ok(x)); } for (const f of D.filters) assert.equal(f.length, 4); });
test('pages only reach TabShark and its sign-in', () => { const m = read('main.js'); for (const h of m.match(/https:\/\/[a-z0-9.-]+/g)) assert.match(h, /tabshark\.cv$|googleapis\.com$/); assert.match(m, /enableSandbox/); assert.match(m, /contextIsolation: true/); assert.match(m, /nodeIntegration: false/); });
test('light only', () => { assert.doesNotMatch(read('src/css/app.css') + read('src/css/pages.css'), /prefers-color-scheme/); });
test('the Store package has its own identity', () => { const { prepareStore } = require('../scripts/prepare-store.js'), p = prepareStore(JSON.parse(read('package.json'))); assert.equal(p.build.appx.identityName, 'sarmad.eg.TabSharkStudents'); assert.equal(p.build.appx.publisher, 'CN=CDF97DF2-E0EE-4A3C-A2C7-45354751C35D'); assert.throws(() => prepareStore(JSON.parse(read('package.json')), 'bad name')); });

test('GitHub sign-in: the button is on both forms, the code is shown escaped, and the server is asked until it is done', () => {
  const a = read('src/js/auth.js'); assert.equal(a.split("'</button></form>' + GIT").length - 1, 2); assert.equal(a.split('wireGit(v)').length - 1, 3); assert.match(a, /S\.esc\(st\.user_code\)/); assert.match(a, /A\.github\.poll\(st\.poll, A\.deviceId\(\)\)/);
  assert.match(read('src/engine/account.js'), /github: Object\.assign\(github, \{ start: githubStart, poll: githubPoll \}\)/);
});
test('every tool the practice page opens is a tool of the analyzer, for students or for everyone', () => {
  const p = read('src/js/practice.js'), ids = [...p.matchAll(/^    \['([a-z]+)', '[A-Z0-9 ]+', '/gm)].map((m) => m[1]); assert.equal(ids.length, 31);
  const src = ['pack-student', 'pack-student-lab', 'pack-free', 'pack-github', 'pack-more', 'pack-student-bench', 'pack-science'].map((f) => read('src/engine/' + f + '.js')).join(''); for (const i of ids) assert.ok(src.includes("id: '" + i + "'"), i);
});

/* ---- Orca, the courses and the ambassadors ---- */
const O = require('../src/js/orca-data.js');
test('every Orca program runs, every answer prints what its problem asks, and no start does', async () => {
  const E = await import('data:text/javascript;base64,' + fs.readFileSync(path.join(R, 'src/orca/lang.js')).toString('base64'));
  for (const e of O.examples) { const r = E.run(e[3], { maxSteps: 1e6 }); assert.ok(r.ok && r.out.length, e[0]); assert.equal(E.format(e[3]), e[3], e[0]); }
  for (const t of O.tasks) { assert.equal(E.run(t[5], { maxSteps: 1e6 }).out.join('\n'), t[4], t[0]); const s = E.run(t[3], { maxSteps: 1e6 }); assert.ok(s.ok, t[0]); assert.notEqual(s.out.join('\n'), t[4], t[0]); for (const x of [t[1], t[2]]) assert.ok(x[0] && x[1]); }
  assert.equal(new Set(O.tasks.map((t) => t[0])).size, O.tasks.length);
});
test('the coloured program is the same text, and markup in it is only text', () => {
  const back = (h) => h.replace(/<i class="[a-z]">|<\/i>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  for (const s of [...O.examples.map((e) => e[3]), 'say "<img src=x onerror=1>" # <b>&\nif a < b', '"open', '']) { assert.equal(back(O.paint(s)), s); assert.doesNotMatch(O.paint(s), /<(?!\/?i\b)/); }
});
test('the pages of the courses and the ambassadors open only places the window knows', () => {
  const w = read('site-window.js'), re = new Function('return ' + /const PLACE_RE = (new RegExp\([\s\S]*?\));/.exec(w)[1].replace("' + ID + '", '[A-Za-z0-9_-]{6,80}').replace("' + ID + '", ''))();
  for (const p of ['learn', 'learn/orca', 'learn/dsorca/start', 'page/ambassadors/me/events', 'page/ambassadors/apply', 'page/ambassadors/me/talk', 'page/ambassadors/me/report', 'page/ambassadors/certificate/TC-FDD4-JDKE', 'page/ambassadors/c/my-club/t/p_0123456789abcdef']) assert.match(p, re, p);
  assert.match(read('src/engine/account.js'), /program: program/); assert.match(read('src/engine/account.js'), /going\|here\|vote\|rate/);
});
