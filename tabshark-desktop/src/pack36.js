/* TabShark pack36: the protocol tree in Arabic.
   Layer names, the frame line, its children, the units, the field labels the web build's
   dictionary covers, and the values that are prose meant to be read. app.js calls
   window.TabSharkTreeAr.label() and .value() while it builds each tree row. */
(function () {
  'use strict';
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
    if (m && TREE_FIELD[m[2]]) return FSI + m[1] + PDI + ' = ' + TREE_FIELD[m[2]] + ': ' + FSI + m[3] + PDI;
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
    m = /^(\d+\.\d+) (seconds|bytes|bits)$/.exec(s);
    if (m) return m[1] + ' ' + TREE_UNIT[m[2]];
    m = /^(0x[0-9a-f]+) \(Managed (\d), Other (\d)\)$/i.exec(s);
    if (m) return m[1] + ' (مُدار ' + m[2] + '، أخرى ' + m[3] + ')';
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
    m = /^(\d+\.\d+) (seconds|bytes|bits)$/.exec(s);
    if (m) return m[1] + ' ' + TREE_UNIT[m[2]];
    m = /^(0x[0-9a-f]+) \(Managed (\d), Other (\d)\)$/i.exec(s);
    if (m) return m[1] + ' (مُدار ' + m[2] + '، أخرى ' + m[3] + ')';
    return null;
  }

  function isAr() {
    try {
      if (document.documentElement.classList.contains('ar')) return true;
      return localStorage.getItem('tabshark.lang') === 'ar';
    } catch (e) { return false; }
  }
  window.TabSharkTreeAr = {
    label: function (s) { return isAr() ? arTreeLabel(s) : null; },
    value: function (s) { return isAr() ? arTreeValue(s) : null; }
  };

  /* Value cells are monospace and a monospace font cannot shape Arabic, so the tree and the
     metas get a stack whose first fonts shape Arabic, with the monospace faces behind them. */
  try {
    var st = document.createElement('style');
    st.textContent = "html.ar #tree .tl, html.ar #tree .tv, html.ar #hex, html.ar #hex-meta, html.ar #list-meta, html.ar #st-main, html.ar #st-field { font-family: 'Noto Naskh Arabic', 'Segoe UI', 'Tahoma', 'Geeza Pro', ui-monospace, monospace; }";
    document.head.appendChild(st);
  } catch (e) { /* style refused: the words still translate, only the shaping suffers */ }
})();
