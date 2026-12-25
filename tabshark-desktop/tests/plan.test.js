'use strict';
/* Plans in the app: the gate reads one field, never tells a person they are on Free before the app
   knows, never takes a plan away on a failed call, and cannot be slipped past by a tool registered
   after boot. plan.js is loaded with a fake page and a fake toolbox so the rules are testable. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'plan.js'), 'utf8');

function load(opts) {
  const store = Object.assign({}, (opts && opts.store) || {});
  const doc = {
    readyState: 'complete',
    documentElement: { classList: { contains: () => false }, lang: 'en' },
    body: {},
    addEventListener: () => {},
    getElementById: () => null,
  };
  const tools = (opts && opts.tools ? opts.tools : [{ id: 'fileinfo', out: () => 'REAL' }]).map((t) => Object.assign({}, t));
  const TB = { tools, register: (x) => { tools.push(x); } };
  const win = { document: doc, TabSharkToolbox: TB, TabSharkAccount: { entitlements: opts.entitlements } };
  const storage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
  new Function('window', 'document', 'localStorage', 'MutationObserver', SRC)(win, doc, storage, undefined);
  return new Promise((res) => setTimeout(() => res({ plan: win.TabSharkPlan, tools, TB, store }), 25));
}

const kind = (html) => (/Checking your plan/.test(html) ? 'checking'
  : /could not be checked/.test(html) ? 'error'
  : /on a paid plan/.test(html) ? 'locked' : 'ran');

test('a slow answer shows checking, never Free and never an upsell', async () => {
  const r = await load({ entitlements: () => new Promise(() => {}) });
  assert.strictEqual(kind(r.tools[0].out({})), 'checking');
  assert.strictEqual(r.plan.allows(), false);
  assert.ok(!/data-ts-upgrade/.test(r.tools[0].out({})));
});

test('a paid plan runs the tools and names itself', async () => {
  const r = await load({ entitlements: () => Promise.resolve({ ok: true, plan: 'basic', plan_name: 'Plus' }) });
  assert.strictEqual(kind(r.tools[0].out({})), 'ran');
  assert.strictEqual(r.plan.name(), 'Plus');
});

test('a failed call keeps the plan it already knew', async () => {
  const store = { 'tabshark.plan.v1': JSON.stringify({ plan: 'basic', name: 'Plus', at: Date.now() - 60000 }) };
  const r = await load({ store, entitlements: () => Promise.reject(new Error('offline')) });
  assert.strictEqual(kind(r.tools[0].out({})), 'ran');
  assert.strictEqual(r.plan.name(), 'Plus');
});

test('a remembered plan older than a day is not trusted', async () => {
  const store = { 'tabshark.plan.v1': JSON.stringify({ plan: 'pro', name: 'Pro', at: Date.now() - 25 * 3600 * 1000 }) };
  const r = await load({ store, entitlements: () => Promise.reject(new Error('offline')) });
  assert.strictEqual(kind(r.tools[0].out({})), 'error');
});

test('free locks the tools, names Free, and offers the plans', async () => {
  const r = await load({ entitlements: () => Promise.resolve({ ok: true, plan: 'free', plan_name: 'Free' }) });
  assert.strictEqual(kind(r.tools[0].out({})), 'locked');
  assert.strictEqual(r.plan.name(), 'Free');
  assert.ok(/data-ts-upgrade/.test(r.tools[0].out({})));
});

test('the name shown cannot disagree with the gate', async () => {
  const r = await load({ entitlements: () => Promise.resolve({ ok: true, plan: 'free', plan_name: 'Pro' }) });
  assert.strictEqual(r.plan.allows(), false);
  assert.strictEqual(r.plan.name(), 'Free');
  assert.strictEqual(kind(r.tools[0].out({})), 'locked');
});

test('a tool registered after boot is gated too', async () => {
  const r = await load({ entitlements: () => Promise.resolve({ ok: true, plan: 'free', plan_name: 'Free' }) });
  r.TB.register({ id: 'latetool', out: () => 'REAL LATE' });
  assert.strictEqual(kind(r.TB.tools[r.TB.tools.length - 1].out({})), 'locked');
});

test('a plan that arrives after a refusal opens the same tool', async () => {
  let answer = { ok: true, plan: 'free', plan_name: 'Free' };
  const r = await load({ entitlements: () => Promise.resolve(answer) });
  assert.strictEqual(kind(r.tools[0].out({})), 'locked');
  answer = { ok: true, plan: 'pro', plan_name: 'Pro' };
  await r.plan.refresh(true);
  assert.strictEqual(r.tools[0].out({}), 'REAL');
});
