'use strict';
/* A locked feature sends a person to the plan family that actually offers it. The student pass is
   not sold on the app-plans page, so "See the plans" under the lab lock would land a student on a
   page that cannot give them the pass. plan.js is loaded with a fake page so the link is testable. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'plan.js'), 'utf8');
const APP_PLANS = 'https://tabshark.cv/pricing';
const STUDENT = 'https://api-v1.tabshark.cv/students';

function load(opts) {
  const opened = [];
  let clickHandler = null;
  const doc = {
    readyState: 'complete',
    documentElement: { classList: { contains: () => false }, lang: 'en' },
    body: {},
    addEventListener: (ev, fn) => { if (ev === 'click') clickHandler = fn; },
    getElementById: () => null,
  };
  const tools = [
    { id: 'comparecaps', out: () => 'COMPARE RAN' },
    { id: 'guidedwalk', out: () => 'LAB RAN' },
    { id: 'fileinfo', out: () => 'REAL' },
  ];
  const TB = { tools, register: (x) => { tools.push(x); } };
  const win = {
    document: doc,
    TabSharkToolbox: TB,
    TabSharkAccount: { entitlements: opts.entitlements },
    tabshark: { openExternal: (u) => opened.push(u) },
    open: (u) => opened.push(u),
  };
  const store = {};
  const storage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
  new Function('window', 'document', 'localStorage', 'MutationObserver', SRC)(win, doc, storage, undefined);
  const click = (value) => {
    assert.ok(clickHandler, 'a click handler is installed');
    const btn = { getAttribute: () => value };
    clickHandler({ preventDefault() {}, target: { closest: (sel) => (sel === '[data-ts-upgrade]' ? btn : null) } });
  };
  return new Promise((res) => setTimeout(() => res({ plan: win.TabSharkPlan, tools, click, opened }), 25));
}

const tool = (r, id) => r.tools.filter((x) => x.id === id)[0];

test('the lab lock offers the student pass, and the button opens the student page', async () => {
  const r = await load({ entitlements: () => Promise.resolve({
    ok: true, plan: 'basic', plan_name: 'Plus', capabilities: { compare: false, lab: false } }) });
  const html = tool(r, 'guidedwalk').out({});
  assert.ok(/Lab mode comes with the student pass/.test(html), 'names the student pass');
  assert.ok(/data-ts-upgrade="lab"/.test(html), 'the button carries the family');
  assert.ok(/See the student pass/.test(html), 'the button says what it opens');
  r.click('lab');
  assert.deepStrictEqual(r.opened, [STUDENT]);
});

test('the compare lock offers Pro, and the button opens the app-plans page', async () => {
  const r = await load({ entitlements: () => Promise.resolve({
    ok: true, plan: 'basic', plan_name: 'Plus', capabilities: { compare: false, lab: false } }) });
  const html = tool(r, 'comparecaps').out({});
  assert.ok(/Compare is on the Pro plan/.test(html), 'names Pro');
  assert.ok(/data-ts-upgrade="compare"/.test(html), 'the button carries the family');
  assert.ok(/See the plans/.test(html), 'the ordinary plans wording');
  r.click('compare');
  assert.deepStrictEqual(r.opened, [APP_PLANS + '?need=pro&from=app']);
});

test('a free account still goes to the app plans, where the app plans are', async () => {
  const r = await load({ entitlements: () => Promise.resolve({ ok: true, plan: 'free', plan_name: 'Free' }) });
  const html = tool(r, 'fileinfo').out({});
  assert.ok(/on a paid plan/.test(html));
  assert.ok(/data-ts-upgrade="1"/.test(html));
  r.click('1');
  assert.deepStrictEqual(r.opened, [APP_PLANS]);
});
