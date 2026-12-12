; Focus Sessions' additions to electron-builder's installer (electron-builder.json, nsis.include).
; scripts/installerTest.mjs tries all of it: `npm run test:installer`.
;
; The uninstaller asks whether to keep the person's data. Updates and silent uninstalls skip its
; pages, and both keep the data (a silent one deletes it only with --delete-app-data).

; Expanded in the uninstaller only, in place of its welcome page
!macro customUnWelcomePage
  !insertmacro MUI_UNPAGE_WELCOME

  Var deleteData
  Var deleteDataChoice

  UninstPage custom un.dataPage un.dataPageLeave

  Function un.dataPage
    !insertmacro MUI_HEADER_TEXT "Your focus history" "Choose what happens to your data on this PC."
    nsDialogs::Create 1018
    Pop $0
    ${if} $0 == error
      Abort
    ${endif}

    ${NSD_CreateRadioButton} 0 4u 100% 12u "&Keep my data"
    Pop $1
    ${NSD_AddStyle} $1 ${WS_GROUP}
    ${NSD_CreateLabel} 12u 17u -12u 20u "Your history, plans and settings are there if you install Focus Sessions again."
    Pop $0
    ${NSD_CreateRadioButton} 0 44u 100% 12u "&Delete my data"
    Pop $deleteDataChoice
    ${NSD_CreateLabel} 12u 57u -12u 30u "Deletes your history, plans, settings, backups and logs. This can't be undone. Files you exported stay where you saved them."
    Pop $0

    ; Keeping is the default, and Back then Next remembers the choice
    ${if} $deleteData == "1"
      ${NSD_Check} $deleteDataChoice
    ${else}
      ${NSD_Check} $1
    ${endif}

    GetDlgItem $0 $HWNDPARENT 1
    SendMessage $0 ${WM_SETTEXT} 0 "STR:$(^UninstallBtn)"
    nsDialogs::Show
  FunctionEnd

  Function un.dataPageLeave
    StrCpy $deleteData "0"
    ${NSD_GetState} $deleteDataChoice $0
    ${if} $0 == ${BST_CHECKED}
      StrCpy $deleteData "1"
    ${endif}
  FunctionEnd
!macroend

; Runs once the app is closed, before its files are removed
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ; Electron keeps data per person, even for an app installed for everyone
    ${if} $installMode == "all"
      SetShellVarContext current
    ${endif}

    ; The updater's downloads: a copy of the installer, of no use without the app
    RMDir /r "$LOCALAPPDATA\${APP_PACKAGE_NAME}-updater"

    ${if} $deleteData == "1"
    ${andIf} ${FileExists} "$APPDATA\${APP_PACKAGE_NAME}\*.*"
      ; Renamed first, which fails as a whole if a copy of the app (the portable one shares this
      ; data) has a file open, so it is never half deleted
      RMDir /r "$APPDATA\${APP_PACKAGE_NAME}-deleted"
      deleteDataTry:
      ClearErrors
      Rename "$APPDATA\${APP_PACKAGE_NAME}" "$APPDATA\${APP_PACKAGE_NAME}-deleted"
      ${if} ${Errors}
        MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Your data is in use, so it can't be deleted yet. Close Focus Sessions if it is still open, then try again.$\r$\n$\r$\nCancel keeps your data, in $APPDATA\${APP_PACKAGE_NAME}" /SD IDCANCEL IDRETRY deleteDataTry
      ${else}
        RMDir /r "$APPDATA\${APP_PACKAGE_NAME}-deleted"
      ${endif}
    ${endif}

    ${if} $installMode == "all"
      SetShellVarContext all
    ${endif}
  ${endif}
!macroend
