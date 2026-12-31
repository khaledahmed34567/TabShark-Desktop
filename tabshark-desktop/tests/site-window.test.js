'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
/* site-window.js: which places a link may name, which addresses the window opens, and the same file in both apps. */
const Module = require('node:module'), load = Module._load;
Module._load = function (n, ...r) { return n === 'electron' ? {} : load.call(this, n, ...r); };
const site = require('../site-window.js');
Module._load = load;
test('links: a place is one of ours by name and id, and nothing else', () => {
  const to = { workspace: 'https://workspace.tabshark.cv/', 'workspace/': 'https://workspace.tabshark.cv/', 'workspace/p/pg_mk1a2b3c': 'https://workspace.tabshark.cv/#/p/pg_mk1a2b3c', 'workspace/s/AbC-_12345': 'https://workspace.tabshark.cv/s/AbC-_12345', 'workspace/f/AbC-_12345': 'https://workspace.tabshark.cv/f/AbC-_12345', 'workspace/join/AbC-_12345': 'https://workspace.tabshark.cv/?join=AbC-_12345', learn: 'https://tabshark.cv/learn', 'learn/java/lists': 'https://tabshark.cv/learn/java/lists', ambassadors: 'https://ambassadors.tabshark.cv/' };
  for (const [k, v] of Object.entries(to)) assert.equal(site.addressOf(k), v);
  for (const bad of ['', 'x', 'workspace/x/abcdefgh', 'workspace/p/a', 'workspace/p/../../evil', 'workspace/s/abc def', 'workspace?x=1', 'https://evil.example', 'learn/../verify', 'learn/java/lists --flag', 'workspace/join/<script>', 'workspace\n']) assert.equal(site.addressOf(bad), null, bad);
});
test('any page of ours has a place, except money, sign-in and private links', () => {
  const to = { 'learn/c1/one-1': 'https://tabshark.cv/learn/c1/one-1', 'page/class': 'https://class.tabshark.cv/', 'page/ctf/ar': 'https://ctf.tabshark.cv/ar', 'page/site/whats-new': 'https://tabshark.cv/whats-new', 'page/docs/ar/filters': 'https://docs.tabshark.cv/ar/filters' };
  for (const [k, v] of Object.entries(to)) { assert.equal(site.addressOf(k), v); assert.ok(site.inside(v), v); }
  for (const bad of ['page/evil', 'page/site', 'page/site/pricing', 'page/site/api/websession', 'page/site/case/abcdefgh', 'page/site/../x', 'page/class//x', 'page/orca/x', 'page/site/a?b=1']) assert.equal(site.addressOf(bad), null, bad);
  assert.ok(site.trusted('https://ctf.tabshark.cv/')); assert.ok(site.trusted('https://tabshark.cv/app/?contest=3'));
  for (const no of ['https://docs.tabshark.cv/', 'https://status.tabshark.cv/ar', 'https://tabshark.cv/whats-new', 'https://tabshark.cv/app/account']) assert.ok(!site.trusted(no), no);
});
test('the window opens the workspace, the lessons and the ambassadors, over https, and no other page', () => {
  for (const ok of ['https://workspace.tabshark.cv/s/abc', 'https://tabshark.cv/learn', 'https://tabshark.cv/learn/java', 'https://ambassadors.tabshark.cv/x', 'https://tabshark.cv/verify/certificate/1']) assert.ok(site.inside(ok), ok);
  for (const bad of ['http://workspace.tabshark.cv/', 'https://workspace.tabshark.cv.evil.example/', 'https://tabshark.cv/', 'https://tabshark.cv/pricing', 'https://class.tabshark.cv.evil.example/', 'https://tabshark.cv:8443/learn', 'https://a@tabshark.cv/learn', 'https://evil.example/learn', 'file:///etc/passwd', 'javascript:1', '']) assert.ok(!site.inside(bad), bad);
  assert.deepEqual(site.wantsSignIn('https://tabshark.cv/#/auth?next=https%3A%2F%2Fworkspace.tabshark.cv%2F%3Fjoin%3Dabc'), { next: 'https://workspace.tabshark.cv/?join=abc' });
  assert.deepEqual(site.wantsSignIn('https://tabshark.cv/#/auth?next=https%3A%2F%2Fevil.example%2F'), { next: '' }); assert.equal(site.wantsSignIn('https://evil.example/#/auth'), null);
});
test('both apps carry the same window', () => {
  for (const f of ['site-window.js', 'site-preload.js']) assert.equal(fs.readFileSync(path.join(__dirname, '../../tabshark-students', f), 'utf8'), fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
  for (const [d, s] of [['tabshark-desktop', 'tabshark'], ['tabshark-students', 'tabshark-students']]) {
    const p = JSON.parse(fs.readFileSync(path.join(__dirname, '../..', d, 'package.json'), 'utf8'));
    assert.ok(p.build.protocols.some((x) => x.schemes.includes(s))); for (const f of ['site-window.js', 'site-preload.js']) assert.ok(p.build.files.includes(f));
  }
});
