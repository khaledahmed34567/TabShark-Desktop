/* TabShark Capture story: the whole capture told in a few plain sentences (English or Arabic), built only from what is already
   decoded on this device. Nothing is sent anywhere. The numbers come from the same functions the Insights window uses. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox;
  if (!App || !TB) return;
  var esc = TB.esc, t = TB.t, A = TB.A;
  var lang = function () { try { return localStorage.getItem('tabshark.lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var kb = function (n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };
  var secs = function (s) { return s < 1 ? (s * 1000).toFixed(0) + ' ms' : s < 120 ? s.toFixed(1) + ' s' : (s / 60).toFixed(1) + ' min'; };
  var names = function (l, n) { return (l || []).slice(0, n || 3).map(function (x) { return x.name; }).join(', '); };
  var LV = { clean: ['clean', 'سليم'], low: ['low risk', 'خطر منخفض'], medium: ['medium risk', 'خطر متوسط'], high: ['high risk', 'خطر مرتفع'] };

  /* Pure. Returns [{ id, en, ar }] in reading order. */
  function story(P) {
    var out = [], X = window.TabSharkExtras, N = window.TabSharkNetwork, H = window.TabSharkHunt;
    if (!P || !P.length || !X) return out;
    var st = X.stats(P), say = function (id, en, ar) { out.push({ id: id, en: en, ar: ar }); };
    var hs = N ? N.hosts(P) : [], dn = N ? N.dnsInsights(P) : null, ht = N ? N.httpInsights(P) : null, hk = N ? N.summary(N.handshakes(P)) : null;
    say('over', 'This capture holds ' + st.packets + ' packets (' + kb(st.bytes) + ') over ' + secs(st.duration) + ', involving ' + hs.length + ' hosts.',
      'يحتوي هذا الالتقاط على ' + st.packets + ' حزمة (' + kb(st.bytes) + ') خلال ' + secs(st.duration) + '، بمشاركة ' + hs.length + ' جهازًا.');
    if (st.protos.length) {
      var tot = st.packets, pr = st.protos.slice(0, 3).map(function (p) { return p.proto + ' (' + Math.round(100 * p.packets / tot) + '%)'; }).join(', ');
      say('proto', 'Most of the traffic is ' + pr + '.', 'معظم الحركة هي ' + pr + '.');
    }
    if (st.top.length) say('top', 'The busiest conversation is ' + st.top[0].name + ': ' + st.top[0].packets + ' packets, ' + kb(st.top[0].bytes) + '.',
      'أكثر محادثة نشاطًا هي ' + st.top[0].name + ': ' + st.top[0].packets + ' حزمة، ' + kb(st.top[0].bytes) + '.');
    if (st.hosts.dns.length) say('dns', 'Names looked up most: ' + names(st.hosts.dns) + '.', 'أكثر الأسماء استعلامًا: ' + names(st.hosts.dns) + '.');
    if (st.hosts.sni.length) say('tls', 'Encrypted (HTTPS) sites contacted: ' + names(st.hosts.sni) + '.', 'مواقع مشفّرة (HTTPS) تم الاتصال بها: ' + names(st.hosts.sni) + '.');
    if (ht && ht.requests) say('http', ht.requests + ' web requests were sent without encryption (HTTP)' + (st.hosts.http.length ? ', to ' + names(st.hosts.http) : '') + '. Anyone on the path could read them.',
      'أُرسل ' + ht.requests + ' طلب ويب بدون تشفير (HTTP)' + (st.hosts.http.length ? '، إلى ' + names(st.hosts.http) : '') + '. يمكن لأي طرف على المسار قراءتها.');
    if (dn && dn.queries) {
      var bad = dn.failed + dn.unanswered.length;
      say('dnsq', bad ? bad + ' of ' + dn.queries + ' DNS lookups failed or got no answer.' : 'All ' + dn.queries + ' DNS lookups were answered.',
        bad ? 'فشل ' + bad + ' من ' + dn.queries + ' استعلام DNS أو لم يصله ردّ.' : 'تم الرد على كل استعلامات DNS (' + dn.queries + ').');
    }
    var pb = st.problems;
    if (pb.retrans + pb.reset + pb.other) say('prob', 'TCP problems: ' + pb.retrans + ' retransmissions, ' + pb.reset + ' resets, ' + pb.other + ' other errors.',
      'مشاكل TCP: ' + pb.retrans + ' إعادة إرسال، ' + pb.reset + ' إعادة ضبط، ' + pb.other + ' أخطاء أخرى.');
    else say('prob', 'No TCP problems were found (no retransmissions or resets).', 'لم تُكتشف مشاكل في TCP (لا إعادة إرسال ولا إعادة ضبط).');
    if (hk && hk.count) say('hs', 'TCP connections opened in ' + secs(hk.median) + ' on average (median of ' + hk.count + ').', 'فُتحت اتصالات TCP في ' + secs(hk.median) + ' عادةً (الوسيط من ' + hk.count + ').');
    if (H) {
      var r = H.analyze(P, 'normal'), lv = LV[r.level] || LV.clean;
      if (!r.findings.length) say('hunt', 'Threat hunt: ' + lv[0] + ' (' + r.score + '/100). No suspicious pattern was found. That does not prove the capture is safe.',
        'صيد التهديدات: ' + lv[1] + ' (' + r.score + '/100). لم يُعثر على نمط مشبوه، وهذا لا يثبت أن الالتقاط آمن.');
      else {
        var d = r.findings.slice(0, 3).map(function (f) { return H.describe(f); });
        say('hunt', 'Threat hunt: ' + lv[0] + ' (' + r.score + '/100), ' + r.findings.length + ' findings. Main ones: ' + d.map(function (x) { return x.en[0]; }).join('; ') + '.',
          'صيد التهديدات: ' + lv[1] + ' (' + r.score + '/100)، ' + r.findings.length + ' نتيجة. أهمها: ' + d.map(function (x) { return x.ar[0]; }).join('، ') + '.');
      }
    }
    return out;
  }
  function plain(P, lg) { return story(P).map(function (s) { return s[lg]; }).join('\n'); }
  /* Arabic text: keep numbers, units and Latin names in left-to-right runs so the order reads correctly. */
  var LTR = /[A-Za-z0-9][A-Za-z0-9._:\/%-]*(?: (?:KB|MB|B|ms|min|s)(?![A-Za-z]))?(?:\s?\/\s?[0-9]+)?/g;
  function bidi(txt) {
    var out = '', last = 0, m; LTR.lastIndex = 0;
    while ((m = LTR.exec(txt))) { out += esc(txt.slice(last, m.index)) + '<span dir="ltr">' + esc(m[0]) + '</span>'; last = m.index + m[0].length; }
    return out + esc(txt.slice(last));
  }
  function render(P) {
    var lg = lang(), s = story(P);
    if (!s.length) return '<p class="note">' + esc(t('Open a capture first to use this tool.')) + '</p>';
    return '<ol class="xstory">' + s.map(function (x) { return '<li data-id="' + x.id + '">' + (lg === 'ar' ? bidi(x.ar) : esc(x.en)) + '</li>'; }).join('') + '</ol>' +
      '<p class="note">' + esc(t('Built on this device from the decoded packets. Nothing is sent anywhere.')) + '</p><p>' + A.cbtn(plain(P, lg)) + '</p>';
  }
  TB.addAR({ 'Capture story': 'قصة الالتقاط', 'Built on this device from the decoded packets. Nothing is sent anywhere.': 'مبنية على هذا الجهاز من الحزم المفكوكة. لا يُرسل شيء إلى أي مكان.' });
  TB.register({ id: 'story', g: 'v', n: 'Capture story', form: [], out: function () { if (!App.state.packets || !App.state.packets.length) return TB.needCap()(); return render(App.state.packets); } });
  window.TabSharkStory = { story: story, render: render, plain: plain, bidi: bidi };
})();
