/* The box between a person's own devices: what is sent is sealed here, before it leaves, and opens only on the devices the
   list names. The server passes bytes it cannot read (api-worker/src/box.js). The same file is in the site, the phone app,
   the two computer apps and the browser extension; each gives it its own way of asking:
   TabSharkBox({ who, name, ask(body), put(id, bytes), get(id), keep }) - who is the account, name what this device is called.
   One thing has one key (AES-GCM). The key is wrapped for each device with ECDH P-256, from a pair made for that one
   thing, so a device that is lost later opens nothing that was sent before it was removed from the list elsewhere. */
(function (root) {
  'use strict';
  var C = root.crypto, X = C && C.subtle, EC = { name: 'ECDH', namedCurve: 'P-256' }, enc = new TextEncoder(), dec = new TextDecoder(); if (!X || root.TabSharkBox) return;
  var b64 = function (u) { u = new Uint8Array(u); var s = ''; for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var un = function (s) { return Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); }); };
  var rnd = function (n) { return C.getRandomValues(new Uint8Array(n)); }, hex = function (u) { return Array.from(u, function (b) { return b.toString(16).padStart(2, '0'); }).join(''); };
  async function seal(key, bytes, about) { var iv = rnd(12), c = new Uint8Array(await X.encrypt({ name: 'AES-GCM', iv: iv, additionalData: enc.encode(about) }, key, bytes)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
  function unseal(key, u, about) { u = new Uint8Array(u); return X.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: enc.encode(about) }, key, u.subarray(12)); }
  async function pair(priv, pub, e, dev) {
    var bits = await X.deriveBits({ name: 'ECDH', public: await X.importKey('raw', un(pub), EC, false, []) }, priv, 256), k = await X.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    return X.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: un(e), info: enc.encode('TabShark box 1 ' + dev) }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  /* where a browser keeps its pair: the private half cannot be read out of it, not even by this page */
  function shelf() {
    var db = new Promise(function (ok, no) { var r = indexedDB.open('ts-box', 1); r.onupgradeneeded = function () { r.result.createObjectStore('k'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; });
    var go = function (mode, f) { return db.then(function (d) { return new Promise(function (ok, no) { var r = f(d.transaction('k', mode).objectStore('k')); r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }); };
    return { get: function (k) { return go('readonly', function (s) { return s.get(k); }); }, set: function (k, v) { return go('readwrite', function (s) { return v ? s.put(v, k) : s.delete(k); }); } };
  }
  root.TabSharkBox = function (o) {
    var keep = o.keep || shelf(), mine = null, last = null, TEXT = 4000;
    /* `keep.bare`: a vault that stores words only (the phone's) takes the pair as text and guards it itself */
    function me() {
      return (mine = mine || (async function () {
        var v = await keep.get(o.who); if (v && v.id && v.p) return keep.bare ? { id: v.id, k: v.k, p: await X.importKey('jwk', v.p, EC, false, ['deriveBits']) } : v;
        var g = await X.generateKey(EC, !!keep.bare, ['deriveBits']), n = { id: hex(rnd(8)), k: b64(await X.exportKey('raw', g.publicKey)), p: g.privateKey };
        await keep.set(o.who, keep.bare ? { id: n.id, k: n.k, p: await X.exportKey('jwk', g.privateKey) } : n); return n;
      })().catch(function (e) { mine = null; throw e; }));
    }
    async function read(it) {
      if (it.shut || !it.w) return Object.assign({ locked: true }, it);
      try { var m = await me(), k = await pair(m.p, it.e, it.e, m.id), key = await X.importKey('raw', await unseal(k, un(it.w), 'key'), 'AES-GCM', false, ['decrypt']), j = JSON.parse(dec.decode(await unseal(key, un(it.m), 'about')));
        return { id: it.id, a: it.a, dev: it.dev, at: it.at, end: it.end, size: Math.max(0, it.size - 28), kind: j.k, text: String(j.t || ''), name: String(j.n || ''), type: String(j.m || ''), mine: it.dev === m.id, key: key };
      } catch (e) { return Object.assign({ locked: true }, it); }
    }
    async function took(j) { if (!j || !j.ok) return j || { ok: false, error: 'net' }; var m = await me(); last = { ok: true, id: j.id, me: m.id, max: j.max, devs: j.devs, items: await Promise.all(j.box.map(read)) }; return last; }
    async function list(more) { var m = await me(); return took(await o.ask(Object.assign({ me: { id: m.id, k: m.k, n: o.name } }, more || {}))); }
    async function send(about, bytes, to) {
      var j = to ? null : await list(); if (j && !j.ok) return j; var m = await me(), devs = to ? [to] : j.devs, raw = rnd(32), key = await X.importKey('raw', raw, 'AES-GCM', false, ['encrypt']), g = await X.generateKey(EC, false, ['deriveBits']), e = b64(await X.exportKey('raw', g.publicKey)), w = {};
      for (var i = 0; i < devs.length; i++) try { w[devs[i].id] = b64(await seal(await pair(g.privateKey, devs[i].k, e, devs[i].id), raw, 'key')); } catch (x) { /* a key that is not one */ }
      var body = bytes ? await seal(key, bytes, 'file') : null, r = await o.ask({ dev: m.id, add: { size: body ? body.length : 0, e: e, m: b64(await seal(key, enc.encode(JSON.stringify(about)), 'about')), w: w } });
      if (!r || !r.ok) return r || { ok: false, error: 'net' }; if (!body) return took(r);
      var p = await o.put(r.id, body); if (!p || !p.ok) { o.ask({ dev: m.id, drop: r.id }); return p || { ok: false, error: 'net' }; } return list();
    }
    return {
      me: me, list: list, last: function () { return last; },
      text: function (t) { t = String(t).trim(); return t.length > TEXT ? send({ k: 'file', n: 'text.txt', m: 'text/plain' }, enc.encode(t)) : send({ k: 'text', t: t }); },
      file: function (name, type, bytes) { return send({ k: 'file', n: String(name || 'file').slice(0, 160), m: String(type || '').slice(0, 80) }, new Uint8Array(bytes)); },
      /* only for one device whose key was read from its own screen, never taken from the server */
      only: function (to, about, bytes) { return send(about, bytes, to); },
      bytes: async function (it) { var b = await o.get(it.id); if (!b) return null; try { return new Uint8Array(await unseal(it.key, b, 'file')); } catch (e) { return null; } },
      drop: function (id) { return list({ drop: id }); }, off: function (id) { return list({ off: id }); },
    };
  };
  /* a name for a browser: what a person would call it */
  root.TabSharkBox.named = function (ua, ar) { var b = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser', s = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''; return b + (s ? ' · ' + s : ''); };
})(typeof self !== 'undefined' ? self : this);
