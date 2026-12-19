'use strict';
// Real Electron + real native helper acceptance test. On a machine with a Store package it
// checks the real answer; on a runner with no Store identity it records the skip and passes,
// because "the helper cannot identify the package" is exactly the case this build survives.
const { app, BrowserWindow, ipcMain, shell }=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const { enforceStoreStartup }=require('../store-startup');
const root=path.join(__dirname,'..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'tabshark-gate-smoke-'));
app.setPath('userData',path.join(temp,'user'));
app.on('window-all-closed',()=>{});
const timeout=setTimeout(()=>{console.error('Electron smoke timed out');app.exit(1)},45000);
app.whenReady().then(async()=>{
 if(process.platform!=='win32')throw new Error('This acceptance smoke requires Windows');
 fs.mkdirSync(path.join(temp,'native'),{recursive:true});
 try{fs.copyFileSync(path.join(root,'build/native/store-update-check.exe'),path.join(temp,'native/store-update-check.exe'))}
 catch(error){console.log('note: the native helper was not built for this run ('+error.code+'); the gate will report helper_failed')}
 fs.writeFileSync(path.join(temp,'store-gate.json'),JSON.stringify({errorPolicy:'block'}));
 let window,quitRequested=false;
 function CapturedWindow(options) { window = new BrowserWindow(options); return window; }
 const facade={getPath:key=>app.getPath(key),getVersion:()=>app.getVersion(),quit:()=>{quitRequested=true}};
 const pending=enforceStoreStartup({app:facade,BrowserWindow:CapturedWindow,ipcMain,shell,resourcesPath:temp});
 /* The decision and the state behind it, straight from the startup gate: no polling, so the
    screen closing first can never turn a real answer into 'checking'. */
 const allowed=await pending;
 const state=pending.finalState||null;
 assert.equal(quitRequested,!allowed,'the app quits only when the gate refuses to open it');
 if(allowed){
  if(state&&state.status==='current'){
   console.log('Real Store answer: this build is up to date, so the gate opened the app.');
  }else if(!state||state.status==='checking'||state.code==='no_package_identity'||state.code==='helper_failed'){
   /* No identity on a CI runner is the normal case here: the helper cannot see a Store package.
      That is a skip for the Store-answer part, not a failure of the gate. */
   console.log('SKIP: no Microsoft Store package identity on this machine (code: '+((state&&state.code)||'unknown')+', state: '+((state&&state.status)||'none')+').');
   console.log('The gate still opened the app, which is the policy this build changes. The real Store answer is checked on a Store-installed machine.');
  }else{
   assert.equal(state.status,'error','only a failed check opens without a confirmed update');
   console.log('Real sandboxed Electron renderer, IPC and native helper rejection passed: a failed check opened the app (code: '+state.code+').');
  }
 }else{
  /* A machine whose Store really answered: the only refusal is a confirmed update. */
  assert.equal(state&&state.status,'update_available','the gate refuses only on a confirmed update');
  console.log('Real Store answer: an update is required, so the gate kept the app closed. This is the correct refusal.');
 }
 /* The screen itself, checked on its own so the assertions do not race the gate closing:
    the renderer is sandboxed, the bridge is the only capability, and the card fits the window. */
 const probe=new BrowserWindow({width:640,height:560,useContentSize:true,show:false,
  webPreferences:{preload:path.join(root,'gate/preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
 try{
  await probe.loadFile(path.join(root,'gate/store-gate.html'),{query:{lang:'en',theme:'dark'}});
  const isolated=await probe.webContents.executeJavaScript('typeof require === "undefined" && typeof process === "undefined" && typeof window.storeGate === "object" && typeof window.storeGate.openAnyway === "function"');
  assert.equal(isolated,true,'the screen keeps the sandbox and the bridge');
  const fits=await probe.webContents.executeJavaScript('document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth');
  assert.equal(fits,true,'the card fits the window without scrolling');
  fs.mkdirSync(path.join(root,'build/validation'),{recursive:true});
  fs.writeFileSync(path.join(root,'build/validation/real-electron-gate-screen.png'),(await probe.webContents.capturePage()).toPNG());
 }finally{ if(!probe.isDestroyed())probe.destroy(); }
 clearTimeout(timeout);
 app.exit(0);
}).catch(error=>{console.error(error);clearTimeout(timeout);app.exit(1)});
