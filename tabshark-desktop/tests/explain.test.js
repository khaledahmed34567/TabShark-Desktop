'use strict';
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8'); const tick = ms => new Promise(r => setTimeout(r, ms));
const FIX = path.join(__dirname, 'fixtures', 'problem-test.pcap');
async function load(lang, otp) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, ''); const calls = [], net = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {}; w.localStorage.setItem('tabshark.lang', lang);
    w.fetch = () => { net.push('fetch'); return Promise.reject(new Error('blocked')); }; w.XMLHttpRequest = function () { net.push('xhr'); };
  } });
  const w = dom.window;
  if (otp) w.TabSharkAccount = { cfg: { otpUrl: 'https://x.workers.dev' }, workerCall: async (p, b) => { calls.push({ p, b }); if (otp === 'rate') { const e = new Error('r'); e.code = 'rate'; throw e; } return { ok: true, text: 'Answer text', left: 7 }; } };
  for (const f of ['app.js', 'extras.js', 'findings.js', 'explain.js', 'i18n.js']) w.eval(read(f));
  const b = fs.readFileSync(FIX); await w.TabSharkApp.loadBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), 'problem-test.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, calls, net };
}
const click = (w, el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));

test('anonymize: IPv4, IPv6, MAC, domains and emails never survive; hosts become Host A / Host B', async () => {
  const { w } = await load('en', false); const a = w.TabSharkInternals.explainInternals.anonymize;
  const o = a('10.0.0.5 talks to 192.168.1.9 and 10.0.0.5 again, mac aa:bb:cc:dd:ee:ff, v6 fe80::1ff:fe23:4567:890a, host evil.example.com mail me@site.org');
  assert.match(o, /Host A talks to Host B and Host A again/); assert.match(o, /Device A/); assert.match(o, /Domain 1/); assert.match(o, /email/);
  assert.ok(!/\d+\.\d+\.\d+\.\d+|aa:bb|fe80|example\.com|site\.org/.test(o), o);
});
test('payload for every finding from the problem capture holds no address, name, mac or password value', async () => {
  const { w } = await load('en', false); const I = w.TabSharkInternals, list = I.findings(I.state.packets);
  assert.ok(list.length >= 6);
  list.forEach(f => { const p = I.explainInternals.payload(f); assert.ok(p.length <= 700);
    assert.ok(!/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(p) && !/[0-9a-f]{2}(:[0-9a-f]{2}){5}/i.test(p) && !/\b[a-z0-9-]+\.[a-z]{2,}\b/i.test(p), p); });
  const raw = JSON.stringify(list.map(f => [f.t.en, f.ev('en')]));
  assert.match(raw, /\d+\.\d+\.\d+\.\d+/, 'sanity: the raw findings do contain addresses');
});
for (const lang of ['en', 'ar']) {
  test('AI is off by default and sends nothing until the user approves the shown text (' + lang + ')', async () => {
    const { w, calls, net } = await load(lang, 'ok'); const doc = w.document;
    const fb = doc.getElementById('btn-findings'); assert.ok(fb && !fb.hidden); assert.equal(fb.textContent.trim(), lang === 'ar' ? 'النتائج' : 'Findings');
    click(w, fb); const dlg = doc.getElementById('fnd-dlg'); assert.ok(dlg); assert.equal(dlg.getAttribute('dir'), lang === 'ar' ? 'rtl' : 'ltr');
    assert.equal(dlg.querySelectorAll('.aibtn').length, 0, 'no Explain button while the switch is off'); assert.equal(w.localStorage.getItem('tabshark.ai'), null);
    const sw = dlg.querySelector('#ai-on'); assert.ok(sw && !sw.checked); assert.match(dlg.textContent, lang === 'ar' ? /Host A \/ Host B/ : /Host A \/ Host B/);
    sw.checked = true; sw.dispatchEvent(new w.Event('change', { bubbles: true }));
    const d2 = doc.getElementById('fnd-dlg'), btns = d2.querySelectorAll('.aibtn'); assert.ok(btns.length >= 6); assert.match(btns[0].textContent, lang === 'ar' ? /اشرح/ : /Explain/);
    click(w, btns[0]); assert.equal(calls.length, 0, 'preview first, nothing sent yet');
    const shown = d2.querySelector('.aitext').textContent; assert.match(shown, /Answer language: (Arabic|English)/); assert.ok(!/\b\d+\.\d+\.\d+\.\d+\b/.test(shown));
    click(w, d2.querySelector('.aicancel')); assert.equal(calls.length, 0); assert.ok(!d2.querySelector('.aitext'));
    click(w, d2.querySelectorAll('.aibtn')[0]); click(w, d2.querySelector('.aisendbtn')); await tick(30);
    assert.equal(calls.length, 1); assert.equal(calls[0].p, '/ai/explain'); assert.equal(calls[0].b.lang, lang);
    assert.equal(calls[0].b.text + '\nAnswer language: ' + (lang === 'ar' ? 'Arabic' : 'English'), shown, 'the body sent is exactly the text that was shown (+ the language line)'.slice(0, 0) || shown);
    assert.match(d2.querySelector('.aians').textContent, /Answer text/); assert.match(d2.textContent, lang === 'ar' ? /كتبه ذكاء/ : /Written by an AI/);
    assert.deepEqual(net, [], 'the page itself makes no direct network call');
  });
}
test('a limit error is shown in the user language and the button comes back', async () => {
  const { w } = await load('ar', 'rate'); const doc = w.document; w.localStorage.setItem('tabshark.ai', '1');
  click(w, doc.getElementById('btn-findings')); const d = doc.getElementById('fnd-dlg');
  click(w, d.querySelector('.aibtn')); click(w, d.querySelector('.aisendbtn')); await tick(30);
  assert.match(d.querySelector('.aierr').textContent, /الحد اليومي/); assert.ok(!d.querySelector('.aibtn').hidden);
});
test('no account/Worker configured: the Findings list works and no AI controls appear', async () => {
  const { w } = await load('en', false); const doc = w.document; click(w, doc.getElementById('btn-findings')); const d = doc.getElementById('fnd-dlg');
  assert.ok(d.querySelectorAll('.fnd').length >= 6); assert.equal(d.querySelectorAll('#ai-on, .aibtn').length, 0);
});

