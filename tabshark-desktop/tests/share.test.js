'use strict';
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const nodeCrypto = require('node:crypto');
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const SRC = fs.existsSync(path.join(__dirname, '..', 'src')) ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8'); const tick = ms => new Promise(r => setTimeout(r, ms));
const FIX = path.join(__dirname, 'fixtures', 'credentials-test.pcap');
async function load(lang, mode) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, ''); const calls = [], net = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    Object.defineProperty(w, 'crypto', { value: nodeCrypto.webcrypto, configurable: true });
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {}; w.localStorage.setItem('tabshark.lang', lang); w.confirm = () => true;
    w.fetch = () => { net.push('fetch'); return Promise.reject(new Error('blocked')); }; w.XMLHttpRequest = function () { net.push('xhr'); };
  } });
  const w = dom.window;
  if (mode) w.TabSharkAccount = { cfg: { otpUrl: 'https://x.workers.dev' }, session: () => (mode === 'out' ? null : { uid: 'u1' }), workerCall: async (p, b) => { calls.push({ p, b }); if (p === '/share/create') return { ok: true, id: 'AAAAAAAAAAAAAAAAAAAAAA', exp: Date.now() + 86400000, invited: b.rcpts.length }; if (p === '/share/list') return { ok: true, items: [{ id: 'AAAAAAAAAAAAAAAAAAAAAA', c: Date.now(), e: Date.now() + 3 * 86400000, r: ['s***@corp.test'] }] }; return { ok: true }; } };
  for (const f of ['app.js', 'extras.js', 'findings.js', 'explain.js', 'share.js', 'i18n.js']) w.eval(read(f));
  const b = fs.readFileSync(FIX); await w.TabSharkApp.loadBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), 'credentials-test.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, calls, net };
}
const eq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
const click = (w, el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const set = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };

