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
    'Home': 'الرئيسية', 'Features': 'الميزات', 'See every feature': 'اطّلع على كل الميزات', 'Sign in': 'تسجيل الدخول', 'Create account': 'إنشاء حساب',
    'Load Sample Capture': 'تحميل ملف تجريبي',
    'PDF report': 'تقرير PDF',
    'Close': 'إغلاق',
    'Plan': 'الباقة', 'until': 'لحد', 'Checking your plan…': 'بنتأكد من باقتك…', 'See the plans': 'شوف الباقات',
    'Compare two captures': 'قارن التقاطين', 'Read a capture step by step': 'اقرا الالتقاط خطوة خطوة',
    'What the plan opens': 'اللي الباقة بتفتحه', 'blocks': 'بلوك', 'AI notes a day': 'ملاحظة AI في اليوم', 'compare': 'المقارنة', 'lab': 'المعمل',
    'Sign in to TabShark to open a capture.': 'سجّل الدخول إلى تابشارك عشان تفتح التقاط.',
    'Your ceilings': 'سقف باقتك', 'captures a day': 'التقاط في اليوم', 'per capture': 'لكل التقاط', 'devices': 'أجهزة', 'keys': 'مفاتيح',
    'Your usage': 'استهلاكك', 'Keys used': 'المفاتيح المستخدمة', 'Requests, last 24 hours': 'طلبات آخر ٢٤ ساعة', 'Requests, last 30 days': 'طلبات آخر ٣٠ يوم', 'Data analysed': 'بيانات اتحللت', 'requests': 'طلب',
    'How to use': 'طريقة الاستخدام',
    'Drop a capture to start': 'أفلت ملف التقاط للبدء',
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
    'Keyboard shortcuts': 'اختصارات لوحة المفاتيح',
    'Filter box': 'مربع التصفية',
    'Detail pane': 'لوحة التفاصيل',
    'Move through the packets': 'التنقل بين الحزم',
    'Jump through the list': 'القفز داخل القائمة',
    'This guide': 'هذا الدليل',
    'Close this guide': 'إغلاق هذا الدليل',
    'Interfaces': 'الواجهات',
    'This file is incomplete: it stops in the middle of a record, so anything after that point is missing.': 'هذا الملف غير مكتمل: ينتهي في منتصف سجل، لذلك كل ما يأتي بعد هذه النقطة مفقود.',
    'Open a capture first. The filter bar, the packet list and the detail pane appear once a capture is loaded.': 'افتح ملف التقاط أولًا. يظهر شريط التصفية وقائمة الحزم ولوحة التفاصيل بعد تحميل الالتقاط.',
    'Four steps from file to bytes.': 'أربع خطوات من الملف إلى البايتات.',
    'Back': 'رجوع', 'Next': 'التالي', 'Done': 'تم',
    'Release to open this capture': 'اترك الملف لفتحه',
    'No.': 'الرقم', 'Time': 'الوقت', 'Source': 'المصدر', 'Destination': 'الوجهة', 'Protocol': 'البروتوكول', 'Length': 'الطول', 'Info': 'المعلومات',
    'filter': 'فلتر', 'packets': 'الحزم', 'close': 'إغلاق',
    'No matches': 'لا نتائج',
    'Errors': 'أخطاء',
    'Community': 'المجتمع', 'Open': 'فتح', 'Filter': 'فلتر', 'Inspect': 'فحص', 'Bytes': 'بايتات',
    'Drag and drop, 100% private': 'اسحب وأفلت، خصوصية كاملة 100%',
    'Drop a .pcap or .pcapng file anywhere on this page. TabShark reads it with your browser and parses every byte locally. There is no upload and no server: the file stays on this device. You sign in only to sync your saved filters and language.': 'أفلت ملف pcap أو pcapng في أي مكان بالصفحة. يقرأ TabShark الملف ويحلل كل بايت فيه على جهازك. لا يوجد رفع ولا خادم: الملف يبقى على جهازك. تسجيل الدخول فقط لمزامنة الفلاتر المحفوظة واللغة.',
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
  /* Switching the language reloads the page, so every piece of text comes back clean in the other language.
     A capture that is open would not survive that reload on its own, so keep.js stashes it first. When the device
     has no room for the stash, the reload would close the capture for good: say so, and let the person stay put. */
  var KEEPQ = {
    en: 'This device has no room to keep the open capture while the page reloads. Switching the language will close it. Continue?',
    ar: 'لا توجد مساحة على هذا الجهاز لحفظ ملف الالتقاط المفتوح أثناء إعادة تحميل الصفحة. سيؤدي تغيير اللغة إلى إغلاقه. هل تريد المتابعة؟'
  };
  /* safeReload runs go() only when it is safe to leave the page: the open capture is stashed, or there is none,
     or the person says to go ahead knowing the capture will be closed. */
  function safeReload(go) {
    var keep = window.TabSharkKeep;
    if (!keep || !keep.beforeReload) { go(); return; }
    var lost = function () {
      var open = false; try { open = !!(keep.openCapture && keep.openCapture()); } catch (e) { open = false; }
      if (!open) { go(); return; }
      var ar = document.documentElement.lang === 'ar' || getLang() === 'ar';
      var q = ar ? KEEPQ.ar : KEEPQ.en, yes = false;
      try { yes = !!window.confirm(q); } catch (e) { yes = false; }
      if (yes) go();
    };
    Promise.resolve().then(function () { return keep.beforeReload(); }).then(function (saved) { if (saved) go(); else lost(); }, lost);
  }
  function switchNow(next, apply) {
    safeReload(function () {
      try { if (apply) apply(); else putLang(next); } catch (e) { /* none */ }
      try { location.reload(); } catch (e) { /* none */ }
    });
  }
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
    if (tog) tog.addEventListener('click', function () { switchNow(getLang() === 'ar' ? 'en' : 'ar'); });
  }

  wire();
  var lang = getLang();
  if (lang === 'ar') { enableArabic(); putLang('ar'); }
  else if (lang === 'en') putLang('en');
  else showGate();

  window.TabSharkI18n = { getLang: getLang, pick: pick, switchNow: switchNow, safeReload: safeReload };
})();
