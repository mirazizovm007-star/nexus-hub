; Установщик NEXUS HUB. Ставится для текущего пользователя, права администратора не нужны.
Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
!define APP "NEXUS HUB"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP}"
!define RUN "Software\Microsoft\Windows\CurrentVersion\Run"
!include MUI2.nsh
!include FileFunc.nsh
!include LogicLib.nsh
Name "${APP}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${APP}"
InstallDirRegKey HKCU "${KEY}" "InstallLocation"
RequestExecutionLevel user
ManifestDPIAware true
BrandingText "${APP} ${VER} · M3 Studio"
VIProductVersion "${VER}.0"
VIAddVersionKey /LANG=0 "ProductName" "${APP}"
VIAddVersionKey /LANG=0 "FileDescription" "${APP}"
VIAddVersionKey /LANG=0 "FileVersion" "${VER}"
VIAddVersionKey /LANG=0 "ProductVersion" "${VER}"
VIAddVersionKey /LANG=0 "LegalCopyright" "© 2026 M3 Studio"
VIAddVersionKey /LANG=0 "CompanyName" "M3 Studio"
!define MUI_ICON "stage\resources\app\icon.ico"
!define MUI_UNICON "stage\resources\app\icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "side.bmp"
!define MUI_ABORTWARNING
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE dirLeave
!define MUI_DIRECTORYPAGE_TEXT_TOP "$(WHERE)"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP}.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "UzbekCyr"
!insertmacro MUI_LANGUAGE "English"
LangString BUSY ${LANG_RUSSIAN} "NEXUS HUB сейчас работает. Закрыть программу и продолжить?"
LangString BUSY ${LANG_UZBEKCYR} "NEXUS HUB ҳозир ишлаяпти. Дастурни ёпиб, давом этилсинми?"
LangString BUSY ${LANG_ENGLISH} "NEXUS HUB is running. Close it and continue?"
LangString STUCK ${LANG_RUSSIAN} "Не удалось закрыть NEXUS HUB. Закройте программу сами (правый клик по значку возле часов, «Выход») и повторите."
LangString STUCK ${LANG_UZBEKCYR} "NEXUS HUB ёпилмади. Уни ўзингиз ёпинг (соат ёнидаги белгига ўнг тугма, «Чиқиш») ва қайтаринг."
LangString STUCK ${LANG_ENGLISH} "NEXUS HUB could not be closed. Close it yourself (right-click the icon by the clock, Quit) and try again."
LangString FAILED ${LANG_RUSSIAN} "Не все файлы удалось записать. Проверьте место на диске и запустите установку ещё раз."
LangString FAILED ${LANG_UZBEKCYR} "Файлларнинг ҳаммаси ёзилмади. Дискдаги жойни текширинг ва ўрнатишни қайта бошланг."
LangString FAILED ${LANG_ENGLISH} "Some files could not be written. Check the free disk space and run the setup again."
LangString OLDWIN ${LANG_RUSSIAN} "Нужна 64-разрядная Windows 10 или новее."
LangString OLDWIN ${LANG_UZBEKCYR} "64 разрядли Windows 10 ёки ундан янгиси керак."
LangString OLDWIN ${LANG_ENGLISH} "64-bit Windows 10 or newer is required."
LangString FORGET ${LANG_RUSSIAN} "Удалить также ваши настройки, профили и макросы?"
LangString FORGET ${LANG_UZBEKCYR} "Созламалар, профиллар ва макросларингиз ҳам ўчирилсинми?"
LangString FORGET ${LANG_ENGLISH} "Also delete your settings, profiles and macros?"

LangString WHERE ${LANG_RUSSIAN} "Выберите, куда установить NEXUS HUB. Нажмите «Обзор» и укажите папку на любом диске: внутри неё появится папка NEXUS HUB. Настройки сохранятся."
LangString WHERE ${LANG_UZBEKCYR} "NEXUS HUB қаерга ўрнатилишини танланг. Исталган дискдаги папкани кўрсатинг: унинг ичида NEXUS HUB папкаси пайдо бўлади. Созламалар сақланади."
LangString WHERE ${LANG_ENGLISH} "Choose where to install NEXUS HUB. Click Browse and pick a folder on any drive: a NEXUS HUB folder will be created inside it. Your settings are kept."
LangString NOWRITE ${LANG_RUSSIAN} "В эту папку нельзя записывать без прав администратора. Выберите другую, например на диске D."
LangString NOWRITE ${LANG_UZBEKCYR} "Бу папкага администратор ҳуқуқисиз ёзиб бўлмайди. Бошқасини танланг, масалан D дискида."
LangString NOWRITE ${LANG_ENGLISH} "This folder cannot be written to without administrator rights. Choose another one, for example on drive D."

!include x64.nsh
!include WinVer.nsh
Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "$(OLDWIN)" /SD IDOK
    Abort
  ${EndIf}
  !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd
Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
FunctionEnd
; Папка всегда заканчивается на NEXUS HUB: при удалении не пострадают чужие файлы.
Function dirLeave
  StrCpy $0 $INSTDIR 1 -1
  ${If} $0 == "\"
    StrCpy $INSTDIR $INSTDIR -1
  ${EndIf}
  ${GetFileName} "$INSTDIR" $0
  ${If} $0 != "${APP}"
    StrCpy $INSTDIR "$INSTDIR\${APP}"
  ${EndIf}
  ; Сразу проверяем, что в папку можно записать. Пустую пробную папку убираем.
  ClearErrors
  CreateDirectory "$INSTDIR"
  FileOpen $1 "$INSTDIR\nexus-check.tmp" w
  ${If} ${Errors}
    RMDir "$INSTDIR"
    MessageBox MB_ICONEXCLAMATION "$(NOWRITE)"
    Abort
  ${EndIf}
  FileClose $1
  Delete "$INSTDIR\nexus-check.tmp"
  RMDir "$INSTDIR"