test('credentials: service, host, packet, username and a MASKED password for HTTP form, JSON, Basic, FTP, POP3, IMAP; Telnet flagged; no full password anywhere', async () => {
  const { w } = await load('en', false); const I = w.TabSharkInternals, c = I.credentials(I.state.packets);
  const by = s => c.filter(x => x.service === s);
  assert.equal(c.length, 7); eq(by('HTTP').map(x => [x.user, x.pw]), [['admin', 'Wi****'], ['sara@corp.test', 'p****']]);
  eq([by('HTTP Basic')[0].user, by('HTTP Basic')[0].pw], ['deploy', 'S3****']); eq([by('FTP')[0].user, by('FTP')[0].pw], ['backup', 'Ba****']);
  eq([by('POP3')[0].user, by('POP3')[0].pw], ['mailuser', 'Ma****']); eq([by('IMAP')[0].user, by('IMAP')[0].pw], ['imapuser', 'Im****']); assert.equal(by('Telnet')[0].typed, true);
  c.forEach(x => { assert.ok(x.pkt > 0 && x.host); assert.match(x.pw, /^(.{0,2})?\*{4}$|^$/); });
  const all = JSON.stringify(c); for (const full of ['Winter2026', 'S3cretKey99', 'Backup#2026', 'Mail!Pass1', 'Imap$ecret']) assert.ok(!all.includes(full), full);
  assert.equal(by('HTTP')[0].host, 'shop.example.test');
});
test('encryption: AES-GCM round trip with the key from the link; a wrong key or changed data fails; the key never appears in what is uploaded', async () => {
  const { w } = await load('en', false); const sh = w.TabSharkInternals.shareInternals; const data = sh.reportData(7, { ownerName: 'Ahmed', recipients: [{ name: 'Sara', email: 's@corp.test' }] });
  const enc = await sh.encryptReport(data); assert.ok(!enc.ct.includes(enc.key) && !JSON.stringify(enc).includes('Winter') && !enc.ct.includes('admin'));
  const un = s => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64'); const dec = async (key, ct) => { const k = await nodeCrypto.webcrypto.subtle.importKey('raw', un(key), 'AES-GCM', false, ['decrypt']); return JSON.parse(Buffer.from(await nodeCrypto.webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: un(enc.iv) }, k, un(ct))).toString()); };
  const back = await dec(enc.key, enc.ct); assert.equal(back.items.length, 7); assert.equal(back.items[0].user, 'admin'); assert.equal(back.recipients[0].name, 'Sara');
  await assert.rejects(dec(Buffer.from(nodeCrypto.randomBytes(32)).toString('base64url'), enc.ct)); const bad = Buffer.from(un(enc.ct)); bad[3] ^= 1; await assert.rejects(dec(enc.key, bad.toString('base64url')));
  assert.equal(enc.key.length, 43);
});
for (const lang of ['en', 'ar']) {
  test('share dialog (' + lang + '): table, names and emails, nothing sent until Create, the link holds the key but the upload does not, list and revoke', async () => {
    const { w, calls, net } = await load(lang, 'in'); const doc = w.document, b = doc.getElementById('btn-secreport'); assert.ok(b && !b.hidden); assert.equal(b.textContent.trim(), lang === 'ar' ? 'تقرير الأمان' : 'Security report');
    click(w, b); const d = doc.getElementById('sec-dlg'); assert.equal(d.getAttribute('dir'), lang === 'ar' ? 'rtl' : 'ltr'); assert.equal(d.querySelectorAll('.credtbl tbody tr').length, 7); assert.ok(!/Winter2026|Backup#2026/.test(d.textContent)); assert.match(d.textContent, /Wi\*\*\*\*/);
    assert.equal(calls.filter(c => c.p === '/share/create').length, 0);
    set(w, d.querySelector('#sh-oname'), 'Ahmed'); click(w, d.querySelector('#sh-make')); await tick(20); assert.equal(calls.filter(c => c.p === '/share/create').length, 0, 'recipient name and email are required');
    set(w, d.querySelector('[data-rn="0"]'), 'Sara'); set(w, d.querySelector('[data-re="0"]'), 'Sara@Corp.test'); set(w, d.querySelector('[data-rn="1"]'), 'Omar'); set(w, d.querySelector('[data-re="1"]'), 'omar@corp.test'); d.querySelector('#sh-days').value = '3';
    click(w, d.querySelector('#sh-make')); await tick(80);
    const cr = calls.find(c => c.p === '/share/create'); assert.ok(cr); eq(cr.b.rcpts, [{ name: 'Sara', email: 'sara@corp.test' }, { name: 'Omar', email: 'omar@corp.test' }]); assert.equal(cr.b.ownerName, 'Ahmed'); assert.equal(cr.b.days, 3);
    /* the share link is built from the site the app is running on (or cfg.siteUrl), not from a baked-in host:
       the old tabshark.qd.je domain is retired, so pin the shape and the base the app actually uses. */
    const link = d.querySelector('#sh-link').value;
    const siteBase = (w.TabSharkAccount && w.TabSharkAccount.cfg && w.TabSharkAccount.cfg.siteUrl) || 'http://localhost/';
    assert.ok(link.startsWith(siteBase.replace(/\/?$/, '/')), 'the link points at the app site: ' + link);
    const m = /#\/r\/(A{22})~([A-Za-z0-9_-]{43})$/.exec(link); assert.ok(m, link);
    assert.ok(!JSON.stringify(cr.b).includes(m[2]) && !JSON.stringify(cr.b).includes('Winter') && !JSON.stringify(cr.b).includes('admin'), 'upload holds neither the key nor the report text');
    assert.match(d.querySelector('#sh-out').textContent, lang === 'ar' ? /رسائل الدعوة المرسلة: 2/ : /Invitation emails sent: 2/);
    await tick(30); assert.match(d.querySelector('#sh-list').textContent, /s\*\*\*@corp\.test/); click(w, d.querySelector('[data-rv]')); await tick(30); assert.ok(calls.some(c => c.p === '/share/revoke' && c.b.id === 'AAAAAAAAAAAAAAAAAAAAAA'));
    eq(net, []);
  });
}
test('signed-out users see a sign-in note instead of the share form; no account configured shows only the report', async () => {
  const a = await load('en', 'out'); click(a.w, a.w.document.getElementById('btn-secreport')); const d = a.w.document.getElementById('sec-dlg'); assert.ok(!d.querySelector('#sh-make')); assert.match(d.textContent, /Sign in to your TabShark account/);
  const b = await load('en', false); click(b.w, b.w.document.getElementById('btn-secreport')); assert.ok(!b.w.document.getElementById('sec-dlg').querySelector('.shs')); assert.equal(b.w.document.getElementById('sec-dlg').querySelectorAll('.credtbl tbody tr').length, 7);
});

test('share dialog: the "email the full link" box is off by default with a warning; only when ticked does the upload carry the key', async () => {
  const { w, calls } = await load('en', 'in'); const doc = w.document; click(w, doc.getElementById('btn-secreport')); const d = doc.getElementById('sec-dlg');
  const cb = d.querySelector('#sh-mailkey'); assert.ok(cb && cb.checked === false); assert.match(d.querySelector('#sh-mailwarn').textContent, /mail provider and the TabShark server/);
  set(w, d.querySelector('#sh-oname'), 'Ahmed'); set(w, d.querySelector('[data-rn="0"]'), 'Sara'); set(w, d.querySelector('[data-re="0"]'), 'sara@corp.test');
  click(w, d.querySelector('#sh-make')); await tick(80);
  let cr = calls.filter(c => c.p === '/share/create').pop(); assert.ok(cr && !cr.b.withKey && cr.b.key === undefined);
  d.querySelector('#sh-make').disabled = false; set(w, d.querySelector('[data-rn="0"]'), 'Sara'); set(w, d.querySelector('[data-re="0"]'), 'sara@corp.test'); d.querySelector('#sh-mailkey').checked = true; click(w, d.querySelector('#sh-make')); await tick(300); 
  cr = calls.filter(c => c.p === '/share/create').pop(); assert.equal(cr.b.withKey, true); assert.match(cr.b.key, /^[A-Za-z0-9_-]{43}$/);
  assert.ok(d.querySelector('#sh-link').value.endsWith('~' + cr.b.key), 'Copy link still works');
});
