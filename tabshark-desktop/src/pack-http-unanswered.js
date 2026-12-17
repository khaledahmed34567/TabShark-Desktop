/* TabShark pack 52 (web + desktop): HTTP requests that never got an answer.
   A request that is answered with an error at least says something; a request that is answered with
   nothing looks exactly like a request that worked, because there is no second packet to look at.
   This table pairs the requests on each connection with the responses that came back on it, in
   order, and lists the ones still waiting: a server that accepted the connection and then went
   quiet, which is what a hung backend or a proxy timeout looks like on the wire. */
(function () {
  'use strict';
  var T = {};

  function pathOf(info) {
    var m = /\s(\S+)\s+HTTP\//.exec(info || '');
    return m ? m[1] : '-';
  }

  T.httpnoans = function (P) {
    var conv = {}, requests = 0, answered = 0, repeats = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.method && !m.status) return;
      if (!m.sp || !m.dp) return;
      /* The same request seen twice on the wire is one request. Counting the repeat as another one leaves
         the single response paired with only one of the two, and invents a request that got no answer. */
      if (m.method && m.retrans) { repeats++; return; }
      var a = (m.ipSrc || '?') + ':' + m.sp, b = (m.ipDst || '?') + ':' + m.dp;
      var key = a < b ? a + '|' + b : b + '|' + a;
      var c = conv[key] || (conv[key] = { wait: [] });
      if (m.method) {
        requests++;
        c.wait.push({ host: m.host || (m.ipDst || '?'), method: m.method, path: pathOf(m.info), idx: i, no: p.no });
        return;
      }
      if (m.status > 0 && c.wait.length) { c.wait.shift(); answered++; }
    });
    var left = [];
    Object.keys(conv).forEach(function (k) { conv[k].wait.forEach(function (r) { left.push(r); }); });
    left.sort(function (a, b) { return (a.host < b.host ? -1 : a.host > b.host ? 1 : 0) || (a.method < b.method ? -1 : 1); });
    return {
      sum: [['Requests', requests], ['Answered', answered], ['No response', left.length],
        ['Share unanswered', requests ? Math.round(left.length / requests * 100) + '%' : '0%']].concat(repeats ? [['Repeated (not counted)', repeats]] : []),
      rows: left.map(function (r) {
        return { c: [r.host, r.method, r.path], idx: r.idx, no: r.no };
      }),
      emptyNote: 'Every HTTP request in this capture got a response. Nothing here is waiting on a server that went quiet.'
    };
  };

  window.TabSharkPack52 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'httpnoans',
    n: 'HTTP requests with no response',
    ar: 'طلبات HTTP بلا رد',
    cols: ['Host', 'Method', 'Path'],
    desc: 'A request answered with an error at least says something; a request answered with nothing looks exactly like a request that worked, because there is no second packet to look at. This table pairs the requests on each connection with the responses that came back on it, in order, and lists the ones still waiting - a server that accepted the connection and then went quiet, which is what a hung backend or a proxy timeout looks like on the wire.',
    descAr: 'الطلب الذي يُجاب بخطأ يقول شيئًا على الأقل، أما الطلب الذي لا يُجاب فلا يبدو مختلفًا عن طلب نجح، لأنه لا توجد حزمة ثانية تنظر إليها. يقارن هذا الجدول الطلبات على كل اتصال بالردود التي عادت عليه بالترتيب، ويسرد ما زال ينتظر: خادم قبِل الاتصال ثم صمت، وهو ما يبدو عليه خادم معلّق أو مهلة وكيل على السلك.',
    tr: {
      'Host': 'الخادم', 'Method': 'الطريقة', 'Path': 'المسار',
      'Requests': 'الطلبات', 'Answered': 'تمت الإجابة', 'No response': 'بلا رد',
      'Share unanswered': 'نسبة بلا رد', 'Repeated (not counted)': 'مكررة (لم تُحسب)'
    },
    fn: T.httpnoans
  });
})();

/* Arabic for the empty-state line: it was added after the Arabic table and had no key, so an Arabic panel showed English. */
(function () { try { var TB = window.TabSharkToolbox; if (TB && TB.addAR) TB.addAR({"Every HTTP request in this capture got a response. Nothing here is waiting on a server that went quiet.": "كل طلب HTTP في هذا الالتقاط حصل على رد. لا شيء هنا ينتظر خادمًا صمت."}); } catch (e) { /* no toolbox */ } })();
