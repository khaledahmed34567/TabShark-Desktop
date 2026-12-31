'use strict';
/* TabShark's own online pages in a window of the app: the workspace, the lessons, the classes and the rest. They are the
   site's pages, so what is new there is new here on the same day. The window is signed in with the app's account and
   has a session of its own, kept apart from the app's pages. It opens the places listed here and nothing else: any
   other address goes to the system browser. The same file is in TabShark and in TabShark Students. */
const { BrowserWindow, Menu, ipcMain, session, shell } = require('electron');
const path = require('path');

const WORK = 'workspace.tabshark.cv', SITE = 'tabshark.cv', CLUB = 'ambassadors.tabshark.cv';
const ID = '[A-Za-z0-9_-]{6,80}';
/* what a link may name: tabshark://workspace, /p/<page>, /s/<share>, /f/<form>, /join/<invitation>; learn, learn/java,
   learn/java/<lesson>; ambassadors; page/<site or a subdomain below>/<path> for every other page of ours */
const PLACE_RE = new RegExp('^(?:workspace(?:/(p|s|f|join)/(' + ID + '))?|learn(?:/([a-z][a-z0-9-]{0,15})(?:/([a-z0-9][a-z0-9-]{0,31}))?)?|ambassadors|page/(site|ambassadors|class|ctf|docs|detect|status|support)((?:/[A-Za-z0-9][A-Za-z0-9_-]{0,79}){0,5}))/?$');
const MORE = /^(?:class|ctf|docs|detect|status|support)\.tabshark\.cv$/;
/* money, sign-in, requests and private links stay in the system browser, and so does the front page */
const NOT = /^\/(?:$|(?:api|v1|app\/(?:account|sso|link)|request|checkout|pay|pricing|case|learn-case|ctf-case|invite|gift|students|session|auth|login|signup|join|workspace)(?:\/|$))/;

function addressOf(place) {
  const text = String(place || ''), m = PLACE_RE.exec(text);
  if (!m) return null;
  if (m[5]) { if (m[5] === 'site' && NOT.test(m[6] || '/')) return null; return 'https://' + (m[5] === 'site' ? SITE : m[5] + '.' + SITE) + (m[6] || '/'); }
  if (text.startsWith('ambassadors')) return 'https://' + CLUB + '/';
  if (text.startsWith('learn')) return 'https://' + SITE + '/learn' + (m[3] ? '/' + m[3] : '') + (m[4] ? '/' + m[4] : '');
  if (!m[1]) return 'https://' + WORK + '/';
  if (m[1] === 'p') return 'https://' + WORK + '/#/p/' + m[2];
  if (m[1] === 'join') return 'https://' + WORK + '/?join=' + m[2];
  return 'https://' + WORK + '/' + m[1] + '/' + m[2];
}
function inside(url) {
  let u; try { u = new URL(url); } catch (_) { return false; }
  if (u.protocol !== 'https:' || u.port || u.username) return false;
  return u.hostname === WORK || u.hostname === CLUB || MORE.test(u.hostname) || (u.hostname === SITE && !NOT.test(u.pathname));
}
/* the pages that need to know who is signed in, and the camera in an exam: the rest are pages to read */
function trusted(url) {
  if (!inside(url)) return false; const u = new URL(url);
  return u.hostname === WORK || u.hostname === CLUB || /^(?:class|ctf)\./.test(u.hostname) || (u.hostname === SITE && /^\/(?:learn|verify\/certificate|app|contest|class|training|library|settings)(?:\/|$)/.test(u.pathname));
}
/* a shared page, a form and what is only read open for anybody; the rest needs the account */
const needs = (url) => trusted(url) && !/\/(?:s|f)\//.test(url);
/* the site sends somebody without a session to /#/auth?next=<address>; that address, when it is one of ours */
function wantsSignIn(url) {
  let u; try { u = new URL(url); } catch (_) { return null; }
  const m = u.hostname === SITE && u.pathname === '/' && /^#\/(?:auth|signup)(?:\?(?:.*&)?next=([^&]+))?/.exec(u.hash);
  if (!m) return null;
  let next = ''; try { next = new URL(decodeURIComponent(m[1] || ''), 'https://' + SITE).href; } catch (_) { next = ''; }
  return { next: inside(next) ? next : '' };
}

/* main(): the app's own window, whose page says who is signed in; its page shows the sign-in screen by itself
   lang(): 'ar' or 'en'; shot(win, on): a picture of the screen while an exam is on */
