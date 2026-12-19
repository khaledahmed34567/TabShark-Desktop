'use strict';
const { execFile } = require('child_process');
const FAMILY = 'sarmad.eg.TabShark_ez1w9zs3mdfdg';
const VERSION = /^\d+\.\d+\.\d+\.\d+$/;

function normalizeVersion(value) {
  const pieces = String(value).split('.');
  if (pieces.length === 3) pieces.push('0');
  const result = pieces.join('.');
  return VERSION.test(result) ? result : null;
}

function parseStoreResult(text, installedVersion) {
  let data;
  try { data = JSON.parse(text); } catch (_) { return { status: 'error', code: 'invalid_response' }; }
  if (!data || data.protocol !== 1) return { status: 'error', code: 'invalid_protocol' };
  if (data.status === 'error') {
    return { status: 'error', code: /^[a-z_]+$/.test(data.code) ? data.code : 'store_error', hresult: /^0x[0-9a-f]+$/i.test(data.hresult || '') ? data.hresult : '' };
  }
  if (!['current', 'update_available'].includes(data.status) || data.packageFamily !== FAMILY ||
      data.packageVersion !== normalizeVersion(installedVersion)) {
    return { status: 'error', code: 'identity_or_version_mismatch' };
  }
  return { status: data.status, packageFamily: FAMILY, packageVersion: data.packageVersion };
}

/* The check must answer quickly or not at all: a slow Store call used to hold the
   whole app closed for up to 25 seconds per attempt. */
function queryStore(executable, installedVersion, run = execFile, args = [], timeoutMs = 4000) {
  return new Promise(resolve => {
    run(executable, args, { windowsHide: true, timeout: timeoutMs, maxBuffer: 16384, encoding: 'utf8' }, (error, stdout) => {
      if (error) return resolve({ status: 'error', code: error.killed ? 'timeout' : 'helper_failed' });
      resolve(parseStoreResult(stdout, installedVersion));
    });
  });
}

class StoreGate {
  constructor({ installedVersion, query, readLatch, writeLatch, errorPolicy, onChange = () => {},
    attempts = 2, delayMs = 400, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
    this.version = normalizeVersion(installedVersion);
    if (!this.version) throw new Error('Invalid installed version');
    if (errorPolicy !== 'block') throw new Error('Store check failure policy must be explicit');
    this.query = query;
    this.readLatch = readLatch;
    this.writeLatch = writeLatch;
    this.errorPolicy = errorPolicy;
    this.attempts = Math.max(1, Math.min(4, attempts));
    this.delayMs = delayMs;
    this.sleep = sleep;
    this.onChange = onChange;
    this.state = { status: 'checking', allowed: false };
    this.inFlight = null;
    this.required = false;
    try {
      const latch = readLatch();
      this.required = !!latch && latch.version === this.version && latch.family === FAMILY && latch.required === true;
    } catch (_) { /* A fresh Store check is still required. */ }
  }
  set(state) { this.state = Object.freeze(state); this.onChange(this.state); return this.state; }
  check() {
    if (this.inFlight) return this.inFlight;
    if (this.required) return Promise.resolve(this.set({ status: 'update_available', allowed: false, knownRequired: true }));
    this.set({ status: 'checking', allowed: false });
    this.inFlight = (async () => {
      let last = { status: 'error', code: 'store_error' };
      for (let attempt = 0; attempt < this.attempts; attempt++) {
        if (attempt) { try { await this.sleep(this.delayMs); } catch (_) { /* keep trying */ } }
        let result;
        try { result = await this.query(); } catch (_) { result = { status: 'error', code: 'store_error' }; }
        if (result && result.status === 'current') return this.set({ status: 'current', allowed: true });
        if (result && result.status === 'update_available') {
          this.required = true;
          try { this.writeLatch({ required: true, version: this.version, family: FAMILY }); } catch (_) { /* Stay blocked even if disk is full. */ }
          return this.set({ status: 'update_available', allowed: false });
        }
        last = result || last;
      }
      /* A check that cannot answer is not evidence that an update is required. The app opens,
         the code stays available for support, and the caller keeps asking in the background.
         Only a confirmed newer version may keep the app closed. */
      return this.set({ status: 'error', allowed: true, code: (last && last.code) || 'store_error' });
    })().finally(() => { this.inFlight = null; });
    return this.inFlight;
  }
}
module.exports = { FAMILY, normalizeVersion, parseStoreResult, queryStore, StoreGate };
