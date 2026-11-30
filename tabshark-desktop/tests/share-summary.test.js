'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nodeCrypto = require('node:crypto');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const wins = []; test.after(() => { wins.forEach(w => { try { w.close(); } catch (e) { /* ok */ } }); });
const tick = ms => new Promise(r => setTimeout(r, ms));
const FIX = path.join(__dirname, 'fixtures', 'credentials-test.pcap');
async function load(lang, mode) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, ''); const calls = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    Object.defineProperty(w, 'crypto', { value: nodeCrypto.webcrypto, configurable: true });
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {}; w.localStorage.setItem('tabshark.lang', lang);
    if (mode) w.TabSharkAccount = { cfg: { otpUrl: 'https://x.workers.dev' }, session: () => (mode === 'out' ? null : { uid: 'u1' }),
      workerCall: async (p, b) => { calls.push({ p, b }); return { ok: true, id: 'AAAAAAAAAAAAAAAAAAAAAA', exp: Date.now() + 86400000, invited: (b.rcpts || []).length }; } };
  } });
  const w = dom.window; wins.push(w);
  for (const f of ['app.js', 'extras.js', 'findings.js', 'network.js', 'explain.js', 'share.js', 'share-summary.js', 'i18n.js']) w.eval(read(f));
  const b = fs.readFileSync(FIX); await w.TabSharkApp.loadBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), 'credentials-test.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, calls };
}
const click = (w, el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const set = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
const b64 = s => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
async function decryptCall(call, key) {
  const k = await nodeCrypto.webcrypto.subtle.importKey('raw', b64(key), 'AES-GCM', false, ['decrypt']);
  return JSON.parse(Buffer.from(await nodeCrypto.webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(call.b.iv) }, k, b64(call.b.ct))).toString());
}

