!ifndef BUILD_UNINSTALLER
  Var /GLOBAL RkDesktopCheckbox
  Var /GLOBAL RkWantDesktopShortcut
  Var /GLOBAL RkOptionsPage

  !macro customInit
    StrCpy $RkWantDesktopShortcut "1"
  !macroend

  !macro customPageAfterChangeDir
    PageEx custom
      PageCallbacks RkOptionsPageCreate RkOptionsPageLeave
      Caption " "
    PageExEnd

    Function RkOptionsPageCreate
      ${If} ${isUpdated}
        Abort
      ${EndIf}

      ${If} $LANGUAGE == 1055
        !insertmacro MUI_HEADER_TEXT "Ek Kurulum Seçenekleri" "Kısayol ve kurulum tercihlerini belirleyin."
      ${Else}
        !insertmacro MUI_HEADER_TEXT "Additional Setup Options" "Choose shortcut preferences for RK Screen."
      ${EndIf}

      nsDialogs::Create 1018
      Pop $RkOptionsPage
      ${If} $RkOptionsPage == error
        Abort
      ${EndIf}

      ${If} $LANGUAGE == 1055
        ${NSD_CreateLabel} 0u 0u 300u 24u "Kurulum tamamlandığında masaüstünüzde hızlı başlatma kısayolu oluşturulup oluşturulmayacağını seçebilirsiniz:"
      ${Else}
        ${NSD_CreateLabel} 0u 0u 300u 24u "Choose whether to place a quick launch shortcut on your desktop:"
      ${EndIf}
      Pop $R0

      ${If} $LANGUAGE == 1055
        ${NSD_CreateCheckbox} 8u 34u 280u 16u "Masaüstünde RK Screen kısayolu oluştur"
      ${Else}
        ${NSD_CreateCheckbox} 8u 34u 280u 16u "Create a RK Screen desktop shortcut"
      ${EndIf}
      Pop $RkDesktopCheckbox

      ${If} $RkWantDesktopShortcut == "1"
        ${NSD_Check} $RkDesktopCheckbox
      ${EndIf}

      ${If} $LANGUAGE == 1055
        ${NSD_CreateLabel} 0u 64u 300u 40u "Not: Başlat Menüsü kısayolu otomatik eklenir. Kurulum sonunda RK Screen uygulamasını hemen başlatmayı seçebilirsiniz."
      ${Else}
        ${NSD_CreateLabel} 0u 64u 300u 40u "Note: A Start Menu shortcut is added automatically. You can launch RK Screen on the final wizard screen."
      ${EndIf}
      Pop $R0

      nsDialogs::Show
    FunctionEnd

    Function RkOptionsPageLeave
      ${NSD_GetState} $RkDesktopCheckbox $0
      ${If} $0 == ${BST_CHECKED}
        StrCpy $RkWantDesktopShortcut "1"
      ${Else}
        StrCpy $RkWantDesktopShortcut "0"
      ${EndIf}
    FunctionEnd
  !macroend

  !macro customInstall
    ${If} $RkWantDesktopShortcut != "1"
      ${AndIfNot} ${isUpdated}
        Delete "$newDesktopLink"
        System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
    ${EndIf}
  !macroend
!endif
