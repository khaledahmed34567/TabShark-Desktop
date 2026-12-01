; =============================================================================
;  TabShark 1.1.31 - Windows setup
;  Direct-download edition: the same Electron app as the Microsoft Store build,
;  installed as a normal Windows program (no Store, no package identity).
;  Per-user install: no administrator prompt.  English + Arabic wizard.
; =============================================================================

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"

!define APPNAME    "TabShark"
; the version lives in version.nsi; the release workflow rewrites that file
; from the tag before compiling, so nothing here needs editing per release
!include "version.nsi"
!define PUBLISHER  "Khaled Ahmed Abdel Razek"
!define SITE       "https://tabshark.qd.je"
!define PROGID     "TabShark.Capture"

Name "${APPNAME} ${APPVER}"
Caption "${APPNAME} ${APPVER} Setup"
OutFile "out\TabShark-Setup-${APPVER}-x64.exe"

Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64

InstallDir "$LOCALAPPDATA\Programs\TabShark"
InstallDirRegKey HKCU "Software\TabShark" "InstallDir"

BrandingText "${APPNAME} ${APPVER}   ·   tabshark.qd.je"

VIProductVersion "${APPVER4}"
VIAddVersionKey /LANG=1033 "ProductName"     "${APPNAME}"
VIAddVersionKey /LANG=1033 "FileDescription" "${APPNAME} Setup"
VIAddVersionKey /LANG=1033 "FileVersion"     "${APPVER4}"
VIAddVersionKey /LANG=1033 "ProductVersion"  "${APPVER4}"
VIAddVersionKey /LANG=1033 "CompanyName"     "${PUBLISHER}"
VIAddVersionKey /LANG=1033 "LegalCopyright"  "© 2026 ${PUBLISHER}"

; ------------------------------- look and feel -------------------------------
!define MUI_ICON   "assets\icon.ico"
!define MUI_UNICON "assets\icon.ico"

!define MUI_ABORTWARNING
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "assets\header.bmp"
!define MUI_HEADERIMAGE_BITMAP_RTL "assets\header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "assets\welcome.bmp"
!define MUI_WELCOMEPAGE_TITLE_3LINES

; the install log runs in the app's own colours: cream text on #262335
!define MUI_INSTFILESPAGE_COLORS "FFF8F0 262335"
!define MUI_INSTFILESPAGE_PROGRESSBAR colored

!define MUI_COMPONENTSPAGE_SMALLDESC

!define MUI_LANGDLL_REGISTRY_ROOT "HKCU"
!define MUI_LANGDLL_REGISTRY_KEY "Software\TabShark"
!define MUI_LANGDLL_REGISTRY_VALUENAME "SetupLanguage"
!define MUI_LANGDLL_WINDOWTITLE "$(TS_LANG_TITLE)"
!define MUI_LANGDLL_INFO "$(TS_LANG_INFO)"

!define MUI_FINISHPAGE_RUN "$INSTDIR\TabShark.exe"
!define MUI_FINISHPAGE_NOREBOOTSUPPORT

; --------------------------------- pages ------------------------------------
!define MUI_PAGE_CUSTOMFUNCTION_SHOW tsWelcomeShow
!insertmacro MUI_PAGE_WELCOME

!define MUI_PAGE_CUSTOMFUNCTION_SHOW tsDirectoryShow
!insertmacro MUI_PAGE_DIRECTORY

!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES

!define MUI_PAGE_CUSTOMFUNCTION_SHOW tsFinishShow
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; ------------------------------- languages ----------------------------------
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Arabic"

; ------------------------------ wizard strings ------------------------------
LangString TS_LANG_TITLE     1033 "Installer language"
LangString TS_LANG_TITLE     1025 "لغة التسطيب"
LangString TS_LANG_INFO      1033 "Please select the language you want to use."
LangString TS_LANG_INFO      1025 "اختار اللغة اللي عايز تستخدمها."

LangString TS_WELCOME_TITLE  1033 "TabShark$\r$\nfor Windows 10 and 11 (64-bit)"
LangString TS_WELCOME_TITLE  1025 "TabShark$\r$\nلويندوز 10 و 11 (64-بت)"
LangString TS_WELCOME_TEXT   1033 "TabShark opens .pcap and .pcapng captures and shows every packet, layer, field and byte. It runs entirely on your device.$\r$\n$\r$\nSetup installs for your Windows account only, so Windows will not ask for an administrator password. This installer is not code-signed: if Windows shows a warning, choose $\"More info$\" and then $\"Run anyway$\"."
LangString TS_WELCOME_TEXT   1025 "برنامج TabShark بيفتح ملفات الالتقاط .pcap و .pcapng ويعرض كل حزمة وكل طبقة وكل حقل والبایتات الخام. بيعمل بالكامل على جهازك.$\r$\n$\r$\nالتسطيب بيتم لحسابك في ويندوز بس، فمش هيطلب منك كلمة سر المدير. الملف ده مش موقّع رقميًا: لو ويندوز عرض تحذير اختار $\"More info$\" وبعدها $\"Run anyway$\"."

