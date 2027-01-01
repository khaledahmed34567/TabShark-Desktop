/* The review cards of TabShark, and when each one comes back. One file for the site, the phone, TabShark and the students'
   app, so a card turned on one of them is known on all. What travels is the number of a card, its step and when it was
   turned, and how many were turned in a day. A card is known by its place in the list: add at the end, never in between. */
(function (root) {
  'use strict';
  var K = {}, DAY = 86400000;
  /* port, name, over, [what it does en, ar] */
  K.ports = [
    [20, 'FTP data', 'TCP', 'carries the files in an active FTP transfer', 'بينقل الملفات في FTP الوضع النشط'],
    [21, 'FTP', 'TCP', 'carries FTP commands', 'أوامر FTP'],
    [22, 'SSH', 'TCP', 'gives an encrypted remote shell', 'دخول على جهاز بعيد بتشفير'],
    [23, 'Telnet', 'TCP', 'gives a remote shell with no encryption', 'دخول على جهاز بعيد من غير تشفير'],
    [25, 'SMTP', 'TCP', 'moves mail between servers', 'نقل الإيميل بين السيرفرات'],
    [53, 'DNS', 'UDP', 'turns names into addresses', 'تحويل الأسماء لعناوين'],
    [67, 'DHCP server', 'UDP', 'hands out addresses', 'توزيع العناوين على الأجهزة'],
    [80, 'HTTP', 'TCP', 'serves web pages with no encryption', 'صفحات الويب من غير تشفير'],
    [110, 'POP3', 'TCP', 'downloads mail to one device', 'تنزيل الإيميل على جهاز واحد'],
    [123, 'NTP', 'UDP', 'keeps clocks in step', 'ضبط الساعة'],
    [143, 'IMAP', 'TCP', 'reads mail kept on the server', 'قراية الإيميل وهو على السيرفر'],
    [161, 'SNMP', 'UDP', 'watches network devices', 'مراقبة أجهزة الشبكة'],
    [389, 'LDAP', 'TCP', 'looks up a directory of users', 'دليل المستخدمين'],
    [443, 'HTTPS', 'TCP', 'serves web pages under TLS', 'صفحات الويب بتشفير TLS'],
    [445, 'SMB', 'TCP', 'shares files between Windows computers', 'مشاركة الملفات بين أجهزة ويندوز'],
    [3306, 'MySQL', 'TCP', 'answers a MySQL database', 'قاعدة بيانات MySQL'],
    [3389, 'RDP', 'TCP', 'shows a remote Windows desktop', 'سطح مكتب ويندوز عن بعد'],
    [5060, 'SIP', 'UDP', 'sets up internet calls', 'بدء المكالمات على النت']
  ];
  /* deck, front en, front ar, back en, back ar */
  K.cards = [
    ['tcp', 'What are the three steps that open a TCP connection?', 'إيه الخطوات التلاتة اللي بتفتح اتصال TCP؟', 'SYN, then SYN+ACK, then ACK.', 'SYN، وبعدها SYN+ACK، وبعدها ACK.'],
    ['tcp', 'What does an RST mean?', 'RST معناها إيه؟', 'The connection is ended at once: the port is closed, or one side gave up.', 'الاتصال بيتقطع فورًا: البورت مقفول، أو طرف قرر يوقف.'],
    ['tcp', 'What is the difference between FIN and RST?', 'إيه الفرق بين FIN وRST؟', 'FIN closes politely after the data is sent. RST drops the connection right away.', 'FIN بتقفل بهدوء بعد ما البيانات تتبعت. RST بتقطع الاتصال على طول.'],
    ['tcp', 'Why does TCP send the same data again?', 'ليه TCP بيبعت نفس البيانات تاني؟', 'No acknowledgment came in time, or three duplicate ACKs asked for it.', 'لأن التأكيد موصلش في وقته، أو وصل 3 تأكيدات مكررة بتطلبها.'],
    ['tcp', 'What does a zero window tell the sender?', 'لما الـwindow تبقى صفر، ده بيقول إيه للمرسل؟', 'Stop sending: the receiver has no room left.', 'اقف: المستقبل مفيش عنده مكان.'],
    ['tcp', 'What does the sequence number count?', 'الـsequence number بيعد إيه؟', 'Bytes, not packets.', 'بيعد البايتات، مش الحزم.'],
    ['tcp', 'A SYN gets no answer at all. What is likely?', 'SYN اتبعتت ومفيش أي رد. الأغلب إيه؟', 'A firewall dropped it, or the host is down. A closed port would answer with RST.', 'فايروول رماها، أو الجهاز واقع. البورت المقفول كان هيرد بـRST.'],
    ['ip', 'What does TTL do?', 'الـTTL بيعمل إيه؟', 'Each router takes one off. At zero the packet is dropped, so loops end.', 'كل راوتر بينقصه واحد. لما يوصل صفر الحزمة بتترمي، فمفيش لف للأبد.'],
    ['ip', 'Which IPv4 ranges are private?', 'إيه نطاقات IPv4 الخاصة؟', '10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16.', '10.0.0.0/8 و172.16.0.0/12 و192.168.0.0/16.'],
    ['ip', 'How many usable hosts are in a /26?', 'كام جهاز يقدر يشتغل في ‎/26؟', '62: 64 addresses, less the network and the broadcast.', '62: يعني 64 عنوان ناقص عنوان الشبكة وعنوان البرودكاست.'],
    ['ip', 'What is 169.254.x.x?', 'إيه هو 169.254.x.x؟', 'An address a device gave itself because no DHCP server answered.', 'عنوان الجهاز اداه لنفسه لأن مفيش سيرفر DHCP رد عليه.'],
    ['ip', 'How long is an IPv6 address?', 'طول عنوان IPv6 كام؟', '128 bits. IPv4 is 32.', '128 بت. وIPv4 طوله 32.'],
    ['ip', 'Which IP protocol numbers are TCP, UDP and ICMP?', 'أرقام TCP وUDP وICMP في هيدر IP كام؟', 'TCP is 6, UDP is 17 and ICMP is 1.', 'TCP رقمه 6، وUDP رقمه 17، وICMP رقمه 1.'],
    ['lan', 'What does ARP find?', 'ARP بيدور على إيه؟', 'The MAC address that goes with an IPv4 address on the local network.', 'عنوان الـMAC بتاع عنوان IPv4 على الشبكة المحلية.'],
    ['lan', 'What is ff:ff:ff:ff:ff:ff?', 'إيه هو ff:ff:ff:ff:ff:ff؟', 'The broadcast address: every device on the local network gets the frame.', 'عنوان البرودكاست: كل الأجهزة على الشبكة المحلية بتاخد الفريم.'],
    ['lan', 'What are the four steps of DHCP?', 'خطوات DHCP الأربعة إيه؟', 'Discover, Offer, Request, Acknowledge.', 'Discover ثم Offer ثم Request ثم Acknowledge.'],
    ['lan', 'What does a switch learn from a frame?', 'السويتش بيتعلم إيه من الفريم؟', 'Which port the source MAC address is on.', 'عنوان الـMAC بتاع المرسل موجود على أنهي بورت.'],
    ['lan', 'What is the usual MTU on Ethernet?', 'الـMTU المعتاد على Ethernet كام؟', '1500 bytes.', '1500 بايت.'],
    ['dns', 'What is an A record, and an AAAA record?', 'سجل A وسجل AAAA فيهم إيه؟', 'A gives an IPv4 address. AAAA gives an IPv6 address.', 'A فيه عنوان IPv4. وAAAA فيه عنوان IPv6.'],
    ['dns', 'What does NXDOMAIN mean?', 'NXDOMAIN معناها إيه؟', 'The name does not exist.', 'الاسم ده مش موجود.'],
    ['dns', 'What does a CNAME record do?', 'سجل CNAME بيعمل إيه؟', 'It says this name is another name for that one.', 'بيقول إن الاسم ده اسم تاني للاسم التاني.'],
    ['dns', 'When does DNS use TCP?', 'إمتى DNS بيستخدم TCP؟', 'When an answer is too big for UDP, and for zone transfers.', 'لما الرد يبقى أكبر من UDP، وفي نقل الـzone.'],
    ['web', 'What does 404 mean, and 503?', '404 معناها إيه، و503؟', '404: the page is not there. 503: the server cannot answer right now.', '404: الصفحة مش موجودة. 503: السيرفر مش قادر يرد دلوقتي.'],
    ['web', 'What does the first digit of an HTTP status say?', 'أول رقم في كود HTTP بيقول إيه؟', '2 worked, 3 look elsewhere, 4 your request is wrong, 5 the server failed.', '2 تمام، 3 روح مكان تاني، 4 الطلب فيه غلط، 5 السيرفر فيه مشكلة.'],
    ['web', 'What can you see of an HTTPS visit in a capture?', 'إيه اللي بيبان من زيارة HTTPS في الالتقاط؟', 'The addresses, the sizes and usually the site name in the Client Hello. Not the page.', 'العناوين والأحجام وغالبًا اسم الموقع في الـClient Hello. مش الصفحة نفسها.'],
    ['web', 'What is SNI?', 'إيه هو SNI؟', 'The site name the browser sends at the start of TLS, before encryption.', 'اسم الموقع اللي المتصفح بيبعته في أول TLS قبل التشفير.'],
    ['icmp', 'What does ping send?', 'ping بيبعت إيه؟', 'ICMP echo request. The answer is echo reply.', 'ICMP echo request، والرد بيبقى echo reply.'],
    ['icmp', 'How does traceroute find each router?', 'traceroute بيعرف كل راوتر إزاي؟', 'It sends packets with TTL 1, 2, 3 and so on. Each router that drops one says so.', 'بيبعت حزم بـTTL بـ1 وبعدها 2 وبعدها 3. وكل راوتر يرمي واحدة بيبعت يقول.'],
    ['icmp', 'What does "port unreachable" mean?', 'port unreachable معناها إيه؟', 'The host is there, but nothing listens on that UDP port.', 'الجهاز موجود، بس مفيش حاجة شغالة على بورت UDP ده.'],
    ['layers', 'Name the seven OSI layers from the bottom.', 'رتّب طبقات OSI السبعة من تحت.', 'Physical, data link, network, transport, session, presentation, application.', 'Physical, Data link, Network, Transport, Session, Presentation, Application.'],
    ['layers', 'Which layer does a router work on, and a switch?', 'الراوتر شغال على أنهي طبقة، والسويتش؟', 'A router on layer 3 (IP). A switch on layer 2 (MAC).', 'الراوتر على الطبقة 3 (IP). والسويتش على الطبقة 2 (MAC).'],
    ['layers', 'What is each layer adding called?', 'لما كل طبقة تضيف الهيدر بتاعها، ده اسمه إيه؟', 'Encapsulation.', 'Encapsulation، يعني التغليف.']
  ];
  K.ports.forEach(function (p) { K.cards.push(['ports', 'Which service uses port ' + p[0] + '?', 'أنهي خدمة على بورت ' + p[0] + '؟', p[1] + ' over ' + p[2] + ': it ' + p[3] + '.', p[1] + ' على ' + p[2] + ': ' + p[4] + '.']); });
  K.cards = K.cards.concat([
    ['filt', 'Which display filter shows only SYN packets that open a connection?', 'أنهي فلتر عرض بيطلع حزم SYN اللي بتفتح اتصال بس؟', 'tcp.flags.syn == 1 && tcp.flags.ack == 0', 'tcp.flags.syn == 1 && tcp.flags.ack == 0'],
    ['filt', 'How do you show everything to or from 10.0.0.5?', 'إزاي تعرض كل اللي رايح أو جاي من 10.0.0.5؟', 'ip.addr == 10.0.0.5', 'ip.addr == 10.0.0.5'],
    ['filt', 'Why is !(ip.addr == 10.0.0.5) the safe way to leave an address out?', 'ليه ‎!(ip.addr == 10.0.0.5)‎ هي الطريقة الأضمن لاستبعاد عنوان؟', 'ip.addr stands for two fields, source and destination. The outer "not" is true only when neither of them matches.', 'لأن ip.addr فيها خانتين: المرسل والمستقبل. والنفي من برّه بيتحقق بس لما ولا واحدة فيهم تطابق.'],
    ['filt', 'Which filter finds DNS answers that failed?', 'أنهي فلتر بيطلع ردود DNS اللي فشلت؟', 'dns.flags.rcode != 0', 'dns.flags.rcode != 0'],
    ['filt', 'Which filter shows data that TCP sent again?', 'أنهي فلتر بيطلع البيانات اللي TCP بعتها تاني؟', 'tcp.analysis.retransmission', 'tcp.analysis.retransmission'],
    ['filt', 'Which filter shows the site names in TLS Client Hellos?', 'أنهي فلتر بيطلع أسامي المواقع من الـClient Hello؟', 'tls.handshake.extensions_server_name', 'tls.handshake.extensions_server_name'],
    ['filt', 'How do you keep one TCP conversation only?', 'إزاي تسيب محادثة TCP واحدة بس؟', 'tcp.stream == n, with the number of that conversation.', 'tcp.stream == n، ومكان n رقم المحادثة.'],
    ['filt', 'What is the difference between a capture filter and a display filter?', 'إيه الفرق بين فلتر الالتقاط وفلتر العرض؟', 'A capture filter decides what is saved. A display filter hides packets already saved, and nothing is lost.', 'فلتر الالتقاط بيقرر إيه اللي يتسجل. وفلتر العرض بيخبي من اللي اتسجل، ومفيش حاجة بتضيع.'],
    ['wifi', 'Which goes further through walls: 2.4 GHz or 5 GHz?', 'مين بيعدّي الحيطان أحسن: 2.4 ولا 5 جيجا هرتز؟', '2.4 GHz. 5 GHz is faster up close and has more room between channels.', '2.4 جيجا هرتز. و5 أسرع من قريب وقنواتها أوسع.'],
    ['wifi', 'Which 2.4 GHz channels do not overlap (20 MHz wide)?', 'أنهي قنوات 2.4 مش بتتداخل مع بعض (عرض 20 ميجا هرتز)؟', '1, 6 and 11.', '1 و6 و11.'],
    ['wifi', 'Which is the stronger signal: -45 dBm or -75 dBm?', 'أنهي إشارة أقوى: ‎-45 dBm ولا ‎-75 dBm؟', '-45 dBm. The closer to zero, the stronger.', '‎-45 dBm. كل ما الرقم يقرّب من الصفر تبقى أقوى.'],
    ['wifi', 'What is a BSSID?', 'إيه هو الـBSSID؟', 'The MAC address of one access point radio. The SSID is the name people see.', 'عنوان الـMAC لراديو نقطة وصول واحدة. والـSSID هو الاسم اللي بيظهر للناس.'],
    ['wifi', 'What does WPA3 add for a home network?', 'WPA3 بيضيف إيه لشبكة البيت؟', 'SAE: a captured handshake cannot be used to guess the password offline.', 'SAE: اللي يسجل المصافحة ميقدرش يخمّن بيها كلمة السر بعيد عن الشبكة.'],
    ['wifi', 'What does an access point send again and again to say it is there?', 'نقطة الوصول بتبعت إيه كل شوية علشان تقول إنها موجودة؟', 'Beacon frames, usually about ten every second.', 'فريمات Beacon، وغالبًا حوالي 10 في الثانية.'],
    ['wifi', 'Which 802.11 standard is Wi-Fi 6?', 'Wi-Fi 6 هو أنهي معيار 802.11؟', '802.11ax. Wi-Fi 5 is 802.11ac and Wi-Fi 4 is 802.11n.', '802.11ax. وWi-Fi 5 هو 802.11ac، وWi-Fi 4 هو 802.11n.'],
    ['sub', 'What mask is a /24?', 'الماسك بتاع ‎/24 إيه؟', '255.255.255.0', '255.255.255.0'],
    ['sub', 'What mask is a /27, and how many usable hosts?', 'الماسك بتاع ‎/27 إيه، وكام جهاز يشتغل؟', '255.255.255.224, and 30 hosts.', '255.255.255.224، و30 جهاز.'],
    ['sub', 'How many usable hosts are in a /22?', 'كام جهاز يقدر يشتغل في ‎/22؟', '1022: 1024 addresses, less two.', '1022: يعني 1024 عنوان ناقص اتنين.'],
    ['sub', 'Which network does 192.168.1.130/25 belong to?', '192.168.1.130/25 تبع أنهي شبكة؟', '192.168.1.128/25', '192.168.1.128/25'],
    ['sub', 'What is the broadcast address of 10.0.0.0/30?', 'عنوان البرودكاست في 10.0.0.0/30 إيه؟', '10.0.0.3. The two hosts are 10.0.0.1 and 10.0.0.2.', '10.0.0.3. والجهازين 10.0.0.1 و10.0.0.2.'],
    ['sub', 'How many /26 networks fit in a /24?', 'كام شبكة ‎/26 جوه ‎/24؟', 'Four, of 64 addresses each.', 'أربعة، كل واحدة 64 عنوان.'],
    ['sub', 'Why is /31 used between two routers?', 'ليه بنستخدم ‎/31 بين راوترين؟', 'Both of its addresses can be used on a point-to-point link, so none is wasted (RFC 3021).', 'لأن العنوانين الاتنين بيشتغلوا على وصلة من نقطة لنقطة، فمفيش عنوان بيضيع (RFC 3021).'],
    ['sec', 'What is the difference between encryption and hashing?', 'إيه الفرق بين التشفير والـhash؟', 'Encryption can be undone with the key. A hash is one way.', 'التشفير بيتفك بالمفتاح. والـhash اتجاه واحد مالوش رجوع.'],
    ['sec', 'Why is a salt added to a stored password?', 'ليه بنضيف salt لكلمة السر المتخزنة؟', 'So the same password does not give the same hash twice, and ready-made tables are useless.', 'علشان نفس كلمة السر متطلعش نفس الـhash مرتين، والجداول الجاهزة متنفعش.'],
    ['sec', 'Which key signs, and which key checks the signature?', 'أنهي مفتاح بيوقّع، وأنهي بيتأكد من التوقيع؟', 'The private key signs. The public key checks.', 'المفتاح الخاص بيوقّع. والعام بيتأكد.'],
    ['sec', 'What is the usual answer to SQL injection?', 'إيه الحل المعتاد لـSQL injection؟', 'Parameterised queries: what the user writes is never joined to the command.', 'استعلامات بـparameters: اللي المستخدم يكتبه ميتلزقش في الأمر أبدًا.'],
    ['sec', 'What does XSS let an attacker run, and where?', 'XSS بيخلي المهاجم يشغّل إيه، وفين؟', 'Their script, in the browser of somebody else who visits the page.', 'سكربت بتاعه، في متصفح حد تاني بيزور الصفحة.'],
    ['sec', 'What does least privilege mean?', 'يعني إيه أقل صلاحية؟', 'Each account gets only what its work needs, and nothing more.', 'كل حساب ياخد اللي شغله محتاجه وبس.'],
    ['sec', 'In a capture, what does a port scan often look like?', 'في الالتقاط، فحص البورتات شكله غالبًا إيه؟', 'One source sends SYNs to many ports of one host in a short time, and most answers are RST or nothing.', 'مصدر واحد بيبعت SYN لبورتات كتير على جهاز واحد في وقت قصير، وأغلب الردود RST أو مفيش.'],
    ['sec', 'What does forward secrecy protect?', 'الـforward secrecy بيحمي إيه؟', 'Old captured traffic: stealing the server\'s long-term key later does not open it.', 'الترافيك القديم المتسجل: لو مفتاح السيرفر اتسرق بعدين، القديم مبيتفتحش.'],
    ['sec', 'Why is a code from an app better than one by SMS?', 'ليه كود التطبيق أحسن من كود الرسايل؟', 'It is made on the phone itself, so a stolen number or a moved SIM does not get it.', 'بيتعمل على الموبايل نفسه، فسرقة الرقم أو نقل الشريحة مبيوصلش ليه.'],
    ['cmd', 'Which command shows the route to a host, on Windows and on Linux?', 'أنهي أمر بيعرض الطريق لجهاز، على ويندوز ولينكس؟', 'tracert on Windows, traceroute on Linux.', 'tracert على ويندوز، وtraceroute على لينكس.'],
    ['cmd', 'Which command shows the ARP table?', 'أنهي أمر بيعرض جدول ARP؟', 'arp -a. On newer Linux: ip neigh.', 'arp -a. وعلى لينكس الحديث: ip neigh.'],
    ['cmd', 'Which command asks DNS for a name?', 'أنهي أمر بيسأل DNS عن اسم؟', 'nslookup name. On Linux also: dig name.', 'nslookup وبعده الاسم. وعلى لينكس كمان dig.'],
    ['cmd', 'Which Linux command shows listening TCP ports?', 'أنهي أمر على لينكس بيعرض بورتات TCP اللي مستنية اتصال؟', 'ss -tln', 'ss -tln'],
    ['cmd', 'Which command empties the DNS cache on Windows?', 'أنهي أمر بيفضّي كاش DNS على ويندوز؟', 'ipconfig /flushdns', 'ipconfig /flushdns'],
    ['cmd', 'What does chmod 640 allow?', 'chmod 640 بيسمح بإيه؟', 'The owner reads and writes, the group reads, and others get nothing.', 'المالك يقرا ويكتب، والمجموعة تقرا، والباقي ولا حاجة.'],
    ['cmd', 'In git, what is the difference between fetch and pull?', 'في git، إيه الفرق بين fetch وpull؟', 'fetch only brings the new commits. pull brings them and joins them to your branch.', 'fetch بيجيب الـcommits الجديدة بس. وpull بيجيبها ويدمجها في الفرع بتاعك.'],
    ['cmd', 'Which git command undoes a pushed commit without rewriting history?', 'أنهي أمر git بيلغي commit اترفع من غير ما يغيّر التاريخ؟', 'git revert: it adds a new commit that does the opposite.', 'git revert: بيضيف commit جديد بعكس اللي فات.'],
    ['code', 'What is the cost of binary search, and what does it need?', 'البحث الثنائي تكلفته كام، ومحتاج إيه؟', 'O(log n), and the list must be sorted.', 'O(log n)، ولازم القايمة تكون مترتبة.'],
    ['code', 'Stack or queue: which one is last in, first out?', 'الـstack ولا الـqueue: مين اللي آخر واحد دخل أول واحد يخرج؟', 'The stack. A queue is first in, first out.', 'الـstack. والـqueue أول واحد دخل أول واحد يخرج.'],
    ['code', 'What is the average cost of a lookup in a hash table, and the worst?', 'البحث في hash table تكلفته في المتوسط كام، وفي أسوأ حالة؟', 'O(1) on average. O(n) when every key falls in one place.', 'O(1) في المتوسط. وO(n) لما كل المفاتيح تقع في مكان واحد.'],
    ['code', 'What does merge sort cost, even in the worst case?', 'الـmerge sort تكلفته كام حتى في أسوأ حالة؟', 'O(n log n). It needs extra room to merge.', 'O(n log n). وبيحتاج مساحة زيادة للدمج.'],
    ['code', 'What does encapsulation hide in a class?', 'الـencapsulation بيخبي إيه في الـclass؟', 'Its data: others reach it only through the methods it offers.', 'بياناته: غيره بيوصلها من الـmethods اللي هو موفّرها بس.'],
    ['code', 'Inheritance or composition: which one means "has a"?', 'الوراثة ولا التركيب: مين معناه «عنده»؟', 'Composition. Inheritance means "is a".', 'التركيب. والوراثة معناها «هو نوع من».'],
    ['code', 'What must every recursive function have?', 'كل دالة recursive لازم يكون فيها إيه؟', 'A base case that stops it, and a step that moves towards it.', 'حالة أساسية بتوقفها، وخطوة بتقرّب منها.'],
    ['code', 'In SQL, what is the difference between WHERE and HAVING?', 'في SQL، إيه الفرق بين WHERE وHAVING؟', 'WHERE filters rows before grouping. HAVING filters the groups.', 'WHERE بيفلتر الصفوف قبل التجميع. وHAVING بيفلتر المجموعات.'],
    ['code', 'What does an index make faster, and what does it slow down?', 'الـindex بيسرّع إيه، وبيبطّأ إيه؟', 'It speeds up finding rows. Each insert, update and delete does a little more work.', 'بيسرّع الوصول للصفوف. وكل إضافة وتعديل ومسح بيعمل شغل زيادة بسيط.']
  ]);
  /* deck: name en, name ar, the picture on it */
  K.decks = { tcp: ['TCP', 'TCP', 'coral'], ip: ['Addresses', 'العناوين', 'teal'], lan: ['Local network', 'الشبكة المحلية', 'amber'], dns: ['DNS', 'DNS', 'plum'], web: ['Web and TLS', 'الويب وTLS', 'deep'], icmp: ['ICMP', 'ICMP', 'coral'], layers: ['Layers', 'الطبقات', 'teal'], ports: ['Ports', 'البورتات', 'amber'], filt: ['Filters', 'الفلاتر', 'plum'], wifi: ['Wi-Fi', 'الواي فاي', 'deep'], sub: ['Subnetting', 'تقسيم الشبكات', 'teal'], sec: ['Security', 'الأمان', 'coral'], cmd: ['Commands', 'الأوامر', 'amber'], code: ['Programming', 'البرمجة', 'plum'] };
  /* the days between two looks at a card, step by step */
  K.boxes = [0, 1, 3, 7, 16, 35];

  var two = function (n) { return ('0' + n).slice(-2); }, dayKey = K.dayKey = function (x) { var d = x == null ? new Date() : new Date(x); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); };
  /* a card of step n is asked again a little before its day ends, so the same hour tomorrow is not too early */
  var back = K.back = function (c) { return c[0] ? c[1] + K.boxes[c[0]] * DAY - 3 * 3600000 : 0; };
  /* o: { uid, app, call(body) -> Promise, disk: { get(k), set(k, v) } } */
  K.store = function (o) {
    var NAME = 'rv.' + o.uid, disk = o.disk || { get: function (k) { return localStorage.getItem(k); }, set: function (k, v) { localStorage.setItem(k, v); } }, d = null, busy = null;
    try { d = JSON.parse(disk.get(NAME)); } catch (e) { d = null; } if (!d || typeof d !== 'object') d = {}; d.card = d.card || {}; d.days = d.days || {}; d.goal = d.goal || 10; d.sent = d.sent || 0;
    function save() { try { disk.set(NAME, JSON.stringify(d)); } catch (e) { /* no room: this sitting goes on without it */ } }
    var sum = function (k) { var x = d.days[k] || {}; return Object.keys(x).reduce(function (a, y) { return a + x[y]; }, 0); };
    var T = {
      all: function () { return d; }, goal: function (n) { if (n) { d.goal = n; d.newGoal = 1; save(); } return d.goal; },
      /* due: seen before and time is up. fresh: never turned on any device */
      due: function (deck, now) { now = now || Date.now(); return K.cards.map(function (c, i) { return i; }).filter(function (i) { var c = d.card[i]; return (!deck || K.cards[i][0] === deck) && c && back(c) <= now; }); },
      fresh: function (deck) { return K.cards.map(function (c, i) { return i; }).filter(function (i) { return (!deck || K.cards[i][0] === deck) && !d.card[i]; }); },
      known: function (deck) { return K.cards.reduce(function (a, c, i) { return a + ((!deck || c[0] === deck) && d.card[i] && d.card[i][0] > 1 ? 1 : 0); }, 0); },
      /* a sitting: what is due first, the oldest before the others, then new ones up to n */
      pick: function (deck, n) { var l = T.due(deck).sort(function (x, y) { return back(d.card[x]) - back(d.card[y]); }); return l.concat(T.fresh(deck)).slice(0, n || 20); },
      rate: function (i, ok, now) { now = now || Date.now(); var was = d.card[i]; d.card[i] = [ok ? Math.min(5, (was ? was[0] : 0) + 1) : 0, now]; if (ok) { var k = dayKey(now), x = d.days[k] = d.days[k] || {}; x[o.app] = (x[o.app] || 0) + 1; } save(); return d.card[i]; },
      today: function () { return sum(dayKey()); },
      streak: function (now) { var t = new Date(now || Date.now()), n = 0; if (!sum(dayKey(t))) t.setDate(t.getDate() - 1); while (sum(dayKey(t))) { n++; t.setDate(t.getDate() - 1); } return n; },
      week: function (now) { var l = [], t = new Date(now || Date.now()); t.setDate(t.getDate() - 6); for (var i = 0; i < 7; i++) { l.push([dayKey(t), sum(dayKey(t))]); t.setDate(t.getDate() + 1); } return l; },
      /* when the next cards come back, for a reminder that knows whether there is anything to say */
      coming: function (n) { return Object.keys(d.card).map(function (k) { return back(d.card[k]); }).sort(function (a, b) { return a - b; }).slice(0, n || 60); },
      merge: function (j) {
        Object.keys(j.card || {}).forEach(function (k) { var r = j.card[k], c = d.card[k]; if (K.cards[k] && (!c || r[1] > c[1])) d.card[k] = [r[0], r[1]]; });
        Object.keys(j.days || {}).forEach(function (k) { var x = d.days[k] = d.days[k] || {}; Object.keys(j.days[k]).forEach(function (a) { x[a] = Math.max(x[a] || 0, j.days[k][a]); }); });
        var l = Object.keys(d.days).sort(); while (l.length > 400) delete d.days[l.shift()]; if (j.goal && !d.newGoal) d.goal = j.goal; save();
      },
      sync: function () {
        if (busy) return busy; var at = Date.now(), c = {}, days = {}, since = d.sent - 60000; Object.keys(d.card).forEach(function (k) { if (d.card[k][1] > since) c[k] = d.card[k]; }); Object.keys(d.days).sort().slice(-60).forEach(function (k) { if (d.days[k][o.app]) days[k] = d.days[k][o.app]; });
        var g = d.newGoal, b = { card: c, days: days, want: ['review'] }; if (g) b.goal = d.goal;
        busy = Promise.resolve(o.call(b)).then(function (j) { busy = null; if (!j || !j.ok || !j.card) return false; if (g) delete d.newGoal; d.sent = at; T.merge(j); return true; }, function () { busy = null; return false; }); return busy;
      }
    };
    return T;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = K; root.TabSharkCards = K;
})(typeof window !== 'undefined' ? window : this);
