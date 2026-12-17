'use strict';
/* Every interactive control in the app, pressed, with the effect recorded.
   The question each press has to answer: did something happen that the label promised?

   A control passes when pressing it changes something observable: a dialog opens, a view changes,
   a message appears, a request goes out, a download starts, an aria or disabled state flips, the
   focused element moves somewhere real. It fails when nothing at all happens.

   Usage: node scripts/audit-controls.cjs [--json]
*/
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const SRC = path.join(__dirname, '..', 'src');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

const SEL = 'button, a[href], input, select, textarea, [role="button"], [role="tab"], [tabindex]:not([tabindex="-1"])';

let CURRENT = '(none)';
const CRASHES = [];
process.on('uncaughtException', (e) => { CRASHES.push({ control: CURRENT, error: String((e && e.message) || e), code: e && e.code }); });
process.on('unhandledRejection', (e) => { CRASHES.push({ control: CURRENT, error: String((e && e.message) || e), code: e && e.code }); });

function boot(opts = {}) {
  const calls = [];
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, {
    url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    virtualConsole: new (require('jsdom').VirtualConsole)(),
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.localStorage.setItem('tabshark.lang', opts.lang || 'en');
      w.localStorage.setItem('tabshark.seen', '1');
      w.URL.createObjectURL = () => { calls.push('download'); return 'blob:x'; };
      w.URL.revokeObjectURL = () => {};
      w.confirm = () => true;
      w.alert = () => {};
      w.print = () => { calls.push('print'); };
      w.open = () => { calls.push('window.open'); return { focus() {}, close() {} }; };
      w.fetch = async (url, o = {}) => {
        calls.push(String(url));
        if (opts.offline) throw new TypeError('network');
        return { ok: true, status: 200, json: async () => ({ ok: true, users: [], items: [] }), text: async () => '' };
      };
    }
  });
  const w = dom.window;
  if (opts.session) {
    w.localStorage.setItem('ts.session', JSON.stringify({ uid: 'u0', email: 'me@example.com', refreshToken: 'RT' }));
    w.localStorage.setItem('ts.device', 'd0123456789abcdef0123456789abcdef');
    w.localStorage.setItem('ts.devtok.u0', 'DEVTOK');
  }
  const srcs = [...read('index.html').matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1].split('?')[0]);
  for (const f of srcs) { try { w.eval(read(f)); } catch (e) { /* a pack that needs a document part the harness lacks */ } }
  return { w, calls };
}

const sig = (w, calls) => {
  const d = w.document;
  const dialogs = [...d.querySelectorAll('[class*="dlg"], [role="dialog"], .modal')]
    .filter((e) => e.offsetParent !== null || e.isConnected).map((e) => (e.id || e.className) + ':' + e.textContent.length);
  return JSON.stringify({
    body: d.body.textContent.length,
    dialogs,
    views: [...d.querySelectorAll('section[id], .view')].map((s) => s.id + ':' + (s.hidden ? 'h' : 'v') + ':' + s.textContent.length),
    msgs: [...d.querySelectorAll('.xmsg, .toast, [role="status"], [role="alert"]')].map((e) => e.textContent),
    active: d.activeElement && (d.activeElement.id || d.activeElement.className || d.activeElement.tagName),
    calls: calls.length
  });
};


/* controls that correctly do nothing in a given state */
function SKIP(el, opts) {
  const id = el.id || '';
  const label = (el.getAttribute('aria-label') || el.textContent || '').trim();
  const empty = !opts.capture;
  if (empty) {
    /* everything that acts on a capture that is not loaded */
    if (/^(xb-stats|xb-pdf|xb-goto|xb-nextmark|xb-prob|xb-copyhex|tree-expand|tree-collapse|find-prev|find-next|step-prev|step-next|btn-pdf|btn-export)/.test(id)) return true;
    if (/^(TCP|UDP|DNS|HTTP|TLS|ICMP|ARP|SYN)$/.test(label)) return true;
    if (/أخطاء|Errors/.test(label)) return true;
  }
  /* file inputs open a native picker; the click cannot be observed here */
  if (el.tagName === 'INPUT' && el.type === 'file') return true;
  /* a tool button needs the tools view open; pressing it in the list is not the promise it makes */
  if (el.closest && el.closest('#toolbox, .toolbox, #tools')) return true;
  return false;
}

/* jsdom has no layout, so visibility is decided the way a person sees it: no hidden attribute on the element or any
   ancestor, and no display:none in the inline or computed style. A control inside a closed dialog is not on screen
   and pressing it proves nothing. */