FunctionEnd

!macro CLOSE un
Function ${un}running
  nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq ${APP}.exe" /NH | find /I "${APP}.exe"'
  Pop $0
  Pop $1
FunctionEnd
Function ${un}close
  Call ${un}running
  ${If} $0 == 0
    MessageBox MB_OKCANCEL|MB_ICONQUESTION "$(BUSY)" /SD IDOK IDOK +2
    Abort
    IfFileExists "$R8\${APP}.exe" 0 +2
      Exec '"$R8\${APP}.exe" --quit'
    StrCpy $2 0
    ${DoWhile} $2 < 16
      Sleep 500
      Call ${un}running
      ${If} $0 != 0
        ${ExitDo}
      ${EndIf}
      IntOp $2 $2 + 1
      ${If} $2 == 8
        nsExec::Exec 'taskkill /F /T /IM "${APP}.exe"'
        Pop $3
      ${EndIf}
    ${Loop}
    ${If} $0 == 0
      MessageBox MB_ICONSTOP "$(STUCK)" /SD IDOK
      Abort
    ${EndIf}
    Sleep 500
  ${EndIf}
FunctionEnd
!macroend
!insertmacro CLOSE ""
!insertmacro CLOSE "un."

; Программу поставили в другую папку: прежнюю копию убираем, автозапуск переводим на новую.
Function moveOld
  StrCpy $R9 $INSTDIR
  StrCpy $1 0
  ${Do}
    EnumRegValue $2 HKCU "${RUN}" $1
    ${If} $2 == ""
      ${ExitDo}
    ${EndIf}
    ReadRegStr $3 HKCU "${RUN}" $2
    StrLen $4 "$R8\${APP}.exe"
    StrCpy $5 $3 $4
    StrCpy $6 $3 $4 1
    ${If} $5 == "$R8\${APP}.exe"
      StrCpy $7 $3 "" $4
      WriteRegStr HKCU "${RUN}" $2 "$R9\${APP}.exe$7"
    ${ElseIf} $6 == "$R8\${APP}.exe"
      IntOp $4 $4 + 1
      StrCpy $7 $3 "" $4
      WriteRegStr HKCU "${RUN}" $2 '"$R9\${APP}.exe$7'
    ${EndIf}
    IntOp $1 $1 + 1
  ${Loop}
  StrCpy $INSTDIR $R8
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  !include files.nsh
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  StrCpy $INSTDIR $R9
FunctionEnd

Section
  ; Где стоит прежняя копия, если она есть.
  ReadRegStr $R8 HKCU "${KEY}" "InstallLocation"
  ${If} $R8 == ""
    StrCpy $R8 $INSTDIR
  ${EndIf}
  Call close
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources\app"
  ; Сразу после закрытия программы файл бывает занят (антивирус, накладка видеокарты): ждём и повторяем до 10 раз.
  SetOverwrite try
  StrCpy $4 0
again:
  ClearErrors
  File /r "stage\*.*"
  ${If} ${Errors}
  ${AndIf} $4 < 10
    IntOp $4 $4 + 1
    Sleep 1000
    Goto again
  ${EndIf}
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ${If} ${Errors}
    MessageBox MB_ICONSTOP "$(FAILED)" /SD IDOK
    Abort
  ${EndIf}
  ${If} $R8 != $INSTDIR
  ${AndIf} ${FileExists} "$R8\${APP}.exe"
    ; Та же папка под другим именем? Тогда ничего не трогаем.
    FileOpen $1 "$INSTDIR\nexus-check.tmp" w
    FileClose $1
    ${IfNot} ${FileExists} "$R8\nexus-check.tmp"
      Call moveOld
    ${EndIf}
    Delete "$INSTDIR\nexus-check.tmp"
  ${EndIf}
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${APP}.exe" "" "$INSTDIR\resources\app\icon.ico" 0
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${APP}.exe" "" "$INSTDIR\resources\app\icon.ico" 0
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${KEY}" "Publisher" "M3 Studio"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegStr HKCU "${KEY}" "URLInfoAbout" "https://github.com/mirazizovm007-star/nexus-hub"
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" "$0"
  ; Просим Windows сразу показать новые значки.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Uninstall"
  StrCpy $R8 $INSTDIR
  Call un.close
  ; Автозапуск: удаляем только записи, которые ведут на эту копию.
  StrCpy $1 0
  ${Do}
    EnumRegValue $2 HKCU "${RUN}" $1
    ${If} $2 == ""
      ${ExitDo}
    ${EndIf}
    ReadRegStr $3 HKCU "${RUN}" $2
    StrLen $4 "$INSTDIR\${APP}.exe"
    StrCpy $5 $3 $4
    StrCpy $6 $3 $4 1
    ${If} $5 == "$INSTDIR\${APP}.exe"
    ${OrIf} $6 == "$INSTDIR\${APP}.exe"
      DeleteRegValue HKCU "${RUN}" $2
    ${Else}
      IntOp $1 $1 + 1
    ${EndIf}
  ${Loop}
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  !include files.nsh
  Delete "$INSTDIR\Uninstall.exe"
  SetOutPath "$TEMP"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$DESKTOP\${APP}.lnk"
  DeleteRegKey HKCU "${KEY}"
  MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONQUESTION "$(FORGET)" /SD IDNO IDNO +2
    RMDir /r "$APPDATA\${APP}"
SectionEnd
