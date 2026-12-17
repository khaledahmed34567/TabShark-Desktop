/* TabShark pack 56 (web + desktop): two captures, side by side.
   The question after a change is "is it better now", and answering it means comparing what the
   network looked like before with what it looks like after. This reads two files on the device,
   summarises each, and lists what appeared, what disappeared and which counts moved. Neither file
   is loaded into the workspace, so the capture already open stays open. Nothing is sent anywhere. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var STATE = { a: null, b: null };

  /* the toolbox translator, not any other global t: the pack must read from the same Arabic
     table its own strings were added to, or a word like Bytes falls back to English. */
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  function tr(s) { return TT(s); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  T.summarize = function (cap, dissect, onProgress) {
    var s = { packets: 0, bytes: 0, hosts: {}, services: {}, protos: {}, dnsFail: 0, httpErr: 0, warns: 0, syns: 0 };
    var pk = cap.packets;
    for (var i = 0; i < pk.length; i++) {
      var p = pk[i], m = dissect(p, false).m;
      s.packets++;
      s.bytes += p.origLen || p.len || 0;
      if (m.ipSrc) s.hosts[m.ipSrc] = 1;
      if (m.ipDst) s.hosts[m.ipDst] = 1;
      if (m.ipDst && m.dp) s.services[m.ipDst + ':' + m.dp] = 1;
      if (m.proto) s.protos[m.proto] = (s.protos[m.proto] || 0) + 1;
      if (m.dns && m.dns.qr && m.dns.rc) s.dnsFail++;
      if (m.status >= 400) s.httpErr++;
      if (m.warn) s.warns++;
      if (m.tcp && (m.tcp.flags & 2) && !(m.tcp.flags & 16)) s.syns++;
      if (onProgress && i % 4000 === 3999) onProgress(i / pk.length);
    }
    return s;
  };

  function added(a, b) { var out = []; for (var k in b) if (!a[k]) out.push(k); return out.sort(); }
  function gone(a, b) { var out = []; for (var k in a) if (!b[k]) out.push(k); return out.sort(); }

  T.diff = function (a, b) {
    var rows = [], i;
    var ah = added(a.hosts, b.hosts), gh = gone(a.hosts, b.hosts);
    var as = added(a.services, b.services), gs = gone(a.services, b.services);
    for (i = 0; i < ah.length; i++) rows.push({ kind: 'Host appeared', item: ah[i], before: '-', after: 'present' });
    for (i = 0; i < gh.length; i++) rows.push({ kind: 'Host disappeared', item: gh[i], before: 'present', after: '-' });
    for (i = 0; i < as.length; i++) rows.push({ kind: 'Service appeared', item: as[i], before: '-', after: 'contacted' });
    for (i = 0; i < gs.length; i++) rows.push({ kind: 'Service disappeared', item: gs[i], before: 'contacted', after: '-' });
    [['Packets', a.packets, b.packets], ['Bytes', a.bytes, b.bytes],
      ['Hosts', Object.keys(a.hosts).length, Object.keys(b.hosts).length],
      ['Services', Object.keys(a.services).length, Object.keys(b.services).length],
      ['New connections', a.syns, b.syns], ['Failed DNS lookups', a.dnsFail, b.dnsFail],
      ['HTTP error responses', a.httpErr, b.httpErr], ['Packets flagged as risky', a.warns, b.warns]].forEach(function (r) {
      if (r[1] !== r[2]) rows.push({ kind: 'Count', item: r[0], before: r[1], after: r[2] });
    });
    return rows;
  };

  T.renderDiff = function (sa, sb, nameA, nameB) {
    var rows = T.diff(sa, sb);
    var h = '<p class="note">' + esc(nameA || 'first file') + ' → ' + esc(nameB || 'second file') + '</p>';
    if (!rows.length) return h + '<p>' + esc(tr('The two captures look the same: no host, service or count differs.')) + '</p>';
    h += '<table class="xtable"><thead><tr><th>' + esc(tr('What changed')) + '</th><th>' + esc(tr('Item')) + '</th><th>' + esc(tr('Before')) + '</th><th>' + esc(tr('After')) + '</th></tr></thead><tbody>';
    h += rows.slice(0, 200).map(function (r) {
      var num = typeof r.before === 'number' || typeof r.after === 'number';
      return '<tr><td>' + esc(tr(r.kind)) + '</td><td' + (/[.:]/.test(r.item) ? ' dir="ltr"' : '') + '>' + esc(tr(r.item)) + '</td><td' + (num ? ' class="num"' : '') + '>' + esc(num ? String(r.before) : tr(String(r.before))) + '</td><td' + (num ? ' class="num"' : '') + '>' + esc(num ? String(r.after) : tr(String(r.after))) + '</td></tr>';
    }).join('') + '</tbody></table>';
    if (rows.length > 200) h += '<p class="note">' + esc(tr('Showing the first 200 changes.')) + '</p>';
    return h;
  };

  T.panel = function () {
    return '<p class="note">' + esc(tr('Pick two capture files. Each one is read on this device, summarised, and left alone: the capture you already have open stays open, and nothing is uploaded.')) + '</p>' +
      '<p><label>' + esc(tr('Before')) + ': <input type="file" accept=".pcap,.pcapng,application/vnd.tcpdump.pcap" data-xcmp-a></label></p>' +
      '<p><label>' + esc(tr('After')) + ': <input type="file" accept=".pcap,.pcapng,application/vnd.tcpdump.pcap" data-xcmp-b></label></p>' +
      '<p><button class="btn" type="button" data-xcmp-run>' + esc(tr('Compare')) + '</button> <span class="note" data-xcmp-status></span></p>' +
      '<div data-xcmp-out></div>';
  };

  async function readFile(f) {
    if (f.arrayBuffer) return await f.arrayBuffer();
    return await new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsArrayBuffer(f); });
  }
  async function summarizeFile(file, status) {
    status.textContent = tr('Reading') + ' ' + file.name + '…';
    var buf = await readFile(file);
    await new Promise(function (r) { setTimeout(r, 0); });
    var cap = App.readCapture(buf);
    if (!cap || !cap.packets.length) throw new Error(tr('This file contains no packets.'));
    var s = T.summarize(cap, App.dissect, function (p) { status.textContent = tr('Reading') + ' ' + file.name + ' ' + Math.round(p * 100) + '%'; });
    s.name = file.name;
    return s;
  }

  window.TabSharkPack56 = T;
  var TB = window.TabSharkToolbox; if (!TB || !App || !App.readCapture) return;
  TB.addAR({
    'Compare two captures': 'قارن التقاطين',
    'Pick two capture files. Each one is read on this device, summarised, and left alone: the capture you already have open stays open, and nothing is uploaded.': 'اختر ملفي التقاط. يُقرأ كل ملف على هذا الجهاز ويُلخَّص ولا يُمسّ: الالتقاط المفتوح يبقى مفتوحًا، ولا يُرسل شيء إلى أي مكان.',
    'Before': 'قبل', 'After': 'بعد', 'Compare': 'قارن', 'Reading': 'جارٍ قراءة',
    'What changed': 'ما تغيّر', 'Item': 'العنصر',
    'Host appeared': 'ظهر جهاز', 'Host disappeared': 'اختفى جهاز', 'Service appeared': 'ظهرت خدمة', 'Service disappeared': 'اختفت خدمة',
    'Count': 'عدد', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Hosts': 'الأجهزة', 'Services': 'الخدمات',
    'New connections': 'اتصالات جديدة', 'Failed DNS lookups': 'عمليات DNS فاشلة', 'HTTP error responses': 'ردود HTTP بأخطاء',
    'Packets flagged as risky': 'حزم معلَّمة خطرة',
    'The two captures look the same: no host, service or count differs.': 'الالتقاطان متطابقان: لا يختلف جهاز ولا خدمة ولا عدد.',
    'Showing the first 200 changes.': 'يُعرض أول 200 تغيير.', 'This file contains no packets.': 'هذا الملف لا يحتوي حزمًا.',
    'Pick both files first.': 'اختر الملفين أولًا.',
    'present': 'موجود', 'contacted': 'مُتَّصل به'
  });
  TB.register({ id: 'comparecaps', g: 'h', n: 'Compare two captures', form: [], out: function () { return T.panel(); } });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (!el || !el.getAttribute) return;
    if (el.hasAttribute('data-xcmp-a')) STATE.a = el.files && el.files[0];
    if (el.hasAttribute('data-xcmp-b')) STATE.b = el.files && el.files[0];
  });
  document.addEventListener('click', async function (e) {
    var b = e.target.closest && e.target.closest('[data-xcmp-run]');
    if (!b) return;
    var main = b.closest('.xtbmain') || document;
    var status = main.querySelector('[data-xcmp-status]'), out = main.querySelector('[data-xcmp-out]');
    if (!STATE.a || !STATE.b) { status.textContent = tr('Pick both files first.'); return; }
    b.disabled = true;
    try {
      var sa = await summarizeFile(STATE.a, status);
      var sb = await summarizeFile(STATE.b, status);
      status.textContent = '';
      out.innerHTML = T.renderDiff(sa, sb, sa.name, sb.name);
    } catch (err) {
      status.textContent = err.message || String(err);
    }
    b.disabled = false;
  });
})();
