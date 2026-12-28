<div dir="rtl">

## التحميل

**كله في ملف واحد:** [`TabShark-Apps-__DATE__.zip`](https://github.com/khaledahmed34567/TabShark-Desktop/releases/download/apps/TabShark-Apps-__DATE__.zip) فيه التطبيقين، ونسختين المتجر، وصور تطبيق الطلاب، وبيانات المتجر.

| الملف | تطبيق الطلاب __STU__ | التطبيق الشامل __APP__ |
|---|---|---|
| ملف التثبيت لويندوز | `TabShark-Students-Setup-__STU__.exe` | `TabShark-Setup-__APP__-x64.exe` |
| نسخة المتجر | `TabShark-Students-Store.appx` | `TabShark-Store.appx` |

الملفات كلها تحت في Assets. نسخ المتجر مش موقّعة: Partner Center بيوقّعها لما ترفعها، ومش بتتثبت بالضغط عليها.

## الجديد في التطبيقات

**تطبيق الطلاب __STU__**
- كراسة الأخطاء: كل سؤال غلط في التدريبات والاختبارات بيتحفظ بشرحه، وبيرجع لحد ما يتحل صح في يومين مختلفين.
- جدول المذاكرة: تاريخ الامتحان والمواضيع بيتحولوا لجدول يوم بيوم، وبينزل على تقويم الموبايل.
- الاتنين في التدريب، تبويب «على ملف».

**التطبيق الشامل __APP__**
- نفس الميزتين في قسم «أدوات الباقات»، لباقة الطلاب.

## التثبيت من التريمينال

ويندوز، من PowerShell:

```powershell
irm https://tabshark.cv/install.ps1 | iex
```

```powershell
irm https://tabshark.cv/students.ps1 | iex
```

لينكس:

```sh
curl -fsSL https://tabshark.cv/install.sh | sh
```

```sh
curl -fsSL https://tabshark.cv/students.sh | sh
```

## بيانات المتجر

البيانات الجاهزة للنسخ في [STORE-LISTING.md](https://github.com/khaledahmed34567/TabShark-Desktop/blob/main/store/bundle/STORE-LISTING.md)، ومعاها نسخة جوه الـZIP.

</div>
