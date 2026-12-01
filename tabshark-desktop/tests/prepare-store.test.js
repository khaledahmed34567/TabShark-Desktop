'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { prepareStore } = require('../scripts/prepare-store');
const pkg = require('../package.json');
const exists = f => fs.existsSync(path.join(__dirname, '..', f));

test('Store build rejects missing and permissive failure policies and bad build numbers', () => {
  for (const policy of [null, {}, { errorPolicy: 'pending' }, { errorPolicy: 'allow-offline' }]) {
    assert.throws(() => prepareStore(pkg, 3, policy), /policy/);
  }
  for (const version of [0, -1, '3.5', 'junk']) assert.throws(() => prepareStore(pkg, version, { errorPolicy: 'block' }), /number/);
  /* no build number means the explicit release version in package.json, which must equal the appx identity */
  assert.equal(prepareStore(pkg, undefined, { errorPolicy: 'block' }).version, pkg.version);
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
});

test('Store preparation keeps the TabShark Store identity, adds Arabic and embeds the helper and strict policy', () => {
  const before = JSON.stringify(pkg);
  const result = prepareStore(pkg, 7, { errorPolicy: 'block' });
  assert.equal(JSON.stringify(pkg), before, 'input is not modified');
  assert.equal(result.version, '1.1.7');
  assert.equal(result.build.appx.identityName, 'sarmad.eg.TabShark');
  assert.equal(result.build.appx.publisher, 'CN=CDF97DF2-E0EE-4A3C-A2C7-45354751C35D');
  assert.equal(result.build.appx.applicationId, 'TabShark');
  assert.deepEqual(result.build.appx.languages, ['en-US', 'ar']);
  assert.equal(result.build.win.artifactName, 'TabShark-Store.${ext}');
  assert.equal(result.build.publish, null);
  assert.ok(result.build.extraResources.some(x => x.to === 'native/store-update-check.exe'));
  assert.ok(result.build.extraResources.some(x => x.to === 'store-gate.json'));
  assert.equal(JSON.parse(fs.readFileSync(path.join(__dirname, '../build/store-gate.json'), 'utf8')).errorPolicy, 'block');
});

test('every file the app and the update screen need is packaged', () => {
  const files = prepareStore(pkg, 1, { errorPolicy: 'block' }).build.files;
  for (const f of ['main.js', 'preload.js', 'store-update.js', 'store-startup.js', 'gate/**/*', 'src/**/*']) assert.ok(files.includes(f), f);
  for (const f of ['gate/store-gate.html', 'gate/store-gate.css', 'gate/store-gate-renderer.js', 'gate/preload.js', 'gate/wordmark.png', 'gate/fonts/font0.otf', 'gate/fonts/font3.ttf',
    'src/i18n.js', 'src/i18n.css', 'src/wordmark.png', 'native/store-update-check.cpp', 'scripts/build-store-helper.ps1']) assert.ok(exists(f), f + ' exists');
});

test('store package family matches the identity the Store assigns (same publisher hash as the other app)', () => {
  const { FAMILY } = require('../store-update');
  assert.equal(FAMILY, 'sarmad.eg.TabShark_ez1w9zs3mdfdg');
  assert.match(fs.readFileSync(path.join(__dirname, '../native/store-update-check.cpp'), 'utf8'), /sarmad\.eg\.TabShark_ez1w9zs3mdfdg/);
});
