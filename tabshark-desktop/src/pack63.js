/* TabShark pack 63 (web + desktop): why is my filter empty?
   A filter that matches nothing looks the same whether the address is spelled wrong, the traffic
   only goes the other way, or the protocol simply is not in the capture. This reads the filter and
   the open capture and says what the capture actually has for each part of it. Read-only. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function fill(tpl, vals) { var x = tr(tpl); Object.keys(vals || {}).forEach(function (k) { x = x.split('{' + k + '}').join(FSI + vals[k] + PDI); }); return x; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* what the capture has for one piece of the filter */
  T.check = function (packets, dissect, part) {
    var p = String(part).trim(), m, i, src = 0, dst = 0, any = 0, sp = 0, dp = 0;
    if (!p) return null;
    if ((m = p.match(/^ip\.addr\s*==\s*([0-9a-fA-F:.]+)$/))) {
      var hits = 0;
      for (i = 0; i < packets.length; i++) {
        var x = dissect(packets[i], false).m, hit = false;
        if (x.ipSrc === m[1]) { src++; hit = true; }
        if (x.ipDst === m[1]) { dst++; hit = true; }
        if (hit) hits++;
      }
      return { part: p, kind: 'addr', src: src, dst: dst, total: hits };
    }
    if ((m = p.match(/^ip\.(src|dst)\s*==\s*([0-9a-fA-F:.]+)$/))) {
      var want = m[1] === 'src' ? 'ipSrc' : 'ipDst';
      for (i = 0; i < packets.length; i++) if (dissect(packets[i], false).m[want] === m[2]) any++;
      return { part: p, kind: 'addrone', total: any };
    }
    if ((m = p.match(/^(?:tcp|udp)\.port\s*==\s*(\d+)$/))) {
      for (i = 0; i < packets.length; i++) {
        var y = dissect(packets[i], false).m;
        if (String(y.sp) === m[1]) sp++;
        if (String(y.dp) === m[1]) dp++;
      }
      return { part: p, kind: 'port', src: sp, dst: dp, total: sp + dp };
    }
    if ((m = p.match(/^(tcp|udp|icmp|arp|dns|http|tls)$/))) {
      var want2 = m[1].toUpperCase();
      for (i = 0; i < packets.length; i++) {
        var z = dissect(packets[i], false).m, pr = String(z.proto || '').toUpperCase();
        if (pr === want2 || (want2 === 'TLS' && /TLS|SSL/.test(pr))) any++;
      }
      return { part: p, kind: 'proto', total: any, proto: m[1] };
    }
    return { part: p, kind: 'other', total: -1 };
  };

  T.analyze = function (packets, dissect, filterText, viewCount) {
    var text = String(filterText || '').trim();
    var total = packets.length;
    var parts = text ? text.split(/\s*&&\s*/).map(function (s) { return T.check(packets, dissect, s); }).filter(Boolean) : [];
    return { text: text, total: total, shown: typeof viewCount === 'number' ? viewCount : total, parts: parts };
  };

  function hintFor(c) {
    if (c.kind === 'addr') {
      if (c.total === 0) return 'This address is not in the capture at all.';
      if (c.src === 0) return 'It only ever appears as a destination, so ip.src == will never match it.';
      if (c.dst === 0) return 'It only ever appears as a source, so ip.dst == will never match it.';
      if (String(document.documentElement.lang || '').slice(0, 2) === 'ar') {
        var t1 = c.total === 1 ? 'إنه في حزمة واحدة من الالتقاط، فشيء آخر في الفلتر يستبعده.' : (c.total === 2 ? 'إنه في حزمتين من الالتقاط، فشيء آخر في الفلتر يستبعده.' : (c.total <= 10 ? 'إنه في {n} حزم من الالتقاط، فشيء آخر في الفلتر يستبعده.' : 'إنه في {n} حزمة من الالتقاط، فشيء آخر في الفلتر يستبعده.'));
        return [t1, { n: c.total }];
      }
      if (c.total === 1) return 'It is in 1 packet of the capture, so something else in the filter is excluding it.';
      return ['It is in {n} packets of the capture, so something else in the filter is excluding it.', { n: c.total }];
    }
    if (c.kind === 'addrone') {
      if (!c.total) return tr('It never appears in that field.');
      if (String(document.documentElement.lang || '').slice(0, 2) === 'ar') {
        var t2 = c.total === 1 ? 'يظهر مرة واحدة في هذا الحقل.' : (c.total === 2 ? 'يظهر مرتين في هذا الحقل.' : (c.total <= 10 ? 'يظهر {n} مرات في هذا الحقل.' : 'يظهر {n} مرة في هذا الحقل.'));
        return [t2, { n: c.total }];
      }
      if (c.total === 1) return 'It appears once in that field.';
      return ['It appears {n} times in that field.', { n: c.total }];
    }
    if (c.kind === 'port') {
      if (c.total === 0) return 'That port number is not in the capture.';
      if (c.dst === 0) return 'It is only ever a source port, so this usually matches the reply, not the request.';
      if (c.src === 0) return 'It is only ever a destination port.';
      return 'It is in the capture as both a source and a destination port.';
    }
    if (c.kind === 'proto') return c.total ? c.total + ' packets carry this protocol.' : 'No packet in the capture carries this protocol.';
    return 'This part was not recognised here, so check its spelling against the filter help.';
  }

  function matchWord(n) {
    var ar = false;
    try { ar = window.localStorage.getItem('tabshark.lang') === 'ar'; } catch (e) { ar = false; }
    if (!ar) return tr('packets match now.');
    if (n === 1) return '\u062d\u0632\u0645\u0629 \u0648\u0627\u062d\u062f\u0629 \u0645\u0637\u0627\u0628\u0642\u0629 \u0627\u0644\u0622\u0646.';
    if (n === 2) return '\u062d\u0632\u0645\u062a\u0627\u0646 \u0645\u0637\u0627\u0628\u0642\u062a\u0627\u0646 \u0627\u0644\u0622\u0646.';
    if (n >= 3 && n <= 10) return '\u062d\u0632\u0645 \u0645\u0637\u0627\u0628\u0642\u0629 \u0627\u0644\u0622\u0646.';
    return tr('packets match now.');
  }

  T.render = function (packets, dissect, filterText, viewCount) {
    var a = T.analyze(packets, dissect, filterText, viewCount);
    var h = '<p class="note">' + esc(tr('Says what the open capture actually has for each part of the filter, which is usually enough to see why it matched nothing.')) + '</p>';
    h += '<p><b>' + esc(tr('Filter')) + ':</b> ' + (a.text ? '<code dir="ltr">' + esc(a.text) + '</code>' : '<span class="note">' + esc(tr('none set')) + '</span>') + '</p>';
    h += '<p>' + (a.text
      ? FSI + a.shown + PDI + ' ' + esc(tr('of')) + ' ' + FSI + a.total + PDI + ' ' + esc(matchWord(a.total)) + (a.shown === 0 ? ' ' + esc(tr('Nothing matched, so here is what the capture has instead:')) : '')
      : esc(tr('No filter is on. Set one in the filter bar and come back, or use the table below to see what the capture holds.'))) + '</p>';
    if (!a.parts.length) return h;
    h += '<table class="xtable"><thead><tr><th>' + esc(tr('Part of the filter')) + '</th><th>' + esc(tr('In the capture')) + '</th><th>' + esc(tr('What that means')) + '</th></tr></thead><tbody>' +
      a.parts.map(function (c) {
        var hh = hintFor(c), txt = Array.isArray(hh) ? fill(hh[0], hh[1]) : tr(hh);
        return '<tr><td dir="ltr">' + esc(c.part) + '</td><td class="num">' + (c.total < 0 ? '-' : c.total) + '</td><td>' + esc(txt) + '</td></tr>';
      }).join('') + '</tbody></table>';
    return h;
  };

  T.panel = function () {
    var st = App && App.state, P = st && st.packets;
    if (!P || !P.length) return '<p class="note">' + esc(tr('Open a capture first: this explains a filter against the capture you have open.')) + '</p>';
    return T.render(P, App.dissect, st.filterText, st.view && st.view.length ? st.view.length : 0);
  };

  window.TabSharkPack63 = T;
  var TB = window.TabSharkToolbox; if (!TB || !App) return;
  TB.addAR({
    'It never appears in that field.': 'لا يظهر إطلاقاً في هذا الحقل.',
    'It appears {n} times in that field.': 'يظهر {n} مرة في هذا الحقل.',
    'Why is my filter empty?': 'لماذا فلتري فارغ؟',
    'Open a capture first: this explains a filter against the capture you have open.': 'افتح التقاطًا أولًا: هذه الأداة تشرح الفلتر مقابل الالتقاط المفتوح.',
    'Says what the open capture actually has for each part of the filter, which is usually enough to see why it matched nothing.': 'تقول ما يملكه الالتقاط فعلًا لكل جزء من الفلتر، وهو ما يكفي عادةً لمعرفة سبب عدم تطابق شيء.',
    'Filter': 'الفلتر', 'none set': 'لا فلتر', 'of': 'من', 'packets match now.': 'حزمة مطابقة الآن.',
    'Nothing matched, so here is what the capture has instead:': 'لا شيء طابق، وهذا ما يملكه الالتقاط بدلًا من ذلك:',
    'No filter is on. Set one in the filter bar and come back, or use the table below to see what the capture holds.': 'لا فلتر مفعّل. ضع فلترًا في شريط الفلتر ثم عُد، أو استخدم الجدول أدناه لترى ما في الالتقاط.',
    'Part of the filter': 'جزء من الفلتر', 'In the capture': 'في الالتقاط', 'What that means': 'ماذا يعني ذلك',
    'This address is not in the capture at all.': 'هذا العنوان ليس في الالتقاط إطلاقًا.',
    'It only ever appears as a destination, so ip.src == will never match it.': 'يظهر كمقصد فقط، لذا لن يطابقه ip.src == أبدًا.',
    'It only ever appears as a source, so ip.dst == will never match it.': 'يظهر كمصدر فقط، لذا لن يطابقه ip.dst == أبدًا.',
    'It is in {n} packets of the capture, so something else in the filter is excluding it.': 'إنه في {n} حزمة من الالتقاط، فشيء آخر في الفلتر يستبعده.',
    'That port number is not in the capture.': 'رقم المنفذ هذا ليس في الالتقاط.',
    'It is only ever a source port, so this usually matches the reply, not the request.': 'إنه منفذ مصدر فقط، لذا يطابق الرد عادةً لا الطلب.',
    'It is only ever a destination port.': 'إنه منفذ مقصد فقط.',
    'It is in the capture as both a source and a destination port.': 'إنه في الالتقاط كمنفذ مصدر ومقصد معًا.',
    'No packet in the capture carries this protocol.': 'لا حزمة في الالتقاط تحمل هذا البروتوكول.',
    'This part was not recognised here, so check its spelling against the filter help.': 'لم يُتعرَّف على هذا الجزء هنا، فتحقق من كتابته مقابل مساعدة الفلتر.'
  });
  TB.register({ id: 'emptyfilter', g: 'h', n: 'Why is my filter empty?', form: [], out: function () { return T.panel(); } });
})();
