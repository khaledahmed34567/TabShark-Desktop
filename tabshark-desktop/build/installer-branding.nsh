; TabShark installer window branding.
;
; The installer is built on a machine that has no TabShark fonts registered, so the font
; files ship beside this script and are registered into the installer process at startup.
; The welcome page is drawn by hand so it can carry the wordmark and the product's own
; Arabic and Latin faces; the directory, progress and finish pages stay the standard NSIS
; pages, which take their font from the NSIS language file and cannot be changed from here.

!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!macro TabSharkLoadFont FILE
  ${If} ${FileExists} "${BUILD_RESOURCES_DIR}\${FILE}"
    System::Call 'gdi32::AddFontResourceExW(w "${BUILD_RESOURCES_DIR}\${FILE}", i 0, i 0) i .r9'
  ${EndIf}
!macroend

!macro customInit
  !insertmacro TabSharkLoadFont "Khalaya.ttf"
  !insertmacro TabSharkLoadFont "RB-Light.ttf"
  !insertmacro TabSharkLoadFont "RB-Regular.ttf"
  !insertmacro TabSharkLoadFont "RB-Bold.ttf"
!macroend

!macro customUnInit
!macroend

; the app registers tabshark:// for this user when it starts; removing the app removes that too
!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\tabshark"
!macroend

; The uninstaller build compiles this same script with the pages left out, so the page
; functions are only defined for the installer; otherwise makensis warns that they are
; never referenced, and electron-builder treats a warning as a build failure.
!ifndef BUILD_UNINSTALLER

Var TsDlg
Var TsBmp
Var TsBmpHandle
Var TsTitle
Var TsLatin
Var TsBody
Var TsFontArabic
Var TsFontLatin
Var TsFontBody

Function TsWelcomeCreate
  !insertmacro MUI_HEADER_TEXT "تثبيت تابشارك" "TabShark setup"

  nsDialogs::Create 1018
  Pop $TsDlg
  ${If} $TsDlg == error
    Abort
  ${EndIf}

  ${NSD_CreateBitmap} 0u 0u 100% 62u ""
  Pop $TsBmp
  ${NSD_SetImage} $TsBmp "${BUILD_RESOURCES_DIR}\welcome.bmp" $TsBmpHandle

  CreateFont $TsFontArabic "Khalaya" "22" "400"
  CreateFont $TsFontLatin "RB" "12" "700"
  CreateFont $TsFontBody "RB" "10" "400"

  ${NSD_CreateLabel} 0u 70u 100% 26u "تثبيت تابشارك"
  Pop $TsTitle
  SendMessage $TsTitle ${WM_SETFONT} $TsFontArabic 1
  SetCtlColors $TsTitle "1C1A17" "FFFFFF"

  ${NSD_CreateLabel} 0u 100u 100% 16u "TabShark"
  Pop $TsLatin
  SendMessage $TsLatin ${WM_SETFONT} $TsFontLatin 1
  SetCtlColors $TsLatin "2563EB" "FFFFFF"

  ${NSD_CreateLabel} 0u 122u 100% 60u "سيثبّت هذا المعالج تابشارك على جهازك. في الخطوة التالية تختار مجلد التثبيت، ثم تبدأ النسخ.$\r$\nThis wizard installs TabShark. Next you pick the install folder, then the copy starts."
  Pop $TsBody
  SendMessage $TsBody ${WM_SETFONT} $TsFontBody 1
  SetCtlColors $TsBody "5A544B" "FFFFFF"

  nsDialogs::Show
FunctionEnd

Function TsWelcomeLeave
  ${NSD_FreeImage} $TsBmpHandle
FunctionEnd

!macro customWelcomePage
  Page custom TsWelcomeCreate TsWelcomeLeave
!macroend

!endif
