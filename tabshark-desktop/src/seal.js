/* The verification code on a report. The capture never leaves the device: the code holds the report's own
   numbers and a fingerprint of the file, and TabShark's server is sent only a hash of that line to sign.
   With no answer the report is still made, and says it carries no code. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, Q = window.TabSharkQR;
  if (!App || !Q || !window.crypto || !crypto.subtle) return;
  var enc = new TextEncoder();
  function b64u(b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function late(p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(null); }, ms); })]); }
  async function seal(kind, n, name) {
    try {
      var A = window.TabSharkAccount, st = App.state;
      if (!A || !A.sealDigest) return null;
      var file = st.raw ? b64u((await crypto.subtle.digest('SHA-256', st.raw)).slice(0, 16)) : '';
      var line = ['1', kind, n.packets, n.bytes, n.seconds, Math.floor(Date.now() / 1000), n.found, file].join('~');
      var digest = b64u(await crypto.subtle.digest('SHA-256', enc.encode(line)));
      var j = await late(A.sealDigest(digest), 9000);
      if (!j || !j.sig) return null;
      var url = 'https://tabshark.cv/verify/report#' + line + '.' + j.at + '.' + j.sig, qr = Q(url);
      return qr ? { url: url, code: j.code, qr: qr } : null;
    } catch (e) { return null; }
  }
  App.sealReport = function (m) {
    var c = m.fc || {};
    return seal('pdf', { packets: m.s.packets, bytes: m.s.bytes, seconds: m.s.duration.toFixed(2), found: [c.critical || 0, c.high || 0, c.medium || 0, c.low || 0].join('-') });
  };
  App.sealInto = async function (box, count) {
    if (!box) return;
    var s = App.stats(App.state.packets), r = await seal('sec', { packets: s.packets, bytes: s.bytes, seconds: s.duration.toFixed(2), found: String(count) });
    if (!r || !box.isConnected) return;
    var ar = /^ar/.test(document.documentElement.lang || ''), k = 4, w = (r.qr.length + 8) * k, cv = document.createElement('canvas'), x = cv.getContext('2d');
    cv.width = cv.height = w; x.fillStyle = '#fff'; x.fillRect(0, 0, w, w); x.fillStyle = '#0B1020';
    r.qr.forEach(function (row, y) { row.forEach(function (d, i) { if (d) x.fillRect((i + 4) * k, (y + 4) * k, k, k); }); });
    cv.style.cssText = 'width:132px;height:132px;border-radius:10px;flex:none';
    var d = document.createElement('div'); d.className = 'seal'; d.style.cssText = 'display:flex;gap:16px;align-items:center;margin:16px 0 4px;padding:14px;border-radius:14px;background:#0B1020;color:#DCE6FA;font-size:14px;line-height:1.7';
    var t = document.createElement('div'), b = document.createElement('b'), a = document.createElement('a'), p = document.createElement('div');
    b.textContent = ar ? 'كود التحقق' : 'Verification code'; b.style.cssText = 'display:block;color:#fff;font-size:16px';
    p.textContent = r.code; p.dir = 'ltr'; p.style.cssText = 'font-family:Consolas,monospace;color:#8FB0FF;text-align:start';
    a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = ar ? 'افتح صفحة التحقق' : 'Open the check page'; a.style.cssText = 'color:#fff';
    t.appendChild(b); t.appendChild(p); t.appendChild(a); d.appendChild(cv); d.appendChild(t); box.appendChild(d);
  };
})();
