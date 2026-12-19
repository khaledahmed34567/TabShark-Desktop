/* TabShark extras: Statistics, Follow TCP Stream, Export CSV.
   Works on the packets already decoded by app.js. Nothing leaves the device. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var $ = function (id) { return document.getElementById(id); };

  var AR = {
    'Statistics': 'إحصائيات',
    'Follow stream': 'تتبع الجلسة',
    'Export CSV': 'تصدير CSV',
    'Capture statistics': 'إحصائيات الالتقاط',
    'Packets': 'الحزم',
    'Bytes': 'البايتات',
    'Duration': 'المدة',
    'Protocols': 'البروتوكولات',
    'Protocol': 'البروتوكول',
    'Share': 'النسبة',
    'Top conversations': 'أكثر المحادثات نشاطًا',
    'Conversation': 'المحادثة',
    'Problems': 'المشاكل',
    'No problems found.': 'لم يتم العثور على مشاكل.',
    'Retransmissions': 'إعادة إرسال',
    'Resets': 'إعادة ضبط',
    'Malformed or other': 'تالفة أو غيرها',
    'Follow TCP stream': 'تتبع جلسة TCP',
    'Client to server': 'من العميل إلى الخادم',
    'Server to client': 'من الخادم إلى العميل',
    'Select a TCP packet first.': 'اختر حزمة TCP أولًا.',
    'This stream has no data.': 'هذه الجلسة لا تحتوي على بيانات.',
    'Copy text': 'نسخ النص',
    'Copied.': 'تم النسخ.',
    'Nothing to export.': 'لا يوجد ما يُصدَّر.',
    'Exported': 'تم تصدير',
    'packets': 'حزمة',
    'Close': 'إغلاق',
    'Filter to this stream': 'فلتر لهذه الجلسة',
    'Save as pcap': 'حفظ كملف pcap',
    'Go to packet': 'اذهب إلى حزمة',
    'Packet number': 'رقم الحزمة',
    'Go': 'اذهب',
    'Copy hex': 'نسخ السداسي',
    'Hex copied.': 'تم نسخ السداسي.',
    'No such packet.': 'لا توجد حزمة بهذا الرقم.',
    'is hidden by the current filter.': 'مخفية بسبب الفلتر الحالي.',
    'Select a packet first.': 'اختر حزمة أولًا.',
    'Mark': 'علّم',
    'Next mark': 'العلامة التالية',
    'Marked': 'معلّمة',
    'No marked packets.': 'لا توجد حزم معلّمة.',
    'Problems list': 'قائمة المشاكل',
    'Kind': 'النوع',
    'Info': 'المعلومات',
    'Save client data': 'حفظ بيانات العميل',
    'Save server data': 'حفظ بيانات الخادم',
    'Traffic over time': 'حركة المرور عبر الزمن',
    'packets per slot': 'حزمة لكل فترة',
    'Copy summary': 'نسخ الملخص',
    'Summary copied.': 'تم نسخ الملخص.',
    'Retransmission': 'إعادة إرسال',
    'TCP Reset': 'إعادة ضبط TCP',
    'DNS No such name': 'DNS: الاسم غير موجود',
    'Names seen': 'الأسماء الظاهرة',
    'DNS names': 'أسماء DNS',
    'HTTP hosts': 'مضيفات HTTP',
    'TLS server names': 'أسماء خوادم TLS',
    'Requests': 'الطلبات',
    'Saved filters': 'الفلاتر المحفوظة',
    'Save current filter': 'احفظ الفلتر الحالي',
    'No saved filters yet.': 'لا توجد فلاتر محفوظة بعد.', 'Saved filters changed in another tab.': 'تم تغيير الفلاتر المحفوظة في تبويب آخر.',
    'Type a filter first.': 'اكتب فلترًا أولًا.',
    'Filter saved.': 'تم حفظ الفلتر.',
    'Delete': 'حذف',
    'Time: relative': 'الوقت: نسبي',
    'Time: since previous': 'الوقت: منذ السابقة',
    'Time: UTC clock': 'الوقت: ساعة UTC',
    'PDF report': 'تقرير PDF'
  };
  var lang = function () { try { return localStorage.getItem('tabshark.lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var t = function (s) { return lang() === 'ar' && AR[s] ? AR[s] : s; };

  /* The Problems list builds the same sentences the packet list's Information column does, so it
     reads the same dictionary that column reads. Captured values (addresses, ports, the arrow
     between endpoints) come back exactly as captured. */
  var arw = function (name, s) {
    try {
      var I = window.TabSharkI18n, f = I && I[name];
      if (f) { var a = f(s); if (a) return a; }
      var P = window.TabSharkTreeAr, g = P && P[name];
      if (g) { var b = g(s); if (b) return b; }
    } catch (e) {}
    return s;
  };

  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var fmtBytes = function (n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };

  /* ------------------------------- CSV ----------------------------------- */
  function csvCell(v) {
    var s = String(v === undefined || v === null ? '' : v);
    /* a leading = + - @ would run as a formula in a spreadsheet, so mark it as text */
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(packets, indexes) {
    var rows = [['No.', 'Time', 'Source', 'Destination', 'Protocol', 'Length', 'Info']];
    indexes.forEach(function (i) {
      var p = packets[i], m = p.m;
      rows.push([p.no, p.rel_t.toFixed(6), m.src, m.dst, m.proto, p.origLen, m.info]);
    });
    return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }

  /* ----------------------------- statistics ------------------------------- */
  function stats(packets) {
    var byProto = {}, conv = {}, bytes = 0, prob = { retrans: 0, reset: 0, other: 0 }, dns = {}, http = {}, sni = {}, httpRepeats = 0;
    var bump = function (o, k) { o[k] = (o[k] || 0) + 1; };
    packets.forEach(function (p) {
      var m = p.m, k = m.proto || 'Other';
      bytes += p.origLen;
      var b = byProto[k] || (byProto[k] = { packets: 0, bytes: 0 });
      b.packets++; b.bytes += p.origLen;
      if (m.ipSrc && (m.l4 === 'tcp' || m.l4 === 'udp')) {
        var a = m.ipSrc + ':' + m.sp, c = m.ipDst + ':' + m.dp;
        var key = m.l4.toUpperCase() + ' ' + (a < c ? a + ' <-> ' + c : c + ' <-> ' + a);
        var v = conv[key] || (conv[key] = { name: key, packets: 0, bytes: 0 });
        v.packets++; v.bytes += p.origLen;
      }
      (m.dnsNames || []).forEach(function (n) { if (n) bump(dns, n); });
      /* The same request seen twice is one request; the repeat is already counted as a problem below. */
      if (m.method && m.retrans) httpRepeats++;
      else if (m.method && m.host) bump(http, m.host);
      if (m.sni) bump(sni, m.sni);
      if (m.error) {
        if (m.retrans) prob.retrans++; else if (m.errKind === 'TCP Reset') prob.reset++; else prob.other++;
      }
    });
    var protos = Object.keys(byProto).map(function (k) { return { proto: k, packets: byProto[k].packets, bytes: byProto[k].bytes }; })
      .sort(function (x, y) { return y.packets - x.packets || (x.proto < y.proto ? -1 : 1); });
    var top = Object.keys(conv).map(function (k) { return conv[k]; })
      .sort(function (x, y) { return y.bytes - x.bytes || (x.name < y.name ? -1 : 1); }).slice(0, 8);
    var dur = packets.length ? packets[packets.length - 1].rel_t - packets[0].rel_t : 0;
    var list = function (o) { return Object.keys(o).map(function (k) { return { name: k, count: o[k] }; }).sort(function (x, y) { return y.count - x.count || (x.name < y.name ? -1 : 1); }).slice(0, 10); };
    return { hosts: { dns: list(dns), http: list(http), sni: list(sni) }, httpRepeats: httpRepeats, packets: packets.length, bytes: bytes, duration: dur, protos: protos, top: top, problems: prob };
  }

  /* ---------------------------- stream follow ----------------------------- */
  function isTcp(p) { return !!(p && p.m && p.m.tcp && p.m.ipSrc); }
  function streamKey(m) {
    var a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp;
    return a < b ? a + '|' + b : b + '|' + a;
  }
  /* Rebuilds both directions of the TCP connection that holds packet `pkt`.
     Retransmitted and overlapping data is used once. Gaps are marked. */
  function follow(packets, pkt) {
    if (!isTcp(pkt)) return null;
    var key = streamKey(pkt.m);
    var clientIp = pkt.m.ipSrc, clientPort = pkt.m.sp;
    var syn = null, list = [];
    packets.forEach(function (p) {
      if (isTcp(p) && streamKey(p.m) === key) {
        list.push(p);
        if (!syn && (p.m.flags & 2) && !(p.m.flags & 16)) syn = p;
      }
    });
    if (syn) { clientIp = syn.m.ipSrc; clientPort = syn.m.sp; }
    var dirs = { c: [], s: [] };
    list.forEach(function (p) {
      if (!p.m.tcp.len || p.m.retrans) return;
      var side = (p.m.ipSrc === clientIp && p.m.sp === clientPort) ? 'c' : 's';
      dirs[side].push(p);
    });
    var out = { key: key, packets: list.length, client: clientIp + ':' + clientPort, chunks: [], bytes: { c: 0, s: 0 }, gaps: 0 };
    var perDir = {};
    ['c', 's'].forEach(function (side) {
      var arr = dirs[side].slice().sort(function (x, y) { return x.rel.seq - y.rel.seq || x.no - y.no; });
      var next = null, chunks = [];
      arr.forEach(function (p) {
        var tcp = p.m.tcp, seq = p.rel.seq, data = p.data.subarray(tcp.ps, tcp.pe), skip = 0;
        if (next !== null) {
          if (seq + data.length <= next) return;          /* only repeats data already seen */
          if (seq < next) skip = next - seq;              /* partial overlap */
          else if (seq > next) { chunks.push({ side: side, gap: seq - next, no: p.no, rel_t: p.rel_t }); out.gaps++; }
        }
        chunks.push({ side: side, bytes: data.subarray(skip), no: p.no, rel_t: p.rel_t });
        out.bytes[side] += data.length - skip;
        next = seq + data.length;
      });
      perDir[side] = chunks;
    });
    /* merge the two directions in capture order, joining neighbours that share a direction */
    var all = perDir.c.concat(perDir.s).sort(function (x, y) { return x.no - y.no; });
    all.forEach(function (ch) {
      var last = out.chunks[out.chunks.length - 1];
      if (last && !ch.gap && !last.gap && last.side === ch.side) {
        var joined = new Uint8Array(last.bytes.length + ch.bytes.length);
        joined.set(last.bytes, 0); joined.set(ch.bytes, last.bytes.length);
        last.bytes = joined;
      } else out.chunks.push({ side: ch.side, bytes: ch.bytes, gap: ch.gap, no: ch.no });
    });
    return out;
  }
  function printable(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      if (b === 10 || b === 13 || b === 9 || (b >= 32 && b < 127)) s += String.fromCharCode(b);
      else s += '.';
    }
    return s;
  }
  function streamText(res) {
    return res.chunks.map(function (c) { return c.gap ? '[missing ' + c.gap + ' bytes]' : printable(c.bytes); }).join('\n');
  }

  /* -------------------------------- UI ------------------------------------ */
  function dialog(id, title, body) {
    var old = $(id); if (old) old.remove();
    var prev = document.activeElement;
    var el = document.createElement('div');
    el.id = id; el.className = 'xdlg';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1">' +
      '<button class="x close" type="button" data-xclose aria-label="' + esc(t('Close')) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<h2 class="xtitle">' + esc(title) + '</h2>' + body + '</div>';
    /* focus goes in on open, Tab stays inside, and closing puts focus back where it was */
    function close() {
      el.remove();
      try {
        if (prev && prev.focus && document.contains(prev)) {
          prev.focus();
          if (document.activeElement === prev) return;
        }
      } catch (e) { /* gone */ }
      var fb = $('filter');
      if (fb && fb.focus) fb.focus();
    }
    el.addEventListener('click', function (e) { if (e.target.closest('[data-xclose]')) close(); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); close(); return; }
      if (e.key === 'Tab') {
        var f = Array.prototype.slice.call(el.querySelectorAll('button, input, select, textarea')).filter(function (x) { return !x.disabled && x.type !== 'hidden'; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      }
    });
    document.body.appendChild(el);
    el._close = close;
    try {
      var target = el.querySelector('input, textarea, select') || el.querySelector('.x.close') || el.querySelector('.dialog');
      target.focus();
    } catch (e) { /* nothing to focus */ }
    return el;
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') document.querySelectorAll('.xdlg').forEach(function (n) { n.remove(); });
  });

  function hostsHtml(h) {
    var block = function (title, rows, col) {
      return rows.length ? '<h4>' + t(title) + '</h4><table class="xtable"><tbody>' + rows.map(function (r) {
        return '<tr><td class="mono" dir="ltr">' + esc(r.name) + '</td><td class="num">' + r.count + '</td></tr>';
      }).join('') + '</tbody></table>' : '';
    };
    var out = block('DNS names', h.dns) + block('HTTP hosts', h.http) + block('TLS server names', h.sni);
    return out ? '<h3>' + t('Names seen') + '</h3>' + out : '';
  }

  /* packets per time slot, for the small chart */
  function timeline(packets, slots) {
    slots = slots || 40;
    var out = new Array(slots).fill(0);
    if (!packets.length) return out;
    var dur = packets[packets.length - 1].rel_t - packets[0].rel_t;
    packets.forEach(function (p) {
      var k = dur > 0 ? Math.min(slots - 1, Math.floor((p.rel_t - packets[0].rel_t) / dur * slots)) : 0;
      out[k]++;
    });
    return out;
  }
  function chartHtml(packets) {
    var data = timeline(packets, 40), max = Math.max.apply(null, data) || 1, w = 760, h = 90, bw = w / data.length;
    var bars = data.map(function (v, i) {
      var bh = v ? Math.max(2, v / max * (h - 6)) : 0;
      return '<rect x="' + (i * bw + 1).toFixed(1) + '" y="' + (h - bh).toFixed(1) + '" width="' + (bw - 2).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2"><title>' + v + '</title></rect>';
    }).join('');
    return '<h3>' + t('Traffic over time') + '</h3><svg class="xchart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="' + esc(t('Traffic over time')) + '">' + bars + '</svg>' +
      '<div class="xaxis" dir="ltr"><span>0 s</span><span>' + (packets[packets.length - 1].rel_t - packets[0].rel_t).toFixed(3) + ' s</span></div>';
  }
  App.stats = stats; App.timeline = timeline;
  function summaryText(packets, name) {
    var s = stats(packets), L = [];
    L.push('TabShark summary' + (name ? ': ' + name : ''));
    L.push('Packets: ' + s.packets + ', bytes: ' + s.bytes + ', duration: ' + s.duration.toFixed(3) + ' s');
    L.push('Protocols: ' + s.protos.map(function (r) { return r.proto + ' ' + r.packets; }).join(', '));
    if (s.top.length) L.push('Top conversation: ' + s.top[0].name + ' (' + s.top[0].packets + ' packets, ' + s.top[0].bytes + ' bytes)');
    var pr = s.problems;
    L.push('Problems: ' + pr.retrans + ' retransmissions, ' + pr.reset + ' resets, ' + pr.other + ' other');
    if (s.httpRepeats) L.push('Repeated HTTP requests not counted: ' + s.httpRepeats);
    ['dns', 'http', 'sni'].forEach(function (k) {
      if (s.hosts[k].length) L.push({ dns: 'DNS names', http: 'HTTP hosts', sni: 'TLS server names' }[k] + ': ' + s.hosts[k].map(function (h) { return h.name + ' (' + h.count + ')'; }).join(', '));
    });
    return L.join('\n');
  }

  function showStats() {
    var pk = App.state.packets;
    if (!pk.length) return;
    var s = stats(pk), max = s.protos.length ? s.protos[0].packets : 1;
    var rows = s.protos.map(function (r) {
      var pct = (r.packets / s.packets * 100);
      return '<tr><td>' + esc(r.proto) + '</td><td class="num">' + r.packets.toLocaleString() + '</td><td class="num">' + fmtBytes(r.bytes) +
        '</td><td class="barcell"><span class="bar" style="width:' + (r.packets / max * 100).toFixed(1) + '%"></span><span class="pct">' + pct.toFixed(1) + '%</span></td></tr>';
    }).join('');
    var top = s.top.map(function (r) {
      return '<tr><td class="mono">' + esc(r.name) + '</td><td class="num">' + r.packets.toLocaleString() + '</td><td class="num">' + fmtBytes(r.bytes) + '</td></tr>';
    }).join('');
    var pr = s.problems, total = pr.retrans + pr.reset + pr.other;
    var probs = total ? '<ul class="xlist"><li>' + t('Retransmissions') + ': <b>' + pr.retrans + '</b></li><li>' + t('Resets') + ': <b>' + pr.reset +
      '</b></li><li>' + t('Malformed or other') + ': <b>' + pr.other + '</b></li></ul>' : '<p>' + t('No problems found.') + '</p>';
    var sel = dialog('xstats', t('Capture statistics'),
      '<div class="xsummary"><div><span>' + t('Packets') + '</span><b>' + s.packets.toLocaleString() + '</b></div><div><span>' + t('Bytes') + '</span><b>' + fmtBytes(s.bytes) +
      '</b></div><div><span>' + t('Duration') + '</span><b>' + s.duration.toFixed(3) + ' s</b></div></div>' +
      '<h3>' + t('Protocols') + '</h3><table class="xtable"><thead><tr><th>' + t('Protocol') + '</th><th class="num">' + t('Packets') + '</th><th class="num">' + t('Bytes') + '</th><th>' + t('Share') + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (top ? '<h3>' + t('Top conversations') + '</h3><table class="xtable"><thead><tr><th>' + t('Conversation') + '</th><th class="num">' + t('Packets') + '</th><th class="num">' + t('Bytes') + '</th></tr></thead><tbody>' + top + '</tbody></table>' : '') +
      chartHtml(pk) + hostsHtml(s.hosts) +
      '<h3>' + t('Problems') + '</h3>' + probs +
      '<div class="xactions"><button class="btn ghost" type="button" data-xsum>' + t('Copy summary') + '</button></div>');
    sel.querySelector('[data-xsum]').addEventListener('click', function () {
      try { navigator.clipboard.writeText(summaryText(pk, App.state.name)).then(function () { App.toast(t('Summary copied.')); }); } catch (err) { /* clipboard blocked */ }
    });
  }

  function showFollow() {
    var st = App.state, p = st.packets[st.sel];
    if (!isTcp(p)) { App.toast(t('Select a TCP packet first.'), true); return; }
    var res = follow(st.packets, p);
    var body;
    if (!res.bytes.c && !res.bytes.s) body = '<p>' + t('This stream has no data.') + '</p>';
    else {
      body = '<div class="xmeta"><div dir="ltr">' + esc(res.key.replace('|', '  <->  ')) + '</div><div>' + res.packets + ' ' + t('packets') + ' &middot; ' +
        t('Client to server') + ': <span dir="ltr">' + fmtBytes(res.bytes.c) + '</span> &middot; ' + t('Server to client') + ': <span dir="ltr">' + fmtBytes(res.bytes.s) + '</span></div></div>' +
        '<div class="xstream" dir="ltr">' + res.chunks.map(function (c) {
          return c.gap ? '<pre class="gap">[missing ' + c.gap + ' bytes]</pre>' : '<pre class="' + (c.side === 'c' ? 'cl' : 'sv') + '">' + esc(printable(c.bytes)) + '</pre>';
        }).join('') + '</div>' +
        '<div class="xactions"><button class="btn" type="button" data-xcopy>' + t('Copy text') + '</button><button class="btn ghost" type="button" data-xfilter>' + t('Filter to this stream') + '</button>' +
        (res.bytes.c ? '<button class="btn ghost" type="button" data-xsave="c">' + t('Save client data') + '</button>' : '') +
        (res.bytes.s ? '<button class="btn ghost" type="button" data-xsave="s">' + t('Save server data') + '</button>' : '') + '</div>';
    }
    var el = dialog('xfollow', t('Follow TCP stream'), body);
    var copy = el.querySelector('[data-xcopy]');
    if (copy) copy.addEventListener('click', function () {
      var txt = streamText(res);
      try { navigator.clipboard.writeText(txt).then(function () { App.toast(t('Copied.')); }); } catch (e) { /* clipboard blocked */ }
    });
    el.querySelectorAll('[data-xsave]').forEach(function (b) {
      b.addEventListener('click', function () {
        var side = b.dataset.xsave;
        download(new Blob([sideBytes(res, side)], { type: 'application/octet-stream' }), baseName() + '-' + (side === 'c' ? 'client' : 'server') + '.bin');
      });
    });
    var flt = el.querySelector('[data-xfilter]');
    if (flt) flt.addEventListener('click', function () {
      var m = p.m, a = m.ipSrc, b = m.ipDst, pa = m.sp, pb = m.dp, f;
      f = (m.ipv === 6 ? 'ipv6' : 'ip') + '.addr == ' + a + ' && ' + (m.ipv === 6 ? 'ipv6' : 'ip') + '.addr == ' + b + ' && tcp.port == ' + pa + ' && tcp.port == ' + pb;
      App.setFilter(f); el.remove();
    });
  }

  /* --------------------------- saved filters ------------------------------ */
  var FKEY = 'tabshark.filters', FMAX = 30;
  var SavedFilters = {
    load: function () { try { var v = JSON.parse(localStorage.getItem(FKEY) || '[]'); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && x; }) : []; } catch (e) { return []; } },
    save: function (list) { try { localStorage.setItem(FKEY, JSON.stringify(list.slice(0, FMAX))); localStorage.setItem('tabshark.filters.at', String(Date.now())); } catch (e) { /* session only */ } try { document.dispatchEvent(new window.CustomEvent('tabshark:filters-changed')); } catch (e) { /* none */ } },
    add: function (f) {
      f = String(f || '').trim(); if (!f) return false;
      var l = SavedFilters.load().filter(function (x) { return x !== f; }); l.unshift(f); SavedFilters.save(l); return true;
    },
    remove: function (f) { SavedFilters.save(SavedFilters.load().filter(function (x) { return x !== f; })); }
  };
  /* The saved filters live in localStorage, which every tab of the app shares. A change made in another tab
     reaches this one only as a storage event, and nothing was listening, so an open list kept showing what was
     true when it was drawn: filters deleted in one tab still there, filters saved in one tab missing from the
     other. This is the notice, and it redraws the open list in place. */
  var filterRedraw = null;
  try {
    window.addEventListener('storage', function (e) {
      if (!e || (e.key !== FKEY && e.key !== null)) return;
      if (!filterRedraw) return;
      try { filterRedraw(); } catch (x) { /* none */ }
    });
  } catch (e) { /* no storage events here */ }
  function showFilters() {
    var el = null;
    var render = function () {
      /* A redraw can land while the person is standing on a row, so remember where focus was and put it back. */
      var had = document.activeElement;
      var fi = had && had.getAttribute ? had.getAttribute('data-fi') : null;
      /* Follow the filter, not the slot: another tab may have inserted a row above it. */
      var fname = (fi !== null && had.textContent) ? had.textContent : null;
      var fd = had && had.getAttribute ? had.getAttribute('data-fdel') : null;
      var fs = !!(had && had.hasAttribute && had.hasAttribute('data-fsave'));
      var l = SavedFilters.load();
      var body = '<div class="xactions"><button class="btn" type="button" data-fsave>' + t('Save current filter') + '</button></div>' +
        (l.length ? '<ul class="xflist">' + l.map(function (f, i) {
          return '<li><button class="xfapply" type="button" data-fi="' + i + '" dir="ltr">' + esc(f) + '</button><button class="x" type="button" data-fdel="' + i + '" aria-label="' + esc(t('Delete')) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></li>';
        }).join('') + '</ul>' : '<p>' + t('No saved filters yet.') + '</p>');
      el = dialog('xfilters', t('Saved filters'), body);
      /* Only a list that is actually on screen can be stale, so the redraw stops watching once it is closed. */
      filterRedraw = function () {
        if (!el || !el.isConnected) { filterRedraw = null; return; }
        render();
        try { if (App && App.toast) App.toast(t('Saved filters changed in another tab.')); } catch (x) { /* none */ }
      };
      var back = null;
      if (fname !== null) { var cands = el.querySelectorAll('[data-fi]'); for (var ci = 0; ci < cands.length; ci++) { if (cands[ci].textContent === fname) { back = cands[ci]; break; } } }
      if (!back && fi !== null) back = el.querySelector('[data-fi="' + fi + '"]');
      if (!back && fd !== null) back = el.querySelector('[data-fdel="' + fd + '"]');
      if (!back && fs) back = el.querySelector('[data-fsave]');
      if (back) { try { back.focus(); } catch (x) { /* none */ } }
      el.querySelector('[data-fsave]').addEventListener('click', function () {
        var cur = App.state.filterText;
        if (!cur) { App.toast(t('Type a filter first.'), true); return; }
        SavedFilters.add(cur); App.toast(t('Filter saved.')); render();
      });
      el.addEventListener('click', function (e) {
        var a = e.target.closest('[data-fi]'), d = e.target.closest('[data-fdel]');
        if (a) { App.setFilter(l[+a.dataset.fi]); el.remove(); }
        else if (d) { SavedFilters.remove(l[+d.dataset.fdel]); render(); }
      });
    };
    render();
  }

  /* ------------------------------ time mode ------------------------------- */
  var MODES = [['rel', 'Time: relative'], ['delta', 'Time: since previous'], ['utc', 'Time: UTC clock']];
  function cycleTime() {
    var cur = App.state.timeMode || 'rel', i = 0;
    MODES.forEach(function (m, k) { if (m[0] === cur) i = k; });
    var next = MODES[(i + 1) % MODES.length];
    App.setTimeMode(next[0]);
    var b = $('xb-time'); if (b) b.textContent = t(next[1]);
  }

  /* ------------------------------ save as pcap ---------------------------- */
  /* Classic pcap, nanosecond timestamps, so nothing is lost when re-opened. */
  function toPcap(packets, indexes, linkType) {
    var total = 24;
    indexes.forEach(function (i) { total += 16 + packets[i].data.length; });
    var buf = new ArrayBuffer(total), dv = new DataView(buf), u8 = new Uint8Array(buf), o = 0;
    dv.setUint32(0, 0xa1b23c4d, true); dv.setUint16(4, 2, true); dv.setUint16(6, 4, true);
    dv.setInt32(8, 0, true); dv.setUint32(12, 0, true); dv.setUint32(16, 262144, true); dv.setUint32(20, linkType >>> 0, true);
    o = 24;
    indexes.forEach(function (i) {
      var p = packets[i];
      dv.setUint32(o, p.sec >>> 0, true); dv.setUint32(o + 4, p.nsec >>> 0, true);
      dv.setUint32(o + 8, p.data.length, true); dv.setUint32(o + 12, Math.max(p.origLen, p.data.length), true);
      u8.set(p.data, o + 16); o += 16 + p.data.length;
    });
    return buf;
  }
  function download(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function baseName() { return (App.state.name || 'capture').replace(/\.[^.]+$/, '').replace(/[^\w.\- ]+/g, '_'); }
  function savePcap() {
    var st = App.state;
    if (!st.view.length) { App.toast(t('Nothing to export.'), true); return; }
    var buf = toPcap(st.packets, st.view, st.cap.linkType);
    download(new Blob([buf], { type: 'application/vnd.tcpdump.pcap' }), baseName() + '-filtered.pcap');
    App.toast(t('Exported') + ' ' + st.view.length.toLocaleString() + ' ' + t('packets'));
  }

  /* ------------------------------ go to packet ---------------------------- */
  function gotoPacket(n) {
    var st = App.state, idx = -1;
    for (var i = 0; i < st.packets.length; i++) if (st.packets[i].no === n) { idx = i; break; }
    if (idx < 0) { App.toast(t('No such packet.'), true); return false; }
    var vi = st.view.indexOf(idx);
    if (vi < 0) { App.toast(lang() === 'ar' ? t('Packet number') + ' ' + n + ' ' + t('is hidden by the current filter.') : 'Packet ' + n + ' ' + t('is hidden by the current filter.'), true); return false; }
    App.selectView(vi, true);
    return true;
  }
  function showGoto() {
    if (!App.state.packets.length) return;
    var el = dialog('xgoto', t('Go to packet'),
      '<form class="xgoto"><input id="xgoto-n" type="number" min="1" inputmode="numeric" aria-label="' + esc(t('Packet number')) + '" placeholder="' + esc(t('Packet number')) + '">' +
      '<button class="btn primary" type="submit">' + t('Go') + '</button></form>');
    var input = el.querySelector('#xgoto-n'); input.focus();
    el.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var n = parseInt(input.value, 10);
      if (!(n >= 1)) { App.toast(t('No such packet.'), true); return; }
      if (gotoPacket(n)) el.remove();
    });
  }
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'g' || e.key === 'G') && App.state.packets.length) {
      /* the desktop shell brings its own go-to dialog with keyboard handling. Opening both on
         the same key stacked two dialogs and left focus on the one the other one removed. */
      if (window.TabSharkDesktopTools) return;
      e.preventDefault(); showGoto();
    }
  });

  /* ------------------------------- copy hex ------------------------------- */
  function hexDump(d) {
    var out = [];
    for (var o = 0; o < d.length; o += 16) {
      var row = d.subarray(o, o + 16), h = '', a = '';
      for (var i = 0; i < 16; i++) {
        if (i < row.length) { h += (row[i] < 16 ? '0' : '') + row[i].toString(16) + ' '; a += row[i] >= 32 && row[i] < 127 ? String.fromCharCode(row[i]) : '.'; }
        else h += '   ';
        if (i === 7) h += ' ';
      }
      out.push(('0000' + o.toString(16)).slice(-4) + '  ' + h + ' ' + a);
    }
    return out.join('\n');
  }
  function copyHex() {
    var st = App.state, p = st.packets[st.sel];
    if (!p) { App.toast(t('Select a packet first.'), true); return; }
    try { navigator.clipboard.writeText(hexDump(p.data)).then(function () { App.toast(t('Hex copied.')); }); } catch (e) { /* clipboard blocked */ }
  }

  /* --------------------------------- marks -------------------------------- */
  function refreshView() {
    var st = App.state;
    if (/frame\.marked/.test(st.filterText)) App.applyFilter(st.filterText, true); else App.renderRows();
  }
  function toggleMark() {
    var st = App.state, p = st.packets[st.sel];
    if (!p) { App.toast(t('Select a packet first.'), true); return false; }
    p.marked = !p.marked;
    refreshView();
    return p.marked;
  }
  function nextMark() {
    var st = App.state, n = st.packets.length;
    if (!n) return false;
    for (var k = 1; k <= n; k++) {
      var i = (Math.max(st.sel, -1) + k) % n;
      if (st.packets[i].marked) {
        var vi = st.view.indexOf(i);
        if (vi >= 0) { App.selectView(vi, true); return true; }
      }
    }
    App.toast(t('No marked packets.'), true);
    return false;
  }
  var plistEl = $('plist');
  if (plistEl) plistEl.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'm' || e.key === 'M') { e.preventDefault(); if (e.shiftKey) nextMark(); else toggleMark(); }
  });

  /* ------------------------------ problems list --------------------------- */
  function problems(packets) {
    var out = [];
    packets.forEach(function (p) { if (p.m.error) out.push({ no: p.no, time: p.rel_t, kind: p.m.errKind || 'Problem', info: p.m.info }); });
    return out;
  }
  function jumpTo(no) {
    var st = App.state, idx = -1;
    for (var i = 0; i < st.packets.length; i++) if (st.packets[i].no === no) { idx = i; break; }
    if (idx < 0) return false;
    if (st.view.indexOf(idx) < 0) App.setFilter('');
    var vi = st.view.indexOf(idx);
    if (vi < 0) return false;
    App.selectView(vi, true);
    return true;
  }
  function showProblems() {
    var list = problems(App.state.packets);
    if (!App.state.packets.length) return;
    var body = list.length ? '<table class="xtable xprob"><thead><tr><th class="num">No.</th><th>' + t('Kind') + '</th><th>' + t('Info') + '</th></tr></thead><tbody>' +
      list.map(function (r) {
        return '<tr data-xno="' + r.no + '" tabindex="0" role="button" aria-label="' + esc(t('Go to packet') + ' ' + r.no) + '"><td class="num">' + r.no + '</td><td>' + esc(arw('proto', t(r.kind))) + '</td><td class="mono"' + (lang() === 'ar' ? ' dir="rtl"' : ' dir="ltr"') + '>' + esc(arw('info', r.info)) + '</td></tr>';
      }).join('') + '</tbody></table>' : '<p>' + t('No problems found.') + '</p>';
    var el = dialog('xprob', t('Problems list'), body);
    el.addEventListener('click', function (ev) {
      var tr = ev.target.closest('[data-xno]');
      if (tr && jumpTo(+tr.dataset.xno)) el.remove();
    });
    /* the rows are the only way to jump from the list, so they answer Enter and Space as well as a click */
    el.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var tr = ev.target.closest && ev.target.closest('[data-xno]');
      if (!tr) return;
      ev.preventDefault();
      if (jumpTo(+tr.dataset.xno)) el.remove();
    });
  }

  /* ------------------------------- save stream ---------------------------- */
  function sideBytes(res, side) {
    var parts = res.chunks.filter(function (c) { return c.side === side && !c.gap; }).map(function (c) { return c.bytes; });
    var total = parts.reduce(function (a, b) { return a + b.length; }, 0), out = new Uint8Array(total), o = 0;
    parts.forEach(function (b) { out.set(b, o); o += b.length; });
    return out;
  }

  function exportCsv() {
    var st = App.state;
    if (!st.view.length) { App.toast(t('Nothing to export.'), true); return; }
    var csv = toCSV(st.packets, st.view);
    download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), baseName() + '-packets.csv');
    App.toast(t('Exported') + ' ' + st.view.length.toLocaleString() + ' ' + t('packets'));
  }

  function addButtons() {
    var bar = $('filterbar'); if (!bar || $('xbtns')) return;
    var wrap = document.createElement('div');
    wrap.id = 'xbtns'; wrap.className = 'xbtns';
    [['xb-filters', 'Saved filters', showFilters], ['xb-time', 'Time: relative', cycleTime], ['xb-stats', 'Statistics', showStats], ['xb-follow', 'Follow stream', showFollow], ['xb-csv', 'Export CSV', exportCsv], ['xb-pdf', 'PDF report', function () { if (App.report) App.report(); }], ['xb-pcap', 'Save as pcap', savePcap], ['xb-goto', 'Go to packet', showGoto], ['xb-mark', 'Mark', toggleMark], ['xb-nextmark', 'Next mark', nextMark], ['xb-prob', 'Problems list', showProblems]].forEach(function (b) {
      var btn = document.createElement('button');
      btn.className = 'btn ghost sm'; btn.type = 'button'; btn.id = b[0]; btn.textContent = t(b[1]);
      btn.addEventListener('click', b[2]);
      wrap.appendChild(btn);
    });
    var row = document.createElement('div'), chips = $('chips');
    row.className = 'chiprow';
    bar.insertBefore(row, chips);
    row.appendChild(chips); row.appendChild(wrap);
  }
  addButtons();
  (function addCopyHex() {
    var meta = $('hex-meta'); if (!meta || !meta.parentNode) return;
    var b = document.createElement('button');
    b.className = 'mini'; b.type = 'button'; b.id = 'xb-copyhex'; b.textContent = t('Copy hex');
    b.addEventListener('click', copyHex);
    meta.parentNode.appendChild(b);
  })();

  window.TabSharkExtras = { timeline: timeline, summaryText: summaryText, toggleMark: toggleMark, nextMark: nextMark, problems: problems, jumpTo: jumpTo, sideBytes: sideBytes, toPcap: toPcap, hexDump: hexDump, gotoPacket: gotoPacket, SavedFilters: SavedFilters, toCSV: toCSV, stats: stats, follow: follow, streamText: streamText, printable: printable };
})();
