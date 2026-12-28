# Microsoft Store: data to paste in Partner Center

## 1. TabShark Students (new app)

| Field | Value |
|---|---|
| Name to reserve | TabShark Students |
| Package | `TabShark-Students-Store.appx` |
| Identity inside the package | `sarmad.eg.TabSharkStudents` |
| Publisher inside the package | `CN=CDF97DF2-E0EE-4A3C-A2C7-45354751C35D` (sarmad.eg) |
| Category | Education |
| Price | Free, no in-app purchases |
| Markets and age | Your choice of markets; answer the age questionnaire yourself |
| Website | https://tabshark.cv/student-app |
| Support | https://support.tabshark.cv/ or contact@tabshark.cv |
| Privacy policy | https://tabshark.cv/privacy/ |
| Languages | English, Arabic |
| System | Windows 10 or 11, x64 |

If the identity Partner Center gives you is different, the package has to be built again with it before the upload.

### English

**Short description:** A packet analyzer and network practice for university students, free with the TabShark student plan.

**Description**

TabShark Students puts a packet analyzer and a practice course in one Windows app.

Open your own .pcap and .pcapng files, filter them, follow a conversation and read any packet byte by byte. The files are read on your computer.

Twenty training files start from a first ping and end with a full investigation. They open one after the other, and each has a guide and a place for your notes. At least three right answers out of five add a month to your student plan. Solving a file is full screen with the camera on, a picture of the screen goes with each camera photo, and the pictures are reviewed before the certificate is given.

Every day there are ten questions on subnets, ports, TCP flags and reading bytes, and every answer is explained.

You need a TabShark account and an approved student plan. The plan is free: sign up in the app, open the emailed link on your phone and send your student card.

**Features**
- Packet analyzer for .pcap and .pcapng files
- Twenty training files with guides and questions
- Ten questions a day and review cards
- A notebook of missed questions and an exam study plan
- Ten hands-on tools: a mock exam, faults to find, a subnetting gym, a VLSM planner and TCP round by round
- Also a packet builder, the journey of a packet, routing tables, a number race and explaining in your own words
- Open a capture from GitHub, or save one there
- Booklets to read in the app
- Layth, an assistant for studying networks
- Community and support inside the app
- Full Arabic and English

**What's new:** First release.

**Search terms:** packet analyzer, pcap, network training, students, networking, TCP/IP, cybersecurity

### العربية

<div dir="rtl">

**الوصف القصير:** محلل حزم وتدريب شبكات لطلاب الجامعات، مجاني مع باقة الطلاب من تابشارك.

**الوصف**

تابشارك للطلاب فيه محلل حزم وتدريب عملي في تطبيق ويندوز واحد.

افتح ملفات ‎.pcap‎ و‎.pcapng‎ بتاعتك، وصفّيها، وتابع أي محادثة، واقرا أي حزمة بايت بايت. الملفات بتتقري على جهازك.

عشرين ملف تدريب، من أول ping لحد تحقيق كامل. بيفتحوا بالترتيب، ومع كل ملف شرح ومكان لملاحظاتك. وتلات إجابات صح من خمسة على الأقل بيزوّدوا شهر في باقة الطلاب. الحل بشاشة كاملة والكاميرا شغالة، ومع كل صورة من الكاميرا صورة للشاشة، والصور بتتراجع قبل ما الشهادة تطلع.

وكل يوم عشر أسئلة عن الشبكات الفرعية والمنافذ وأعلام TCP وقراية البايتات، ومع كل إجابة شرحها.

محتاج حساب تابشارك وباقة طلاب متوافق عليها. الباقة مجانية: سجّل من التطبيق، وافتح اللينك اللي هيوصلك على الإيميل من موبايلك، وابعت الكارنيه.

**المميزات**
- محلل حزم لملفات ‎.pcap‎ و‎.pcapng‎
- عشرين ملف تدريب بالشرح والأسئلة
- عشر أسئلة كل يوم وبطاقات مراجعة
- كراسة أخطاء وجدول مذاكرة للامتحان
- عشر أدوات عملية: امتحان تجريبي، واكتشاف العطل، وجيم الشبكات الفرعية، وتقسيم VLSM، وTCP لفة بلفة، وبناء حزمة، ورحلة الحزمة، واختيار المسار، وسباق الأرقام، وبكلامي أنا
- فتح ملف التقاط من GitHub أو حفظه عليه
- كتيبات بتتقري جوه التطبيق
- ليث، مساعد لمذاكرة الشبكات
- المجتمع والدعم من جوه التطبيق
- عربي وإنجليزي بالكامل

**الجديد:** أول إصدار.

**كلمات البحث:** محلل حزم، شبكات، تدريب شبكات، طلاب، أمن معلومات

</div>

### Notes for certification

> The app opens only for accounts with an approved student plan. Use the test account given in this submission. Internet access is required to sign in. The camera is used only while a training file is being solved, after the user agrees; everything else works without a camera. The video is checked on the device and is not sent. A few still pictures, each with a picture of the screen at that moment, are sent for the integrity review of the exam. The screen is never captured outside a training file. An AI model on TabShark's own hosting writes a note on them for the human reviewer. A clear note opens a review and emails the student; a person decides. The pictures are deleted after 3 days, and the privacy policy describes this. runFullTrust is needed because this is an Electron desktop app. Layth sends the student's question to an outside AI provider to answer it.

Add the test account's email and password in Partner Center only, never in this repository.

## 2. TabShark (update to the existing app)

| Field | Value |
|---|---|
| Package | `TabShark-Store.appx` |
| Identity | `sarmad.eg.TabShark` |
| Version | 1.9.1.0 |

Leave the rest of the listing as it is and replace "What's new":

**English:** Thirty-seven new tools, and GitHub: open a capture from your repositories or save one there, with Pro, the student pass and the company packages. Everyone, Free too: check a link before you open it, and an explanation of your own network. Students: a mock exam, faults to find, a subnetting gym, a VLSM planner, TCP round by round, a packet builder, the journey of a packet, routing tables, a number race, explaining in your own words, a notebook of mistakes, a study plan, filter drills, flash cards and lab reports. Pro: a threat list matched against the capture, detection rules, a triage board, least-access firewall rules, where the time went, service levels, look-alike names, the next capture command, an incident timeline and findings next to MITRE ATT&CK. Companies: a report with your logo, traffic between zones, an asset register, a controls check and a team kit.

<div dir="rtl">

**العربية:** 37 أداة جديدة، ومعاهم GitHub: فتح ملف التقاط من مستودعاتك أو حفظه فيها، مع برو وباقة الطلاب وباقات الشركات. للكل، ومع المجاني كمان: فحص اللينك قبل ما يتفتح، وشرح شبكتك. للطلاب والطالبات: امتحان تجريبي، واكتشاف العطل، وجيم الشبكات الفرعية، وتقسيم VLSM، وTCP لفة بلفة، وبناء حزمة، ورحلة الحزمة، واختيار المسار، وسباق الأرقام، وبكلامي أنا، وكراسة الأخطاء، وجدول المذاكرة، وتدريب الفلاتر، وكروت المراجعة، وتقرير المعمل. لبرو: مطابقة قايمة تهديدات، وقواعد كشف، ولوحة الفرز، والسماح للمستخدم فعلًا بس، والوقت راح فين، ومستوى الخدمة، وأسماء متنكرة، والالتقاط الجاي، والخط الزمني للحادث، والنتايج على MITRE ATT&CK. للشركات: تقرير باللوجو بتاعك، والحركة بين المناطق، وسجل الأجهزة، ومراجعة الضوابط، وحقيبة الفريق.

</div>
