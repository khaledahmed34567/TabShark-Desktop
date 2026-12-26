/* TabShark PDF report. Built fully on this device: the pages are drawn on a canvas with the same fonts as the app,
   then packed into a PDF file by the small writer below. Nothing is uploaded, no library, no network. English and Arabic (right to left). */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App) return;
  var $ = function (id) { return document.getElementById(id); };
  var W = 1240, H = 1754, M = 84;
  var C = { bg: '#FAF7F2', surf: '#FFFFFF', elev: '#F1ECE4', border: '#E3DCD0', acc: '#2563EB', acc2: '#F59E0B', text: '#1F2937', text2: '#5B6472', err: '#F87171', warn: '#FBBF24', ok: '#34D399' };
  var FAM = { tcp: '#7C3AED', udp: '#2563EB', web: '#16A34A', dns: '#0891B2', icmp: '#D97706', other: '#6B7280' };
  var LOGO = 'data:image/png;base64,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';
  var UI = '"RB","Azer","Segoe UI",Tahoma,Arial,sans-serif', DISP = '"RB","Azal Display","Azer","Segoe UI",sans-serif', COVER = '"Khalaya","RB","Azal Display","Segoe UI",sans-serif', MONO = 'Consolas,"Cascadia Mono","Courier New",monospace';

  var S = {
    en: { report: 'Capture report', sub: 'Packet analysis report', file: 'File', made: 'Created', overview: 'Overview', packets: 'Packets', bytes: 'Data', duration: 'Duration', protocols: 'Protocols',
      conversations: 'Conversations', problems: 'Problems', share: 'Share', protocol: 'Protocol', time: 'Traffic over time', top: 'Top conversations', conv: 'Conversation', names: 'Names seen',
      dns: 'DNS names', http: 'HTTP hosts', sni: 'TLS server names', none: 'No problems found.', retrans: 'Retransmissions', resets: 'Resets', other: 'Malformed or other',
      plist: 'Packet list', pprob: 'Packets with problems', no: 'No.', t: 'Time', src: 'Source', dst: 'Destination', len: 'Length', info: 'Info', page: 'Page', of: 'of',
      foot: 'Created on this device by TabShark. The capture was not uploaded.', scan: 'Scan to verify', nocode: 'No verification code: it was made offline.', first: 'Showing the first', outof: 'of', pk: 'packets', maxpre: 'max ', maxsuf: ' packets', nonames: 'No names found.', busy: 'Creating the PDF report...', saved: 'Report saved:', errp: 'Could not build the report: ', empty: 'Open a capture first.', sec: 's', summary: 'Summary' },
    ar: { report: 'تقرير الالتقاط', sub: 'تقرير تحليل الحزم', file: 'الملف', made: 'تاريخ الإنشاء', overview: 'نظرة عامة', packets: 'الحزم', bytes: 'البيانات', duration: 'المدة', protocols: 'البروتوكولات',
      conversations: 'المحادثات', problems: 'المشاكل', share: 'النسبة', protocol: 'البروتوكول', time: 'حركة المرور عبر الوقت', top: 'أكثر المحادثات نشاطًا', conv: 'المحادثة', names: 'الأسماء الظاهرة',
      dns: 'أسماء DNS', http: 'مضيفات HTTP', sni: 'أسماء خوادم TLS', none: 'لم يتم العثور على مشاكل.', retrans: 'إعادة إرسال', resets: 'إعادة ضبط', other: 'تالفة أو غيرها',
      plist: 'قائمة الحزم', pprob: 'الحزم التي بها مشاكل', no: 'رقم', t: 'الوقت', src: 'المصدر', dst: 'الوجهة', len: 'الطول', info: 'التفاصيل', page: 'صفحة', of: 'من',
      foot: 'أُنشئ على هذا الجهاز بواسطة TabShark. لم يتم رفع ملف الالتقاط.', scan: 'امسح للتحقق', nocode: 'من غير كود تحقق: اتعمل من غير اتصال.', first: 'عرض أول', outof: 'من', pk: 'حزمة', maxpre: 'أقصى عدد في الثانية: ', maxsuf: '', nonames: 'لا توجد أسماء.', busy: 'جارٍ إنشاء تقرير PDF...', saved: 'تم حفظ التقرير:', errp: 'تعذّر إنشاء التقرير: ', empty: 'افتح ملف التقاط أولًا.', sec: 'ث', summary: 'الملخص' }
  };

  Object.assign(S.en, { findings: 'Findings and recommendations', fsub: 'What the analysis found, why it matters and what to do', crit: 'Critical', high: 'High', med: 'Medium', low: 'Low', info: 'Info',
    mean: 'What it means', evid: 'Evidence', todo: 'What to do', nofind: 'No security or health findings in this capture.', nf: 'findings', top: 'Top conversations', maxsev: 'Highest severity', fcont: 'Findings (continued)', ev: 'Occurrences' });
  Object.assign(S.ar, { findings: 'النتائج والتوصيات', fsub: 'ما وجده التحليل، ولماذا يهم، وماذا تفعل', crit: 'حرج', high: 'عالٍ', med: 'متوسط', low: 'منخفض', info: 'معلومة',
    mean: 'ماذا يعني', evid: 'الدليل', todo: 'ماذا تفعل', nofind: 'لا توجد نتائج أمنية أو أعطال في هذا الالتقاط.', nf: 'نتيجة', top: 'أكثر المحادثات نشاطًا', maxsev: 'أعلى خطورة', fcont: 'النتائج (تابع)', ev: 'عدد المرات' });
  var SEV = { critical: '#E11D48', high: '#DC2626', medium: '#D97706', low: '#2563EB', info: '#6B7280' };
  var SEVKEY = { critical: 'crit', high: 'high', medium: 'med', low: 'low', info: 'info' };
  var lang = function () { try { return localStorage.getItem('tabshark.lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var famColor = function (p) {
    p = String(p || '');
    if (/^(HTTP|TLS|SSL|QUIC)/i.test(p)) return FAM.web; if (/^DNS/i.test(p)) return FAM.dns; if (/^TCP/i.test(p)) return FAM.tcp;
    if (/^UDP/i.test(p)) return FAM.udp; if (/^ICMP/i.test(p)) return FAM.icmp; return FAM.other;
  };
  var fmtBytes = function (n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };
  var hasAr = function (s) { return /[\u0600-\u06FF]/.test(s); };

  /* ------------------------------ report data ------------------------------ */
  var MAX_ROWS = 120, MAX_PROB = 30;
  function model(state, lg) {
    var pk = state.packets, s = App.stats(pk), conv = {};
    pk.forEach(function (p) { var m = p.m; if (m.ipSrc && (m.l4 === 'tcp' || m.l4 === 'udp')) { var a = m.ipSrc + ':' + m.sp, c = m.ipDst + ':' + m.dp; conv[a < c ? a + c : c + a] = 1; } });
    var row = function (p) { return { no: p.no, t: p.rel_t.toFixed(6), src: p.m.src || '', dst: p.m.dst || '', proto: p.m.proto || '', len: p.origLen, info: p.m.info || '', err: !!p.m.error }; };
    var bad = pk.filter(function (p) { return p.m.error; });
    var fl = App.findings ? App.findings(pk) : [], fcount = App.findingsCount ? App.findingsCount(fl) : {};
    fl = fl.map(function (f) { return { sev: f.sev, count: f.count, title: f.t[lg] || f.t.en, what: f.what[lg] || f.what.en, rec: f.rec[lg] || f.rec.en, ev: f.ev(lg) }; });
    return { lang: lg, f: fl, fc: fcount, name: state.name || 'capture', date: new Date(), s: s, conversations: Object.keys(conv).length, timeline: App.timeline(pk, 40),
      rows: pk.slice(0, MAX_ROWS).map(row), totalRows: pk.length, bad: bad.slice(0, MAX_PROB).map(row), totalBad: bad.length };
  }

  /* -------------------------------- drawing -------------------------------- */
  function Pen(ctx, rtl, L) { this.c = ctx; this.rtl = rtl; this.L = L; }
  Pen.prototype.x = function (x, w) { return this.rtl ? W - x - w : x; };
  Pen.prototype.rect = function (x, y, w, h, fill, r, stroke) {
    var c = this.c, bx = this.x(x, w); c.beginPath();
    if (r && c.roundRect) c.roundRect(bx, y, w, h, r); else c.rect(bx, y, w, h);
    if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); }
  };
  /* wrap every run of Latin letters, digits and their joiners (IPs, MACs, ports, "ARP: 2", arrows) in a left-to-right isolate so mixed Arabic lines read in the right order */
  var LTRRUN = /[A-Za-z0-9](?:[A-Za-z0-9.:\/_@%+\-]*[A-Za-z0-9])?(?:(?:: |, | \u2192 | \u2190 | |\u2192|\u2190)[A-Za-z0-9](?:[A-Za-z0-9.:\/_@%+\-]*[A-Za-z0-9])?)*/g;
  function isolate(s) { return s.replace(LTRRUN, function (m) { return '\u2066' + m + '\u2069'; }); }
  Pen.prototype.fit = function (s, w) {
    var c = this.c; s = String(s); if (c.measureText(s).width <= w) return s;
    while (s.length > 1 && c.measureText(s + '\u2026').width > w) s = s.slice(0, -1);
    return s + '\u2026';
  };
  /* text inside the box x..x+w (left to right layout coordinates, mirrored on Arabic pages). align: start | end | center */
  Pen.prototype.text = function (s, x, y, w, o) {
    o = o || {}; var c = this.c; s = String(s == null ? '' : s);
    var size = o.size || 24;
    c.font = (o.weight || 400) + ' ' + size + 'px ' + (o.font || UI); c.fillStyle = o.color || C.text; c.textBaseline = o.base || 'alphabetic';
    c.direction = o.ltr ? 'ltr' : (o.rtl || hasAr(s)) ? 'rtl' : 'ltr';
    if (o.fit !== false && w) s = this.fit(s, w);
    if (c.direction === 'rtl') s = isolate(s);
    var bx = this.x(x, w || 0), al = o.align || 'start';
    if (al === 'center') { c.textAlign = 'center'; c.fillText(s, bx + w / 2, y); this._note(s, bx + w / 2, y, 'center', size); return; }
    var left = o.ltr ? true : (al === 'start') !== this.rtl;
    c.textAlign = left ? 'left' : 'right'; c.fillText(s, left ? bx : bx + w, y);
    this._note(s, left ? bx : bx + w, y, left ? 'left' : 'right', size);
  };
  Pen.prototype._note = function (s, px, y, al, size) {
    if (!this.runs) return;
    var wpx = 0; try { wpx = this.c.measureText(s).width; } catch (e) { wpx = 0; }
    this.runs.push({ t: s, x: px, y: y, w: wpx, al: al, size: size });
  };
  Pen.prototype.measure = function (s, o) { var c = this.c; c.font = ((o && o.weight) || 400) + ' ' + ((o && o.size) || 24) + 'px ' + ((o && o.font) || UI); return c.measureText(String(s)).width; };

  function glow(ctx, x, y, r, color, a) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function radar(ctx, cx, cy, R, rtl) {
    ctx.save(); ctx.translate(cx, cy);
    ctx.lineWidth = 2;
    for (var i = 1; i <= 4; i++) { ctx.strokeStyle = 'rgba(20,184,166,' + (0.1 + i * 0.07) + ')'; ctx.beginPath(); ctx.arc(0, 0, R * i / 4, 0, Math.PI * 2); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(R, 0); ctx.moveTo(0, -R); ctx.lineTo(0, R); ctx.stroke();
    var a0 = -1.25, a1 = -0.15, steps = 36;
    for (var k = 0; k < steps; k++) {
      var f = k / steps; ctx.fillStyle = 'rgba(20,184,166,' + (0.02 + f * f * 0.34).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0 + (a1 - a0) * f, a0 + (a1 - a0) * (k + 1) / steps); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = C.acc; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a1) * R, Math.sin(a1) * R); ctx.stroke();
    [[0.55, -0.6, C.acc], [0.78, -0.35, C.acc2], [0.38, -0.95, C.acc2], [0.66, -0.9, C.acc]].forEach(function (b) {
      ctx.fillStyle = b[2]; ctx.beginPath(); ctx.arc(Math.cos(b[1]) * R * b[0], Math.sin(b[1]) * R * b[0], 9, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  var logoImg = null;
  function loadLogo() {
    return new Promise(function (res) { var im = new Image(); im.onload = function () { logoImg = im; res(); }; im.onerror = function () { res(); }; im.src = LOGO; });
  }
  function drawLogo(p, x, y, h) {
    if (!logoImg) { p.text('TabShark', x, y + h * 0.8, 400, { size: h, font: DISP, weight: 700, fit: false }); return; }
    var w = h * logoImg.width / logoImg.height, bx = p.x(x, w); p.c.save(); p.c.filter = 'invert(1) brightness(.2)'; p.c.drawImage(logoImg, bx, y, w, h); p.c.restore();
  }
  function bgBase(p) { var c = p.c; c.fillStyle = C.bg; c.fillRect(0, 0, W, H); }

  function cover(p, m) {
    var c = p.c, L = p.L; bgBase(p);
    glow(c, W * (p.rtl ? 0.2 : 0.8), 360, 760, 'rgba(37,99,235,A)', 0.22); glow(c, W * (p.rtl ? 0.85 : 0.15), 1500, 700, 'rgba(245,158,11,A)', 0.12);
    radar(c, p.rtl ? 330 : W - 330, 420, 250, p.rtl);
    drawLogo(p, M, 96, 74);
    var g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, C.acc); g.addColorStop(1, C.acc2); c.fillStyle = g; c.fillRect(p.x(M, 280), 760, 280, 8);
    p.text(L.sub, M, 740, 900, { size: 26, color: C.acc, weight: 500 });
    p.text(L.report, M, 860, W - 2 * M, p.rtl ? { size: 96, font: COVER, weight: 400 } : { size: 92, font: DISP, weight: 700 });
    p.text(m.name, M, 940, W - 2 * M - (m.seal ? 290 : 0), { size: 34, color: C.text2, font: UI });
    if (m.seal) sealBox(p, m.seal, L);
    var cards = [[L.packets, m.s.packets.toLocaleString('en-US'), C.acc], [L.bytes, fmtBytes(m.s.bytes), C.acc2], [L.duration, m.s.duration.toFixed(2) + ' ' + L.sec, '#7C3AED']];
    var cw = (W - 2 * M - 2 * 28) / 3;
    cards.forEach(function (k, i) {
      var x = M + i * (cw + 28); p.rect(x, 1060, cw, 190, C.surf, 22, C.border); p.rect(x, 1060, 8, 190, k[2], 4);
      p.text(k[0], x + 36, 1120, cw - 60, { size: 26, color: C.text2 }); p.text(k[1], x + 36, 1204, cw - 60, { size: 58, weight: 700, font: DISP });
    });
    var cx = 0; ['critical', 'high', 'medium', 'low'].forEach(function (k) {
      var n = m.fc[k] || 0; if (!n) return; var lab = L[SEVKEY[k]] + '  ' + n, w = p.measure(lab, { size: 22, weight: 700 }) + 48;
      p.rect(M + cx, 1272, w, 44, SEV[k], 22); p.text(lab, M + cx, 1302, w, { size: 22, weight: 700, color: '#1a1a1a', align: 'center' }); cx += w + 14;
    });
    if (!cx) p.text(L.nofind, M, 1302, W - 2 * M, { size: 22, color: C.ok });
    p.rect(M, 1330, W - 2 * M, 2, C.border);
    var d = m.date.toLocaleString(m.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');
    p.text(L.made + ': ' + d, M, 1390, W - 2 * M, { size: 26, color: C.text2 });
    /* protocol mix bar */
    var tot = m.s.packets || 1, px = 0, bw = W - 2 * M; p.text(L.protocols, M, 1500, bw, { size: 24, color: C.text2, weight: 500 });
    m.s.protos.slice(0, 8).forEach(function (r) { var w = Math.max(6, bw * r.packets / tot); p.rect(M + px, 1524, Math.min(w, bw - px), 26, famColor(r.proto), 4); px += w; });
    var lx = 0; m.s.protos.slice(0, 6).forEach(function (r) {
      p.rect(M + lx, 1580, 18, 18, famColor(r.proto), 5); p.text(r.proto + '  ' + (r.packets / tot * 100).toFixed(0) + '%', M + lx + 28, 1597, 150, { size: 21, color: C.text });
      lx += 190;
    });
    p.text(L.foot + (m.seal ? '' : ' ' + L.nocode), M, 1670, W - 2 * M, { size: 24, color: C.text2 });
  }
  /* the verification code: whole pixels per module, so it still scans after the page is compressed */
  function sealBox(p, s, L) {
    var c = p.c, n = s.qr.length + 8, k = Math.max(3, Math.floor(236 / n)), q = n * k, w = Math.max(q + 20, 256), x = W - M - w, y = 694, bx = p.x(x, w) + (w - q) / 2;
    p.rect(x, y, w, q + 84, C.surf, 18, C.border);
    c.fillStyle = '#0B1020'; s.qr.forEach(function (r, i) { r.forEach(function (d, j) { if (d) c.fillRect(bx + (j + 4) * k, y + 6 + (i + 4) * k, k, k); }); });
    p.text(L.scan, x, y + q + 34, w, { size: 22, weight: 700, align: 'center' }); p.text(s.code, x, y + q + 66, w, { size: 21, font: MONO, color: C.acc, align: 'center', ltr: true });
  }
  function head(p, n, total, title) {
    var c = p.c, L = p.L; bgBase(p); glow(c, p.rtl ? 160 : W - 160, 40, 560, 'rgba(37,99,235,A)', 0.1);
    drawLogo(p, M, 52, 40);
    p.text(L.report, M, 84, W - 2 * M, { size: 24, color: C.text2, align: 'end' });
    var g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, C.acc); g.addColorStop(1, C.acc2); c.fillStyle = g; c.fillRect(p.x(M, W - 2 * M), 118, W - 2 * M, 3);
    p.text(title, M, 206, W - 2 * M, { size: 54, font: DISP, weight: 700 });
    p.rect(M, H - 100, W - 2 * M, 2, C.border);
    p.text((p.seal ? p.seal.code + ' \u00b7 ' : '') + p.L.foot, M, H - 56, W - 2 * M - 200, { size: 20, color: C.text2, align: 'start' });
    p.text(p.L.page + ' ' + n + ' ' + p.L.of + ' ' + total, M, H - 56, W - 2 * M, { size: 22, color: C.text2, align: 'end' });
  }
  function card(p, x, y, w, h, label, value, color) {
    p.rect(x, y, w, h, C.surf, 18, C.border); p.rect(x, y + 22, 7, h - 44, color, 3);
    p.text(label, x + 32, y + 52, w - 50, { size: 23, color: C.text2 }); p.text(value, x + 32, y + h - 30, w - 50, { size: 46, weight: 700, font: DISP, color: C.text });
  }
  function sectionTitle(p, s, y) { p.rect(M, y - 22, 10, 28, C.acc, 3); p.text(s, M + 26, y, 900, { size: 30, weight: 700, font: DISP }); }

  function overview(p, m, n, total) {
    var c = p.c, L = p.L, s = m.s; head(p, n, total, L.overview);
    var pr = s.problems, ptot = pr.retrans + pr.reset + pr.other, cw = (W - 2 * M - 2 * 24) / 3, ch = 138;
    [[L.packets, s.packets.toLocaleString('en-US'), C.acc], [L.bytes, fmtBytes(s.bytes), C.acc2], [L.duration, s.duration.toFixed(3) + ' ' + L.sec, '#7C3AED'],
      [L.protocols, String(s.protos.length), FAM.web], [L.conversations, String(m.conversations), FAM.icmp], [L.problems, String(ptot), ptot ? C.err : C.ok]].forEach(function (k, i) {
      card(p, M + (i % 3) * (cw + 24), 260 + Math.floor(i / 3) * (ch + 24), cw, ch, k[0], k[1], k[2]);
    });
    sectionTitle(p, L.protocols, 640);
    /* donut */
    var cx = p.rtl ? W - M - 190 : M + 190, cy = 880, R = 150, a = -Math.PI / 2, tot = s.packets || 1;
    c.lineWidth = 56; c.lineCap = 'butt';
    var shown = s.protos.slice(0, 8), rest = s.protos.slice(8).reduce(function (t, r) { return t + r.packets; }, 0);
    var slices = shown.map(function (r) { return { name: r.proto, v: r.packets, col: famColor(r.proto) }; }); if (rest) slices.push({ name: '+' + (s.protos.length - 8), v: rest, col: '#6B7280' });
    c.strokeStyle = C.elev; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    slices.forEach(function (sl, i) {
      var da = sl.v / tot * Math.PI * 2; c.strokeStyle = sl.col; c.beginPath(); c.arc(cx, cy, R, a + 0.012, a + da - 0.012 > a + 0.012 ? a + da - 0.012 : a + da); c.stroke(); a += da;
    });
    c.textAlign = 'center'; c.direction = 'ltr'; c.fillStyle = C.text; c.font = '700 50px ' + DISP; c.fillText(s.packets.toLocaleString('en-US'), cx, cy + 14); c.fillStyle = C.text2; c.font = '400 22px ' + UI; c.fillText(L.packets, cx, cy + 50);
    /* legend and share bars */
    var lx = M + 420, lw = W - 2 * M - 420, ry = 750, rh = 52;
    slices.forEach(function (sl, i) {
      var y = ry + i * rh; p.rect(lx, y - 14, 22, 22, sl.col, 6);
      p.text(sl.name, lx + 40, y + 6, 200, { size: 24, weight: 500 });
      p.text(sl.v.toLocaleString('en-US'), lx + 250, y + 6, 110, { size: 22, color: C.text2, align: 'end' });
      p.rect(lx + 384, y - 8, lw - 384 - 110, 14, C.elev, 7); p.rect(lx + 384, y - 8, Math.max(8, (lw - 384 - 110) * sl.v / tot), 14, sl.col, 7);
      p.text((sl.v / tot * 100).toFixed(1) + '%', lx + lw - 100, y + 6, 100, { size: 22, color: C.text, align: 'end' });
    });
    /* traffic over time */
    sectionTitle(p, L.time, 1230);
    var tl = m.timeline, mx = Math.max.apply(null, tl) || 1, bx = M, bw = W - 2 * M, bh = 270, by = 1280, slot = bw / tl.length;
    p.rect(bx, by, bw, bh + 40, C.surf, 18, C.border);
    tl.forEach(function (v, i) {
      var h = v ? Math.max(5, v / mx * (bh - 30)) : 0, x = bx + 18 + i * ((bw - 36) / tl.length), w = (bw - 36) / tl.length - 6;
      if (!h) return; var gx = p.x(x, w), g = c.createLinearGradient(0, by + bh - h, 0, by + bh); g.addColorStop(0, C.acc2); g.addColorStop(1, C.acc);
      c.fillStyle = g; c.beginPath(); if (c.roundRect) c.roundRect(gx, by + bh - h + 10, w, h, 5); else c.rect(gx, by + bh - h + 10, w, h); c.fill();
    });
    p.text('0 ' + L.sec, M + 18, by + bh + 32, 300, { size: 20, color: C.text2 }); p.text(s.duration.toFixed(3) + ' ' + L.sec, M + 18, by + bh + 32, bw - 36, { size: 20, color: C.text2, align: 'end' });
    p.text(L.maxpre + mx + L.maxsuf, M + 18, by + 34, 400, { size: 20, color: C.text2 });
  }

  function table(p, y, cols, rows, o) {
    var c = p.c, rh = o.rh || 46, x = M, tw = W - 2 * M;
    p.rect(x, y, tw, rh, C.elev, 10);
    var cx = x; cols.forEach(function (k) { k.x = cx; cx += k.w; p.text(k.h, k.x + 14, y + rh / 2 + 8, k.w - 24, { size: 21, color: C.text2, weight: 500, align: k.a || 'start' }); });
    rows.forEach(function (r, i) {
      var yy = y + rh + i * rh; if (i % 2) p.rect(x, yy, tw, rh, 'rgba(255,255,255,.025)', 0);
      if (r.col) p.rect(x, yy + 8, 6, rh - 16, r.col, 3);
      cols.forEach(function (k) {
        var v = r[k.k]; p.text(v, k.x + 14, yy + rh / 2 + 8, k.w - 24, { size: k.size || 21, color: k.color ? k.color(r) : (r.err ? C.err : C.text), font: k.mono ? MONO : UI, align: k.a || 'start' });
      });
    });
    return y + rh + rows.length * rh;
  }

  function details(p, m, n, total) {
    var L = p.L, s = m.s; head(p, n, total, L.top);
    var rows = s.top.map(function (r) { return { name: r.name, pk: r.packets.toLocaleString('en-US'), by: fmtBytes(r.bytes), col: famColor(r.name.split(' ')[0]) }; });
    var y = 250;
    if (rows.length) y = table(p, y, [{ k: 'name', h: L.conv, w: 640, mono: true }, { k: 'pk', h: L.packets, w: 200, a: 'end' }, { k: 'by', h: L.bytes, w: W - 2 * M - 840, a: 'end' }], rows, { rh: 50 });
    else p.text(L.nonames, M, y + 30, 800, { size: 24, color: C.text2 });
    y += 70; sectionTitle(p, L.names, y); y += 30;
    var hb = 110 + 34 * Math.max(2, Math.min(9, Math.max(s.hosts.dns.length, s.hosts.http.length, s.hosts.sni.length))), blocks = [[L.dns, s.hosts.dns, FAM.dns], [L.http, s.hosts.http, FAM.web], [L.sni, s.hosts.sni, C.acc2]], any = false, bwid = (W - 2 * M - 2 * 24) / 3;
    blocks.forEach(function (b, i) {
      var x = M + i * (bwid + 24), h = hb; p.rect(x, y, bwid, h, C.surf, 18, C.border); p.rect(x, y, bwid, 8, b[2], 4);
      p.text(b[0], x + 24, y + 56, bwid - 48, { size: 24, weight: 700, color: b[2] });
      b[1].slice(0, 9).forEach(function (r, k) { any = true; p.text(r.name, x + 24, y + 106 + k * 34, bwid - 110, { size: 20, font: MONO, color: C.text }); p.text(String(r.count), x + 24, y + 106 + k * 34, bwid - 48, { size: 20, color: C.text2, align: 'end' }); });
      if (!b[1].length) p.text('-', x + 24, y + 106, 50, { size: 22, color: C.text2 });
    });
    y += hb + 60; sectionTitle(p, L.problems, y); y += 34;
    var pr = s.problems, tot = pr.retrans + pr.reset + pr.other;
    if (!tot) { p.rect(M, y, W - 2 * M, 100, 'rgba(52,211,153,.10)', 18, 'rgba(52,211,153,.45)'); p.text(L.none, M + 34, y + 62, W - 2 * M - 70, { size: 28, color: C.ok, weight: 500 }); return; }
    var cw = (W - 2 * M - 2 * 24) / 3;
    [[L.retrans, pr.retrans, C.warn], [L.resets, pr.reset, C.err], [L.other, pr.other, C.text2]].forEach(function (k, i) { card(p, M + i * (cw + 24), y, cw, 138, k[0], String(k[1]), k[2]); });
  }

  function plist(p, m, rows, title, n, total, note) {
    var L = p.L; head(p, n, total, title);
    var cols = [{ k: 'no', h: L.no, w: 70, a: 'end' }, { k: 't', h: L.t, w: 140, mono: true }, { k: 'src', h: L.src, w: 190, mono: true, size: 19 }, { k: 'dst', h: L.dst, w: 190, mono: true, size: 19 },
      { k: 'proto', h: L.protocol, w: 120, color: function (r) { return r.col; } }, { k: 'len', h: L.len, w: 90, a: 'end' }, { k: 'info', h: L.info, w: W - 2 * M - 800, size: 19 }];
    var y = 246; if (note) { p.text(note, M, y, W - 2 * M, { size: 22, color: C.text2 }); y += 26; }
    table(p, y, cols, rows.map(function (r) { return { no: r.no, t: r.t, src: r.src, dst: r.dst, proto: r.proto, len: r.len, info: r.info, err: r.err, col: r.err ? C.err : famColor(r.proto) }; }), { rh: 40 });
  }


  function wrap(p, s, w, o, max) {
    var words = String(s).split(/\s+/), lines = [], cur = '';
    words.forEach(function (wd) { var t = cur ? cur + ' ' + wd : wd; if (p.measure(t, o) <= w) cur = t; else { if (cur) lines.push(cur); cur = wd; } });
    if (cur) lines.push(cur);
    if (lines.length > max) { lines = lines.slice(0, max); lines[max - 1] += '\u2026'; }
    return lines;
  }
  var FH = 454, FGAP = 14;
  function fcard(p, f, y) {
    var L = p.L, x = M, w = W - 2 * M, col = SEV[f.sev], iw = w - 64, ty = y + 22;
    p.rect(x, y, w, FH, C.surf, 18, C.border); p.rect(x, y + 20, 8, FH - 40, col, 4);
    var lab = L[SEVKEY[f.sev]], cw = p.measure(lab, { size: 20, weight: 700 }) + 36;
    p.rect(x + 32, ty, cw, 34, col, 17); p.text(lab, x + 32, ty + 25, cw, { size: 20, weight: 700, color: '#1a1a1a', align: 'center' });
    p.text(L.ev + ': ' + f.count, x + 32 + cw + 18, ty + 25, 300, { size: 20, color: C.text2 });
    ty += 34 + 34;
    wrap(p, f.title, iw, { size: 29, weight: 700 }, 2).forEach(function (ln) { p.text(ln, x + 32, ty, iw, { size: 29, weight: 700, fit: false, rtl: p.rtl }); ty += 36; });
    ty += 8; p.text(L.mean, x + 32, ty, iw, { size: 18, weight: 700, color: C.acc2 }); ty += 26;
    wrap(p, f.what, iw, { size: 21 }, 3).forEach(function (ln) { p.text(ln, x + 32, ty, iw, { size: 21, color: C.text, fit: false, rtl: p.rtl }); ty += 29; });
    ty += 8; p.text(L.evid, x + 32, ty, iw, { size: 18, weight: 700, color: C.text2 }); ty += 26;
    wrap(p, f.ev, iw, { size: 19, font: MONO }, 2).forEach(function (ln) { p.text(ln, x + 32, ty, iw, { size: 19, font: MONO, color: C.text2, fit: false, rtl: p.rtl && hasAr(f.what + f.title), ltr: !(p.rtl && hasAr(f.what + f.title)) }); ty += 26; });
    ty += 8; p.text(L.todo, x + 32, ty, iw, { size: 18, weight: 700, color: C.acc }); ty += 26;
    wrap(p, f.rec, iw, { size: 21 }, 3).forEach(function (ln) { p.text(ln, x + 32, ty, iw, { size: 21, color: C.text, fit: false, rtl: p.rtl }); ty += 29; });
  }
  function findingsPage(p, m, n, total, idx, count, first) {
    var L = p.L; head(p, n, total, first ? L.findings : L.fcont); var y = 250;
    if (first) {
      p.text(L.fsub, M, y, W - 2 * M, { size: 23, color: C.text2 }); y += 30;
      var cw = (W - 2 * M - 3 * 20) / 4;
      ['critical', 'high', 'medium', 'low'].forEach(function (k, i) { card(p, M + i * (cw + 20), y, cw, 128, L[SEVKEY[k]], String(m.fc[k] || 0), SEV[k]); });
      y += 128 + 28;
      if (!m.f.length) { p.rect(M, y, W - 2 * M, 100, 'rgba(52,211,153,.10)', 18, 'rgba(52,211,153,.45)'); p.text(L.nofind, M + 34, y + 62, W - 2 * M - 70, { size: 28, color: C.ok, weight: 500 }); return; }
    }
    for (var i = idx; i < idx + count && i < m.f.length; i++) { fcard(p, m.f[i], y); y += FH + FGAP; }
  }
  /* ---------------------------------- PDF ---------------------------------- */
  var enc = new TextEncoder();
  function pdfString(s) {
    if (/^[\x20-\x7e]*$/.test(s)) return '(' + s.replace(/([()\\])/g, '\\$1') + ')';
    var h = 'FEFF'; for (var i = 0; i < s.length; i++) h += ('000' + s.charCodeAt(i).toString(16)).slice(-4); return '<' + h.toUpperCase() + '>';
  }
  var PDFFONT = null;                 /* { data:Uint8Array, gid:Object, ascent, descent, bbox, cap } */
  async function loadPdfFont() {
    if (PDFFONT) return PDFFONT;
    var meta = window.TabSharkPdfText; if (!meta) return null; /* pdf-text.js */
    var raw = atob(meta.ttf), u8 = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    PDFFONT = { data: u8, gid: meta.gid, ascent: meta.ascent, descent: meta.descent, bbox: meta.bbox, cap: meta.cap };
    return PDFFONT;
  }
  
  /* --- strings: same cleaning as p31, but nothing is dropped now --- */
  function pdfClean(s) {
    return String(s).replace(/[\u2066\u2069\u200e\u200f]/g, '').replace(/\u2192/g, '->').replace(/\u2190/g, '<-').replace(/\u2026/g, '...');
  }
  function utf16hex(s) { var h = ''; for (var i = 0; i < s.length; i++) h += ('000' + s.charCodeAt(i).toString(16)).slice(-4); return h.toUpperCase(); }
  
  /* --- ToUnicode CMap for the glyphs this report actually used --- */
  function toUnicodeCMap(used) {         /* used: {gid: char} */
    var keys = Object.keys(used).map(Number).sort(function (a, b) { return a - b; }), out = [
      '/CIDInit /ProcSet findresource begin', '12 dict begin', 'begincmap',
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def', '/CMapName /Adobe-Identity-UCS def',
      '/CMapType 2 def', '1 begincodespacerange', '<0000> <FFFF>', 'endcodespacerange'];
    for (var i = 0; i < keys.length; i += 100) {
      var chunk = keys.slice(i, i + 100); out.push(chunk.length + ' beginbfchar');
      chunk.forEach(function (k) { out.push('<' + ('000' + k.toString(16)).slice(-4).toUpperCase() + '> <' + utf16hex(used[k]) + '>'); });
      out.push('endbfchar');
    }
    out.push('endcmap', 'CMapName currentdict /CMap defineresource pop', 'end', 'end');
    return out.join('\n');
  }
  
  async function deflate(u8) {           /* /FlateDecode; falls back to raw bytes on old browsers */
    if (typeof CompressionStream !== 'function') return null;
    var cs = new CompressionStream('deflate'), w = cs.writable.getWriter();
    w.write(u8); w.close();
    return new Uint8Array(await new Response(cs.readable).arrayBuffer());
  }
  
  /* pages: [{data,w,h,texts:[{t,x,y,w,al,size}]}] -> Uint8Array. A4 595 x 842 pt.
     Backward compatible: no font, or no texts, gives the p31 output. */
  async function buildPdf(pages, title, font) {
    var parts = [], len = 0, offs = [];
    var push = function (x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    var obj = function (id, body) { offs[id] = len; push(id + ' 0 obj\n'); push(body); push('\nendobj\n'); };
    var n = pages.length, kids = [];
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    for (var i = 0; i < n; i++) kids.push((4 + i * 3) + ' 0 R');
    var F = 4 + n * 3, D = F + 1, FD = F + 2, FF = F + 3, TU = F + 4, total = font ? F + 5 : F;
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Count ' + n + ' /Kids [' + kids.join(' ') + '] >>');
    obj(3, '<< /Title ' + pdfString(title) + ' /Producer (TabShark) /Creator (TabShark) >>');
    var used = {};
    pages.forEach(function (j, i) {
      var pg = 4 + i * 3, ct = pg + 1, im = pg + 2, content = 'q 595 0 0 842 0 0 cm /Im0 Do Q\n';
      var sx = 595 / j.w, sy = 842 / j.h, runs = '';
      (j.texts || []).forEach(function (r) {
        var t = pdfClean(r.t); if (!t.trim()) return;
        var left = r.al === 'right' ? r.x - r.w : (r.al === 'center' ? r.x - r.w / 2 : r.x);
        var hex = '';
        for (var k = 0; k < t.length; k++) {
          var g = font ? font.gid[t.charAt(k)] : undefined;
          if (g === undefined) { if (!font) return; g = 0; }
          used[g] = t.charAt(k); hex += ('000' + g.toString(16)).slice(-4).toUpperCase();
        }
        runs += '/F1 ' + (r.size * sy).toFixed(2) + ' Tf 1 0 0 1 ' + (left * sx).toFixed(2) + ' ' + (842 - r.y * sy).toFixed(2) + ' Tm <' + hex + '> Tj\n';
      });
      if (runs) content += 'BT 3 Tr\n' + runs + 'ET\n';
      obj(pg, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ' + im + ' 0 R >>' + (font ? ' /Font << /F1 ' + F + ' 0 R >>' : '') + ' >> /Contents ' + ct + ' 0 R >>');
      obj(ct, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
      offs[im] = len; push(im + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + j.w + ' /Height ' + j.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + j.data.length + ' >>\nstream\n'); push(j.data); push('\nendstream\nendobj\n');
    });
    var ff = null, ffdict = '';
    if (font) {
      ff = await deflate(font.data);
      ffdict = ff ? '/Filter /FlateDecode /Length1 ' + font.data.length : '/Length1 ' + font.data.length;
      obj(F, '<< /Type /Font /Subtype /Type0 /BaseFont /TabSharkText /Encoding /Identity-H /DescendantFonts [' + D + ' 0 R] /ToUnicode ' + TU + ' 0 R >>');
      obj(D, '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /TabSharkText /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ' + FD + ' 0 R /DW 600 /CIDToGIDMap /Identity >>');
      obj(FD, '<< /Type /FontDescriptor /FontName /TabSharkText /Flags 4 /FontBBox [' + font.bbox.join(' ') + '] /ItalicAngle 0 /Ascent ' + font.ascent + ' /Descent ' + font.descent + ' /CapHeight ' + font.cap + ' /StemV 80 /FontFile2 ' + FF + ' 0 R >>');
      offs[FF] = len; push(FF + ' 0 obj\n<< /Length ' + (ff ? ff.length : font.data.length) + ' ' + ffdict + ' >>\nstream\n');
      push(ff || font.data); push('\nendstream\nendobj\n');
      var cm = enc.encode(toUnicodeCMap(used));
      offs[TU] = len; push(TU + ' 0 obj\n<< /Length ' + cm.length + ' >>\nstream\n'); push(cm); push('\nendstream\nendobj\n');
    }
    var xref = len; push('xref\n0 ' + total + '\n0000000000 65535 f \n');
    for (var k = 1; k < total; k++) push(('0000000000' + (offs[k] || 0)).slice(-10) + ' 00000 n \n');
    push('trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    var out = new Uint8Array(len), o = 0; parts.forEach(function (b) { out.set(b, o); o += b.length; }); return out;
  }

  /* --------------------------------- build --------------------------------- */
  function toJpeg(canvas) {
    return new Promise(function (res, rej) {
      canvas.toBlob(function (b) { if (!b) { rej(new Error('canvas')); return; } b.arrayBuffer().then(function (ab) { res(new Uint8Array(ab)); }, rej); }, 'image/jpeg', 0.75);
    });
  }
  function loadFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var sample = 'TabShark تقرير 123';
    return Promise.all(['300 24px "RB"', '400 24px "RB"', '500 24px "RB"', '700 24px "RB"', '400 60px "Khalaya"', '700 60px "RB"', '400 24px "Azer"', '700 60px "Azal Display"'].map(function (f) { return document.fonts.load(f, sample).catch(function () { return []; }); }));
  }
  async function build(m) {
    if (App.sealReport) m.seal = await App.sealReport(m);
    var L = S[m.lang], rtl = m.lang === 'ar';
    await loadFonts(); await loadLogo();
    var pages = [], mk = function (fn) { pages.push(fn); }, PER = 33;
    var plistPages = Math.max(1, Math.ceil(m.rows.length / PER)), badPages = m.bad.length ? Math.ceil(m.bad.length / PER) : 0;
    var first = 2, per = 3, fpages = [];
    if (!m.f.length) fpages.push([0, 0, true]);
    else { fpages.push([0, first, true]); for (var fi = first; fi < m.f.length; fi += per) fpages.push([fi, per, false]); }
    var total = 1 + fpages.length + 1 + 1 + badPages + plistPages, pn = 1;
    mk(function (p) { cover(p, m); });
    fpages.forEach(function (fp) { mk(function (p, n) { findingsPage(p, m, n, total, fp[0], fp[1], fp[2]); }); });
    mk(function (p, n) { overview(p, m, n, total); });
    mk(function (p, n) { details(p, m, n, total); });
    for (var b = 0; b < badPages; b++) (function (b) {
      mk(function (p, n) { plist(p, m, m.bad.slice(b * PER, (b + 1) * PER), L.pprob, n, total, b === 0 ? m.totalBad.toLocaleString('en-US') + ' ' + L.problems : ''); });
    })(b);
    for (var q = 0; q < plistPages; q++) (function (q) {
      mk(function (p, n) {
        var note = q === 0 && m.totalRows > m.rows.length ? L.first + ' ' + m.rows.length + ' ' + L.outof + ' ' + m.totalRows.toLocaleString('en-US') + ' ' + L.pk : '';
        plist(p, m, m.rows.slice(q * PER, (q + 1) * PER), L.plist, n, total, note);
      });
    })(q);
    var jpegs = [];
    for (var i = 0; i < pages.length; i++) {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d'), pen = new Pen(ctx, rtl, L); pen.runs = []; pen.seal = m.seal;
      pages[i](pen, i + 1);
      jpegs.push({ data: await toJpeg(cv), w: W, h: H, texts: pen.runs }); cv.width = 0;
      await new Promise(function (r) { setTimeout(r, 0); });
    }
    var pf = null; try { pf = await loadPdfFont(); } catch (e) { pf = null; }
    return buildPdf(jpegs, L.report + ': ' + m.name, pf);
  }

  function baseName() { return (App.state.name || 'capture').replace(/\.[^.]+$/, '').replace(/[^\w.\- ]+/g, '_'); }
  var busy = false;
  async function run() {
    var lg = lang(), L = S[lg];
    if (!App.state.packets.length) { App.toast(L.empty, true); return; }
    if (busy) return; busy = true;
    try {
      App.toast(L.busy);
      var pdf = await build(model(App.state, lg)), name = baseName() + '-report.pdf';
      var url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' })), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      App.toast(L.saved + ' ' + name);
    } catch (e) { App.toast((L.errp || '') + String(e && e.message || e), true); } finally { busy = false; }
  }
  App.report = run; App.buildReport = function (lg) { return build(model(App.state, lg || lang())); };
  App.reportInternals = { buildPdf: buildPdf, model: model, S: S };
  function wire() {
    var b = $('btn-report'); if (b) b.addEventListener('click', run);
    var fi = $('fileinfo');
    if (b && fi) { var sync = function () { b.hidden = fi.hidden; }; sync(); new MutationObserver(sync).observe(fi, { attributes: true, attributeFilter: ['hidden'] }); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
