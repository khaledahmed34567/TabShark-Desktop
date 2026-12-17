'use strict';
/* One source of truth for the features and Telegram pages, on the site and inside the app.
   Arabic lines carry invisible LRM marks around Latin runs so the text reads in the right order. */
window.TabSharkInfo = {
 "features": [
  {
   "t": {
    "en": "Opening captures",
    "ar": "فتح الملفات"
   },
   "i": [
    {
     "en": "Open .pcap and .pcapng files",
     "ar": "فتح ملفات ‎.pcap‎ و ‎.pcapng‎"
    },
    {
     "en": "Drag a file in, or pick it from your device",
     "ar": "اسحب الملف إلى الصفحة أو اختره من جهازك"
    },
    {
     "en": "A sample capture to try it before you have your own",
     "ar": "ملف تجريبي لتجربته قبل أن يكون لديك ملف"
    },
    {
     "en": "Nothing is uploaded to any server",
     "ar": "لا يُرفع أي شيء إلى أي خادم"
    }
   ]
  },
  {
   "t": {
    "en": "Reading packets",
    "ar": "قراءة الحزم"
   },
   "i": [
    {
     "en": "Packet list: number, time, addresses, protocol, length and a one-line summary",
     "ar": "قائمة الحزم‎:‎ الرقم والوقت والعناوين والبروتوكول والطول وملخص في سطر"
    },
    {
     "en": "A protocol tree for every layer and field",
     "ar": "شجرة بروتوكول لكل طبقة وحقل"
    },
    {
     "en": "Hex and ASCII of the raw bytes",
     "ar": "‎Hex‎ و ‎ASCII‎ للبايتات الخام"
    },
    {
     "en": "Click a field to highlight its bytes, click a byte to jump back to its field",
     "ar": "اضغط حقلاً ليُبرَز مكانه في البايتات، واضغط بايتاً لتعود إلى حقله"
    },
    {
     "en": "Move with the arrow keys, PageUp, PageDown, Home and End",
     "ar": "تنقّل بالأسهم و ‎PageUp‎ و ‎PageDown‎ و ‎Home‎ و ‎End‎"
    },
    {
     "en": "Rows tinted by protocol family, with a warning mark on packets that have a problem",
     "ar": "صفوف ملوّنة حسب عائلة البروتوكول، وعلامة تحذير على الحزم التي فيها مشكلة"
    }
   ]
  },
  {
   "t": {
    "en": "Filtering and search",
    "ar": "الفلترة والبحث"
   },
   "i": [
    {
     "en": "A display filter, for example tcp.port == 80 && ip.addr == 192.168.1.10",
     "ar": "فلتر عرض، مثال‎: tcp.port == 80 && ip.addr == 192.168.1.10‎"
    },
    {
     "en": "Quick filter chips with one click",
     "ar": "فلاتر سريعة بضغطة واحدة"
    },
    {
     "en": "Find inside the packets, with next and previous match",
     "ar": "بحث داخل الحزم مع التالي والسابق"
    }
   ]
  },
  {
   "t": {
    "en": "Protocols it decodes",
    "ar": "البروتوكولات التي يفكّها"
   },
   "i": [
    {
     "en": "Ethernet, ARP, IPv4, IPv6, TCP, UDP and ICMP",
     "ar": "‎Ethernet‎ و ‎ARP‎ و ‎IPv4‎ و ‎IPv6‎ و ‎TCP‎ و ‎UDP‎ و ‎ICMP‎"
    },
    {
     "en": "DNS: questions, answers, names and lookup time",
     "ar": "‎DNS:‎ الأسئلة والأجوبة والأسماء وزمن البحث"
    },
    {
     "en": "HTTP: methods, status codes and response time",
     "ar": "‎HTTP:‎ الطرق ورموز الحالة وزمن الرد"
    },
    {
     "en": "TLS: versions seen and how much traffic is encrypted",
     "ar": "‎TLS:‎ النسخ المستخدمة ومقدار الحركة المشفّرة"
    }
   ]
  },
  {
   "t": {
    "en": "More than 150 analysis tables",
    "ar": "أكثر من ‎150‎ جدول تحليل"
   },
   "i": [
    {
     "en": "Devices and addresses: who talked to whom, who stayed silent, who arrived late",
     "ar": "الأجهزة والعناوين‎:‎ من تحدّث مع من، ومن بقي صامتاً، ومن وصل متأخراً"
    },
    {
     "en": "Conversations: the longest, the fastest, and the ones that carried no data",
     "ar": "المحادثات‎:‎ الأطول والأسرع والتي لم تحمل بيانات"
    },
    {
     "en": "DNS: the names each device looked up, answers that never came, repeated lookups",
     "ar": "‎DNS:‎ الأسماء التي بحث عنها كل جهاز، والأجوبة التي لم تصل، والبحث المتكرر"
    },
    {
     "en": "Services and ports: who offered what, on which port, and what was refused",
     "ar": "الخدمات والمنافذ‎:‎ من قدّم ماذا وعلى أي منفذ، وما تم رفضه"
    },
    {
     "en": "Timing: connection setup, gaps and silence, the busiest seconds",
     "ar": "التوقيت‎:‎ زمن إعداد الاتصال، والفجوات والصمت، والثواني الأكثر انشغالاً"
    },
    {
     "en": "Errors: resets, retransmissions, bad checksums, stalled connections",
     "ar": "الأخطاء‎:‎ إعادة الضبط، وإعادة الإرسال، والتحقق الخاطئ، والاتصالات المتعثرة"
    },
    {
     "en": "Subnets and the traffic between them",
     "ar": "الشبكات الفرعية والحركة بينها"
    },
    {
     "en": "Security: risky ports in use, stealth-scan flags, traffic from outside",
     "ar": "الأمان‎:‎ منافذ خطرة مستخدمة، وعلامات فحص خفي، وحركة من الخارج"
    }
   ]
  },
  {
   "t": {
    "en": "Findings and summaries",
    "ar": "النتائج والملخصات"
   },
   "i": [
    {
     "en": "A plain-language summary of the capture",
     "ar": "ملخّص الالتقاط بلغة بسيطة"
    },
    {
     "en": "A health score for the capture",
     "ar": "درجة صحة للالتقاط"
    },
    {
     "en": "Top findings first, and where to look first",
     "ar": "أهم النتائج أولاً، ومن أين تبدأ النظر"
    },
    {
     "en": "A timeline of the trouble",
     "ar": "خط زمني للمشاكل"
    }
   ]
  },
  {
   "t": {
    "en": "Charts and export",
    "ar": "الرسوم والتصدير"
   },
   "i": [
    {
     "en": "Charts drawn as SVG from the open capture",
     "ar": "رسوم ‎SVG‎ من الالتقاط المفتوح"
    },
    {
     "en": "CSV and Markdown export, and one report table for everything",
     "ar": "تصدير ‎CSV‎ و ‎Markdown‎، وجدول تقرير واحد لكل شيء"
    },
    {
     "en": "Copy the summary in one click",
     "ar": "نسخ الملخص بضغطة"
    },
    {
     "en": "A PDF report",
     "ar": "تقرير ‎PDF‎"
    }
   ]
  },
  {
   "t": {
    "en": "Language and explanations",
    "ar": "اللغة والشرح"
   },
   "i": [
    {
     "en": "A full interface in Arabic and English, including right-to-left",
     "ar": "واجهة كاملة بالعربية والإنجليزية، مع الكتابة من اليمين لليسار"
    },
    {
     "en": "A glossary of terms in plain language",
     "ar": "معجم مصطلحات بلغة بسيطة"
    },
    {
     "en": "What a capture can and cannot tell you",
     "ar": "ما يمكن وما لا يمكن أن يخبرك به الالتقاط"
    },
    {
     "en": "A guide inside the app, and two short videos on the site",
     "ar": "دليل داخل التطبيق، وفيديوهان قصيران على الموقع"
    }
   ]
  },
  {
   "t": {
    "en": "Your account",
    "ar": "حسابك"
   },
   "i": [
    {
     "en": "One free account for the Windows app and the web",
     "ar": "حساب مجاني واحد لتطبيق ويندوز والويب"
    },
    {
     "en": "A verified email address",
     "ar": "بريد إلكتروني مفعّل"
    },
    {
     "en": "Every new device confirmed with a code sent to your email",
     "ar": "كل جهاز جديد يُؤكَّد برمز يُرسل إلى بريدك"
    },
    {
     "en": "Your verified devices and a short activity log",
     "ar": "أجهزتك المؤكدة وسجل نشاط قصير"
    },
    {
     "en": "Your support messages, in one place",
     "ar": "رسائل الدعم الخاصة بك في مكان واحد"
    },
    {
     "en": "Delete your account and its cloud data at any time",
     "ar": "حذف حسابك وبياناته السحابية في أي وقت"
    }
   ]
  },
  {
   "t": {
    "en": "Telegram, if you want it",
    "ar": "تيليجرام، إن أردته"
   },
   "i": [
    {
     "en": "Link your account to @tabshark_bot from your account page",
     "ar": "اربط حسابك بـ ‎@tabshark_bot‎ من صفحة حسابك"
    },
    {
     "en": "Sign-in codes and news in Telegram, each one you can turn off",
     "ar": "رموز الدخول والأخبار في تيليجرام، وكل واحد منهما يمكن إيقافه"
    },
    {
     "en": "Unlink whenever you like, from the site or from the bot",
     "ar": "افصل الحساب متى شئت، من الموقع أو من البوت"
    }
   ]
  },
  {
   "t": {
    "en": "Windows and the web",
    "ar": "ويندوز والويب"
   },
   "i": [
    {
     "en": "The same account in the Windows app and in the browser",
     "ar": "الحساب نفسه في تطبيق ويندوز وفي المتصفح"
    },
    {
     "en": "The web analyzer runs on a computer",
     "ar": "المحلل على الويب يعمل على الكمبيوتر"
    },
    {
     "en": "No live capture and no server-side analysis: your files are read on your device",
     "ar": "لا التقاط مباشر ولا تحليل على خادم‎:‎ ملفاتك تُقرأ على جهازك"
    }
   ]
  }
 ],
 "link": [
  {
   "t": {
    "en": "What the bot does",
    "ar": "ماذا يفعل البوت"
   },
   "i": [
    {
     "en": "Sends a sign-in code when you ask for one, if you have turned that on",
     "ar": "يرسل رمز دخول عندما تطلب واحداً، إن كنت قد فعّلت ذلك"
    },
    {
     "en": "Sends TabShark news, only if you agreed to the app channel",
     "ar": "يرسل أخبار ‎TabShark‎، فقط إن وافقت على قناة التطبيق"
    },
    {
     "en": "Never asks for your password and never sees your capture files",
     "ar": "لا يطلب كلمة المرور أبداً ولا يرى ملفات الالتقاط"
    }
   ]
  },
  {
   "t": {
    "en": "How the code works",
    "ar": "كيف يعمل الرمز"
   },
   "i": [
    {
     "en": "Press Get a code on this page or on your account page",
     "ar": "اضغط احصل على رمز في هذه الصفحة أو في صفحة حسابك"
    },
    {
     "en": "You get eight characters, good for ten minutes",
     "ar": "تحصل على ثمانية أحرف، صالحة عشر دقائق"
    },
    {
     "en": "Open the bot and press Start, or send the code in the chat",
     "ar": "افتح البوت واضغط ‎Start‎، أو أرسل الرمز في المحادثة"
    },
    {
     "en": "The bot confirms the link and this page shows it",
     "ar": "يؤكد البوت الربط وتظهر الحالة في هذه الصفحة"
    }
   ]
  },
  {
   "t": {
    "en": "After linking",
    "ar": "بعد الربط"
   },
   "i": [
    {
     "en": "Codes and news arrive in Telegram instead of by email, if you chose so",
     "ar": "تصل الرموز والأخبار في تيليجرام بدلاً من البريد، إن اخترت ذلك"
    },
    {
     "en": "You can turn the codes or the news off from your account page",
     "ar": "يمكنك إيقاف الرموز أو الأخبار من صفحة حسابك"
    },
    {
     "en": "Unlink from your account page, or send /unlink in the bot",
     "ar": "افصل الحساب من صفحة حسابك، أو أرسل ‎/unlink‎ في البوت"
    }
   ]
  }
 ]
};
