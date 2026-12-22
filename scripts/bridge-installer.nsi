; RoboLab Studio — Local Compiler Bridge Windows Setup (NSIS Modern UI 2)
; Standard user-space installer (no admin required, standard zlib compression).

Unicode True
!include "MUI2.nsh"

!ifndef VERSION
  !define VERSION "1.5.0.0"
!endif
!ifndef DISPLAY_VERSION
  !define DISPLAY_VERSION "1.5.0"
!endif
!ifndef STAGE_DIR
  !error "STAGE_DIR must be defined via /DSTAGE_DIR=..."
!endif
!ifndef OUTFILE
  !error "OUTFILE must be defined via /DOUTFILE=..."
!endif
!ifndef ICON_FILE
  !error "ICON_FILE must be defined via /DICON_FILE=..."
!endif

Name "RoboLab Compiler Bridge ${DISPLAY_VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\RoboLabCompilerBridge"
InstallDirRegKey HKCU "Software\RoboLabStudio\CompilerBridge" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID zlib

; PE Version Metadata
VIProductVersion "${VERSION}"
VIAddVersionKey "ProductName" "RoboLab Compiler Bridge"
VIAddVersionKey "CompanyName" "RoboLab Studio"
VIAddVersionKey "FileDescription" "RoboLab Studio Local Compiler Bridge Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${DISPLAY_VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright (c) 2026 RoboLab Studio"

; MUI Settings
!define MUI_ABORTWARNING
!define MUI_ICON "${ICON_FILE}"
!define MUI_UNICON "${ICON_FILE}"

!define MUI_WELCOMEPAGE_TITLE "Instalasi RoboLab Compiler Bridge"
!define MUI_WELCOMEPAGE_TEXT "Wizard ini akan memasang RoboLab Compiler Bridge ${DISPLAY_VERSION} di komputer Anda.$\r$\n$\r$\nLayanan lokal ini menghubungkan RoboLab Studio Web dengan Arduino CLI, pustaka C++, dan port USB serial untuk kompilasi serta upload langsung ke board Arduino, ESP32, dan ESP8266.$\r$\n$\r$\nKlik Lanjut untuk memulai."

!define MUI_FINISHPAGE_TITLE "Instalasi Selesai"
!define MUI_FINISHPAGE_TEXT "RoboLab Compiler Bridge telah terpasang dan siap dihubungkan dengan RoboLab Studio di browser Anda."
!define MUI_FINISHPAGE_RUN "$INSTDIR\start-bridge.bat"
!define MUI_FINISHPAGE_RUN_TEXT "Jalankan RoboLab Compiler Bridge sekarang"

; Pages
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Indonesian"

Section "RoboLab Compiler Bridge" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"

  ; Stop any older running bridge gracefully before upgrading files
  IfFileExists "$INSTDIR\stop-bridge.bat" 0 +2
    ExecWait '"$SYSDIR\cmd.exe" /c "$INSTDIR\stop-bridge.bat" --quiet'

  ; Copy all staged files
  File /r "${STAGE_DIR}\*.*"

  ; Register official ESP8266 & ESP32 Board Manager URLs in arduino-cli config
  IfFileExists "$INSTDIR\bin\arduino-cli.exe" 0 +3
    ExecWait '"$INSTDIR\bin\arduino-cli.exe" config init --overwrite'
    ExecWait '"$INSTDIR\bin\arduino-cli.exe" config add board_manager.additional_urls https://arduino.esp8266.com/stable/package_esp8266com_index.json https://espressif.github.io/arduino-esp32/package_esp32_index.json'

  ; Save install path and Add/Remove Programs uninstaller registration (user-space HKCU)
  WriteRegStr HKCU "Software\RoboLabStudio\CompilerBridge" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\RoboLabStudio\CompilerBridge" "Version" "${DISPLAY_VERSION}"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoboLabCompilerBridge" "DisplayName" "RoboLab Compiler Bridge"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoboLabCompilerBridge" "DisplayVersion" "${DISPLAY_VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoboLabCompilerBridge" "Publisher" "RoboLab Studio"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoboLabCompilerBridge" "DisplayIcon" "$INSTDIR\robolab.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoboLabCompilerBridge" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoboLabCompilerBridge" "InstallLocation" "$INSTDIR"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoboLabCompilerBridge" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoboLabCompilerBridge" "NoRepair" 1

  ; Start Menu & Desktop Shortcuts
  CreateDirectory "$SMPROGRAMS\RoboLab Studio"
  CreateShortcut "$SMPROGRAMS\RoboLab Studio\RoboLab Compiler Bridge.lnk" "$INSTDIR\start-bridge.bat" "" "$INSTDIR\robolab.ico" 0
  CreateShortcut "$SMPROGRAMS\RoboLab Studio\Hentikan Compiler Bridge.lnk" "$INSTDIR\stop-bridge.bat" "" "$INSTDIR\robolab.ico" 0
  CreateShortcut "$SMPROGRAMS\RoboLab Studio\Uninstall RoboLab Compiler Bridge.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\Uninstall.exe" 0
  CreateShortcut "$DESKTOP\RoboLab Compiler Bridge.lnk" "$INSTDIR\start-bridge.bat" "" "$INSTDIR\robolab.ico" 0
SectionEnd

Section "Uninstall"
  ; Stop running bridge gracefully if present
  IfFileExists "$INSTDIR\stop-bridge.bat" 0 +2
    ExecWait '"$SYSDIR\cmd.exe" /c "$INSTDIR\stop-bridge.bat" --quiet'

  Delete "$DESKTOP\RoboLab Compiler Bridge.lnk"
  Delete "$SMPROGRAMS\RoboLab Studio\RoboLab Compiler Bridge.lnk"
  Delete "$SMPROGRAMS\RoboLab Studio\Hentikan Compiler Bridge.lnk"
  Delete "$SMPROGRAMS\RoboLab Studio\Uninstall RoboLab Compiler Bridge.lnk"
  RMDir "$SMPROGRAMS\RoboLab Studio"

  RMDir /r "$INSTDIR"

  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoboLabCompilerBridge"
  DeleteRegKey HKCU "Software\RoboLabStudio\CompilerBridge"
SectionEnd
