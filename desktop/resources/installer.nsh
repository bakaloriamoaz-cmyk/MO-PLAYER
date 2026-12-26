; Keep the uninstaller one click away in Windows Start > MO-PLAYER.
; electron-builder still performs its normal silent in-place upgrade when a
; newer Setup is run with the same appId/install scope.
!macro customInstall
  !ifdef MENU_FILENAME
    CreateDirectory "$SMPROGRAMS\${MENU_FILENAME}"
    CreateShortCut "$SMPROGRAMS\${MENU_FILENAME}\Uninstall MO-PLAYER.lnk" "$INSTDIR\${UNINSTALL_FILENAME}" "" "$INSTDIR\${UNINSTALL_FILENAME}" 0 "" "" "Uninstall MO-PLAYER"
    ClearErrors
  !endif
!macroend

!macro customUnInstall
  !ifdef MENU_FILENAME
    Delete "$SMPROGRAMS\${MENU_FILENAME}\Uninstall MO-PLAYER.lnk"
    RMDir "$SMPROGRAMS\${MENU_FILENAME}"
  !endif
!macroend
