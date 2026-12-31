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
    'Internet Control Message Protocol v6': 'بروتوكول رسائل التحكم v6',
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
  /* Arabic count agreement: 1 and 2 use the singular and dual words, 3 to 10 the plural, 11 and up the singular */
  function arBytesN(n) { return n === 1 ? 'بايت واحد' : n === 2 ? 'بايتان' : (n >= 3 && n <= 10) ? n + ' بايتات' : n + ' بايت'; }
  function arUnit(n, u) { return u === 'bytes' ? arBytesN(n) : n + ' ' + TREE_UNIT[u]; }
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
    'Identifier': 'المُعرِّف',
    'Sequence': 'التسلسل',
    'MTU': 'أقصى وحدة نقل (MTU)',
    'Target Address': 'عنوان الهدف',
    'Target link-layer address': 'عنوان طبقة الوصل للهدف',
    'Router': 'موجّه',
    'Solicited': 'استجابة لطلب',
    'Override': 'استبدال',
    'Maximum response delay': 'أقصى تأخير للاستجابة',
    'Multicast address': 'عنوان البث المتعدد',
    'Suppress flag': 'علَم الكتم',
    'Querier robustness variable': 'متغير متانة المُستعلِم',
    'Querier query interval': 'فترة استعلام المُستعلِم',
    'Number of sources': 'عدد المصادر',
    'Number of records': 'عدد السجلات',
    'Reason': 'السبب',
    'Pointer': 'المؤشر',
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

  /* Why a server name could not be read, in Arabic, with every number isolated so it cannot drag the
     sentence. One extension can carry two reasons, so they are split and translated one by one. */
  function arSniWhy(why) {
    var one = function (w) {
      var m;
      m = /^only (\d+) byte\(s\) where the name list header needs 5$/.exec(w);
      if (m) return 'لا يوجد سوى ' + arBytesN(+m[1]) + ' حيث تحتاج ترويسة قائمة الأسماء 5 بايتات';
      m = /^name type (\d+) is not host_name \(0\), so there is no name at the expected place$/.exec(w);
      if (m) return 'نوع الاسم ' + m[1] + ' ليس host_name (0)، فلا يوجد اسم في الموضع المتوقع';
      m = /^the name claims (\d+) bytes and only (\d+) are inside this extension$/.exec(w);
      if (m) return 'الاسم يدّعي ' + arBytesN(+m[1]) + ' ولا يوجد داخل هذا الامتداد سوى ' + arBytesN(+m[2]);
      m = /^the list length says (\d+) bytes but the name it holds is (\d+) bytes$/.exec(w);
      if (m) return 'طول القائمة يقول ' + arBytesN(+m[1]) + ' والاسم داخلها ' + arBytesN(+m[2]);
      m = /^length (\d+) runs past the end of the extensions$/.exec(w);
      if (m) return 'الطول ' + arBytesN(+m[1]) + ' يتجاوز نهاية الامتدادات';
      return FSI + w + PDI;
    };
    return String(why).split(' malformed: ').map(one).join('، ');
  }

  var TREE_TAIL = { Src: 'المصدر', Dst: 'الوجهة', 'Src Port': 'منفذ المصدر', 'Dst Port': 'منفذ الوجهة', Seq: 'التسلسل', Ack: 'التأكيد', Len: 'الطول' };
  function arTreeLabel(label) {
    if (!label) return null;
    var s = String(label), m;
    m = /^Frame (\d+): (\d+) bytes on wire \((\d+) bits\), (\d+) bytes captured \((\d+) bits\)$/.exec(s);
    if (m) return 'الإطار ' + m[1] + ': ' + arBytesN(+m[2]) + ' على السلك، ' + m[3] + ' بت؛ ' + arBytesN(+m[4]) + ' ملتقطة، ' + m[5] + ' بت';
    m = /^Data \((\d+) bytes\)$/.exec(s); if (m) return 'البيانات (' + arBytesN(+m[1]) + ')';
    m = /^TCP payload \((\d+) bytes\)$/.exec(s); if (m) return 'حمولة TCP (' + arBytesN(+m[1]) + ')';
    m = /^UDP payload \((\d+) bytes\)$/.exec(s); if (m) return 'حمولة UDP (' + arBytesN(+m[1]) + ')';
    m = /^Original packet \((\d+) bytes\)$/.exec(s); if (m) return 'الحزمة الأصلية (' + arBytesN(+m[1]) + ')';
    m = /^Original packet: (.*)$/.exec(s); if (m) return 'الحزمة الأصلية: ' + FSI + m[1] + PDI;
    m = /^Record (\d+): (.*)$/.exec(s); if (m) return 'السجل ' + m[1] + ': ' + FSI + m[2] + PDI;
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
    /* ", Src: a, Dst: b" is a sentence too: its words are Arabic and each value stands alone in its own order */
    if (cut > 0 && TREE_LAYER[s.slice(0, cut)] && /^, (Src|Dst)/.test(s.slice(cut))) {
      return TREE_LAYER[s.slice(0, cut)] + s.slice(cut + 2).split(', ').map(function (x) {
        var q = /^([A-Za-z ]+): (.*)$/.exec(x), w = q && TREE_TAIL[q[1]];
        return '، ' + (w ? w + ': ' + FSI + q[2] + PDI : FSI + x + PDI);
      }).join('');
    }
    if (cut > 0 && TREE_LAYER[s.slice(0, cut)]) return TREE_LAYER[s.slice(0, cut)] + ' ' + FSI + s.slice(cut) + PDI;
    if (TREE_LAYER[s]) return TREE_LAYER[s];
    if (TREE_FRAME[s]) return TREE_FRAME[s];
    m = /^TCP Option - ([^:]+): (.*)$/.exec(s);
    if (m) return 'خيار TCP - ' + (TREE_OPTION[m[1]] || m[1]) + ': ' + FSI + m[2] + PDI;
    m = /^TCP Option - ([^:]+)$/.exec(s);
    if (m) return 'خيار TCP - ' + (TREE_OPTION[m[1]] || m[1]);
    /* the server name: a name, or the reasons there is none, each number kept out of the Arabic */
    m = /^Extension: server_name \(len=(\d+)\) name=(.+)$/.exec(s);
    if (m) return 'الامتداد: server_name (الطول=' + m[1] + ') الاسم=' + FSI + m[2] + PDI;
    m = /^Extension: server_name \(len=(\d+)\) malformed: (.+)$/.exec(s);
    if (m) return 'الامتداد: server_name (الطول=' + m[1] + ') معطوب: ' + arSniWhy(m[2]);
    m = /^Malformed: (.+)$/.exec(s);
    if (m) return 'معطوب: ' + arSniWhy(m[1]);
    m = /^Extensions length mismatch: the field says (\d+) bytes, parsing stops after (\d+)$/.exec(s);
    if (m) return 'عدم تطابق طول الامتدادات: الحقل يقول ' + arBytesN(+m[1]) + ' والقراءة تتوقف بعد ' + arBytesN(+m[2]);
    if (s === 'Raw extension bytes') return 'بايتات الامتداد كما هي';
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
    /* "Frame Length: 86 bytes (688 bits)": a known name, then a value that may need its unit */
    m = /^([^:]+): (.*)$/.exec(s);
    if (m && (TREE_FRAME[m[1]] || TREE_FIELD[m[1]])) return (TREE_FRAME[m[1]] || TREE_FIELD[m[1]]) + ': ' + FSI + (arTreeValue(m[2]) || m[2]) + PDI;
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
    'Set: the sender is a router': 'مضبوط: المرسل موجّه',
    'Set: answers a solicitation': 'مضبوط: يجيب على استعلام',
    'Set: replace the cached address': 'مضبوط: استبدال العنوان المخزَّن',
    'Not set: unsolicited': 'غير مضبوط: غير مطلوب',
    'medium': 'متوسطة', 'high': 'عالية', 'low': 'منخفضة', 'reserved': 'محجوزة' };

  /* Type names, the reasons inside their parentheses, and the flag words in a flags summary.
     These are names a reader reads, not captured data, so they are translated like the labels. */
  var ICMP6_TYPES = {
    'Destination Unreachable': 'الوجهة غير قابلة للوصول',
    'Packet Too Big': 'الحزمة أكبر من اللازم',
    'Time Exceeded': 'انتهى الوقت',
    'Parameter Problem': 'مشكلة في المعاملات',
    'Echo (ping) request': 'طلب صدى (ping)',
    'Echo (ping) reply': 'رد صدى (ping)',
    'Router Solicitation': 'التماس موجّه',
    'Router Advertisement': 'إعلان موجّه',
    'Neighbor Solicitation': 'التماس جار',
    'Neighbor Advertisement': 'إعلان جار',
    'Multicast Listener Query': 'استعلام مستمع متعدد البث',
    'Multicast Listener Report v2': 'تقرير مستمع متعدد البث v2',
    'Multicast Listener Report': 'تقرير مستمع متعدد البث',
    'Multicast Listener Done': 'انتهاء مستمع متعدد البث'
  };
  var INFO_REASONS = {
    'address unreachable': 'العنوان غير قابل للوصول',
    'no route to destination': 'لا مسار إلى الوجهة',
    'administratively prohibited': 'محظور إدارياً',
    'beyond scope of source address': 'خارج نطاق عنوان المصدر',
    'port unreachable': 'المنفذ غير قابل للوصول',
    'hop limit exceeded in transit': 'تجاوز حد القفزات أثناء النقل',
    'unrecognised next header': 'ترويسة تالية غير معروفة'
  };
  var FLAG_NAMES = { 'Router': 'الموجّه', 'Solicited': 'استجابة لطلب', 'Override': 'استبدال' };
  var PROTO_AR = { 'ICMPv6': 'رسائل التحكم v6', 'ICMP': 'رسائل التحكم' };

  /* A number and its unit are a value, and a reader reads the unit. ms stays: it is an SI
     symbol like MTU, not a word. */
  var TREE_UNIT = { seconds: 'ثانية', bytes: 'بايت', bits: 'بت' };
  function arTreeValue(s) {
    if (!s) return null;
    if (TREE_VALUE[s]) return TREE_VALUE[s];
    var m = /^(\d+) (seconds|bytes|bits)$/.exec(s);
    if (m) return arUnit(+m[1], m[2]);
    m = /^(\d+) (bytes|bits) \((\d+) (bytes|bits)\)$/.exec(s);
    if (m) return arUnit(+m[1], m[2]) + ' (' + arUnit(+m[3], m[4]) + ')';
    /* "20 bytes (5)": the parenthesised number counts 32-bit words, so it stays a bare number */
    m = /^(\d+) (bytes|bits) \((\d+)\)$/.exec(s);
    if (m) return arUnit(+m[1], m[2]) + ' (' + m[3] + ')';
    m = /^(\d+\.\d+) (seconds|bytes|bits)$/.exec(s);
    if (m) return m[1] + ' ' + TREE_UNIT[m[2]];
    m = /^(0x[0-9a-f]+) \(Managed (\d), Other (\d)\)$/i.exec(s);
    if (m) return m[1] + ' (مُدار ' + m[2] + '، أخرى ' + m[3] + ')';
    /* a type name with its code: "Neighbor Advertisement (136)" */
    m = /^([A-Za-z][A-Za-z ()]*[A-Za-z)]) \((\d+)\)$/.exec(s);
    if (m && ICMP6_TYPES[m[1]]) return ICMP6_TYPES[m[1]] + ' (' + m[2] + ')';
    /* the checksum verdict rides on the checksum value: "0x0000 [incorrect]" */
    m = /^(.*) \[(correct|incorrect)\]$/.exec(s);
    if (m) return (arTreeValue(m[1]) || m[1]) + ' [' + (m[2] === 'correct' ? 'صحيح' : 'غير صحيح') + ']';
    /* the flags summary: "0x7 (Router 1, Solicited 1, Override 1)" */
    m = /^(0x[0-9a-f]+) \(([A-Za-z]+ \d(?:, [A-Za-z]+ \d)*)\)$/i.exec(s);
    if (m) return m[1] + ' (' + m[2].split(', ').map(function (x) { var q = x.split(' '); return (FLAG_NAMES[q[0]] || q[0]) + ' ' + q[1]; }).join('، ') + ')';
    /* a reason stands on its own as a value: "address unreachable" */
    if (INFO_REASONS[s]) return INFO_REASONS[s];
    return null;
  }


  /* The packet list's Information column and its protocol badge are sentences the app builds,
     not dictionary strings: a type name, then "for"/"from"/"at" and the addresses it is about.
     Translating the name and those joining words is enough for the line to read as Arabic while
     every captured value (addresses, MACs, MTU, numbers) stays exactly as captured. */
  function arCount(n, one, two, few, many) { return n === 1 ? one : n === 2 ? two : (n >= 3 && n <= 10) ? n + ' ' + few : n + ' ' + many; }
  function arInfo(s) {
    if (!s) return null;
    var t = String(s), hit = false, m;
    Object.keys(ICMP6_TYPES).sort(function (a, b) { return b.length - a.length; }).forEach(function (k) {
      if (t.indexOf(k) === 0) { t = ICMP6_TYPES[k] + t.slice(k.length); hit = true; }
    });
    m = /^(.*) \(([a-z][^)]*)\)(.*)$/.exec(t);
    if (m) {
      var mt = /^packet too big, MTU (\d+)$/.exec(m[2]);
      var why = mt ? 'الحزمة أكبر من اللازم، MTU ' + mt[1] : INFO_REASONS[m[2]];
      if (why) { t = m[1] + ' (' + why + ')' + m[3]; hit = true; }
    }
    var before = t;
    t = t.replace(/ \((\d+) records?\)/, function (_, n) { return ' (' + arCount(+n, 'سجل واحد', 'سجلان', 'سجلات', 'سجلاً') + ')'; });
    t = t.replace(/ (\d+) prefix(?:es)?/, function (_, n) { return ' ' + arCount(+n, 'بادئة واحدة', 'بادئتان', 'بادئات', 'بادئة'); });
    t = t.replace(/ hop limit=(\d+), lifetime=(\d+)s/, ' حد القفزات=$1، العمر=$2 ث');
    t = t.replace(/ id=(0x[0-9a-f]+), seq=(\d+)\/(\d+), ttl=(\d+)/i, ' المعرّف=$1، التسلسل=$2/$3، حد القفزات=$4');
    t = t.replace(/ id=(0x[0-9a-f]+), seq=(\d+)/i, ' المعرّف=$1، التسلسل=$2');
    t = t.replace(/, hop limit=(\d+)/, '، حد القفزات=$1');
    t = t.replace(/^(\S+) is at (\S+)$/, '$1 موجود على $2');
    t = t.replace(/ at /g, ' عند ').replace(/ for /g, ' إلى ').replace(/ from /g, ' من ');
    /* the app joins its clauses with ASCII commas; inside an Arabic sentence they should be Arabic commas.
       a comma between two digits is a thousands separator and stays. */
    if (/[\u0600-\u06ff]/.test(t)) t = t.replace(/(\d),(\d)/g, '$1\u2063$2').replace(/, /g, '\u060c ').replace(/\u2063/g, ',');
    if (t !== before) hit = true;
    return hit ? t : null;
  }
  function arProto(s) { return s && PROTO_AR[s] ? PROTO_AR[s] : null; }

  function isAr() {
    try {
      var de = document.documentElement;
      if (de.classList.contains('ar') || de.getAttribute('lang') === 'ar') return true;
      return localStorage.getItem('tabshark.lang') === 'ar';
    } catch (e) { return false; }
  }
  var treeArApi = {
    label: function (s) { return isAr() ? arTreeLabel(s) : null; },
    value: function (s) { return isAr() ? arTreeValue(s) : null; },
    info: function (s) { return isAr() ? arInfo(s) : null; },
    proto: function (s) { return isAr() ? arProto(s) : null; }
  };
  window.TabSharkTreeAr = treeArApi;
  /* the web page reads the same two functions off TabSharkI18n; keep one implementation behind
     both names so a unit fix cannot land on only one of them */
  window.TabSharkI18n = { getLang: function () { return isAr() ? 'ar' : 'en'; },
    treeLabel: treeArApi.label, treeValue: treeArApi.value,
    info: function (s) { return isAr() ? arInfo(s) : null; },
    proto: function (s) { return isAr() ? arProto(s) : null; } };

  /* Value cells are monospace and a monospace font cannot shape Arabic, so the tree and the
     metas get a stack whose first fonts shape Arabic, with the monospace faces behind them. */
  try {
    var st = document.createElement('style');
    st.textContent = "html.ar #tree .tl, html.ar #tree .tv, html.ar #hex, html.ar #hex-meta, html.ar #list-meta, html.ar #st-main, html.ar #st-field, html[lang=\"ar\"] #tree .tl, html[lang=\"ar\"] #tree .tv, html[lang=\"ar\"] #hex, html[lang=\"ar\"] #hex-meta, html[lang=\"ar\"] #list-meta { font-family: 'Noto Naskh Arabic', 'Segoe UI', 'Tahoma', 'Geeza Pro', TSMono,Consolas,RB,monospace; }";
    document.head.appendChild(st);
  } catch (e) { /* style refused: the words still translate, only the shaping suffers */ }


  /* The packet-count line mixes a number with Arabic words, and the page's base direction is
     left to right, so "13 من 13 حزمة" laid out as "من 13 حزمة 13". Giving that line a
     right-to-left base direction is enough to put it back in reading order. */
  try {
    var st2 = document.createElement('style');
    st2.textContent = "html.ar #list-meta, html.ar .pane-meta { direction: rtl; unicode-bidi: isolate; } " +
      "html.ar .c-info { unicode-bidi: plaintext; text-align: left; } " +
      "html.ar #btn-report, html.ar #xb-pdf, html.ar #btn-dl-win { direction: rtl; }";
    document.head.appendChild(st2);
  } catch (e) { /* style refused: the line keeps the order it had */ }
})();
