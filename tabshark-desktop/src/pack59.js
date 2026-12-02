/* TabShark pack 59 (web + desktop): check a capture before you share it.
   People hand captures to a colleague, a vendor or a support desk without reading every payload.
   This reads the text inside the packets on this device and reports what is personal or secret in
   it - addresses, cookies, authorisation headers, passwords in a form, tokens, private addresses,
   device MACs - with one masked example each and the packet it was seen in. It never sends the
   capture anywhere and it never changes it. Encrypted payloads cannot be read, and the panel says
   so rather than pretending the capture is clean. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  var RULES = [
    { kind: 'Email addresses', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
    { kind: 'Cookies', re: /Cookie:\s*[^\r\n\u0000]{4,}/gi },
    { kind: 'Authorisation headers', re: /Authorization:\s*[^\r\n\u0000]{4,}/gi },
    { kind: 'Passwords in a form', re: /password=[^&\s\u0000]{1,}/gi },
    { kind: 'Bearer tokens', re: /Bearer\s+[A-Za-z0-9._-]{10,}/g },
    { kind: 'Private addresses', mask: 'ip', re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/g },
    { kind: 'Device MAC addresses', re: /\b[0-9a-f]{2}(?::[0-9a-f]{2}){5}\b/gi },
    { kind: 'Host names asked for', re: /Host:\s*[^\r\n\u0000]{3,}/gi }
  ];

  /* text out of a frame: printable runs only, so binary payloads do not create noise */
  T.text = function (bytes) {
    var s = '', run = '';
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      if (b === 10 || b === 13 || b === 9 || (b >= 32 && b < 127)) run += String.fromCharCode(b);
      else { if (run.length >= 4) s += run + '\n'; run = ''; }
    }
    if (run.length >= 4) s += run;
    return s;
  };

  /* a value shown in the report must not itself be the secret, so the middle is cut.
     For a header line the header name stays - it is what tells the reader what to look at -
     and only what follows the colon is hidden. */
  T.mask = function (v) {
    v = String(v);
    var c = v.indexOf(': ');
    if (c > 0) return v.slice(0, c + 2) + T.mask(v.slice(c + 2));
    if (v.length <= 8) return v.slice(0, 1) + '***';
    return v.slice(0, 3) + '***' + v.slice(-4);
  };

  var PRIVATE = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/;

  /* a private address is not the secret in a capture - the host on it is. Keeping the network
     readable tells the reader which network it was, which is the whole point of the row. */
  T.maskIp = function (v) {
    var m = String(v).match(/^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/);
    return m ? m[1] + '.***' : T.mask(v);
  };

  T.scan = function (packets, cap, dissect) {
    var out = [], byKind = {}, i, k;
    for (i = 0; i < RULES.length; i++) byKind[RULES[i].kind] = { kind: RULES[i].kind, count: 0, sample: '', no: 0, seen: {} };
    cap = cap || 400;
    for (i = 0; i < packets.length; i++) {
      var p = packets[i];
      if (!p.data || !p.data.length) continue;
      var text = T.text(p.data);
      if (!text) continue;
      for (k = 0; k < RULES.length; k++) {
        var r = RULES[k], e = byKind[r.kind], m;
        r.re.lastIndex = 0;
        while ((m = r.re.exec(text)) !== null) {
          var val = m[0].replace(/\s+$/, '');
          if (!e.seen[val]) { e.seen[val] = 1; e.count++; }
          if (!e.sample) { e.sample = r.mask === 'ip' ? T.maskIp(val) : T.mask(val); e.no = p.no; }
          if (r.re.lastIndex === m.index) r.re.lastIndex++;
        }
      }
    }
    /* addresses in the packet headers count too: they say whose network this is */
    if (dissect) {
      var seenAddr = {};
      for (i = 0; i < packets.length; i++) {
        var m = dissect(packets[i], false).m, addrs = [m.ipSrc, m.ipDst];
        for (k = 0; k < addrs.length; k++) {
          var a = addrs[k];
          if (!a || !PRIVATE.test(a) || seenAddr[a]) continue;
          seenAddr[a] = 1;
          var ent = byKind['Private addresses'];
          ent.count++;
          if (!ent.sample) { ent.sample = T.maskIp(a); ent.no = packets[i].no; }
        }
      }
    }
    for (k = 0; k < RULES.length; k++) {
      var f = byKind[RULES[k].kind];
      if (f.count) out.push({ kind: f.kind, count: f.count, sample: f.sample, no: f.no });
    }
    return out;
  };

  T.total = function (findings) {
    return findings.reduce(function (n, f) { return n + f.count; }, 0);
  };

  T.render = function (packets) {
    var findings = T.scan(packets, 400, App && App.dissect), total = T.total(findings);
    var h = '<p class="note">' + esc(tr('This reads the text inside the packets on this device. Nothing is uploaded and the capture is not changed.')) + '</p>';
    h += total
      ? '<p><b>' + esc(tr('Look at these before you share it:')) + '</b> ' + FSI + total + PDI + ' ' + esc(tr('things in')) + ' ' + FSI + findings.length + PDI + ' ' + esc(tr('kinds.')) + '</p>'
      : '<p><b>' + esc(tr('Nothing personal or secret was found in the packet text.')) + '</b></p>';
    if (findings.length) {
      h += '<table class="xtable"><thead><tr><th>' + esc(tr('Kind')) + '</th><th>' + esc(tr('Found')) + '</th><th>' + esc(tr('Example, partly hidden')) + '</th><th>' + esc(tr('Packet')) + '</th></tr></thead><tbody>' +
        findings.map(function (f) {
          return '<tr><td>' + esc(tr(f.kind)) + '</td><td class="num">' + f.count + '</td><td dir="ltr">' + esc(f.sample) + '</td><td><button class="btn ghost sm" type="button" data-no="' + f.no + '">#' + f.no + '</button></td></tr>';
        }).join('') + '</tbody></table>';
    }
    h += '<p class="note">' + esc(tr('Encrypted traffic cannot be read, so a capture of HTTPS says nothing about what was said in it. This is a check of the readable text, not a guarantee.')) + '</p>';
    return h;
  };

  T.panel = function () {
    var P = App && App.state && App.state.packets;
    if (!P || !P.length) return '<p class="note">' + esc(tr('Open a capture first: this checks the capture you have open.')) + '</p>';
    return T.render(P);
  };

  window.TabSharkPack59 = T;
  var TB = window.TabSharkToolbox; if (!TB || !App) return;
  TB.addAR({
    'Check a capture before you share it': 'افحص الالتقاط قبل مشاركته',
    'Open a capture first: this checks the capture you have open.': 'افتح التقاطًا أولًا: هذه الأداة تفحص الالتقاط المفتوح.',
    'This reads the text inside the packets on this device. Nothing is uploaded and the capture is not changed.': 'تقرأ هذه الأداة النص داخل الحزم على هذا الجهاز. لا يُرسل شيء ولا يتغيّر الالتقاط.',
    'Look at these before you share it:': 'انظر إلى هذه قبل المشاركة:',
    'things in': 'أشياء في', 'kinds.': 'أنواع.',
    'Nothing personal or secret was found in the packet text.': 'لم يُعثر على شيء شخصي أو سرّي في نص الحزم.',
    'Kind': 'النوع', 'Found': 'الموجود', 'Example, partly hidden': 'مثال، جزء منه مخفي', 'Packet': 'الحزمة',
    'Email addresses': 'عناوين بريد', 'Cookies': 'كوكيز', 'Authorisation headers': 'ترويسات تصريح',
    'Passwords in a form': 'كلمات مرور في نموذج', 'Bearer tokens': 'رموز Bearer',
    'Private addresses': 'عناوين داخلية', 'Device MAC addresses': 'عناوين MAC للأجهزة',
    'Host names asked for': 'أسماء مضيفين مطلوبة',
    'Encrypted traffic cannot be read, so a capture of HTTPS says nothing about what was said in it. This is a check of the readable text, not a guarantee.': 'لا يمكن قراءة الحركة المشفّرة، فالتقاط HTTPS لا يقول شيئًا عمّا قيل فيه. هذا فحص للنص المقروء، وليس ضمانًا.'
  });
  TB.register({ id: 'sharecheck', g: 'h', n: 'Check a capture before you share it', form: [], out: function () { return T.panel(); } });
})();
