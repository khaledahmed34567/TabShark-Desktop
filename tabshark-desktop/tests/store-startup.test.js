'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const queryModule = require('../store-update');

async function scenario(result, action, options = {}) {
  const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
  const originalQuery = queryModule.queryStore;
  queryModule.queryStore = async (...args) => {
    assert.deepEqual(args[3], ['--window-handle', '1234']);
    return result;
  };
  delete require.cache[require.resolve('../store-startup')];
  const { enforceStoreStartup } = require('../store-startup');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dw-gate-test-'));
  fs.writeFileSync(path.join(directory, 'store-gate.json'), JSON.stringify({ errorPolicy: 'block' }));
  if (options.lang) fs.writeFileSync(path.join(directory, 'lang.json'), JSON.stringify({ lang: options.lang }));
  const ipc = new EventEmitter();
  const handlers = new Map();
  ipc.handle = (name, fn) => handlers.set(name, fn);
  ipc.removeHandler = name => handlers.delete(name);
  let quit = 0, external = 0, window, queryResolved = false;
  class FakeWindow extends EventEmitter {
    constructor(options) {
      super(); window = this; this.options = options; this.dead = false;
      this.webContents = new EventEmitter(); this.webContents.mainFrame = {};
      this.states = []; this.webContents.send = (name, state) => this.states.push({ name, state });
      this.webContents.setWindowOpenHandler = fn => { this.openHandler = fn; };
    }
    setMenu() {} show() { this.shown = true; }
    isDestroyed() { return this.dead; }
    destroy() { this.dead = true; this.emit('closed'); }
    getNativeWindowHandle() { const b = Buffer.alloc(8); b.writeBigUInt64LE(1234n); return b; }
    async loadFile(file, opts) { this.file = file; this.loadOptions = opts; setImmediate(() => this.emit('ready-to-show')); }
  }
  const app = { getVersion: () => '1.2.3', getPath: () => directory, quit: () => quit++ };
  const shell = { openExternal: async uri => { external++; assert.equal(uri, 'ms-windows-store://pdp/?ProductId=9PMF7SDQF0ZZ'); } };
  try {
    const pending = enforceStoreStartup({ app, BrowserWindow: FakeWindow, ipcMain: ipc, shell, resourcesPath: directory });
    pending.then(() => { queryResolved = true; });
    await new Promise(resolve => setTimeout(resolve, 20));
    const event = { sender: window.webContents, senderFrame: window.webContents.mainFrame };
    await action({ pending, window, event, ipc, handlers, wasResolved: () => queryResolved, external: () => external });
    return { quit, external };
  } finally {
    queryModule.queryStore = originalQuery;
    Object.defineProperty(process, 'platform', originalPlatform);
    fs.rmSync(directory, { recursive: true, force: true });
    delete require.cache[require.resolve('../store-startup')];
  }
}

test('actual startup coordinator enters only on successful current result and cleans IPC', async () => {
  const final = await scenario({ status: 'current' }, async ({ pending, window, handlers, ipc }) => {
    assert.equal(await pending, true); assert.equal(window.isDestroyed(), true);
    assert.equal(handlers.size, 0); assert.equal(ipc.listenerCount('store-gate:retry'), 0);
    assert.equal(window.options.webPreferences.nodeIntegration, false);
    assert.equal(window.options.webPreferences.sandbox, true);
  });
  assert.equal(final.quit, 0);
});
test('required update stays locked, ignores forged messages and exits fully when Store opens', async () => {
  const final = await scenario({ status: 'update_available' }, async ({ pending, window, event, ipc, wasResolved, external }) => {
    assert.equal(wasResolved(), false);
    assert.equal(window.states.at(-1).state.allowed, false);
    ipc.emit('store-gate:exit', { sender: {}, senderFrame: {} });
    assert.equal(wasResolved(), false);
    ipc.emit('store-gate:store', { sender: window.webContents, senderFrame: {} });
    assert.equal(external(), 0, 'subframes cannot open the Store or unlock the app');
    ipc.emit('store-gate:store', event);
    assert.equal(await pending, false);
  });
  assert.equal(final.external, 1); assert.equal(final.quit, 1);
});
test('a Store error opens the app instead of holding it closed', async () => {
  const final = await scenario({ status: 'error', code: 'store_query_failed' }, async ({ pending, window, wasResolved }) => {
    assert.equal(await pending, true, 'the check failed, so the app opens');
    assert.equal(wasResolved(), true);
    assert.equal(window.states.at(-1).state.allowed, true);
    assert.equal(window.states.at(-1).state.code, 'store_query_failed', 'the code stays available for support');
  });
  assert.equal(final.quit, 0, 'a failed check never quits the app');
});

test('the gate publishes the state behind its decision before it closes', async () => {
  const final = await scenario({ status: 'error', code: 'store_query_failed' }, async ({ pending, window }) => {
    const allowed = await pending;
    assert.equal(allowed, true);
    /* the caller learns why without racing the screen, which closes on the same tick */
    assert.equal(pending.finalState.status, 'error');
    assert.equal(pending.finalState.code, 'store_query_failed');
    assert.equal(window.isDestroyed(), true);
  });
  assert.equal(final.quit, 0);
});

test('a confirmed update still keeps the app closed', async () => {
  const final = await scenario({ status: 'update_available' }, async ({ pending, window }) => {
    assert.equal(window.states.at(-1).state.allowed, false);
    window.destroy(); assert.equal(await pending, false);
  });
  assert.equal(final.quit, 1);
});

test('the update screen opens in the language the user picked in the app', async () => {
  let seen;
  await scenario({ status: 'update_available' }, async ({ window }) => { seen = window.loadOptions; window.destroy(); }, { lang: 'ar' });
  assert.deepEqual(seen, { query: { lang: 'ar', theme: '' } });
  await scenario({ status: 'update_available' }, async ({ window }) => { seen = window.loadOptions; window.destroy(); });
  assert.deepEqual(seen, { query: { lang: '', theme: '' } }, 'no choice yet: the screen shows both languages, and the app default theme');
});

test('the update screen is given the saved theme, and nothing when none was saved', () => {
  const { savedTheme } = require('../store-startup');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dw-theme-test-'));
  assert.equal(savedTheme(directory), '', 'no file yet: the screen uses the app default');
  fs.writeFileSync(path.join(directory, 'theme.json'), JSON.stringify({ theme: 'light' }));
  assert.equal(savedTheme(directory), 'light');
  fs.writeFileSync(path.join(directory, 'theme.json'), JSON.stringify({ theme: 'dark' }));
  assert.equal(savedTheme(directory), 'dark');
  fs.writeFileSync(path.join(directory, 'theme.json'), 'not json');
  assert.equal(savedTheme(directory), '', 'a broken file never breaks the screen');
});