if (IS_APP) {
  execFileSync('node', [path.join(__dirname, '..', 'scripts', 'build-worker.js')]);
  const code = fs.readFileSync(path.join(__dirname, '..', 'worker', 'worker.js'), 'utf8');
  function setup(over) {
    const store = new Map(), ran = [];
    const env = Object.assign({ FIREBASE_API_KEY: 'K', BREVO_KEY: 'b', HMAC_SECRET: 'h'.repeat(32), OTP: { get: async k => store.get(k) || null, put: async (k, v) => { store.set(k, v); }, delete: async k => { store.delete(k); } },
      AI: { run: async (m, i) => { ran.push({ m, i }); return { response: 'ok answer' }; } } }, over || {});
    const fetchFake = async (url, o) => { if (String(url).includes('accounts:lookup')) { const t = JSON.parse(o.body).idToken; if (t === 'good') return new Response(JSON.stringify({ users: [{ localId: 'u1', email: 'k@example.com', emailVerified: true }] })); if (t === 'unv') return new Response(JSON.stringify({ users: [{ localId: 'u2', email: 'n@example.com' }] })); } return new Response('{}', { status: 400 }); };
    const mod = { exports: {} }; new Function('module', 'fetch', code.replace('export default worker;', ''))(mod, fetchFake);
    const call = async (body, tok) => { const r = await mod.exports.handle(new Request('https://w.test/ai/explain', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, tok === null ? {} : { authorization: 'Bearer ' + (tok || 'good') }), body: JSON.stringify(body) }), env); return { s: r.status, j: await r.json() }; };
    return { call, ran, store, env };
  }
  const OK = { text: 'Finding type: reset\nSeverity: low\nTimes seen: 4\nSummary: 4 TCP resets', lang: 'ar' };
  test('worker /ai/explain: needs sign-in and a verified email; answers; model prompt asks for the right language; nothing else is stored', async () => {
    const { call, ran, store } = setup();
    assert.equal((await call(OK, null)).s, 401); assert.equal((await call(OK, 'unv')).j.error, 'verify');
    const r = await call(OK); assert.equal(r.s, 200); assert.equal(r.j.text, 'ok answer'); assert.equal(r.j.left, 7);
    assert.match(ran[0].i.messages[0].content, /Arabic/); assert.equal(ran[0].i.messages[1].content, OK.text); assert.ok(ran[0].i.max_tokens <= 700);
    assert.ok([...store.keys()].every(k => /^(ai:|aig:)/.test(k)), 'only counters in KV: ' + [...store.keys()]);
  });
  test('worker /ai/explain refuses real addresses, names, macs and bad sizes, so even a modified client cannot send them', async () => {
    const { call, ran } = setup();
    for (const t of ['Summary: scan from 10.0.0.5 on 22', 'Summary: mac aa:bb:cc:dd:ee:ff seen here', 'Summary: lookups for evil.example.com failed', 'Summary: ' + 'x'.repeat(900), 'short', 'Summary: mail me@site.org please']) assert.equal((await call({ text: t, lang: 'en' })).s, 400, t.slice(0, 30));
    assert.equal(ran.length, 0);
  });
  test('worker /ai/explain limits: 8 per user per day, 120 for everyone, off switch and missing binding', async () => {
    const a = setup(); for (let i = 0; i < 8; i++) assert.equal((await a.call(OK)).s, 200); const x = await a.call(OK); assert.equal(x.s, 429); assert.equal(x.j.error, 'rate'); assert.equal(a.ran.length, 8);
    const g = setup(); g.store.set('aig:' + new Date().toISOString().slice(0, 10), '120'); const y = await g.call(OK); assert.equal(y.s, 429); assert.equal(y.j.error, 'busy'); assert.equal(g.ran.length, 0);
    assert.equal((await setup({ AI_OFF: '1' }).call(OK)).s, 501); assert.equal((await setup({ AI: undefined }).call(OK)).j.error, 'not_configured');
    const f = setup({ AI: { run: async () => { throw new Error('down'); } } }); assert.equal((await f.call(OK)).s, 502);
  });
}