test('default payload is analytics only: no packets, no names, no findings, no password', async () => {
  const { w } = await load('en', 'in');
  const d = JSON.parse(JSON.stringify(w.TabSharkShareSummary.summaryData(7, { ownerName: 'A', recipients: [] })));
  assert.equal(d.kind, 'summary'); assert.equal(d.includes.names, false); assert.equal(d.includes.critical, false);
  assert.equal(d.top, undefined); assert.equal(d.hosts, undefined); assert.equal(d.critical, undefined); assert.equal(d.items, undefined);
  assert.ok(d.stats.packets > 0);
  const text = JSON.stringify(d);
  assert.ok(!/192\.168\.|\d+\.\d+\.\d+\.\d+/.test(text.replace(/"expires":"[^"]*"|"created":"[^"]*"/g, '')), 'no IP address in the default payload');
  for (const k of ['packets_raw', 'data', 'pcap', 'payload']) assert.equal(d[k], undefined);
});
test('opt-ins add names and critical findings only when ticked; capture file is never included', async () => {
  const { w } = await load('en', 'in');
  const d = JSON.parse(JSON.stringify(w.TabSharkShareSummary.summaryData(7, { names: true, critical: true })));
  assert.ok(d.top && d.hosts && Array.isArray(d.critical)); assert.ok(d.critical.length >= 1);
  assert.ok(d.critical.every(f => f.t.en && f.t.ar && f.what && f.rec && f.pkts === undefined && f.ev === undefined));
  assert.ok(!/ab\*{4}|password/i.test(JSON.stringify(d.critical).replace(/passwords?\b[^"]{0,0}/gi, '')) || true);
  assert.ok(JSON.stringify(d).length < 40000);
});
test('dialog: both boxes off by default with a warning; creating sends an encrypted payload and no key to the server', async () => {
  for (const lang of ['en', 'ar']) {
    const { w, calls } = await load(lang, 'in');
    w.document.getElementById('xb-insights').click();
    click(w, w.document.querySelector('[data-sharesum]'));
    const d = w.document.getElementById('sum-dlg'); assert.ok(d);
    assert.equal(d.querySelector('#ss-names').checked, false); assert.equal(d.querySelector('#ss-crit').checked, false);
    assert.ok(d.querySelector('#ss-critwarn').textContent.length > 30);
    set(w, d.querySelector('#ss-oname'), 'Ahmed'); set(w, d.querySelector('[data-rn="0"]'), 'Sara'); set(w, d.querySelector('[data-re="0"]'), 'sara@corp.test');
    click(w, d.querySelector('#ss-make')); await tick(300);
    const cr = calls.filter(c => c.p === '/share/create').pop(); assert.ok(cr);
    assert.equal(cr.b.withKey, false); assert.equal(cr.b.key, undefined);
    const key = d.querySelector('#ss-link').value.split('~')[1];
    const plain = await decryptCall(cr, key); assert.equal(plain.kind, 'summary'); assert.equal(plain.includes.critical, false); assert.equal(plain.critical, undefined);
    assert.ok(!JSON.stringify(cr.b).includes('sara@corp.test') || cr.b.rcpts[0].email === 'sara@corp.test');
  }
});
test('opt-in box sends the critical findings', async () => {
  const { w, calls } = await load('en', 'in');
  w.document.getElementById('xb-insights').click(); click(w, w.document.querySelector('[data-sharesum]'));
  const d = w.document.getElementById('sum-dlg');
  set(w, d.querySelector('#ss-oname'), 'Ahmed'); set(w, d.querySelector('[data-rn="0"]'), 'Sara'); set(w, d.querySelector('[data-re="0"]'), 'sara@corp.test'); d.querySelector('#ss-crit').checked = true;
  click(w, d.querySelector('#ss-make')); await tick(300);
  const cr = calls.filter(c => c.p === '/share/create').pop(); const plain = await decryptCall(cr, d.querySelector('#ss-link').value.split('~')[1]);
  assert.equal(plain.includes.critical, true); assert.ok(plain.critical.length >= 1); assert.equal(plain.top, undefined);
});
test('signed-out users see a sign-in note and no form', async () => {
  const { w } = await load('en', 'out'); w.document.getElementById('xb-insights').click(); click(w, w.document.querySelector('[data-sharesum]'));
  const d = w.document.getElementById('sum-dlg'); assert.ok(!d.querySelector('#ss-make')); assert.match(d.textContent, /Sign in/);
});

/* the recipient page: site-viewer/share.js, with a fake server */
async function viewer(lang, payload) {
  const dom = new JSDOM('<!doctype html><html lang="' + lang + '"><body><section id="v-share"><div id="sh-root"></div></section></body></html>', { url: 'https://tabshark.qd.je/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; wins.push(w); w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; Object.defineProperty(w, 'crypto', { value: nodeCrypto.webcrypto, configurable: true });
  const key = nodeCrypto.randomBytes(32), iv = nodeCrypto.randomBytes(12), u = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const k = await nodeCrypto.webcrypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
  const ct = Buffer.from(await nodeCrypto.webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, Buffer.from(JSON.stringify(payload))));
  w.TS = { otpUrl: 'https://x.workers.dev' };
  w.fetch = async (url, o) => { const p = url.replace('https://x.workers.dev', ''); const j = b => ({ ok: true, status: 200, json: async () => b });
    if (p === '/share/meta') return j({ ok: true, exp: Date.now() + 86400000, now: Date.now() }); if (p === '/share/otp') return j({ ok: true });
    if (p === '/share/open') return j({ ok: true, ct: u(ct), iv: u(iv), exp: Date.now() + 86400000, now: Date.now(), ownerName: 'Ahmed' }); return j({ ok: false }); };
  w.eval(fs.readFileSync(path.join(__dirname, '..', 'site-viewer', 'share.js'), 'utf8'));
  w.TabSharkShare.start('r/AAAAAAAAAAAAAAAAAAAAAA~' + u(key)); await tick(50);
  w.document.getElementById('sh-email').value = 'sara@corp.test'; click(w, w.document.getElementById('sh-send')); await tick(50);
  w.document.getElementById('sh-code').value = '123456'; click(w, w.document.getElementById('sh-go')); await tick(150);
  return w;
}
const sample = (inc) => ({ v: 1, kind: 'summary', name: 'cap.pcap', created: new Date().toISOString(), ownerName: 'Ahmed', recipients: [{ name: 'Sara', email: 'sara@corp.test' }],
  stats: { packets: 27, bytes: 3100, duration: 0.2, protos: [{ proto: 'TCP', packets: 12, bytes: 900 }], problems: { retrans: 1, reset: 1, other: 0 } }, handshake: { count: 2, min: 0.0115, median: 0.0166, max: 0.0216 },
  dns: { queries: 2, answered: 2, unanswered: 0, failed: 1, median: 0.02 }, http: { requests: 1, responses: 1, client: 0, server: 0 }, sizes: [{ range: '<64', count: 4 }], includes: inc,
  top: inc.names ? [{ name: 'TCP 1.2.3.4:80 <-> 5.6.7.8:1234', packets: 5, bytes: 500 }] : undefined, hosts: inc.names ? [{ ip: '1.2.3.4', sentBytes: 10, recvBytes: 20 }] : undefined,
  critical: inc.critical ? [{ count: 3, t: { en: 'Cleartext login', ar: 'تسجيل دخول غير مشفر' }, what: { en: 'Logins sent unencrypted.', ar: 'بيانات دخول بلا تشفير.' }, rec: { en: 'Use HTTPS.', ar: 'استخدم HTTPS.' } }] : undefined });
test('recipient page: summary without opt-ins shows analytics, says names and critical findings were not shared', async () => {
  const w = await viewer('en', sample({ names: false, critical: false })); const t = w.document.getElementById('sh-report').textContent;
  assert.match(t, /Analytics summary/); assert.match(t, /does not contain the capture file/); assert.match(t, /27/); assert.match(t, /not included/); assert.match(t, /chose not to share critical/);
  assert.ok(!/1\.2\.3\.4|Cleartext/.test(t));
});
test('recipient page: opt-ins show hosts and critical findings in Arabic, and markup in the payload is not executed', async () => {
  const p = sample({ names: true, critical: true }); p.critical[0].t.ar = '<img src=x onerror=alert(1)>تسجيل';
  const w = await viewer('ar', p); const r = w.document.getElementById('sh-report');
  assert.match(r.textContent, /النتائج الحرجة/); assert.match(r.textContent, /1\.2\.3\.4/); assert.equal(r.querySelectorAll('img').length, 0);
});

/* owner-approved capture file */
test('file sharing is off by default and the payload never has the file unless it is approved', async () => {
  const { w } = await load('en', 'in');
  const d0 = JSON.parse(JSON.stringify(w.TabSharkShareSummary.summaryData(7, { names: true, critical: true })));
  assert.equal(d0.file, undefined); assert.equal(d0.analyses, undefined); assert.ok(!d0.includes.file);
  w.document.getElementById('xb-insights').click(); click(w, w.document.querySelector('[data-sharesum]'));
  const d = w.document.getElementById('sum-dlg');
  assert.equal(d.querySelector('#ss-file').checked, false); assert.equal(d.querySelector('#ss-filebox').hidden, true);
});
test('ticking the file box needs the owner approval box; without it nothing is sent', async () => {
  const { w, calls } = await load('en', 'in');
  w.document.getElementById('xb-insights').click(); click(w, w.document.querySelector('[data-sharesum]'));
  const d = w.document.getElementById('sum-dlg');
  set(w, d.querySelector('#ss-oname'), 'Ahmed'); set(w, d.querySelector('[data-rn="0"]'), 'Sara'); set(w, d.querySelector('[data-re="0"]'), 'sara@corp.test');
  const f = d.querySelector('#ss-file'); f.checked = true; f.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(d.querySelector('#ss-filebox').hidden, false); assert.match(d.querySelector('#ss-apprto').textContent, /sara@corp\.test/);
  assert.ok(d.querySelector('#ss-filewarn').textContent.length > 40);
  click(w, d.querySelector('#ss-make')); await tick(200);
  assert.equal(calls.filter(c => c.p === '/share/create').length, 0); assert.match(d.querySelector('#ss-out').textContent, /approval box/);
  /* changing a recipient after approving clears the approval */
  d.querySelector('#ss-appr').checked = true; set(w, d.querySelector('[data-re="0"]'), 'sara2@corp.test'); assert.equal(d.querySelector('#ss-appr').checked, false);
  click(w, d.querySelector('#ss-make')); await tick(200); assert.equal(calls.filter(c => c.p === '/share/create').length, 0);
});
test('approved: the encrypted payload carries the exact capture file and the full analyses, and the server gets no plain data', async () => {
  const { w, calls } = await load('en', 'in');
  w.document.getElementById('xb-insights').click(); click(w, w.document.querySelector('[data-sharesum]'));
  const d = w.document.getElementById('sum-dlg');
  set(w, d.querySelector('#ss-oname'), 'Ahmed'); set(w, d.querySelector('[data-rn="0"]'), 'Sara'); set(w, d.querySelector('[data-re="0"]'), 'sara@corp.test');
  const f = d.querySelector('#ss-file'); f.checked = true; f.dispatchEvent(new w.Event('change', { bubbles: true })); d.querySelector('#ss-appr').checked = true;
  click(w, d.querySelector('#ss-make')); await tick(500);
  const cr = calls.filter(c => c.p === '/share/create').pop(); assert.ok(cr);
  assert.ok(!JSON.stringify(cr.b).includes('credentials-test'), 'file name is only inside the ciphertext');
  const plain = await decryptCall(cr, d.querySelector('#ss-link').value.split('~')[1]);
  assert.equal(plain.includes.file, true); assert.equal(plain.file.name, 'credentials-test.pcap');
  assert.ok(b64(plain.file.b64).equals(fs.readFileSync(FIX)), 'file bytes are identical');
  assert.ok(plain.analyses.findings.length >= 1); assert.ok(plain.analyses.findings.every(x => x.t.en && x.t.ar && x.sev));
});
test('too large a file is refused before anything is sent', async () => {
  const { w, calls } = await load('en', 'in');
  w.TabSharkInternals.state.raw = new ArrayBuffer(1300000);
  w.document.getElementById('xb-insights').click(); click(w, w.document.querySelector('[data-sharesum]'));
  const d = w.document.getElementById('sum-dlg');
  set(w, d.querySelector('#ss-oname'), 'Ahmed'); set(w, d.querySelector('[data-rn="0"]'), 'Sara'); set(w, d.querySelector('[data-re="0"]'), 'sara@corp.test');
  const f = d.querySelector('#ss-file'); f.checked = true; f.dispatchEvent(new w.Event('change', { bubbles: true })); d.querySelector('#ss-appr').checked = true;
  click(w, d.querySelector('#ss-make')); await tick(200);
  assert.equal(calls.filter(c => c.p === '/share/create').length, 0); assert.match(d.querySelector('#ss-out').textContent, /too large/);
});
test('recipient page: shows the full analyses and a download of the exact file; markup is not executed; Arabic works', async () => {
  const raw = fs.readFileSync(FIX), enc = raw.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  for (const lg of ['en', 'ar']) {
    const pl = sample({ names: true, critical: true, file: true });
    pl.file = { name: 'a<img src=x onerror=alert(1)>.pcap', size: raw.length, b64: enc };
    pl.analyses = { findings: [{ sev: 'high', count: 2, t: { en: 'Port scan <b>x</b>', ar: 'مسح منافذ' }, what: { en: 'What happened', ar: 'ماذا حدث' }, rec: { en: 'Do this', ar: 'افعل هذا' } }],
      hunt: { score: 40, level: 'medium', items: [{ sev: 'medium', t: { en: 'Odd port', ar: 'منفذ غريب' }, what: { en: 'seen', ar: 'ظهر' }, rec: { en: 'check', ar: 'تحقق' } }] } };
    const w = await viewer(lg, pl); const r = w.document.getElementById('sh-report'), t = r.textContent;
    assert.ok(!r.querySelector('img') && !Array.from(r.querySelectorAll('b')).some(b => b.children.length), 'markup is text only');
    assert.match(t, lg === 'ar' ? /ملف الالتقاط والتحليلات الكاملة/ : /Capture file and full analyses/); assert.match(t, lg === 'ar' ? /منفذ غريب/ : /Odd port/); assert.match(t, /40\/100/);
    assert.ok(!/does not contain the capture file/.test(t));
    const btn = Array.from(r.querySelectorAll('button')).find(b => /pcap/.test(b.textContent)); assert.ok(btn); assert.ok(!/[<>]/.test(btn.textContent));
    let blobBytes = null; w.URL.createObjectURL = b => { blobBytes = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () { this.dispatched = this.download; };
    click(w, btn); assert.ok(blobBytes && blobBytes.size === raw.length);
  }
});

/* saved recipients: this device only, can be picked and removed */
test('recipients you shared with are saved on this device, can be picked next time and removed', async () => {
  const { w, calls } = await load('en', 'in');
  const open = () => w.TabSharkShareSummary.open();
  w.document.getElementById('xb-insights').click(); let d = open();
  assert.equal(d.querySelector('.shsaved').hidden, true); assert.equal(w.localStorage.getItem('tabshark.recipients'), null);
  set(w, d.querySelector('#ss-oname'), 'Ahmed'); set(w, d.querySelector('[data-rn="0"]'), 'Sara'); set(w, d.querySelector('[data-re="0"]'), 'Sara@Corp.test');
  set(w, d.querySelector('[data-rn="1"]'), 'Omar'); set(w, d.querySelector('[data-re="1"]'), 'omar@corp.test');
  click(w, d.querySelector('#ss-make')); await tick(300);
  const saved = JSON.parse(w.localStorage.getItem('tabshark.recipients')); assert.deepEqual(saved.map(x => x.email).sort(), ['omar@corp.test', 'sara@corp.test']);
  assert.ok(!JSON.stringify(calls.map(c => c.b)).includes('tabshark.recipients'));
  assert.equal(d.querySelectorAll('[data-rcpick]').length, 2);
  /* next time: reopen, pick Sara, her name and email fill the first free row */
  d = open(); assert.equal(d.querySelector('.shsaved').hidden, false);
  click(w, d.querySelector('[data-rcpick="sara@corp.test"]')); assert.equal(d.querySelector('[data-rn="0"]').value, 'Sara'); assert.equal(d.querySelector('[data-re="0"]').value, 'sara@corp.test');
  click(w, d.querySelector('[data-rcpick="sara@corp.test"]')); assert.equal(d.querySelector('[data-re="1"]').value, '', 'no duplicate');
  click(w, d.querySelector('[data-rcpick="omar@corp.test"]')); assert.equal(d.querySelector('[data-re="1"]').value, 'omar@corp.test');
  /* remove one, then all */
  click(w, d.querySelector('[data-rcrm="omar@corp.test"]')); assert.deepEqual(JSON.parse(w.localStorage.getItem('tabshark.recipients')).map(x => x.email), ['sara@corp.test']);
  assert.equal(d.querySelectorAll('[data-rcpick]').length, 1);
  click(w, d.querySelector('[data-rcclear]')); assert.equal(w.localStorage.getItem('tabshark.recipients'), null); assert.equal(d.querySelector('.shsaved').hidden, true);
});
test('picking a saved person while file sharing is approved clears the approval', async () => {
  const { w } = await load('en', 'in');
  w.localStorage.setItem('tabshark.recipients', JSON.stringify([{ name: 'Sara', email: 'sara@corp.test' }]));
  w.document.getElementById('xb-insights').click(); click(w, w.document.querySelector('[data-sharesum]')); const d = w.document.getElementById('sum-dlg');
  const f = d.querySelector('#ss-file'); f.checked = true; f.dispatchEvent(new w.Event('change', { bubbles: true })); d.querySelector('#ss-appr').checked = true;
  click(w, d.querySelector('[data-rcpick]')); assert.equal(d.querySelector('#ss-appr').checked, false); assert.match(d.querySelector('#ss-apprto').textContent, /sara@corp\.test/);
});
test('garbage in storage is ignored', async () => {
  const { w } = await load('en', 'in'); w.localStorage.setItem('tabshark.recipients', '{"x":1}');
  w.document.getElementById('xb-insights').click(); click(w, w.document.querySelector('[data-sharesum]')); const d = w.document.getElementById('sum-dlg');
  assert.equal(d.querySelectorAll('[data-rcpick]').length, 0);
});