LangString TS_DIR_TOP       1033 "Setup will install TabShark in the folder below. Your captures and your account stay in your own user folders, and nothing is removed when you uninstall."
LangString TS_DIR_TOP       1025 "هيتم تسطيب TabShark في المجلد اللي تحت. ملفات الالتقاط وحسابك بيفضلوا في مجلداتك، ومش بيتشالوا وقت الإزالة."

LangString TS_FINISH_TITLE  1033 "TabShark is installed"
LangString TS_FINISH_TITLE  1025 "تم تسطيب TabShark"
LangString TS_FINISH_TEXT   1033 "TabShark ${APPVER} is ready. Open a capture from the app, or double-click a .pcap file if you kept the file association.$\r$\n$\r$\nIf Windows warns the first time you open it: More info, then Run anyway."
LangString TS_FINISH_TEXT   1025 "TabShark ${APPVER} جاهز. افتح ملف التقاط من البرنامج، أو دوس دبل كليك على ملف .pcap لو خليت الربط بالملفات.$\r$\n$\r$\nلو ويندوز عرض تحذير أول مرة: More info ثم Run anyway."
LangString TS_FINISH_RUN    1033 "Run TabShark now"
LangString TS_FINISH_RUN    1025 "تشغيل TabShark دلوقتي"

LangString TS_SEC_CORE      1033 "TabShark (required)"
LangString TS_SEC_CORE      1025 "TabShark (مطلوب)"
LangString TS_SEC_CORE_DESC 1033 "The TabShark application, its Start menu entry and its uninstaller. Required."
LangString TS_SEC_CORE_DESC 1025 "برنامج TabShark واختصاره في قائمة ابدأ وأداة الإزالة. مطلوب."
LangString TS_SEC_DESK      1033 "Desktop shortcut"
LangString TS_SEC_DESK      1025 "اختصار على سطح المكتب"
LangString TS_SEC_DESK_DESC 1033 "Put a TabShark shortcut on your desktop."
LangString TS_SEC_DESK_DESC 1025 "يحط اختصار TabShark على سطح المكتب."
LangString TS_SEC_ASSOC     1033 "Open .pcap, .pcapng and .cap files with TabShark"
LangString TS_SEC_ASSOC     1025 "فتح ملفات .pcap و .pcapng و .cap بـ TabShark"
LangString TS_SEC_ASSOC_DESC 1033 "Double-click a capture file to open it in TabShark. You can change this later in Windows settings."
LangString TS_SEC_ASSOC_DESC 1025 "دبل كليك على ملف التقاط يفتحه في TabShark. تقدر تغيّر ده بعدين من إعدادات ويندوز."

; ------------------------- per-language page text ----------------------------
; MUI builds its page text at compile time, so the strings above are written
; into the page controls when each page is shown.
Function tsWelcomeShow
  SendMessage $mui.WelcomePage.Title ${WM_SETTEXT} 0 "STR:$(TS_WELCOME_TITLE)"
  SendMessage $mui.WelcomePage.Text  ${WM_SETTEXT} 0 "STR:$(TS_WELCOME_TEXT)"
FunctionEnd

Function tsDirectoryShow
  SendMessage $mui.DirectoryPage.Text ${WM_SETTEXT} 0 "STR:$(TS_DIR_TOP)"
FunctionEnd

Function tsFinishShow
  SendMessage $mui.FinishPage.Title ${WM_SETTEXT} 0 "STR:$(TS_FINISH_TITLE)"
  SendMessage $mui.FinishPage.Text  ${WM_SETTEXT} 0 "STR:$(TS_FINISH_TEXT)"
  SendMessage $mui.FinishPage.Run   ${WM_SETTEXT} 0 "STR:$(TS_FINISH_RUN)"
FunctionEnd

; -------------------------------- startup -----------------------------------
Function .onInit
  SetShellVarContext current
  !insertmacro MUI_LANGDLL_DISPLAY

  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "TabShark is a 64-bit program and needs 64-bit Windows.$\r$\n$\r$\nTabShark برنامج 64-بت ويحتاج نسخة ويندوز 64-بت."
    Abort
  ${EndIf}

  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\Windows NT\CurrentVersion" "CurrentMajorVersionNumber"
  ${If} $0 != ""
    ${If} $0 < 10
      MessageBox MB_ICONSTOP "TabShark needs Windows 10 or Windows 11.$\r$\n$\r$\nTabShark يحتاج ويندوز 10 أو 11."
      Abort
    ${EndIf}
  ${EndIf}

  ; a running copy would keep its files locked during the upgrade
  nsExec::ExecToStack 'taskkill /IM TabShark.exe'
  Pop $0
  Pop $1
  Sleep 600
FunctionEnd