test('what leaves the device carries no phone, name, path, serial, id or place', async () => {
  const { w } = await load('en', false);
  const A = w.TabSharkInternals.explainInternals.anonymize;
  const cases = [
    ['The capture shows a call to +20 102 331 1470 from the same host', /\+20|102 331 1470/],
    ['Contact number 01023311470 appeared in the HTTP body', /01023311470/],
    ['caller 555-123-4567 asked for help', /555-123-4567/],
    ['The operator Ahmed Khaled restarted the router', /Ahmed|Khaled/],
    ['المستخدم محمد أحمد أعاد تشغيل الجهاز', /محمد|أحمد/],
    ['opened C:\\Users\\khaled\\Documents\\capture.pcap', /khaled/i],
    ['read /home/khaled/private/capture.pcap', /khaled/i],
    ['device serial SN-4A7F-2291 reported a fault', /4A7F|2291/],
    ['national id 30706181234567 was in the form', /30706181234567/],
    ['ssn 123-45-6789 appeared in the payload', /123-45-6789/],
    ['the host is at 31.2001, 29.9187 near the coast', /31\.2001|29\.9187/],
    ['position 31\u00b012\'00"N 29\u00b055\'07"E', /31\u00b012|29\u00b055/]
  ];
  for (const [input, leak] of cases) {
    const out = A(input);
    assert.ok(!leak.test(out), 'still on the wire: ' + out);
  }
  /* a port, a packet number and a time are not personal, and the explanation needs them */
  const kept = A('packet 42 to 10.0.0.5:443 at 19:27:36');
  assert.match(kept, /42/); assert.match(kept, /443/); assert.match(kept, /19:27:36/);
});
