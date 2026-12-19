; TabShark installer window branding.
; Loads the product's own font files into the installer process and applies them to the
; welcome, directory and finish pages, so the window reads like the app instead of the
; NSIS default. Fonts are shipped next to this file and referenced through ${BUILD_RESOURCES_DIR}.
!include "WinVer.nsh"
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
