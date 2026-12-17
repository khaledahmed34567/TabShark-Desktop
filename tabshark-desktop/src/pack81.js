/* TabShark pack81: MTU black holes and IPv4 fragmentation (feature 119).
   119 a path that drops big packets while small ones pass is the classic "the page loads but the
       upload hangs" fault, and nothing in the tree said so. This pack reads the MTU a router
       reports in an ICMP "fragmentation needed" message, groups the reports into one row per
       path, and marks the paths where a don't-fragment flow retried smaller and got an answer.
       It adds no rows to the packet tree: it only annotates packets in memory and adds one
       toolbox tool. No-ops when the capture holds no such message. */
(function () {
  'use strict';
  if (window.__ts81) { return; }
  window.__ts81 = true;

  var AR_NAME = 'ثقوب MTU وتجزئة IPv4';

  function ip4(d, o) { return d[o] + '.' + d[o + 1] + '.' + d[o + 2] + '.' + d[o + 3]; }

  /* Walk the link layer to the IPv4 header. Ethernet (with or without VLAN tags) and raw IP. */
  function ipOffset(d, link) {
    if (link === 1) {
      if (d.length < 14) { return -1; }
      var o = 14, et = (d[12] << 8) | d[13], guard = 0;
      while ((et === 0x8100 || et === 0x88a8 || et === 0x9100) && guard++ < 3) {
        if (o + 4 > d.length) { return -1; }
        et = (d[o + 2] << 8) | d[o + 3];
        o += 4;
      }
      return et === 0x0800 ? o : -1;
    }
    if (link === 101 || link === 228 || link === 12 || link === 14) { return 0; }
    return -1;
  }

  /* parse one packet's bytes once and keep the facts on it; the list build never calls
     TabShark.dissect, so the toolbox reads the bytes itself instead of hooking the dissector */
  function facts(p) {
    if (p.__ts81f) { return p.__ts81f; }
    var f = p.__ts81f = { df: false, size: 0, mtu: 0, from: '', src: '', dst: '', proto: 0 };
    try { parse(p, f); } catch (e) { /* a malformed frame just has no facts */ }
    return f;
  }

  function parse(p, f) {
    var d = p && p.data;
    if (!d || d.length < 20) { return; }
    var o = ipOffset(d, p.link);
    if (o < 0 || o + 20 > d.length) { return; }
    var vihl = d[o];
    if ((vihl >> 4) !== 4) { return; }
    var ihl = (vihl & 15) * 4;
    if (ihl < 20 || o + ihl > d.length) { return; }
    var ff = (d[o + 6] << 8) | d[o + 7];
    f.df = (ff & 0x4000) !== 0;
    var tot = (d[o + 2] << 8) | d[o + 3];
    f.size = tot >= ihl ? tot : (p.origLen || 0);
    f.src = ip4(d, o + 12); f.dst = ip4(d, o + 16);
    var proto = d[o + 9];
    f.proto = proto;
    if ((proto === 6 || proto === 17) && o + ihl + 4 <= d.length) {
      f.ports = { sp: (d[o + ihl] << 8) | d[o + ihl + 1], dp: (d[o + ihl + 2] << 8) | d[o + ihl + 3] };
    }
    if (proto !== 1) { return; }
    var ic = o + ihl;
    if (ic + 8 > d.length) { return; }
    var type = d[ic], code = d[ic + 1];
    if (type !== 3 || code !== 4) { return; }
    f.mtu = (d[ic + 6] << 8) | d[ic + 7];
    f.from = f.src;
    var q = ic + 8;
    if (q + 20 <= d.length) {
      f.osrc = ip4(d, q + 12); f.odst = ip4(d, q + 16); f.oproto = d[q + 9];
      f.olen = (d[q + 2] << 8) | d[q + 3];
      var qihl = (d[q] & 15) * 4;
      if ((f.oproto === 6 || f.oproto === 17) && qihl >= 20 && q + qihl + 4 <= d.length) {
        f.qports = { sp: (d[q + qihl] << 8) | d[q + qihl + 1], dp: (d[q + qihl + 2] << 8) | d[q + qihl + 3] };
      }
    }
  }

  /* a packet belongs to the quoted flow when the protocol matches and, where both sides expose
     ports, the ports match. A quote that carries no ports (a non-first fragment) can only be
     matched on protocol, so it stays permissive rather than claiming a flow it cannot see. */
  function sameFlow(f, qports, qproto) {
    if (qproto && f.proto !== qproto) { return false; }
    if (!qports || !f.ports) { return true; }
    return f.ports.sp === qports.sp && f.ports.dp === qports.dp;
  }
  function backFlow(f, rports, rproto) {
    if (rproto && f.proto !== rproto) { return false; }
    if (!rports || !f.ports) { return true; }
    return f.ports.sp === rports.dp && f.ports.dp === rports.sp;
  }

  var T = {};

  T.mtupaths = function (P) {
    var paths = {}, order = [];
    var i, p, m, f;

    for (i = 0; i < P.length; i++) {
      p = P[i]; m = p.m || {}; f = facts(p);
      if (!f.mtu || !f.osrc) { continue; }
      var key = f.osrc + ' -> ' + f.odst;
      var e = paths[key];
      if (!e) {
        e = paths[key] = { key: key, src: f.osrc, dst: f.odst, mtu: 0, routers: [], router: {}, idx: i, no: p.no, retry: 0, retryIdx: -1, reply: -1 };
        order.push(key);
      }
      if (!e.router[f.from]) { e.router[f.from] = 1; e.routers.push(f.from); }
      if (!e.mtu || f.mtu < e.mtu) { e.mtu = f.mtu; }
    }

    for (i = 0; i < P.length; i++) {
      p = P[i]; f = facts(p);
      if (!f.src || !f.dst) { continue; }
      var fwd = paths[f.src + ' -> ' + f.dst];
      if (fwd && i > fwd.idx && f.df && f.size && f.size <= fwd.mtu && sameFlow(f, fwd.qports, fwd.oproto)) {
        if (!fwd.retry) { fwd.retry = f.size; fwd.retryIdx = i; fwd.rports = f.ports; fwd.rproto = f.proto; }
      }
      var back = paths[f.dst + ' -> ' + f.src];   /* an answer coming back proves the retry went through */
      if (back && back.retryIdx >= 0 && i > back.retryIdx && back.reply < 0 && backFlow(f, back.rports, back.rproto)) { back.reply = i; }
    }

    var rows = order.map(function (k) { return paths[k]; }).sort(function (a, b) { return a.mtu - b.mtu || a.idx - b.idx; });
    return {
      rows: rows.map(function (r) {
        var verdict = r.reply >= 0 ? 'got through' : (r.retry ? 'no reply seen' : 'no smaller packet');
        var at = r.idx;   /* every row links to the router's fragmentation-needed message */
        return {
          c: [r.src + ' → ' + r.dst, r.mtu + ' bytes', r.routers.join(', '), r.retry ? r.retry + ' bytes' : '—', verdict],
          idx: at, no: P[at] ? P[at].no : r.no
        };
      }),
      sum: [['Paths with a reported MTU', rows.length]],
      emptyNote: 'No ICMP fragmentation-needed message in this capture.'
    };
  };

  window.TabSharkPack81 = T;

  var KIT = window.TabSharkKit;
  if (!KIT || !window.TabSharkToolbox) { return; }
  KIT.define({
    id: 'p81mtupaths',
    n: 'MTU black holes',
    ar: AR_NAME,
    cols: ['Path', 'MTU reported', 'Reported by', 'Retry size', 'Result'],
    desc: 'One row per path where a router said the packet was too big: the smallest MTU it reported, which router said it, the size a don\'t-fragment flow retried with, and whether that retry was answered. A path that never gets an answer is the black hole behind "the page loads but the upload hangs".',
    descAr: 'صف لكل مسار أبلغ فيه موجه أن الحزمة أكبر من اللازم: أصغر MTU أبلغ عنه، وأي موجه أبلغ، والحجم الذي أعاد به المسار المحاولة، وهل وصل الرد. المسار الذي لا يأتيه رد هو الثقب الأسود وراء توقف الرفع بينما تفتح الصفحة.',
    tr: {
      'Path': 'المسار',
      'MTU reported': 'أصغر MTU أُبلغ عنه',
      'Reported by': 'المُبلِّغ',
      'Retry size': 'حجم المحاولة الثانية',
      'Result': 'النتيجة',
      'got through': 'وصلت',
      'no reply seen': 'لا رد',
      'no smaller packet': 'لا محاولة أصغر',
      'Paths with a reported MTU': 'مسارات أبلغت عن MTU',
      'No ICMP fragmentation-needed message in this capture.': 'لا رسالة ICMP «التجزئة مطلوبة» في هذا الالتقاط.'
    },
    fn: T.mtupaths
  });
})();
