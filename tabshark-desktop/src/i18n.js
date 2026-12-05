/* TabShark: Arabic support and the first-launch language choice.
   English is the built-in text. When the user picks Arabic, this file swaps the interface text
   (including text the app adds later, like toasts and the status bar). Packet data, field names
   and protocol names stay in English because they are the technical names shown by every tool. */
(function () {
  'use strict';
  var KEY = 'tabshark.lang';
  var bridge = window.tabshark || null;

  function getLang() { try { var v = localStorage.getItem(KEY); return v === 'ar' || v === 'en' ? v : ''; } catch (e) { return ''; } }
  function putLang(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* session only */ } if (bridge && bridge.setLanguage) bridge.setLanguage(v); }

  /* ----------------------------- Arabic text ----------------------------- */
  var TEXT = {
    'Loading TabShark. Everything stays on this device.': 'جارٍ تحميل TabShark. كل شيء يبقى على جهازك.',
    'Open capture': 'فتح ملف التقاط',
    'Direct download for Windows': 'تحميل مباشر للويندوز',
    'Windows will show a warning because the installer is not code-signed yet. Choose "More info", then "Run anyway".': 'سيُظهر ويندوز تحذيراً لأن ملف التثبيت غير موقّع بعد. اختر «مزيد من المعلومات» ثم «تشغيل على أي حال».',
    'Contact the team': 'تواصل مع الفريق',
    'Home': 'الرئيسية', 'Sign in': 'تسجيل الدخول', 'Create account': 'إنشاء حساب',
    'Load Sample Capture': 'تحميل ملف تجريبي',
    'PDF report': 'تقرير PDF',
    'Close': 'إغلاق',
    'How to use': 'طريقة الاستخدام',
    'Account': 'الحساب', 'Features': 'الميزات',
    'Drop a capture to start': 'أفلت ملف التقاط للبدء',
    'No file to hand? The sample is a short real recording you can explore in a minute.': 'لا يوجد ملف عندك؟ الملف التجريبي تسجيل حقيقي قصير يمكنك استكشافه في دقيقة.',
    'What TabShark does': 'ماذا يفعل TabShark',
    'Detailed guide': 'الدليل التفصيلي',
    'Packet list': 'قائمة الحزم',
    'Protocol tree': 'شجرة البروتوكول',
    'Hex and ASCII': 'سداسي عشري وASCII',
    'Expand all': 'توسيع الكل',
    'Collapse all': 'طي الكل',
    'Select a packet to inspect its layers.': 'اختر حزمة لعرض طبقاتها.',
    'Bytes appear here.': 'تظهر البايتات هنا.',
    'Ready. Open a capture to begin.': 'جاهز. افتح ملف التقاط للبدء.',
    'Local only': 'محلي فقط',
    'No packets match this filter.': 'لا توجد حزم تطابق هذا الفلتر.',
    'How to use TabShark': 'طريقة استخدام TabShark',
    'Four steps from file to bytes.': 'أربع خطوات من الملف إلى البايتات.',
    'Back': 'رجوع', 'Next': 'التالي', 'Done': 'تم',
    'Release to open this capture': 'اترك الملف لفتحه',
    'No.': 'الرقم', 'Time': 'الوقت', 'Source': 'المصدر', 'Destination': 'الوجهة', 'Protocol': 'البروتوكول', 'Length': 'الطول', 'Info': 'المعلومات',
    'filter': 'فلتر', 'packets': 'الحزم', 'close': 'إغلاق',
    'No matches': 'لا نتائج',
    'Errors': 'أخطاء',
    'Open': 'فتح', 'Filter': 'فلتر', 'Inspect': 'فحص', 'Bytes': 'بايتات',
    'Drag and drop, 100% private': 'اسحب وأفلت، خصوصية كاملة 100%',
    'Drop a .pcap or .pcapng file anywhere on this page. TabShark reads it with your browser and parses every byte locally. There is no upload, no server and no account.': 'أفلت ملف pcap أو pcapng في أي مكان بالصفحة. يقرأ TabShark الملف ويحلل كل بايت فيه على جهازك. لا رفع ولا خادم ولا حساب.',
    'The sample holds ARP, DNS, a TCP handshake, HTTP, UDP, ICMP, TLS and a TCP reset.': 'الملف التجريبي فيه ARP وDNS ومصافحة TCP وHTTP وUDP وICMP وTLS وإعادة ضبط TCP.',
    'Filter packets': 'تصفية الحزم',
    'Type in the filter bar, or tap a chip. Combine terms with && and ||, negate with !, compare with ==, !=, > and <. Plain words search the packet list. Try one:': 'اكتب في شريط الفلتر أو اضغط على أحد الأزرار السريعة. اجمع الشروط بـ && و ||، وانفِ بـ !، وقارن بـ == و != و > و <. الكلمات العادية تبحث في قائمة الحزم. جرّب واحدًا:',
    'Each button loads the sample capture if needed and applies the filter.': 'كل زر يحمّل الملف التجريبي عند الحاجة ثم يطبّق الفلتر.',
    'Inspect protocol layers': 'فحص طبقات البروتوكول',
    'Select a packet in the list. The protocol tree shows every layer from Ethernet up to the application, with each field decoded. Use the arrows to expand a layer, or Expand all.': 'اختر حزمة من القائمة. تعرض شجرة البروتوكول كل طبقة من Ethernet حتى التطبيق مع فك كل حقل. استخدم الأسهم لتوسيع طبقة أو زر توسيع الكل.',
    'Show a TCP SYN packet': 'عرض حزمة TCP SYN', 'Show a DNS response': 'عرض رد DNS', 'Show a TLS Client Hello': 'عرض TLS Client Hello',
    'Cross-highlight hex bytes': 'تمييز البايتات المرتبطة',
    'Click any layer or field in the tree and its exact bytes light up in the hex and ASCII view. It works both ways: click a byte and the tree jumps to the field that owns it.': 'اضغط على أي طبقة أو حقل في الشجرة فتضيء بايتاته بالضبط في عرض السداسي عشري وASCII. ويعمل العكس أيضًا: اضغط على بايت فتنتقل الشجرة إلى الحقل الذي يملكه.',
    'Highlight the TCP flags': 'تمييز أعلام TCP', 'Highlight an IPv4 address': 'تمييز عنوان IPv4', 'Highlight the TLS server name': 'تمييز اسم خادم TLS',
    'Could not read this file.': 'تعذّرت قراءة هذا الملف.',
    'This capture contains no packets.': 'هذا الملف لا يحتوي على حزم.',
    'The file is too small to be a capture file.': 'الملف أصغر من أن يكون ملف التقاط.',
    'Unrecognized file format. TabShark reads .pcap and .pcapng captures.': 'صيغة الملف غير معروفة. يقرأ TabShark ملفات pcap وpcapng فقط.',
    'The pcap global header is incomplete.': 'ترويسة pcap العامة غير مكتملة.',
    'The final packet is truncated in the file.': 'الحزمة الأخيرة مقطوعة في الملف.',
    'The filter ends unexpectedly': 'ينتهي الفلتر بشكل غير متوقع',
    'Missing closing parenthesis': 'قوس الإغلاق مفقود',
    'Choose a capture file': 'اختر ملف التقاط'
  };
  var PATTERNS = [
    [/^Packets: ([\d,.\s\u066c\u066b]+?)\s+Displayed: ([\d,.\s\u066c\u066b]+?)(?:\s+Selected: frame (\d+), (\d+) bytes)?$/, function (m) { return 'الحزم: ' + m[1] + '   المعروضة: ' + m[2] + (m[3] ? '   المحددة: الإطار ' + m[3] + '، ' + m[4] + ' بايت' : ''); }],
    [/^([\d,.\u066c\u066b]+) of ([\d,.\u066c\u066b]+) packets$/, function (m) { return m[1] + ' من ' + m[2] + ' حزمة'; }],
    [/^(\d+) bytes$/, function (m) { return m[1] + ' بايت'; }],
    [/^Stopped at packet (\d+): implausible captured length\.$/, function (m) { return 'توقفت القراءة عند الحزمة ' + m[1] + ': طول الحزمة غير معقول.'; }],
    [/^Stopped at a damaged block at byte (\d+)\.$/, function (m) { return 'توقفت القراءة عند كتلة تالفة في البايت ' + m[1] + '.'; }],
    [/^Unexpected character near "(.*)"$/, function (m) { return 'حرف غير متوقع قرب "' + m[1] + '"'; }],
    [/^Unexpected "(.*)"$/, function (m) { return 'رمز غير متوقع "' + m[1] + '"'; }],
    [/^Unknown field "(.*)"$/, function (m) { return 'حقل غير معروف "' + m[1] + '"'; }],
    [/^Missing value after "(.*)"$/, function (m) { return 'القيمة مفقودة بعد "' + m[1] + '"'; }]
  ];
  var ATTRS = {
    '#filter': { placeholder: 'فلتر العرض، مثال: tcp.port == 80 && ip.addr == 192.168.1.10', 'aria-label': 'فلتر العرض' },
    '#find': { placeholder: 'بحث في الحزم', 'aria-label': 'بحث في الحزم' },
    '#filter-clear': { 'aria-label': 'مسح الفلتر' },
    '#find-prev': { 'aria-label': 'النتيجة السابقة' }, '#find-next': { 'aria-label': 'النتيجة التالية' },
    '#filterbar': { 'aria-label': 'فلتر العرض والبحث' }, '#chips': { 'aria-label': 'فلاتر سريعة' },
    '#btn-help': { title: 'طريقة استخدام TabShark' },
    '#drop-target': { 'aria-label': 'اختر ملف التقاط' },
    '#pane-list': { 'aria-label': 'قائمة الحزم' }, '#pane-tree': { 'aria-label': 'شجرة البروتوكول' }, '#pane-hex': { 'aria-label': 'سداسي عشري وASCII' },
    '#plist': { 'aria-label': 'الحزم الملتقطة' }, '#split-h': { 'aria-label': 'تغيير حجم قائمة الحزم' }, '#split-v': { 'aria-label': 'تغيير حجم الأجزاء' },
    '#modal .close': { 'aria-label': 'إغلاق' }
  };
  var DROP_P = 'اسحب ملف <b><code>.pcap</code></b> أو <b><code>.pcapng</code></b> إلى هنا، أو اخترْ ملفًا من جهازك. لا يتم رفع أي شيء.';
  var INFO = '<section><h2>ماذا يفعل TabShark</h2><p>يفتح TabShark ملفات التقاط الشبكة (<code>.pcap</code> و<code>.pcapng</code>) ويعرض ما بداخلها: كل حزمة وطبقات البروتوكول وحقولها والبايتات الخام. يعمل بالكامل على جهازك، لذلك لا يتم رفع أي شيء.</p><ul><li>يفك Ethernet وARP وIPv4 وIPv6 وTCP وUDP وICMP وDNS وHTTP وTLS</li><li>يصفّي الحزم ويبحث فيها بالبروتوكول أو العنوان أو المنفذ أو العلم أو النص</li><li>يميّز البايتات الدقيقة خلف أي حقل، والحقل الذي يملك أي بايت</li><li>ينبّه إلى إعادة ضبط TCP وإعادة الإرسال وأخطاء DNS وأخطاء المجموع الاختباري</li></ul></section>' +
    '<section><h2>طريقة الاستخدام</h2><ol><li><b>افتح ملف التقاط.</b> اسحب ملف <code>.pcap</code> أو <code>.pcapng</code> إلى النافذة، أو اضغط فتح ملف التقاط. وللتجربة أولًا اضغط تحميل ملف تجريبي.</li><li><b>اختر حزمة</b> من قائمة الحزم.</li><li><b>اقرأ طبقاتها</b> في شجرة البروتوكول. وسّع Ethernet وIP وTCP وغيرها.</li><li><b>اضغط على حقل</b> لتمييز بايتاته في العرض السداسي. واضغط على بايت للانتقال إلى حقله.</li><li><b>صفِّ</b> من الشريط العلوي أو الأزرار السريعة، مثال: <code>tcp.port == 80</code>.</li></ol></section>';
  var DETAIL = '<h2>الدليل التفصيلي</h2><p class="dsub">افتح أي قسم لشرح كامل.</p>' +
    '<details open><summary>1. ما هو ملف الالتقاط؟</summary><div class="dbody"><p>ملف <code>.pcap</code> أو <code>.pcapng</code> هو تسجيل لحركة مرور الشبكة تصنعه أدوات مثل tcpdump أو Wireshark. هو قائمة من الحزم. والحزمة قطعة صغيرة من البيانات تُرسل بين جهازين: طلب ويب أو استعلام DNS أو اختبار ping.</p><p>كل حزمة مجرد بايتات خام. يقرأ TabShark هذه البايتات ويحوّلها إلى حقول مقروءة: من أرسل الحزمة، ومن استلمها، وأي بروتوكول استخدمت، وماذا حملت.</p></div></details>' +
    '<details><summary>2. الشاشة</summary><div class="dbody"><p>بعد فتح الملف تظهر ثلاثة أجزاء وشريط حالة:</p><ul><li><b>قائمة الحزم</b> (أعلى): صف لكل حزمة.</li><li><b>شجرة البروتوكول</b> (أسفل اليسار): طبقات الحزمة المحددة وحقولها.</li><li><b>سداسي عشري وASCII</b> (أسفل اليمين): البايتات الخام للحزمة المحددة.</li><li><b>شريط الحالة</b> (أسفل): عدد الحزم في الملف، والحزم المعروضة بعد التصفية، والإطار المحدد، والحقل الذي تشير إليه.</li></ul><p>اسحب الأشرطة الرفيعة بين الأجزاء لتغيير أحجامها. يوجد شريط الفلتر ومربع البحث فوق الأجزاء.</p></div></details>' +
    '<details><summary>3. قراءة قائمة الحزم</summary><div class="dbody"><ul><li><b>الرقم</b> رقم الحزمة في الملف.</li><li><b>الوقت</b> الثواني منذ أول حزمة.</li><li><b>المصدر / الوجهة</b> عناوين IP. وللحزم بلا IP مثل ARP تظهر عناوين MAC، وتظهر Broadcast عند الإرسال للجميع.</li><li><b>البروتوكول</b> أعلى طبقة تمكن TabShark من فكها، مثل TCP أو DNS أو HTTP أو TLSv1.3.</li><li><b>الطول</b> حجم الحزمة على الشبكة بالبايت.</li><li><b>المعلومات</b> ملخص في سطر واحد، مثل سؤال DNS أو سطر طلب HTTP أو أعلام TCP.</li></ul><p>تُلوَّن الصفوف حسب عائلة البروتوكول (TCP وUDP والويب وDNS وICMP وARP). والصفوف التي بها مشكلة تُلوَّن بالأحمر وتظهر عليها علامة تحذير. استخدم مفاتيح الأسهم وPageUp وPageDown وHome وEnd للتنقل في القائمة.</p></div></details>' +
    '<details><summary>4. قراءة شجرة البروتوكول</summary><div class="dbody"><p>اختر حزمة فتعرض الشجرة طبقاتها من الخارج إلى الداخل:</p><ul><li><b>Frame</b> تفاصيل الالتقاط: وقت الوصول والطول والبروتوكولات الموجودة.</li><li><b>Ethernet</b> عنوانا MAC للمصدر والوجهة.</li><li><b>IPv4 / IPv6</b> العناوين وزمن البقاء والمجموع الاختباري للترويسة.</li><li><b>TCP / UDP</b> المنافذ. وفي TCP أيضًا الأعلام (SYN وACK وFIN وRST وPSH وURG) وأرقام التسلسل والإقرار وحجم النافذة والخيارات.</li><li><b>التطبيق</b> أسماء DNS وردوده، أو سطر طلب HTTP وترويساته، أو مصافحة TLS مع اسم الخادم.</li></ul><p>اضغط على السهم لتوسيع طبقة، أو استخدم توسيع الكل وطي الكل. تُعرض أرقام تسلسل TCP نسبية تبدأ من 0 والقيمة الخام تحتها. وتُعلَّم المجاميع الاختبارية بأنها صحيحة أو غير صحيحة.</p></div></details>' +
    '<details><summary>5. قراءة جزء السداسي عشري وASCII</summary><div class="dbody"><p>يعرض كل صف الإزاحة و16 بايت بالنظام السداسي عشري، ونفس البايتات كنص على اليمين. تظهر البايتات غير القابلة للطباعة كنقاط.</p><ul><li><b>اضغط على حقل</b> في الشجرة فتضيء بايتاته بالضبط في العمودين.</li><li><b>اضغط على بايت</b> فتنتقل الشجرة إلى الحقل الذي يملكه.</li><li><b>مرّر المؤشر على بايت</b> لترى إزاحته واسم حقله في شريط الحالة.</li></ul></div></details>' +
    '<details><summary>6. التصفية والبحث</summary><div class="dbody"><p>اكتب في شريط الفلتر فتبقى الحزم المطابقة فقط. يشرح إطار أحمر ورسالة أي خطأ. الأزرار السريعة فلاتر بضغطة واحدة، واضغط على الزر مرة أخرى لإلغائه.</p><ul><li><code>tcp</code> و<code>udp</code> و<code>dns</code> و<code>http</code> و<code>tls</code> و<code>icmp</code> و<code>arp</code>: حسب البروتوكول</li><li><code>ip.addr == 192.168.1.10</code>: من عنوان أو إليه</li><li><code>tcp.port == 80</code> و<code>port == 53</code>: حسب المنفذ</li><li><code>tcp.flags.syn &amp;&amp; !tcp.flags.ack</code>: محاولات الاتصال</li><li><code>frame.len &gt; 200</code>: الحزم الأكبر</li><li><code>error</code>: حزم المشاكل فقط</li></ul><p>اجمع الشروط بـ <code>&amp;&amp;</code> و<code>||</code> و<code>!</code> والأقواس. مربع البحث مختلف: يبحث في نص الحزم المعروضة حاليًا بما فيها نص الحمولة. اضغط Enter للنتيجة التالية وShift+Enter للسابقة. واضغط <kbd>/</kbd> للانتقال إلى شريط الفلتر.</p></div></details>' +
    '<details><summary>7. ما الذي يُعدّ مشكلة</summary><div class="dbody"><ul><li><b>إعادة ضبط TCP (RST)</b> تم رفض الاتصال أو إنهاؤه بشكل مفاجئ.</li><li><b>إعادة الإرسال</b> أُرسلت البيانات نفسها مرة أخرى، غالبًا لأن الإقرار لم يصل.</li><li><b>خطأ DNS</b> رد مثل No such name أو Server failure.</li><li><b>ICMP غير قابل للوصول أو تجاوز الزمن</b> أبلغ جهاز توجيه أو مضيف بأنه لم يستطع تسليم الحزمة.</li><li><b>حزمة مشوهة</b> الحزمة أقصر مما يتطلبه بروتوكولها.</li><li><b>مجموع اختباري غير صحيح</b> يظهر في الشجرة. الالتقاطات المأخوذة على الجهاز المرسل تُظهر هذا كثيرًا لأن كرت الشبكة يملأ المجموع الاختباري لاحقًا، فليس دائمًا عطلًا حقيقيًا.</li></ul></div></details>' +
    '<details><summary>8. جرّب الملف التجريبي</summary><div class="dbody"><p>اضغط تحميل ملف تجريبي ثم اتبع الخطوات:</p><ol><li>اضغط زر <b>DNS</b>. سترى استعلامًا عن example.com وردّه، ثم لاحقًا بحثًا فاشلًا عن اسم غير موجود.</li><li>امسح الفلتر واختر <b>الحزمة 5</b> (TCP SYN). وسّع طبقة TCP واضغط على <b>Flags</b>. سيضيء بايتان في الجزء السداسي.</li><li>اضغط زر <b>Errors</b>. تظهر ثلاث مشاكل: بحث DNS فاشل، واتصال مرفوض (إعادة ضبط)، ورسالة TLS أُعيد إرسالها.</li><li>اختر <b>الحزمة 25</b> (TLS Client Hello). وسّعها واضغط على <b>Server Name</b> لترى مكان اسم الموقع بين البايتات.</li></ol></div></details>' +
    '<details><summary>9. الخصوصية والحدود</summary><div class="dbody"><ul><li>كل شيء يعمل على جهازك. لا يتم رفع الملف أبدًا، ويعمل التطبيق بدون إنترنت.</li><li>لا تُعاد تجميع مجاري TCP. الرسالة المقسمة على عدة حزم تظهر حزمة بحزمة.</li><li>يُلخَّص TLS (الإصدار واسم الخادم وحزم التشفير). لا تُفك البيانات المشفرة.</li><li>تظهر HTTP/2 وQUIC وغيرها كـ TCP أو UDP عادية.</li></ul></div></details>';

  var html0 = document.documentElement;
  var SKIP = '#vrows, #tree, #hex';
  var observer = null;

  function lookup(s) {
    var t = s.trim();
    if (!t) return null;
    if (Object.prototype.hasOwnProperty.call(TEXT, t)) return TEXT[t];
    for (var i = 0; i < PATTERNS.length; i++) { var m = PATTERNS[i][0].exec(t); if (m) return PATTERNS[i][1](m); }
    return null;
  }
  function skipNode(n) {
    var p = n.nodeType === 3 ? n.parentElement : n;
    if (!p || !p.closest) return true;
    if (p.closest('script, style')) return true;
    var c = p.closest(SKIP);
    return !!c && !p.closest('.pane-empty');
  }
  function translateText(n) {
    if (skipNode(n)) return;
    var v = n.nodeValue, r = lookup(v);
    if (r === null) return;
    var lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
    n.nodeValue = lead + r + trail;
  }
  function walk(root) {
    if (root.nodeType === 3) { translateText(root); return; }
    if (root.nodeType !== 1) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = w.nextNode())) list.push(n);
    list.forEach(translateText);
  }
  function applyAttrs() {
    Object.keys(ATTRS).forEach(function (sel) {
      var el = document.querySelector(sel); if (!el) return;
      Object.keys(ATTRS[sel]).forEach(function (a) { el.setAttribute(a, ATTRS[sel][a]); });
    });
  }
  function setBlock(sel, htmlText) { var el = document.querySelector(sel); if (el) el.innerHTML = htmlText; }

  function enableArabic() {
    html0.classList.add('ar');
    html0.setAttribute('lang', 'ar');
    setBlock('.drop-target p', DROP_P);
    setBlock('.empty-inner .info', INFO);
    setBlock('.empty-inner .detail', DETAIL);
    applyAttrs();
    walk(document.body);
    var mo = new MutationObserver(function (list) {
      list.forEach(function (m) {
        if (m.type === 'characterData') translateText(m.target);
        else if (m.type === 'childList') m.addedNodes.forEach(walk);
      });
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    observer = mo;
    var btn = document.getElementById('btn-lang'); if (btn) { btn.textContent = 'English'; btn.title = 'Switch to English'; }
  }

  /* ----------------------------- language choice ------------------------- */
  function pick(lang) {
    putLang(lang);
    var gate = document.getElementById('langgate'); if (gate) gate.hidden = true;
    if (lang === 'ar' && !observer) enableArabic();
  }
  function showGate() {
    var gate = document.getElementById('langgate'); if (!gate) return;
    gate.hidden = false;
    var first = document.getElementById('lang-ar'); if (first) first.focus();
  }
  function wire() {
    var ar = document.getElementById('lang-ar'), en = document.getElementById('lang-en'), tog = document.getElementById('btn-lang');
    if (ar) ar.addEventListener('click', function () { pick('ar'); });
    if (en) en.addEventListener('click', function () { pick('en'); });
    if (tog) tog.addEventListener('click', function () {
      /* switching reloads the page, so every piece of text comes back clean in the other language */
      putLang(getLang() === 'ar' ? 'en' : 'ar');
      var go = function () { location.reload(); };
      if (window.TabSharkKeep) window.TabSharkKeep.beforeReload().then(go, go); else go();
    });
  }

  wire();
  var lang = getLang();
  if (lang === 'ar') { enableArabic(); putLang('ar'); }
  else if (lang === 'en') putLang('en');
  else showGate();


  /* ---------------- protocol tree: Arabic names, frame line, units, field labels ----------------
     The tree is not walked with the rest of the page: its rows are rebuilt on every packet, and
     its text is field names. app.js asks for a label here when it builds a row, and anything this
     does not know comes back null so the row keeps its English. Layer names, the frame line, the
     units and the field labels are the web build's own wording, so the two builds agree. */
  var TREE_LAYER = {
    'Ethernet II': 'إيثرنت II',
    'Address Resolution Protocol (request)': 'بروتوكول تحليل العناوين (طلب)',
    'Address Resolution Protocol (reply)': 'بروتوكول تحليل العناوين (رد)',
    'Internet Protocol Version 4': 'بروتوكول الإنترنت الإصدار 4',
    'Internet Protocol Version 6': 'بروتوكول الإنترنت الإصدار 6',
    'Transmission Control Protocol': 'بروتوكول التحكم بالإرسال',
    'User Datagram Protocol': 'بروتوكول بيانات المستخدم',
    'Domain Name System (query)': 'نظام أسماء النطاقات (استعلام)',
    'Domain Name System (response)': 'نظام أسماء النطاقات (استجابة)',
    'Hypertext Transfer Protocol': 'بروتوكول نقل النصوص',
    'Internet Control Message Protocol': 'بروتوكول رسائل التحكم',
    'TLSv1 Record Layer': 'طبقة سجل TLSv1',
    'TLSv1.2 Record Layer': 'طبقة سجل TLSv1.2',
    'Handshake Protocol': 'بروتوكول المصافحة',
    'Application Data': 'بيانات التطبيق',
    'Change Cipher Spec': 'تغيير مواصفات التشفير',
    'Simple Network Management Protocol': 'بروتوكول إدارة الشبكة البسيط',
    'Dynamic Host Configuration Protocol (BOOTP)': 'بروتوكول التهيئة الديناميكية للمضيف (BOOTP)'
  };
  var TREE_FRAME = {
    'Arrival Time': 'وقت الوصول',
    'Epoch Time': 'وقت الإيبوك',
    'Time since first packet': 'الوقت منذ أول حزمة',
    'Frame Number': 'رقم الإطار',
    'Frame Length': 'طول الإطار',
    'Capture Length': 'الطول الملتقط',
    'Protocols in frame': 'البروتوكولات داخل الإطار'
  };
  var TREE_OPTION = {
    'Maximum segment size': 'أقصى حجم للمقطع',
    'No-Operation (NOP)': 'لا عملية (NOP)',
    'SACK permitted': 'SACK مسموح',
    'Timestamps': 'الطوابع الزمنية',
    'Window scale': 'مقياس النافذة'
  };
  var TREE_HEADING = { 'Flags': 'الأعلام', 'File Data': 'بيانات الملف', 'Options': 'الخيارات', 'Extension': 'الامتداد' };
  var TREE_FIELD = {
    'Source': 'المصدر',
    'Traffic Class': 'فئة الحركة',
    'Flow Label': 'وسم التدفق',
    'Payload Length': 'طول الحمولة',
    'Next Header': 'الترويسة التالية',
    'Hop Limit': 'حد القفزات',
    'Cur hop limit': 'حد القفزات الحالي',
    'Router lifetime': 'عمر الموجّه',
    'Reachable time': 'زمن الوصول',
    'Retrans timer': 'مؤقت إعادة الإرسال',
    'Source link-layer address': 'عنوان طبقة الوصل للمصدر',
    'Managed': 'مُدار',
    'Other': 'أخرى',
    'Code': 'الرمز',
    'Prefix information': 'معلومات البادئة',
    'Prefix length': 'طول البادئة',
    'Prefix': 'البادئة',
    'On-link': 'على الوصلة',
    'Autonomous': 'مستقل',
    'Valid lifetime': 'مدة الصلاحية',
    'Preferred lifetime': 'المدة المفضّلة',
    'Route lifetime': 'مدة صلاحية المسار',
    'Recursive DNS servers': 'خوادم DNS التكرارية',
    'DNS server': 'خادم DNS',
    'Route information': 'معلومات المسار',
    'Preference': 'الأفضلية',
    'Destination': 'الوجهة',
    'Type': 'النوع',
    '[Time to retransmission]': '[الوقت حتى إعادة الإرسال]',
    '[Expert Info (Note/Sequence): This frame is a (suspected) retransmission]': '[معلومات خبيرة (ملاحظة/تسلسل): هذه الحزمة إعادة إرسال (مشتبه بها)]',
    "Hardware type": "نوع العتاد",
    "Hardware size": "حجم العتاد",
    "Protocol type": "نوع البروتوكول",
    "Protocol size": "حجم البروتوكول",
    "Opcode": "رمز العملية",
    "Sender MAC address": "عنوان MAC للمرسل",
    "Sender IP address": "عنوان IP للمرسل",
    "Target MAC address": "عنوان MAC للهدف",
    "Target IP address": "عنوان IP للهدف",
    "Version": "الإصدار",
    "Header Length": "طول الترويسة",
    "Differentiated Services Field": "حقل الخدمات المتمايزة",
    "Total Length": "الطول الكلي",
    "Identification": "المُعرِّف",
    "Flags": "الأعلام",
    "Reserved bit": "البت المحجوز",
    "Don't fragment": "لا تُجزَّأ",
    "More fragments": "أجزاء أخرى",
    "Fragment Offset": "إزاحة التجزئة",
    "Time to Live": "زمن البقاء",
    "Time to live": "زمن البقاء",
    "Protocol": "البروتوكول",
    "Header Checksum": "تدقيق الترويسة",
    "Source Address": "عنوان المصدر",
    "Destination Address": "عنوان الوجهة",
    "Source Port": "منفذ المصدر",
    "Destination Port": "منفذ الوجهة",
    "Sequence Number": "رقم التسلسل",
    "Sequence Number (raw)": "رقم التسلسل (خام)",
    "Acknowledgment Number": "رقم الإقرار",
    "Acknowledgment number (raw)": "رقم الإقرار (خام)",
    "TCP Segment Len": "طول مقطع TCP",
    "Window": "النافذة",
    "Checksum": "التدقيق",
    "Urgent Pointer": "مؤشر العاجل",
    "Syn": "Syn",
    "Fin": "Fin",
    "Reset": "Reset",
    "Push": "Push",
    "Acknowledgment": "الإقرار",
    "Urgent": "العاجل",
    "ECN-Echo": "ECN-Echo",
    "Congestion Window Reduced": "تقليل نافذة الازدحام",
    "Accurate ECN": "ECN الدقيق",
    "Reserved": "محجوز",
    "Length": "الطول",
    "Transaction ID": "مُعرِّف المعاملة",
    "Questions": "الأسئلة",
    "Answer RRs": "سجلات الإجابة",
    "Authority RRs": "سجلات الجهة المرجعية",
    "Additional RRs": "سجلات إضافية",
    "Name": "الاسم",
    "Class": "الفئة",
    "Data length": "طول البيانات",
    "Address": "العنوان",
    "Response": "الاستجابة",
    "Authoritative": "مرجعي",
    "Truncated": "مبتور",
    "Recursion desired": "التكرار مطلوب",
    "Recursion available": "التكرار متاح",
    "Answer authenticated": "الإجابة موثقة",
    "Non-authenticated data": "بيانات غير موثقة",
    "Reply code": "رمز الرد",
    "Request Method": "طريقة الطلب",
    "Request URI": "مسار الطلب",
    "Full request URI": "مسار الطلب الكامل",
    "Request Version": "إصدار الطلب",
    "Status Code": "رمز الحالة",
    "Response Phrase": "عبارة الاستجابة",
    "Response Version": "إصدار الاستجابة",
    "File Data": "بيانات الملف",
    "Content Type": "نوع المحتوى",
    "Handshake Type": "نوع المصافحة",
    "Session ID": "مُعرِّف الجلسة",
    "Session ID Length": "طول مُعرِّف الجلسة",
    "Cipher Suite": "مجموعة التشفير",
    "Cipher Suites Length": "طول مجموعات التشفير",
    "Compression Method": "طريقة الضغط",
    "Compression Methods": "طرق الضغط",
    "Compression Methods Length": "طول طرق الضغط",
    "Extensions Length": "طول الامتدادات",
    "Supported Version": "الإصدار المدعوم",
    "Supported Versions": "الإصدارات المدعومة",
    "ALPN Protocols": "بروتوكولات ALPN",
    "Server Name": "اسم الخادم",
    "Random": "القيمة العشوائية",
    "Encrypted Application Data": "بيانات التطبيق المشفرة",
    "Change Cipher Spec Message": "رسالة تغيير مواصفات التشفير",
    "JA3 fingerprint": "بصمة JA3",
    "JA3 string": "سلسلة JA3",
    "JA3S fingerprint": "بصمة JA3S",
    "JA3S string": "سلسلة JA3S",
    "Identifier (BE)": "المُعرِّف (BE)",
    "Sequence Number (BE)": "رقم التسلسل (BE)",
    "Code": "الرمز",
    "Queries": "الاستعلامات",
    "Answers": "الإجابات",
    "Server Name Indication extension": "امتداد الإشارة إلى اسم الخادم",
    "[SEQ/ACK analysis]": "[تحليل SEQ/ACK]",
    "[TCP Analysis Flags]": "[أعلام تحليل TCP]",
    "Message type": "نوع الرسالة",
    "Hardware address length": "طول عنوان العتاد",
    "Hops": "عدد القفزات",
    "Seconds since client started": "الثواني منذ بدء العميل",
    "Client IP address": "عنوان IP للعميل",
    "Your (client) IP address": "عنوان IP الخاص بك (العميل)",
    "Next server IP address": "عنوان IP للخادم التالي",
    "Relay agent IP address": "عنوان IP لوكيل التمرير",
    "Client MAC address": "عنوان MAC للعميل",
    "Magic cookie": "القيمة السحرية",
    "Options": "الخيارات",
    "DHCP Message Type": "نوع رسالة DHCP",
    "Host Name": "اسم المضيف",
    "Parameter Request List": "قائمة المعاملات المطلوبة",
    "Client Identifier": "مُعرِّف العميل",
    "Server Identifier": "مُعرِّف الخادم",
    "IP Address Lease Time": "مدة إيجار عنوان IP",
    "Subnet Mask": "قناع الشبكة الفرعية",
    "Router": "الموجّه",
    "Domain Name Server": "خادم أسماء النطاقات",
    "Requested IP Address": "عنوان IP المطلوب",
    "End": "النهاية",
    "Community": "سلسلة المجتمع",
    "Community is in clear text": "سلسلة المجتمع غير مشفّرة",
    "PDU type": "نوع PDU",
    "Request ID": "مُعرِّف الطلب",
    "Error status": "حالة الخطأ",
    "Error index": "مؤشر الخطأ",
  };

  var FSI = '\u2068', PDI = '\u2069';

  function arTreeLabel(label) {
    if (!label) return null;
    var s = String(label), m;
    m = /^Frame (\d+): (\d+) bytes on wire \((\d+) bits\), (\d+) bytes captured \((\d+) bits\)$/.exec(s);
    if (m) return 'الإطار ' + m[1] + ': ' + m[2] + ' بايت على السلك، ' + m[3] + ' بت؛ ' + m[4] + ' بايت ملتقطة، ' + m[5] + ' بت';
    m = /^Data \((\d+) bytes\)$/.exec(s); if (m) return 'البيانات (' + m[1] + ' بايت)';
    m = /^TCP payload \((\d+) bytes\)$/.exec(s); if (m) return 'حمولة TCP (' + m[1] + ' بايت)';
    m = /^UDP payload \((\d+) bytes\)$/.exec(s); if (m) return 'حمولة UDP (' + m[1] + ' بايت)';
    m = /^Supported Groups \((\d+)\)$/.exec(s); if (m) return 'المجموعات المدعومة (' + m[1] + ')';
    m = /^Cipher Suites \((\d+) suites?\)$/.exec(s); if (m) return 'مجموعات التشفير (' + m[1] + ' مجموعات)';
    m = /^Variable bindings \((\d+)\)$/.exec(s); if (m) return 'المتغيرات المرتبطة (' + m[1] + ')';
    /* a layer line nests names: "TLSv1.2 Record Layer: Handshake Protocol: Server Hello" */
    if (s.indexOf(': ') > 0) {
      var segs = s.split(': '), any = false;
      var out = segs.map(function (x) { if (TREE_LAYER[x]) { any = true; return TREE_LAYER[x]; } return x; });
      if (any) return out.join(': ');
    }
    /* a layer line with data after the name: keep the data, isolate it so it cannot drag the name */
    var cut = s.indexOf(', ');
    if (cut > 0 && TREE_LAYER[s.slice(0, cut)]) return TREE_LAYER[s.slice(0, cut)] + ' ' + FSI + s.slice(cut) + PDI;
    if (TREE_LAYER[s]) return TREE_LAYER[s];
    if (TREE_FRAME[s]) return TREE_FRAME[s];
    m = /^TCP Option - ([^:]+): (.*)$/.exec(s);
    if (m) return 'خيار TCP - ' + (TREE_OPTION[m[1]] || m[1]) + ': ' + FSI + m[2] + PDI;
    m = /^TCP Option - ([^:]+)$/.exec(s);
    if (m) return 'خيار TCP - ' + (TREE_OPTION[m[1]] || m[1]);
    m = /^(Flags|File Data|Options|Extension): (.*)$/.exec(s);
    if (m) return TREE_HEADING[m[1]] + ': ' + FSI + m[2] + PDI;
    if (TREE_FIELD[s]) return TREE_FIELD[s];
    /* a DNS answer reads as data plus the record's type and class; the name and the codes stay Latin */
    m = /^(.+): type ([A-Z0-9]+), class ([A-Z]+), addr (.+)$/.exec(s);
    if (m) return FSI + m[1] + PDI + ': النوع ' + m[2] + '، الفئة ' + m[3] + '، العنوان ' + FSI + m[4] + PDI;
    m = /^(.+): type ([A-Z0-9]+), class ([A-Z]+)$/.exec(s);
    if (m) return FSI + m[1] + PDI + ': النوع ' + m[2] + '، الفئة ' + m[3];
    m = /^Z: reserved \((\d+)\)$/.exec(s);
    if (m) return FSI + 'Z' + PDI + ': محجوز (' + m[1] + ')';
    m = /^(.*) = Z: reserved \((\d+)\)$/.exec(s);
    if (m) return FSI + m[1] + PDI + ' = ' + FSI + 'Z' + PDI + ': محجوز (' + m[2] + ')';
    /* bit-field rows: the bit pattern and the value stay, the label between them moves */
    m = /^(.*) = ([^:]+): (.*)$/.exec(s);
    if (m && TREE_FIELD[m[2]]) return FSI + m[1] + PDI + ' = ' + TREE_FIELD[m[2]] + ': ' + FSI + (arTreeValue(m[3]) || m[3]) + PDI;
    return null;
  }

  /* Values are never translated, with one exception the web build made on purpose: the SNMP
     clear-text sentence, which is prose a reader is meant to read rather than a captured value. */
  var TREE_VALUE = { 'Anyone who can read this capture can query the device with it': 'أي شخص يمكنه قراءة هذا الالتقاط يستطيع الاستعلام من الجهاز به',
    'Set: the prefix is on this link': 'مضبوط: البادئة على هذه الوصلة',
    'Set: hosts may form addresses from it': 'مضبوط: يمكن للأجهزة تكوين عناوين منها',
    'Not set': 'غير مضبوط',
    'medium': 'متوسطة', 'high': 'عالية', 'low': 'منخفضة', 'reserved': 'محجوزة' };
  /* A number and its unit are a value, and a reader reads the unit. ms stays: it is an SI
     symbol like MTU, not a word. */
  var TREE_UNIT = { seconds: 'ثانية', bytes: 'بايت', bits: 'بت' };
  function arTreeValue(s) {
    if (!s) return null;
    if (TREE_VALUE[s]) return TREE_VALUE[s];
    var m = /^(\d+) (seconds|bytes|bits)$/.exec(s);
    if (m) return m[1] + ' ' + TREE_UNIT[m[2]];
    m = /^(\d+) (bytes|bits) \((\d+) (bytes|bits)\)$/.exec(s);
    if (m) return m[1] + ' ' + TREE_UNIT[m[2]] + ' (' + m[3] + ' ' + TREE_UNIT[m[4]] + ')';
    /* "20 bytes (5)": the parenthesised number counts 32-bit words, so it stays a bare number */
    m = /^(\d+) (bytes|bits) \((\d+)\)$/.exec(s);
    if (m) return m[1] + ' ' + TREE_UNIT[m[2]] + ' (' + m[3] + ')';
    m = /^(\d+\.\d+) (seconds|bytes|bits)$/.exec(s);
    if (m) return m[1] + ' ' + TREE_UNIT[m[2]];
    m = /^(0x[0-9a-f]+) \(Managed (\d), Other (\d)\)$/i.exec(s);
    if (m) return m[1] + ' (مُدار ' + m[2] + '، أخرى ' + m[3] + ')';
    return null;
  }
  window.TabSharkI18n = { getLang: getLang, pick: pick, treeLabel: function (s) { return getLang() === 'ar' ? arTreeLabel(s) : null; },
    treeValue: function (s) { return getLang() === 'ar' ? arTreeValue(s) : null; } };
})();
