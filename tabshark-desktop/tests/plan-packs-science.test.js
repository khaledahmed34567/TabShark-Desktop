'use strict';
/* The science bench, pack-science.js, on a made-up capture whose answers are known: a link of 20 Mbit/s, a round trip of 40 ms,
   60 lost segments, a beat every 30 s, a service that goes from about 34 ms to about 104 ms at second 300, and a DNS server that fails 8 of 225. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src'), read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8'), tick = (ms) => new Promise((r) => setTimeout(r, ms));
const FILES = ['app.js', 'toolkit.js', 'kit.js', 'extras.js', 'findings.js', 'hunt.js', 'plan-tools.js', 'science.js', 'pack-science.js', 'plan.js'];
const PAID = ['sciencehub', 'timedist', 'rhythm', 'changepoint'], SCI = ['tcpmodel', 'seqgraph', 'burstscale', 'narrowlink'], PRO = ['abtest', 'fairshare', 'linksize'], TEAM = ['controlchart', 'errorbudget', 'sciencereport'], ALL = [...PAID, ...SCI, ...PRO, ...TEAM];
const PCAP = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures/science.pcap.gz')));
const ent = (plan, open) => ({ ok: true, plan, plan_name: plan, capabilities: { captures_per_day: 5 }, limits: { app: { plan_tools: [...ALL, 'github'].map((id) => ({ id, open: open.includes(id) })) } } });
async function boot(o = {}) {
  const ar = o.lang === 'ar', saved = [], html = read('index.html').replace(/<script[^>]*\bsrc="[^"]+"[^>]*><\/script>/g, '').replace(/<html lang="en">/, `<html lang="${ar ? 'ar' : 'en'}"${ar ? ' class="ar"' : ''}>`);
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.ResizeObserver = class { observe() {} disconnect() {} }; w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {}; w.localStorage.setItem('tabshark.lang', o.lang || 'en'); w.fetch = () => Promise.reject(new Error('blocked')); Object.defineProperty(w, 'crypto', { value: require('node:crypto').webcrypto, configurable: true });
    w.Blob = class { constructor(p) { this.text = p.join(''); this.parts = p; } }; w.URL.createObjectURL = (b) => { saved.push(b.text); saved.parts = b.parts; return 'blob:x'; }; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () { saved.name = this.download; };
  } });
  const w = dom.window; w.TabSharkAccount = { session: () => ({ uid: 'u1' }), entitlements: async () => o.plan || ent('all', ALL), isVerified: () => true };
  delete w.MutationObserver; w.MutationObserver = undefined; for (const f of FILES) w.eval(read(f));
  await tick(30); if (o.sample) await w.TabSharkApp.loadSample(); else await w.TabSharkApp.loadBuffer(new Uint8Array(PCAP).buffer, 'monday.pcap');
  const T = w.TabSharkPlanTools, D = w.document, host = (id) => D.querySelector(`[data-pt="${id}"]`);
  return { w, D, T, saved, host, t: T.tools, P: w.TabSharkInternals.state.packets, open: (id) => { w.TabSharkToolbox.open(id); return host(id); }, press: (id, act) => D.querySelector(`[data-pt="${id}"] [data-pa="${id}:${act}"]`).click(), set: (id, k, v) => { D.querySelector(`[data-pt="${id}"] [data-f-key="${k}"]`).value = v; } };
}
const said = (x, id) => x.host(id).querySelector('.sc-v').textContent;

test('every tool draws in both languages, with no hole in the text', async () => {
  for (const lang of ['en', 'ar']) {
    const x = await boot({ lang });
    for (const id of ALL) { const h = x.open(id); assert.ok(h, id); assert.doesNotMatch(h.textContent + h.innerHTML, /undefined|NaN|\[object|Infinity|\{\d\}/, lang + ' ' + id); if (id !== 'sciencehub') assert.ok(id === 'sciencereport' || h.querySelector('.sc-how'), id); }
    assert.equal(x.open('sciencehub').querySelectorAll('.sc-hub li').length, 12); assert.equal(x.host('sciencehub').querySelectorAll('.shut').length, 0); x.w.close();
  }
});
test('the answers are the ones the capture was made with', async () => {
  const x = await boot(), S = (id) => (x.open(id), said(x, id));
  assert.match(S('rhythm'), /192\.168\.1\.12 calls 185\.7\.7\.7 UDP 8443 every (29\.\d+|30(\.\d)?) s/);
  assert.match(S('changepoint'), /from 34 ms to 104 ms at second 300/);
  assert.match(S('seqgraph'), /60 segments sent again/); assert.match(S('narrowlink'), /about 20 Mbit\/s/);
  assert.match(S('abtest'), /slower by about 69\.\d ms/); assert.match(S('fairshare'), /192\.168\.1\.10 moved 97%/);
  assert.match(S('errorbudget'), /1 of 2.*192\.168\.1\.1 DNS, where 8 of 225/); assert.match(S('controlchart'), /93\.184\.9\.9:443 did not hold still/);
  assert.match(x.open('tcpmodel').textContent, /beside the receiver/); assert.match(x.host('tcpmodel').textContent, /Round trip40 ms/); x.w.close();
});
test('a promise of 90% is not broken, and one that is no number falls back', async () => {
  const x = await boot(); x.open('errorbudget'); x.set('errorbudget', 'g', '90'); x.press('errorbudget', 'go'); assert.match(said(x, 'errorbudget'), /No service is proven to break 90%/);
  x.set('errorbudget', 'g', 'abc'); x.press('errorbudget', 'go'); assert.match(said(x, 'errorbudget'), /99\.9%/); x.w.close();
});
test('kept limits and kept times are used by the next capture, and hold no address of a device', async () => {
  const x = await boot(); x.open('controlchart'); x.press('controlchart', 'keep'); assert.match(x.host('controlchart').textContent, /limits kept from "monday"/); x.press('controlchart', 'drop'); assert.doesNotMatch(x.host('controlchart').textContent, /limits kept from/);
  x.open('abtest'); x.set('abtest', 'nm', '<b>before</b>'); x.press('abtest', 'keep'); const kept = x.w.localStorage.getItem('tabshark.samples.v1'); assert.equal(JSON.parse(kept)[0].v.length, 401); assert.doesNotMatch(kept, /192\.168/);
  assert.match(said(x, 'abtest'), /No proven difference/); assert.equal(x.host('abtest').querySelectorAll('.sc-c b b, td b').length, 0); x.press('abtest', 'drop'); assert.equal(x.w.localStorage.getItem('tabshark.samples.v1'), '[]'); x.w.close();
});
test('the report holds every result, the fingerprint of the file, and nothing that runs or loads', async () => {
  for (const lang of ['en', 'ar']) {
    const x = await boot({ lang }); x.open('sciencereport'); x.set('sciencereport', 'who', '<img src=x>'); x.press('sciencereport', 'make'); await tick(300);
    const h = x.saved[0]; assert.match(x.saved.name, /-science\.html$/); assert.ok(h.includes(require('node:crypto').createHash('sha256').update(PCAP).digest('hex'))); assert.equal((h.match(/<h2>\d+\. /g) || []).length, 12);
    assert.ok((h.match(/<svg/g) || []).length === 9); assert.doesNotMatch(h, /<script|<button|<img src=x|undefined|NaN|\[object/); x.w.close();
  }
});
test('a small capture is told it is small, and a shut tool never runs', async () => {
  const x = await boot({ sample: true }); for (const id of ALL) { const h = x.open(id); assert.ok(h, id); assert.doesNotMatch(h.textContent, /undefined|NaN|Infinity/, id); } x.open('burstscale'); assert.match(said(x, 'burstscale'), /Too little to go on/); x.w.close();
  const y = await boot({ plan: ent('basic', PAID) }); assert.equal(y.open('sciencehub').querySelectorAll('.shut').length, 9);
  for (const id of [...SCI, ...PRO, ...TEAM]) { y.w.TabSharkToolbox.open(id); assert.equal(y.D.querySelectorAll('.sc-c, .sc-v').length, 0, id); assert.match(y.D.querySelector('#xtoolbox').textContent, SCI.includes(id) ? /Pro and the student pass/ : PRO.includes(id) ? /Pro/ : /compan/i, id); } y.w.close();
});
