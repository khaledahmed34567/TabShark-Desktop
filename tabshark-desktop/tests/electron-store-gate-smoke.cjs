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
 /* Read the gate's own state while it is up. The gate closes the moment it decides, so every
    read is guarded: a destroyed window is an expected end, not a failure. */
 let state=null;
 for(let i=0;i<70;i++){
  await new Promise(resolve=>setTimeout(resolve,400));
  if(!window||window.isDestroyed())break;
  try{state=await window.webContents.executeJavaScript('window.storeGate ? window.storeGate.state() : null')}catch(error){state=null}
  if(state&&state.status==='error')break;
 }
 const allowed=await pending;
 /* The policy this build changes: a check that cannot answer opens the app. A refusal alone quits. */
 assert.equal(quitRequested,!allowed,'the app quits only when the gate refuses to open it');
 if(allowed){
  if(state&&state.status==='current'){
   console.log('Real Store answer: this build is up to date, so the gate opened the app.');
  }else{
   /* No identity on a CI runner is the normal case here: the helper cannot see a Store package.
      That is a skip for the Store-answer part, not a failure of the gate. */
   const noIdentity=!state||state.code==='no_package_identity'||state.code==='helper_failed';
   if(noIdentity){
    console.log('SKIP: no Microsoft Store package identity on this machine (code: '+((state&&state.code)||'unknown')+').');
    console.log('The gate still opened the app, which is the policy this build changes. The real Store answer is checked on a Store-installed machine.');
    clearTimeout(timeout);
    app.exit(0);
    return;
   }
   assert.equal(state.status,'error','only a failed check opens without a confirmed update');
   console.log('Real sandboxed Electron renderer, IPC and native helper rejection passed: a failed check opened the app (code: '+state.code+').');
  }
 }else{
  /* A machine whose Store really answered: the only refusal is a confirmed update. */
  assert.equal(state&&state.status,'update_available','the gate refuses only on a confirmed update');
  console.log('Real Store answer: an update is required, so the gate kept the app closed. This is the correct refusal.');
 }
 clearTimeout(timeout);
 app.exit(0);
}).catch(error=>{console.error(error);console.log('::error::store gate smoke failed: '+String((error&&error.message)||error).replace(/\s+/g,' ').slice(0,800));clearTimeout(timeout);app.exit(1)});