function isVisible(el, w) {
  let n = el;
  while (n && n.nodeType === 1) {
    if (n.hasAttribute && n.hasAttribute('hidden')) return false;
    const st = n.style && n.style.display;
    if (st === 'none') return false;
    try { const cs = w.getComputedStyle(n); if (cs && cs.display === 'none') return false; } catch (e) { /* none */ }
    n = n.parentElement;
  }
  return true;
}

function labelOf(el) {
  const d = el.ownerDocument;
  const txt = (el.getAttribute('aria-label') || el.textContent || el.value || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const id = el.id ? '#' + el.id : '';
  return (el.tagName.toLowerCase() + id + (txt ? ' "' + txt + '"' : ''));
}

async function auditState(name, opts) {
  const { w, calls } = boot(opts);
  await tick(120);
  const d = w.document;
  if (opts.capture) {
    /* the real loader, the same one the app uses for a file the person opens */
    const buf = fs.readFileSync(path.join(__dirname, '..', 'tests', 'fixtures', 'credentials-test.pcap'));
    try { await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'audit.pcap'); } catch (e) { /* the audit still runs on the empty state */ }
    for (let i = 0; i < 60 && !(w.TabSharkInternals && w.TabSharkInternals.state.packets.length); i++) await tick(50);
    await tick(200);
  }
  /* reach the states that need a click to exist: open every dialog the app offers from its top bar */
  const results = [];
  const seen = new Set();

  async function press(container) {
    const els = [...container.querySelectorAll(SEL)].filter((e) => !e.disabled && isVisible(e, w));
    for (const el of els) {
      const key = labelOf(el) + '|' + (el.parentElement && el.parentElement.className);
      if (seen.has(key)) continue;
      seen.add(key);
      /* A control whose label promises nothing to do in this state is not a failure: find-next with no results,
         a protocol filter with no packets, a tool that needs a capture. Those are skipped, not listed. */
      if (SKIP(el, opts)) { seen.add(key); continue; }
      const before = sig(w, calls);
      CURRENT = labelOf(el);
      let threw = null;
      try { el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); }
      catch (e) { threw = e.message; }
      await tick(8);
      const after = sig(w, calls);
      const changed = before !== after;
      results.push({ state: name, control: labelOf(el), changed, threw });
      /* a dialog that opened gets audited too, then closed so the next press starts from the same place */
      const opened = [...d.querySelectorAll('[class*="dlg"], [role="dialog"]')].filter((x) => !seen.has('dlg:' + (x.id || x.className)));
      for (const dl of opened) {
        seen.add('dlg:' + (dl.id || dl.className));
        await press(dl);
        const close = dl.querySelector('[aria-label*="lose"], .xclose, [id$="close"]');
        if (close) close.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
        else if (dl.parentNode) dl.parentNode.removeChild(dl);
        await tick(20);
      }
    }
  }

  await press(d.body);
  w.close();
  return results;
}

(async () => {
  const which = (process.argv.find((a) => a.startsWith('--state=')) || '').split('=')[1] || 'all';
  const STATES = {
    out: ['signed out, empty', {}],
    in: ['signed in, empty', { session: true }],
    ar: ['signed out, Arabic', { lang: 'ar' }],
    arin: ['signed in, Arabic', { lang: 'ar', session: true }],
    offline: ['signed in, backend unreachable', { session: true, offline: true }],
    loaded: ['signed in, capture loaded', { session: true, capture: true }],
    loadedout: ['signed out, capture loaded', { capture: true }]
  };
  const out = [];
  const list = which === 'all' ? Object.values(STATES) : [STATES[which] || STATES.out];
  for (const [name, opts] of list) out.push(...await auditState(name, opts));
  const dead = out.filter((r) => !r.changed && !r.threw);
  const threw = out.filter((r) => r.threw);
  if (CRASHES.length) { console.log('uncaught errors while pressing: ' + CRASHES.length); for (const c of CRASHES.slice(0, 30)) console.log('  ' + c.control + ' -> ' + c.error + (c.code ? ' [' + c.code + ']' : '')); }
  if (process.argv.includes('--json')) {
    fs.writeFileSync('/tmp/audit.json', JSON.stringify({ total: out.length, dead, threw }, null, 1));
    console.log(JSON.stringify({ total: out.length, dead: dead.length, threw: threw.length }));
  } else {
    console.log('controls pressed: ' + out.length);
    console.log('no effect: ' + dead.length);
    for (const r of dead) console.log('  [' + r.state + '] ' + r.control);
    console.log('threw: ' + threw.length);
    for (const r of threw) console.log('  [' + r.state + '] ' + r.control + ' -> ' + r.threw);
  }
})();
