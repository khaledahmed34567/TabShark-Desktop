/* Two tools for everyone, on every plan and with no account: check a link before opening it, and read what a
   computer says about its own network. Nothing is sent and nothing is opened: both only read the text. */
(function () {
  'use strict';
  var T = window.TabSharkPlanTools, App = window.TabSharkInternals; if (!T) return;
  var L = T.L, esc = T.esc;

  /* ---- names: the part of a name somebody bought, and names dressed up as other names ---- */
  var TWO = /\.(?:(?:com|net|org|gov|edu|sci|eg)\.eg|(?:co|org|ac|gov|ltd|me|net)\.uk|(?:com|net|org|gov|edu)\.(?:au|sa|kw|qa|bh|jo|lb|tr|br|mx|cn|sg|hk|my|ng|pk|ua|pl)|co\.(?:jp|kr|nz|za|in|il|id|th)|(?:github|gitlab)\.io|(?:pages|workers|web)\.(?:dev|app)|(?:blogspot|herokuapp|weebly|wixsite)\.com|netlify\.app|vercel\.app|firebaseapp\.com)$/i;
  function owned(host) {
    var h = String(host || '').toLowerCase().replace(/\.$/, ''), p = h.split('.'), n = TWO.test('.' + h) ? 3 : 2;
    return p.slice(-n).join('.');
  }
  function label(host) { return owned(host).split('.')[0]; }
  /* what the eye reads: digits and pairs of letters that pass for other letters */
  function eye(s) { return s.toLowerCase().replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd').replace(/0/g, 'o').replace(/[1|!]/g, 'l').replace(/i/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/4/g, 'a').replace(/7/g, 't').replace(/-/g, ''); }
  function far(a, b) {
    var d = [], i, j; for (i = 0; i <= a.length; i++) { d[i] = [i]; for (j = 1; j <= b.length; j++) d[i][j] = i ? Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : j; }
    for (i = 2; i <= a.length; i++) for (j = 2; j <= b.length; j++) if (a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] && a[i - 1] !== a[i - 2]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    return d[a.length][b.length];
  }
  /* -> '' | 'eye' looks the same | 'near' one letter away | 'inside' a known name used inside another */
  function like(host, known) {
    var h = String(host).toLowerCase(), o = owned(h), k = owned(known), a = label(h), b = label(known); if (o === k || b.length < 4) return '';
    if (a === b) return 'end';
    if (eye(a) === eye(b)) return 'eye';
    if (b.length >= 5 && a.length >= 4 && far(a, b) === 1) return 'near';
    if (b.length >= 5 && h.split(/[.-]/).indexOf(b) >= 0) return 'inside';
    return '';
  }
  var KNOWN = ['google.com', 'youtube.com', 'gmail.com', 'facebook.com', 'instagram.com', 'whatsapp.com', 'telegram.org', 'microsoft.com', 'office.com', 'outlook.com', 'apple.com', 'icloud.com', 'amazon.com', 'paypal.com', 'netflix.com', 'linkedin.com', 'twitter.com', 'tiktok.com', 'snapchat.com', 'github.com', 'dropbox.com', 'binance.com', 'coinbase.com', 'vodafone.com', 'aramex.com', 'instapay.eg', 'tabshark.cv'];
  /* the same company under more than one ending is not a disguise */
  var SAME = /^(google|amazon|microsoft|apple|paypal|vodafone|netflix|facebook|youtube|aramex|instagram|outlook|office|linkedin)\.(com?\.[a-z]{2}|[a-z]{2}|net|org)$/;
  window.TabSharkNames = { owned: owned, label: label, eye: eye, far: far, like: like, known: KNOWN };

  /* ---- 1. a link, read before it is opened ---- */
  var SHORT = /^(bit\.ly|t\.co|tinyurl\.com|goo\.gl|is\.gd|ow\.ly|cutt\.ly|rebrand\.ly|rb\.gy|shorturl\.at|t\.ly|s\.id|buff\.ly|tiny\.cc|lnkd\.in|v\.gd)$/;
  var RUNS = /\.(exe|msi|scr|bat|cmd|ps1|vbs|js|jar|apk|iso|img|lnk|hta|dmg|pkg)(?:$|[?#])/i;
  function link(text) {
    var raw = String(text || '').trim().replace(/^[<"'(]+|[>"')]+$/g, ''), notes = [], u;
    if (!raw) return { err: L('Paste a link first.', 'لازم لينك الأول.') };
    if (/\s/.test(raw)) return { err: L('Paste one link, with no spaces in it.', 'لينك واحد بس، ومن غير مسافات.') };
    var add = function (lv, en, ar) { notes.push({ lv: lv, t: L(en, ar) }); }, scheme = /^([a-z][a-z0-9+.-]*):/i.exec(raw);
    if (scheme && /^(javascript|data|vbscript|file)$/i.test(scheme[1])) { add(3, 'This is not a link to a page. It is code or a file written as a link. Do not open it.', 'ده مش لينك لصفحة. ده كود أو ملف مكتوب على شكل لينك. الأفضل ما يتفتحش.'); return { host: '', owner: '', notes: notes, level: 3 }; }
    try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw); } catch (e) { return { err: L('This does not read as a link.', 'النص ده مش لينك.') }; }
    if (!/^https?:$/.test(u.protocol)) add(2, 'It opens a program on the device, not a page in the browser (' + u.protocol + ').', 'بيفتح برنامج على الجهاز، مش صفحة في المتصفح (' + u.protocol + ').');
    var h = u.hostname.toLowerCase().replace(/\.$/, ''), num = /^\d+(\.\d+){3}$/.test(h) || h[0] === '[', own = num ? h : owned(h);
    if (!num && h.indexOf('.') < 0) return { err: L('This does not read as a link to a site.', 'النص ده مش لينك لموقع.') };
    if (u.username || u.password) add(3, 'There is an @ in it. Everything before the @ is ignored: the site that opens is ' + own + '.', 'فيه علامة @. كل اللي قبلها مالوش قيمة: الموقع اللي هيفتح هو ' + own + '.');
    if (num) add(2, 'The address is a number, not a name. Known sites do not send links like this.', 'العنوان رقم مش اسم. المواقع المعروفة ما بتبعتش لينكات كده.');
    if (/(^|\.)xn--/.test(h)) add(3, 'The name has letters from another alphabet that can look like English letters.', 'الاسم فيه حروف من لغة تانية ممكن تبان زي الحروف الإنجليزي.');
    if (!num && !SAME.test(own)) for (var i = 0; i < KNOWN.length; i++) {
      var w = like(h, KNOWN[i]); if (!w) continue;
      if (KNOWN.indexOf(own) >= 0) break;
      if (w === 'eye' || w === 'near') add(3, 'It looks like ' + KNOWN[i] + ' but it is a different site: ' + own + '.', 'شكله ' + KNOWN[i] + ' لكنه موقع تاني: ' + own + '.');
      else add(w === 'end' ? 2 : 3, 'The name "' + label(KNOWN[i]) + '" is in the link, but the site belongs to ' + own + ', not to ' + KNOWN[i] + '.', 'كلمة «' + label(KNOWN[i]) + '» موجودة في اللينك، لكن الموقع تبع ' + own + ' مش ' + KNOWN[i] + '.');
      break;
    }
    if (SHORT.test(own)) add(2, 'It is a short link: the real address is hidden until it opens.', 'ده لينك مختصر: العنوان الحقيقي مش بيبان غير بعد ما يتفتح.');
    if (/\.(zip|mov)$/.test(own)) add(2, 'It ends like a file name (.' + own.split('.').pop() + ') but it is a site.', 'آخره شكل اسم ملف (.' + own.split('.').pop() + ') لكنه موقع.');
    if (u.protocol === 'http:') add(2, 'It has no HTTPS: anyone on the way can read or change what is sent.', 'من غير HTTPS: أي حد في الطريق يقدر يقرا أو يغيّر اللي بيتبعت.');
    if (u.port) add(1, 'It uses port ' + u.port + ', which is unusual for a site.', 'بيستخدم بورت ' + u.port + '، وده مش معتاد في المواقع.');
    if (RUNS.test(u.pathname)) add(2, 'It downloads a file that can run on the device.', 'بينزّل ملف بيشتغل على الجهاز.');
    if (!num && h.split('.').length > own.split('.').length + 2) add(1, 'The name is long. Only the last part says whose site it is: ' + own + '.', 'الاسم طويل. آخر جزء بس هو اللي بيقول الموقع بتاع مين: ' + own + '.');
    var inner = /[?&](?:url|u|to|next|redirect|redirect_uri|dest|target|link|continue)=(https?(?::|%3a)[^&#]+)/i.exec(u.search);
    if (inner) { var z = ''; try { z = owned(new URL(decodeURIComponent(inner[1])).hostname); } catch (e) { /* not a whole address */ } if (z && z !== own) add(2, 'It passes through this site and then goes to ' + z + '.', 'بيعدّي على الموقع ده وبعدها يروح لـ ' + z + '.'); }
    var top = notes.reduce(function (m, x) { return Math.max(m, x.lv); }, 0);
    return { host: h, owner: own, port: u.port, notes: notes.sort(function (a, b) { return b.lv - a.lv; }), level: top, known: KNOWN.indexOf(own) >= 0 };
  }
  var url = '', seen = null;
  T.define({ id: 'linkcheck', group: 'all', capture: false, n: ['Check a link', 'فحص لينك'], about: ['Paste a link to see whose site it really is and what looks wrong in it, before opening it. The link is only read here: it is not opened and not sent.', 'اللينك بيتلصق هنا فيبان الموقع ده بتاع مين فعلًا وإيه الغريب فيه، قبل ما يتفتح. اللينك بيتقري بس: لا بيتفتح ولا بيتبعت.'],
    draw: function () {
      var r = seen, h = '<div class="pt-form">' + T.field('u', L('The link', 'اللينك'), url, { dir: 'ltr', wide: 1, max: 3000, enter: 'linkcheck:go', ph: 'https://' }) + '</div><div class="xactions">' + T.btn('linkcheck', 'go', L('Check it', 'فحص'), 1) + '</div>';
      if (!r) return h;
      if (r.err) return h + '<p role="alert"><b class="pt-bad">' + esc(r.err) + '</b></p>';
      var at = r.owner && r.host.slice(0, r.host.length - r.owner.length);
      return h + '<div class="pt-verdict lv' + r.level + '" role="status"><b>' + esc(r.level === 3 ? L('Do not open it.', 'الأفضل ما يتفتحش.') : r.level === 2 ? L('Be careful with it.', 'محتاج حرص.') : r.known ? L('This is the real site of that name.', 'ده الموقع الأصلي بالاسم ده.') : L('Nothing strange in the way it is written.', 'مفيش حاجة غريبة في كتابته.')) + '</b>' +
        (r.host ? '<p>' + esc(L('The site: ', 'الموقع: ')) + '<bdi dir="ltr" class="pt-host">' + esc(at) + '<mark>' + esc(r.owner) + '</mark></bdi></p>' : '') + '</div>' +
        (r.notes.length ? '<ul class="pt-list">' + r.notes.map(function (x) { return '<li class="lv' + x.lv + '" dir="' + (T.isAr() ? 'rtl' : 'ltr') + '">' + esc(x.t) + '</li>'; }).join('') + '</ul>' : '') +
        '<p class="note">' + esc(L('This reads the address only. A link that is written well can still lead to a bad page, so never type a password on a page reached from a message.', 'الفحص بيقرا العنوان بس. ممكن لينك مكتوب كويس يوصل لصفحة مش أمينة، فالباسورد ما يتكتبش في صفحة جاية من رسالة.')) + '</p>';
    },
    on: { go: function (b, h) { url = T.read(h).u; seen = link(url); T.redraw('linkcheck', 'input'); } }, check: link });

  /* ---- 2. what the computer says about its own network, in plain words ---- */
  var CMD = [['win', 'Windows', 'ipconfig /all'], ['ping', 'Windows, Linux, macOS', 'ping 1.1.1.1'], ['tr', 'Windows', 'tracert -d 1.1.1.1'], ['ip', 'Linux', 'ip addr; ip route; cat /etc/resolv.conf']];
  function num(ip) { return ip.split('.').reduce(function (n, x) { return n * 256 + +x; }, 0); }
  function sort(ip) {
    var n = num(ip), in4 = function (a, bits) { var s = Math.pow(2, 32 - bits); return Math.floor(n / s) === Math.floor(num(a) / s); };
    return in4('169.254.0.0', 16) ? 'self' : in4('127.0.0.0', 8) ? 'loop' : in4('10.0.0.0', 8) || in4('172.16.0.0', 12) || in4('192.168.0.0', 16) ? 'home' : in4('100.64.0.0', 10) ? 'shared' : 'open';
  }
  var IP = '(\\d{1,3}(?:\\.\\d{1,3}){3})';
  function explain(text) {
    var s = String(text || '').replace(/\r/g, ''), out = [], add = function (lv, en, ar) { out.push({ lv: lv, t: L(en, ar) }); }, got = 0;
    if (!s.trim()) return null;
    /* Windows: one block for each card */
    s.split(/\n(?=\S[^\n]*(?:adapter|Adapter)[^\n]*:\s*(?:\n|$))/).forEach(function (b) {
      var head = /^(\S[^\n]*(?:adapter|Adapter)[^\n]*):\s*(?:\n|$)/.exec(b); if (!head) return; got = 1;
      var name = head[1].replace(/^.*?adapter\s+/i, ''), a = new RegExp('IPv4 Address[^:\\n]*:\\s*' + IP).exec(b) || new RegExp('Autoconfiguration IPv4 Address[^:\\n]*:\\s*' + IP).exec(b);
      if (/Media disconnected/i.test(b)) return;
      if (!a) return;
      var mask = new RegExp('Subnet Mask[^:\\n]*:\\s*' + IP).exec(b), gw = new RegExp('Default Gateway[^:\\n]*:(?:[^\\n]*\\n\\s+)?\\s*' + IP).exec(b), dns = /DNS Servers[^:\n]*:\s*([^\n]*(?:\n\s{20,}[^\n:]*(?::[0-9a-f:%]*)?$)*)/im.exec(b);
      card(name, a[1], mask && mask[1], gw && gw[1], dns ? (dns[1].match(new RegExp(IP, 'g')) || []) : null, !/DHCP Enabled[^:\n]*:\s*No\b/i.test(b));
    });
    /* Linux */
    var re = new RegExp('^\\d+:\\s+([^:@\\s]+)[^\\n]*\\n(?:(?!^\\d+:)[^\\n]*\\n?)*', 'gm'), m, def = new RegExp('^default via ' + IP, 'm').exec(s);
    while ((m = re.exec(s))) { var x = new RegExp('inet ' + IP + '/(\\d+)').exec(m[0]); if (!x || m[1] === 'lo') continue; got = 1; if (/^(docker|br-|veth|virbr)/.test(m[1])) continue; card(m[1], x[1], bits(+x[2]), def && def[1], (s.match(new RegExp('^nameserver ' + IP, 'gm')) || []).map(function (y) { return y.split(' ')[1]; }), true, !/\bdefault via\b/.test(s) && !/\broute\b|\bproto\b/.test(s)); }
    function bits(n) { var v = n ? Math.pow(2, 32) - Math.pow(2, 32 - n) : 0; return [24, 16, 8, 0].map(function (k) { return Math.floor(v / Math.pow(2, k)) % 256; }).join('.'); }
    function card(name, ip, mask, gw, dns, dhcp, noRoute) {
      var k = sort(ip);
      if (k === 'self') return add(3, name + ': the address ' + ip + ' was made up by the computer itself. It asked the router for one and got no answer. Check the cable or the Wi-Fi, then restart the router.', name + ': العنوان ' + ip + ' الكمبيوتر حطّه لنفسه. طلب عنوان من الراوتر ومحدش رد. الحل يبدأ من الكابل أو الواي فاي، وبعدها إعادة تشغيل الراوتر.');
      add(0, name + ': the address is ' + ip + ', ' + (k === 'home' ? 'a private one. Devices on the same network see it; the internet sees the router instead.' : k === 'shared' ? 'one that the internet provider shares between customers, so opening a port at home will not work from outside.' : 'a public one, so the internet can reach this device directly. A firewall matters here.'), name + ': العنوان ' + ip + '، ' + (k === 'home' ? 'وده عنوان خاص. الأجهزة اللي على نفس الشبكة بتشوفه، والإنترنت بيشوف الراوتر بداله.' : k === 'shared' ? 'وده عنوان شركة الإنترنت بتشاركه بين العملاء، ففتح بورت في البيت مش هيوصل من بره.' : 'وده عنوان عام، فالإنترنت يقدر يوصل للجهاز ده مباشرة. الجدار الناري هنا مهم.'));
      if (!gw) { if (!noRoute) add(k === 'home' ? 2 : 1, name + ': there is no gateway, so this card reaches the devices near it and nothing outside.', name + ': مفيش بوابة، فالكارت ده بيوصل للأجهزة اللي جنبه بس ومش بيوصل لبره.'); }
      else if (mask && num(ip) - num(ip) % (Math.pow(2, 32) - num(mask)) !== num(gw) - num(gw) % (Math.pow(2, 32) - num(mask))) add(3, name + ': the gateway ' + gw + ' is outside the network of this address, so nothing can leave through it. The address, the mask or the gateway is wrong.', name + ': البوابة ' + gw + ' بره شبكة العنوان ده، فمفيش حاجة هتخرج منها. يا العنوان يا القناع يا البوابة فيهم غلط.');
      else add(0, name + ': the way out is ' + gw + ', usually the router.', name + ': الطريق لبره هو ' + gw + '، وده غالبًا الراوتر.');
      if (dns && !dns.length && gw) add(2, name + ': no DNS server is set. Sites will not open by name even if the connection works.', name + ': مفيش سيرفر DNS. المواقع مش هتفتح بالاسم حتى لو الاتصال شغال.');
      else if (dns && dns.length) add(0, name + ': names are asked from ' + dns.join(L(' and ', ' و')) + '.', name + ': الأسماء بتتسأل من ' + dns.join(' و') + '.');
      if (!dhcp) add(1, name + ': the address was typed by hand. If the network changes, this card stops working.', name + ': العنوان مكتوب بالإيد. لو الشبكة اتغيّرت الكارت ده هيقف.');
    }
    /* ping */
    var loss = /(\d+(?:\.\d+)?)% (?:packet )?loss/.exec(s);
    if (loss) {
      got = 1; var p = +loss[1], avg = /Average = (\d+)ms/.exec(s) || /= [\d.]+\/([\d.]+)\/[\d.]+/.exec(s), max = /Maximum = (\d+)ms/.exec(s) || /= [\d.]+\/[\d.]+\/([\d.]+)/.exec(s);
      if (/could not find host|Name or service not known|cannot resolve/i.test(s)) add(3, 'The name could not be turned into an address: this is a DNS problem.', 'الاسم ما اتحولش لعنوان: دي مشكلة DNS.');
      else if (/Destination host unreachable/i.test(s)) add(3, 'The answer is "unreachable": no road leads there. Look at the gateway first.', 'الرد «unreachable»: مفيش طريق للمكان ده. البداية من البوابة.');
      else if (p === 100) add(2, 'No reply came. The other side is off, or it simply does not answer ping. Try 1.1.1.1 to tell the two apart.', 'مفيش رد. يا الطرف التاني مقفول يا مش بيرد على ping. تجربة 1.1.1.1 بتفرّق بينهم.');
      else if (p > 0) add(p >= 5 ? 3 : 2, p + '% of the packets were lost. Calls and games suffer from about 2%. On Wi-Fi, try a cable or move closer.', p + '% من الحزم ضاعت. المكالمات والألعاب بتتأثر من حوالي 2%. على الواي فاي، الكابل أو القرب من الراوتر بيفرق.');
      else add(0, 'Every packet came back: nothing is being lost.', 'كل الحزم رجعت: مفيش حاجة بتضيع.');
      if (avg && p < 100) { var v = +avg[1]; add(v > 200 ? 2 : v > 100 ? 1 : 0, 'The round trip is about ' + Math.round(v) + ' ms: ' + (v <= 40 ? 'fast.' : v <= 100 ? 'normal.' : v <= 200 ? 'noticeable in calls and games.' : 'slow.'), 'الرايح جاي حوالي ' + Math.round(v) + ' ملي ثانية: ' + (v <= 40 ? 'سريع.' : v <= 100 ? 'عادي.' : v <= 200 ? 'بيبان في المكالمات والألعاب.' : 'بطيء.')); if (max && +max[1] > v * 3 && +max[1] - v > 60) add(2, 'One reply took ' + Math.round(max[1]) + ' ms. The connection is not steady, which breaks up calls.', 'رد واحد أخد ' + Math.round(max[1]) + ' ملي ثانية. الاتصال مش ثابت، وده بيقطّع المكالمات.'); }
    } else if (/could not find host|Name or service not known|cannot resolve/i.test(s)) { got = 1; add(3, 'The name could not be turned into an address: this is a DNS problem.', 'الاسم ما اتحولش لعنوان: دي مشكلة DNS.'); }
    /* tracert */
    if (/Tracing route|traceroute to/i.test(s)) {
      got = 1; var hops = [], hr = /^\s*(\d{1,2})\s+(.*)$/gm, y; while ((y = hr.exec(s))) { var ms = (y[2].match(/<?\d+(?:\.\d+)?\s*ms/g) || []).map(function (q) { return parseFloat(q.replace('<', '')); }); hops.push({ n: +y[1], ms: ms.length ? Math.min.apply(null, ms) : null }); }
      var alive = hops.filter(function (q) { return q.ms !== null; }), last = alive[alive.length - 1], quiet = last ? hops[hops.length - 1].n - last.n : 0;
      if (!last) add(3, 'Not even the first hop answered: the problem is between this device and the router.', 'ولا حتى أول محطة ردت: المشكلة بين الجهاز والراوتر.');
      else {
        if (quiet >= 3) add(2, 'Nothing answers after hop ' + last.n + '. The road stops there, or the machines after it do not answer this kind of question.', 'مفيش رد بعد المحطة ' + last.n + '. يا الطريق واقف هناك، يا الأجهزة اللي بعدها مش بترد على السؤال ده.');
        else add(0, 'The road is ' + last.n + ' hops long.', 'الطريق ' + last.n + ' محطة.');
        var jump = null; for (var i = 1; i < alive.length; i++) { var up = alive[i].ms - alive[i - 1].ms, stays = alive.slice(i).every(function (q) { return q.ms > alive[i - 1].ms + up / 2; }); if (up > 40 && stays && (!jump || up > jump.up)) jump = { up: up, n: alive[i].n }; }
        if (jump) add(jump.n <= 2 ? 2 : 1, 'The delay starts at hop ' + jump.n + ', which adds about ' + Math.round(jump.up) + ' ms' + (jump.n <= 2 ? ': inside the home or at the provider\'s door.' : ': outside the home, often just distance.'), 'التأخير بيبدأ من المحطة ' + jump.n + '، وبتزوّد حوالي ' + Math.round(jump.up) + ' ملي ثانية' + (jump.n <= 2 ? ': جوه البيت أو على باب شركة الإنترنت.' : ': بره البيت، وغالبًا مجرد مسافة.'));
      }
    }
    return { got: got, notes: out.sort(function (a, b) { return b.lv - a.lv; }) };
  }
  var said = '', told = null;
  T.define({ id: 'netexplain', group: 'all', capture: false, n: ['Explain my network', 'شرح شبكتي'], about: ['Run one of these commands on any computer and paste what it prints. It is explained in plain words, with what is wrong first. The text stays on this device.', 'أمر من دول بيتشغّل على أي كمبيوتر واللي يطلع بيتلصق هنا، فيتشرح بكلام بسيط والغلط بييجي الأول. النص بيفضل على الجهاز.'],
    draw: function () {
      return '<div class="pt-cmds">' + CMD.map(function (c) { return '<div><small dir="ltr">' + esc(c[1]) + '</small><code dir="ltr">' + esc(c[2]) + '</code><button class="mini" type="button" data-copy="' + esc(c[2]) + '">' + esc(L('Copy', 'نسخ')) + '</button></div>'; }).join('') + '</div>' +
        '<div class="pt-form">' + T.field('t', L('What the command printed', 'اللي الأمر طلّعه'), said, { rows: 9, dir: 'ltr' }) + '</div><div class="xactions">' + T.btn('netexplain', 'go', L('Explain it', 'شرح'), 1) + '</div>' +
        (told === null ? '' : !told || !told.got || !told.notes.length ? '<p role="alert"><b class="pt-bad">' + esc(told && told.got ? L('No card here is connected.', 'مفيش كارت متصل هنا.') : L('This does not read as the output of one of these commands. Paste all of it, in English.', 'ده مش ناتج أمر من دول. المطلوب الناتج كله، وبالإنجليزي.')) + '</b></p>'
          : '<ul class="pt-list" role="status">' + told.notes.map(function (x) { return '<li class="lv' + x.lv + '" dir="' + (T.isAr() ? 'rtl' : 'ltr') + '">' + esc(x.t) + '</li>'; }).join('') + '</ul>');
    },
    on: { go: function (b, h) { said = T.read(h).t.slice(0, 40000); told = explain(said) || false; T.redraw('netexplain', 'textarea'); } }, explain: explain });

  var st = document.createElement('style');
  st.textContent = '.pt-verdict{border:1px solid var(--border);border-inline-start:5px solid #22A06B;border-radius:12px;background:var(--elevated);padding:14px 18px;margin:0 0 10px}.pt-verdict b{font-size:19px}.pt-verdict p{margin:6px 0 0}.pt-verdict.lv2{border-inline-start-color:#E0A100}.pt-verdict.lv3{border-inline-start-color:#f87171}.pt-host{font-family:var(--mono);font-size:15px;overflow-wrap:anywhere}.pt-host mark{background:var(--accent);color:#fff;border-radius:4px;padding:1px 5px}' +
    '.pt-list{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:7px}.pt-list li{padding:11px 15px;border:1px solid var(--border);border-inline-start:4px solid #22A06B;border-radius:10px;background:var(--elevated);line-height:1.75;overflow-wrap:anywhere;text-align:start}.pt-list .lv1{border-inline-start-color:var(--accent)}.pt-list .lv2{border-inline-start-color:#E0A100}.pt-list .lv3{border-inline-start-color:#f87171}' +
    '.pt-cmds{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 14px}.pt-cmds>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:center;border:1px solid var(--border);border-radius:10px;padding:8px 12px;background:var(--elevated)}.pt-cmds small{grid-column:1/-1;color:var(--text-2);text-align:start}.pt-cmds code{font-family:var(--mono);font-size:12.5px;overflow-wrap:anywhere;text-align:start}@media(max-width:700px){.pt-cmds{grid-template-columns:1fr}}';
  document.head.appendChild(st);

  /* ---- a window with one tool in it, for a plan that has no toolbox ---- */
  function alone(id) {
    var d = T.tools[id]; if (!d || (d.group !== 'all' && d.group !== 'git')) return;
    var old = document.getElementById('xalone'), back = document.activeElement; if (old) old.remove();
    var el = document.createElement('div'); el.id = 'xalone'; el.className = 'xdlg';
    var name = d.n[T.isAr() ? 1 : 0];
    el.innerHTML = '<div class="scrim" data-shut></div><div class="dialog xdialog" role="dialog" aria-modal="true" aria-label="' + esc(name) + '" style="max-width:860px"><button class="x close" type="button" data-shut aria-label="' + esc(L('Close', 'إغلاق')) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><h2 class="xtitle">' + esc(name) + '</h2><div class="xtbout">' + T.html(id) + '</div></div>';
    document.body.appendChild(el);
    var shut = function () { document.removeEventListener('keydown', key, true); el.remove(); try { back.focus(); } catch (e) { /* it is gone */ } };
    var key = function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); return shut(); }
      if (e.key !== 'Tab') return; var f = [].slice.call(el.querySelectorAll('button:not(:disabled),input,textarea,select,a[href]')), i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    document.addEventListener('keydown', key, true);
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-shut],[data-ts-upgrade]')) return shut();
      var c = e.target.closest('[data-copy]'); if (c) { try { navigator.clipboard.writeText(c.getAttribute('data-copy')); c.textContent = L('Copied', 'اتنسخ'); } catch (x) { /* clipboard blocked */ } }
    });
    var f = el.querySelector('input,textarea'); if (f) f.focus();
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-free-tool]'); if (b) { e.preventDefault(); alone(b.getAttribute('data-free-tool')); } });
  window.TabSharkFree = { open: alone };
})();