module.exports = function siteWindow({ main, lang, shot, icon, title }) {
  let win = null, who = '', mintedAt = 0, retried = 0, solving = false, ready = false;
  let waiting = null, asked = 0;
  const answers = new Map(), store = () => session.fromPartition('persist:tabshark-site');

  /* only the app's own page answers and asks here, never a frame inside it */
  const mine = (e) => { const w = main(); return !!w && !w.isDestroyed() && e.sender === w.webContents && e.senderFrame === w.webContents.mainFrame; };
  function account() {
    const w = main(); if (!w || w.isDestroyed()) return Promise.resolve(null);
    const id = ++asked;
    return new Promise((done) => {
      const t = setTimeout(() => { answers.delete(id); done(null); }, 20000);
      answers.set(id, (a) => { clearTimeout(t); answers.delete(id); done(a && a.uid && a.token ? { uid: String(a.uid), token: String(a.token), deviceId: String(a.deviceId || ''), deviceToken: String(a.deviceToken || '') } : null); });
      w.webContents.send('site-who', id);
    });
  }
  const signIn = () => { const w = main(); if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } };
  ipcMain.on('site-who-is', (e, id, a) => { if (mine(e) && answers.has(id)) answers.get(id)(a); });
  /* "send to my phone": the app's own page knows the account, so it does the sending and answers with what to say */
  const said = new Map();
  ipcMain.on('site-sent', (e, id, text) => { if (mine(e) && said.has(id)) { said.get(id)(String(text).slice(0, 200)); said.delete(id); } });
  async function toPhone() {
    const w = main(); if (solving || !win || win.isDestroyed() || !w || w.isDestroyed() || !inside(win.webContents.getURL())) return;
    const id = ++asked, wc = win.webContents, text = await new Promise((done) => { said.set(id, done); setTimeout(() => { said.delete(id); done(''); }, 15000); w.webContents.send('site-send', id, { u: wc.getURL(), t: wc.getTitle().replace(/ [·|-] TabShark.*$/, '') }); });
    if (!text || wc.isDestroyed()) return;
    wc.executeJavaScript(`(()=>{const p=document.createElement('p');p.setAttribute('role','status');p.textContent=${JSON.stringify(text)};p.style.cssText='position:fixed;inset-block-end:26px;inset-inline:0;margin:auto;width:max-content;max-width:80vw;background:#262335;color:#fff;font:700 16px/1.6 RB,sans-serif;padding:12px 22px;border-radius:12px;z-index:2147483647;box-shadow:0 12px 34px rgba(20,16,40,.35)';document.body.append(p);setTimeout(()=>p.remove(),4200)})()`).catch(() => {});
  }
  ipcMain.handle('site-open', (e, place) => (mine(e) ? open(place) : false));
  ipcMain.on('site-uid', (e, uid) => { if (mine(e)) changed(String(uid || '')); });

  function setUp() {
    if (ready) return; ready = true;
    const s = store(), fine = (wc) => !!win && !win.isDestroyed() && wc === win.webContents && trusted(wc.getURL());
    /* the exam uses the camera, the picture only; nothing else a page can ask for is given */
    const ok = (p, d) => (p === 'media' ? !((d && (d.mediaTypes || [d.mediaType])) || []).includes('audio') : ['fullscreen', 'clipboard-sanitized-write', 'keyboardLock'].includes(p));
    s.setPermissionRequestHandler((wc, p, done, d) => done(fine(wc) && ok(p, d)));
    s.setPermissionCheckHandler((wc, p, _o, d) => !!wc && fine(wc) && ok(p, d));
    const from = (e) => !!win && !win.isDestroyed() && e.sender === win.webContents && !!e.senderFrame && trusted(e.senderFrame.url);
    ipcMain.handle('site-account', async (e) => {
      if (!from(e)) return null;
      const a = await account(); if (!a) return null;
      return { uid: a.uid, token: a.token, deviceId: a.deviceId, deviceToken: a.deviceToken };
    });
    ipcMain.handle('site-exam', (e, on) => {
      if (!from(e)) return false;
      solving = !!on; win.setContentProtection(solving); win.setAlwaysOnTop(solving, 'screen-saver');
      return true;
    });
    ipcMain.handle('site-shot', (e) => (from(e) && shot ? shot(win, solving) : ''));
  }

  /* the site's session, for the account the app is signed in with */
  async function enter(again) {
    const a = await account();
    if (!a) return false;
    if (who && who !== a.uid) { await store().clearStorageData(); mintedAt = 0; }
    if (!again && who === a.uid && Date.now() - mintedAt < 6 * 3600 * 1000) return true;
    const r = await store().fetch('https://' + SITE + '/api/websession', {
      method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', origin: 'https://' + SITE },
      body: JSON.stringify({ idToken: a.token, deviceId: a.deviceId, deviceToken: a.deviceToken })
    });
    if (!r.ok) return false;
    who = a.uid; mintedAt = Date.now();
    return true;
  }
  async function speak() {
    const v = lang() === 'ar' ? 'ar' : 'en', until = Math.floor(Date.now() / 1000) + 31536000;
    for (const name of ['tabshark_lang', 'ts_lang', 'tslang']) await store().cookies.set({ url: 'https://' + SITE, domain: '.' + SITE, name, value: v, path: '/', secure: true, sameSite: 'lax', expirationDate: until });
  }

  /* a small page of our own for when there is nothing to show */
  function say(ar, en) {
    const isAr = lang() === 'ar', text = isAr ? ar : en;
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><html lang="' + (isAr ? 'ar' : 'en') + '" dir="' + (isAr ? 'rtl' : 'ltr') + '"><meta charset="utf-8"><title>TabShark</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#FAF7F2;color:#221E17;font:17px/1.7 system-ui,sans-serif;text-align:center"><p style="max-width:460px;padding:0 24px">' + text + '</p>'));
  }

  function make() {
    win = new BrowserWindow({
      width: 1360, height: 860, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#FAF7F2', title, icon, autoHideMenuBar: true,
      webPreferences: { partition: 'persist:tabshark-site', preload: path.join(__dirname, 'site-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
    });
    const w = win, wc = w.webContents;
    w.once('ready-to-show', () => { if (!w.isDestroyed()) w.show(); });
    w.on('closed', () => { if (win === w) { win = null; solving = false; } });
    if (process.platform !== 'darwin') {
      const L = (ar, en) => (lang() === 'ar' ? ar : en);
      w.setMenu(Menu.buildFromTemplate([{ label: L('عرض', 'View'), submenu: [
        { label: L('رجوع', 'Back'), accelerator: 'Alt+Left', click: () => { if (!solving && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); } },
        { label: L('تحديث', 'Reload'), accelerator: 'F5', click: () => { if (!solving) wc.reload(); } },
        { label: L('ابعت لموبايلي', 'Send to my phone'), accelerator: 'CmdOrCtrl+Shift+M', click: () => { toPhone(); } },
        { type: 'separator' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }] }, { role: 'editMenu', visible: false }]));
    }
    const out = (url) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); };
    wc.setWindowOpenHandler(({ url }) => { if (!solving) { if (inside(url)) w.loadURL(url); else out(url); } return { action: 'deny' }; });
    const guard = (e, url) => {
      const s = wantsSignIn(url);
      if (s) { e.preventDefault(); renew(s.next); return; }
      if (inside(url)) return;
      e.preventDefault(); if (solving) return;
      out(url); if (!wc.getURL()) w.close();   /* nothing of ours to show behind it */
    };
    wc.on('will-navigate', (e, url) => guard(e, url));
    wc.on('will-redirect', (e, url) => guard(e, url));
    wc.on('did-start-navigation', (e) => { if (solving && e.isMainFrame && !e.isSameDocument) { solving = false; w.setContentProtection(false); w.setAlwaysOnTop(false); } });
    /* the app has its own way back, so the site's header and footer stay out */
    wc.on('dom-ready', () => { wc.insertCSS('header.top,footer.ts-foot,.ts-openin{display:none!important}').catch(() => {}); });
    wc.on('did-fail-load', (_e, code, _d, _u, main) => { if (main && code !== -3) say('الصفحة دي محتاجة إنترنت. اتأكد من الاتصال وافتحها تاني.', 'This page needs the internet. Check the connection, then open it again.'); });
  }

  async function renew(next) {
    const now = Date.now();
    if (now - retried < 60000) { needAccount(); return; }
    retried = now;
    let ok = false; try { ok = await enter(true); } catch (_) { ok = false; }
    if (ok && win && !win.isDestroyed()) win.loadURL(next || 'https://' + WORK + '/'); else needAccount();
  }
  function needAccount(place) { if (place) waiting = { place, at: Date.now() }; if (win && !win.isDestroyed()) win.close(); signIn(); }

  async function open(place) {
    const url = addressOf(place);
    if (!url) return false;
    setUp();
    if (solving) { win.show(); win.focus(); return false; }   /* an exam is never replaced by a link */
    let ok = false, off = false;
    try { ok = await enter(false); } catch (_) { off = true; }
    if (!ok && !off && needs(url)) { needAccount(place); return false; }
    try { await speak(); } catch (_) { /* the page's own language then */ }
    if (!win || win.isDestroyed()) make(); else { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
    const here = win.webContents.getURL();
    if (here === url) win.webContents.reload(); else { win.loadURL(url).catch(() => {}); if (here.split('#')[0] === url.split('#')[0] && here !== url) win.webContents.reload(); }
    return true;
  }
  /* somebody signed out of the app, or another account came in: nothing of the first one stays */
  async function changed(uid) {
    if (who && who !== uid) {
      who = ''; mintedAt = 0;
      if (win && !win.isDestroyed()) win.close();
      await store().clearStorageData();
    }
    /* a link that waited for the sign-in opens now */
    if (uid && waiting) { const w = waiting; waiting = null; if (Date.now() - w.at < 600000) open(w.place); }
  }
  return { open, changed, window: () => win };
};
Object.assign(module.exports, { PLACE_RE, addressOf, inside, trusted, wantsSignIn });
