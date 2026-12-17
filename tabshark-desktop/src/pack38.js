/* TabShark pack 38 (web): more plain-language terms, why the app looks the way it does, how to take a good capture. */
(function () {
  'use strict';
  var TB = window.TabSharkToolbox; if (!TB) return;
  var esc = TB.esc, t = TB.t;
  var TERMS = [
    ['ACK', 'A short packet that says "got it".', 'حزمة قصيرة تقول: وصل.'],
    ['SYN', 'The first packet of a connection, asking to open it.', 'أول حزمة في الاتصال، تطلب فتحه.'],
    ['Gateway', 'The device that leads out of your network, usually the router.', 'الجهاز الذي يخرج منه الخروج من شبكتك، وعادة هو الراوتر.'],
    ['Firewall', 'The part that decides which connections are allowed.', 'الجزء الذي يقرر أي الاتصالات مسموح بها.'],
    ['MTU', 'The largest packet a link will carry in one piece.', 'أكبر حزمة يحملها الرابط في قطعة واحدة.'],
    ['Fragment', 'A packet split because it was too big for the link.', 'حزمة قُسّمت لأنها كانت أكبر من الرابط.'],
    ['Certificate', 'The proof a server shows that it owns a name.', 'الدليل الذي يعرضه الخادم على أنه يملك الاسم.'],
    ['Ephemeral port', 'The temporary door a client opens for one connection.', 'الباب المؤقت الذي يفتحه العميل لاتصال واحد.'],
    ['Listener', 'A service waiting for connections on a port.', 'خدمة تنتظر الاتصالات على منفذ.'],
    ['Session', 'One conversation between two devices, from start to finish.', 'محادثة واحدة بين جهازين من البداية إلى النهاية.'],
    ['Throughput', 'How much data actually gets through per second.', 'كم بيانات تمر فعلاً في الثانية.'],
    ['Baseline', 'What the network normally looks like, so a change stands out.', 'شكل الشبكة الطبيعي، حتى يظهر التغيير.'],
    ['False positive', 'Something that looks wrong but is normal.', 'شيء يبدو خطأً وهو طبيعي.'],
    ['Capture point', 'The place where the recording was taken, which decides what it can see.', 'المكان الذي أُخذ فيه التسجيل، وهو ما يحدد ما يمكن رؤيته.'],
    ['Reverse DNS', 'Turning an address back into a name.', 'تحويل العنوان مرة أخرى إلى اسم.'],
    ['Hop', 'One step from one network device to the next.', 'خطوة واحدة من جهاز شبكة إلى الذي يليه.']
  ];
  var TROUBLE = [
    ['Why does one device appear as two?', 'A device can have an IPv4 address, an IPv6 address and a temporary one. That is the same device with three addresses.', 'لماذا يظهر جهاز واحد كجهازين؟', 'قد يكون للجهاز عنوان IPv4 وعنوان IPv6 وعنوان مؤقت. هذا نفس الجهاز بثلاثة عناوين.'],
    ['Why is a name shown with no DNS lookup?', 'The name came from the encrypted connection itself, or the lookup happened before the capture started.', 'لماذا يظهر اسم بدون استعلام DNS؟', 'الاسم جاء من الاتصال المشفر نفسه، أو أن الاستعلام حدث قبل بدء الالتقاط.'],
    ['Why does one tool count more packets than another?', 'Each tool counts only the packets it is about. A port tool ignores packets to other ports.', 'لماذا تعد أداة حزماً أكثر من أخرى؟', 'كل أداة تعد فقط الحزم التي تخصها. أداة المنافذ تتجاهل الحزم إلى منافذ أخرى.'],
    ['Why does a device look idle when it was used?', 'It may have talked only inside an encrypted tunnel, or through a VPN, or its traffic never crossed the capture point.', 'لماذا يبدو جهاز خاملاً وقد استُخدم؟', 'قد يكون تحدث داخل نفق مشفر فقط، أو عبر VPN، أو أن حركته لم تمر بنقطة الالتقاط.'],
    ['Why do two tools disagree about "outside"?', 'They use different tests: one a private address range, another a subnet mask. Each tool says which test it uses.', 'لماذا تختلف أداتان حول "الخارج"؟', 'تستخدمان اختبارين مختلفين: إحداهما نطاق العناوين الخاصة، والأخرى قناع الشبكة. كل أداة تذكر الاختبار الذي تستخدمه.'],
    ['Why is the capture empty?', 'Recording may have stopped before traffic started, or the capture point sees only part of the network.', 'لماذا الالتقاط فارغ؟', 'قد يكون التسجيل توقف قبل بدء الحركة، أو أن نقطة الالتقاط ترى جزءاً من الشبكة فقط.'],
    ['Why do the sizes not add up to the file size?', 'The file carries headers and padding. Sizes here are what each packet actually carried.', 'لماذا لا تجمع الأحجام إلى حجم الملف؟', 'الملف يحمل رؤوساً وحشواً. الأحجام هنا هي ما حملته كل حزمة فعلاً.'],
    ['What does "out of place" mean?', 'A service answering on a port it does not normally use, which can be a service hidden behind a common port.', 'ماذا يعني "في غير مكانه"؟', 'خدمة ترد على منفذ لا تستخدمه عادة، وقد تكون خدمة مخفية خلف منفذ شائع.']
  ];
  var CAPTURE = [
    ['Pick the right point', 'التقط من المكان الصحيح', 'Capture at the gateway or a mirror port, so you see what enters and leaves the network.', 'التقط عند الراوتر أو منفذ نسخ، لترى ما يدخل الشبكة وما يخرج منها.'],
    ['Keep it short', 'اجعله قصيراً', 'One to three minutes answers most questions. A long capture hides the interesting minute.', 'من دقيقة إلى ثلاث تكفي لأغلب الأسئلة. الالتقاط الطويل يخفي الدقيقة المهمة.'],
    ['Reproduce the problem', 'أعد إنتاج المشكلة', 'Start the capture, do the thing that fails, then stop it.', 'ابدأ الالتقاط، وافعل الشيء الذي يفشل، ثم أوقفه.'],
    ['Note the time', 'سجّل الوقت', 'Write down when it failed, so you can find that minute later.', 'اكتب وقت الفشل، لتجد تلك الدقيقة بعد ذلك.'],
    ['Capture both directions', 'التقط الاتجاهين', 'A one-way capture shows the requests but never the answers.', 'الالتقاط باتجاه واحد يُظهر الطلبات ولا يُظهر الردود أبداً.'],
    ['Keep it private', 'احفظه خاصاً', 'A capture holds addresses and names. Read it on your own machine and share only what is needed.', 'الالتقاط يحوي عناوين وأسماء. اقرأه على جهازك وشارك ما يلزم فقط.']
  ];
  var AR = {
    'More terms': 'مصطلحات أخرى', 'Term': 'المصطلح', 'Meaning': 'المعنى',
    'Sixteen more words this app uses, in plain language.': 'ستة عشر مصطلحاً آخر يستخدمه التطبيق، بلغة بسيطة.',
    'Terms': 'المصطلحات',
    'Why does it look like that?': 'لماذا يبدو الأمر هكذا؟', 'Question': 'السؤال', 'Answer': 'الإجابة',
    'The eight questions that come up most when a capture does not match what you expected.': 'أكثر ثمانية أسئلة تظهر عندما لا يطابق الالتقاط ما تتوقعه.',
    'Questions': 'الأسئلة',
    'How to take a good capture': 'كيف تأخذ التقاطاً جيداً', 'Step': 'الخطوة', 'What to do': 'ما تفعله',
    'Six steps that decide whether a capture is useful before any tool runs.': 'ست خطوات تحدد فائدة الالتقاط قبل تشغيل أي أداة.',
    'Steps': 'الخطوات'
  };
  TERMS.forEach(function (x) { AR[x[1]] = x[2]; });
  TROUBLE.forEach(function (x) { AR[x[0]] = x[2]; AR[x[1]] = x[3]; });
  CAPTURE.forEach(function (x) { AR[x[0]] = x[1]; AR[x[2]] = x[3]; });
  TB.addAR(AR);
  function table(cols, rows) {
    return '<table class="xtable"><thead><tr>' + cols.map(function (c) { return '<th>' + esc(t(c)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (v, i) { return '<td' + (i === 0 && /^[A-Z][A-Za-z-]*$/.test(v) ? ' dir="ltr"' : '') + '>' + esc(t(v)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }
  TB.register({ id: 'p38terms', g: 'h', n: 'More terms', form: [], out: function () {
    return '<p class="note">' + esc(t('Sixteen more words this app uses, in plain language.')) + '</p>' + table(['Term', 'Meaning'], TERMS.map(function (x) { return [x[0], x[1]]; })) + '<p>' + esc(t('Terms')) + ': <b>' + TERMS.length + '</b></p>';
  } });
  TB.register({ id: 'p38trouble', g: 'h', n: 'Why does it look like that?', form: [], out: function () {
    return '<p class="note">' + esc(t('The eight questions that come up most when a capture does not match what you expected.')) + '</p>' + table(['Question', 'Answer'], TROUBLE.map(function (x) { return [x[0], x[1]]; })) + '<p>' + esc(t('Questions')) + ': <b>' + TROUBLE.length + '</b></p>';
  } });
  TB.register({ id: 'p38capture', g: 'h', n: 'How to take a good capture', form: [], out: function () {
    return '<p class="note">' + esc(t('Six steps that decide whether a capture is useful before any tool runs.')) + '</p>' + table(['Step', 'What to do'], CAPTURE.map(function (x) { return [x[0], x[2]]; })) + '<p>' + esc(t('Steps')) + ': <b>' + CAPTURE.length + '</b></p>';
  } });
  window.TabSharkPack38 = { TERMS: TERMS, TROUBLE: TROUBLE, CAPTURE: CAPTURE };
})();