; -------------------------------- sections ----------------------------------
Section "$(TS_SEC_CORE)" SEC_CORE
  SectionIn RO
  !insertmacro MUI_LANGDLL_SAVELANGUAGE

  SetOutPath "$INSTDIR"
  File /r "payload/*.*"
  File "/oname=TabShark.ico" "assets\icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Start menu
  CreateDirectory "$SMPROGRAMS\TabShark"
  CreateShortcut "$SMPROGRAMS\TabShark\TabShark.lnk" "$INSTDIR\TabShark.exe" "" "$INSTDIR\TabShark.ico" 0
  CreateShortcut "$SMPROGRAMS\TabShark\Uninstall TabShark.lnk" "$INSTDIR\Uninstall.exe"

  ; our own keys
  WriteRegStr HKCU "Software\TabShark" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\TabShark" "Version" "${APPVER}"

  ; Apps and features entry
  !define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\TabShark"
  WriteRegStr   HKCU "${UNKEY}" "DisplayName"     "${APPNAME} ${APPVER}"
  WriteRegStr   HKCU "${UNKEY}" "DisplayVersion"  "${APPVER4}"
  WriteRegStr   HKCU "${UNKEY}" "Publisher"       "${PUBLISHER}"
  WriteRegStr   HKCU "${UNKEY}" "DisplayIcon"     "$INSTDIR\TabShark.ico"
  WriteRegStr   HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr   HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr   HKCU "${UNKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegStr   HKCU "${UNKEY}" "URLInfoAbout"    "${SITE}"
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" $0
  !undef UNKEY
SectionEnd

Section "$(TS_SEC_DESK)" SEC_DESKTOP
  CreateShortcut "$DESKTOP\TabShark.lnk" "$INSTDIR\TabShark.exe" "" "$INSTDIR\TabShark.ico" 0
SectionEnd

Section "$(TS_SEC_ASSOC)" SEC_ASSOC
  WriteRegStr HKCU "Software\Classes\${PROGID}" "" "TabShark packet capture"
  WriteRegStr HKCU "Software\Classes\${PROGID}\DefaultIcon" "" "$INSTDIR\TabShark.ico"
  WriteRegStr HKCU "Software\Classes\${PROGID}\shell\open\command" "" '"$INSTDIR\TabShark.exe" "%1"'

  WriteRegStr HKCU "Software\Classes\.pcap"   "" "${PROGID}"
  WriteRegStr HKCU "Software\Classes\.pcapng" "" "${PROGID}"
  WriteRegStr HKCU "Software\Classes\.cap"    "" "${PROGID}"
  WriteRegStr HKCU "Software\Classes\.pcap\OpenWithProgids"   "${PROGID}" ""
  WriteRegStr HKCU "Software\Classes\.pcapng\OpenWithProgids" "${PROGID}" ""
  WriteRegStr HKCU "Software\Classes\.cap\OpenWithProgids"    "${PROGID}" ""

  System::Call 'shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_CORE}    "$(TS_SEC_CORE_DESC)"
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_DESKTOP} "$(TS_SEC_DESK_DESC)"
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_ASSOC}   "$(TS_SEC_ASSOC_DESC)"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

; -------------------------------- uninstall ---------------------------------
Function un.onInit
  SetShellVarContext current
  !insertmacro MUI_UNGETLANGUAGE
FunctionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\TabShark\TabShark.lnk"
  Delete "$SMPROGRAMS\TabShark\Uninstall TabShark.lnk"
  RMDir  "$SMPROGRAMS\TabShark"
  Delete "$DESKTOP\TabShark.lnk"

  DeleteRegKey HKCU "Software\Classes\${PROGID}"
  ReadRegStr $0 HKCU "Software\Classes\.pcap" ""
  StrCmp $0 "${PROGID}" 0 +2
    DeleteRegKey HKCU "Software\Classes\.pcap"
  ReadRegStr $0 HKCU "Software\Classes\.pcapng" ""
  StrCmp $0 "${PROGID}" 0 +2
    DeleteRegKey HKCU "Software\Classes\.pcapng"
  ReadRegStr $0 HKCU "Software\Classes\.cap" ""
  StrCmp $0 "${PROGID}" 0 +2
    DeleteRegKey HKCU "Software\Classes\.cap"
  DeleteRegValue HKCU "Software\Classes\.pcap\OpenWithProgids"   "${PROGID}"
  DeleteRegValue HKCU "Software\Classes\.pcapng\OpenWithProgids" "${PROGID}"
  DeleteRegValue HKCU "Software\Classes\.cap\OpenWithProgids"    "${PROGID}"

  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TabShark"
  DeleteRegKey HKCU "Software\TabShark"

  Delete "$INSTDIR\TabShark.exe"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\LICENSE.electron.txt"
  Delete "$INSTDIR\LICENSES.chromium.html"
  Delete "$INSTDIR\TabShark.ico"
  RMDir /r "$INSTDIR\locales"
  RMDir /r "$INSTDIR\resources"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  System::Call 'shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
SectionEnd
