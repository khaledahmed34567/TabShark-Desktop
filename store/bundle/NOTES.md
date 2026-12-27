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
- تبويب جديد في التدريب اسمه «على ملف»: أربع أدوات بتشتغل على ملف التقاط حقيقي، تدريب الفلاتر، وإيه اللي هيحصل بعد كده، ومدرّب الهيدر، وكروت المراجعة.
- تقرير المعمل بيتكتب من الملف نفسه.

**التطبيق الشامل __APP__**
- 15 أداة جديدة في قسم «أدوات الباقات»، خمسة لكل باقة: الطلاب، وبرو، والشركات.
- كل أداة مش في باقتك عليها قفل صغير، وصفحة الباقات بتقول هي في أنهي باقة.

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
