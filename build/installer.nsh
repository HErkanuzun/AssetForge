; SPDX-License-Identifier: AGPL-3.0-only
; AssetForge kurulum sihirbazı özelleştirmeleri. electron-builder bu dosyayı NSIS betiğinin başına ekler
; (build/installer.nsh). Görseller: build/installerSidebar.bmp, installerHeader.bmp, uninstallerSidebar.bmp
; ve onları üreten scripts/installer-art.
;
; Sayfalar: Karşılama → Lisans → Kurulum türü → Klasör → Seçenekler (kısayollar) → Kurulum → Bitiş
;
; Bu bilgisayarda AssetForge zaten kuruluysa (kurulum elle açıldığında): karşılama sayfası "güncelleme" sayfasına
; döner (kurulu ve yeni sürüm, Güncelle düğmesi) ve doğrudan kuruluma geçer; lisans, kurulum türü, klasör ve
; seçenekler atlanır, mevcut klasör ve kısayollar korunur. Aynı sürüm kuruluysa "Yeniden kur", daha yenisi
; kuruluysa önce uyarı. electron-updater'ın sessiz güncellemesi (--updated) bu akışa hiç girmez.

!include nsDialogs.nsh
!include LogicLib.nsh
!include WordFunc.nsh

; Uygulamanın renkleri: başlık şeridi, karşılama ve bitiş sayfaları koyu temada
!define MUI_BGCOLOR "0B0D13"
!define MUI_TEXTCOLOR "EEF0F5"
!define MUI_HEADER_TRANSPARENT_TEXT
!define MUI_ABORTWARNING
!define MUI_UNABORTWARNING

!ifndef BUILD_UNINSTALLER
  Var afDesktop
  Var afDesktopBox
  ; Kurulu sürüm, kısa yol (update | repair | downgrade, boşsa ilk kurulum) ve sayfa metinleri
  Var afOldVer
  Var afMode
  Var afWelTitle
  Var afWelText
  Var afFinTitle
  Var afFinText
  ; Güncellemeden önce masaüstü kısayolu var mıydı (yoksa güncelleme onu yeniden oluşturmasın)
  Var afHadDesktop
!endif

; Metinler: Türkçe (1055) ve İngilizce (1033); Windows diline göre seçilir
!macro customHeader
  !ifndef BUILD_UNINSTALLER
    LangString afWelcomeTitle 1055 "AssetForge kurulumuna hoş geldin"
    LangString afWelcomeTitle 1033 "Welcome to AssetForge"
    LangString afWelcomeText 1055 "AssetForge; 3D model, doku, ses ve animasyon üretimini tek bir atölyede toplar ve sonuçları doğrudan Unreal Engine'e aktarır.$\r$\n$\r$\nKurulum yaklaşık 400 MB yer kaplar. Yapay zekâ servisleri kendi hesabınla çalışır; anahtarlarını kurulumdan sonra Ayarlar → Hesaplar ve API'den tek tıkla bağlayabilirsin.$\r$\n$\r$\nDevam etmek için İleri'ye tıkla."
    LangString afWelcomeText 1033 "AssetForge brings 3D model, texture, sound and animation generation into one studio and sends the results straight to Unreal Engine.$\r$\n$\r$\nThe app needs about 400 MB. AI services run with your own accounts; connect them after setup in Settings → Accounts and API.$\r$\n$\r$\nClick Next to continue."
    LangString afOptTitle 1055 "Kurulum seçenekleri"
    LangString afOptTitle 1033 "Setup options"
    LangString afOptSub 1055 "AssetForge'a nereden ulaşmak istediğini seç."
    LangString afOptSub 1033 "Choose where you want to open AssetForge from."
    LangString afOptDesktop 1055 "Masaüstüne kısayol ekle"
    LangString afOptDesktop 1033 "Add a desktop shortcut"
    LangString afOptStart 1055 "Başlat menüsüne eklenir (Windows aramasında da çıkar)."
    LangString afOptStart 1033 "It is added to the Start menu (and shows up in Windows search)."
    LangString afOptTaskbar 1055 "Görev çubuğuna sabitlemek için: AssetForge açıkken görev çubuğundaki simgesine sağ tıklayıp “Görev çubuğuna sabitle”yi seç. Windows, kurulum programlarının uygulamaları görev çubuğuna kendiliğinden sabitlemesine izin vermez. Sabitledikten sonra simgeye sağ tıklayınca Atölye, Kütüphane, Animasyon ve Ayarlar'a doğrudan gidebilirsin."
    LangString afOptTaskbar 1033 "To pin it to the taskbar: while AssetForge is open, right-click its taskbar icon and choose “Pin to taskbar”. Windows does not let installers pin apps by themselves. Once pinned, right-click the icon to jump straight to the Studio, Library, Animation or Settings."
    LangString afFinishTitle 1055 "AssetForge hazır"
    LangString afFinishTitle 1033 "AssetForge is ready"
    LangString afFinishText 1055 "Kurulum tamamlandı.$\r$\n$\r$\nİlk açılışta Ayarlar → Hesaplar ve API'den Claude, Meshy ve ElevenLabs hesaplarını bağla. Animasyon için Ayarlar → Animasyon'dan Kimodo kurulumunu başlatabilirsin.$\r$\n$\r$\nİpucu: Uygulama açıkken görev çubuğundaki simgeye sağ tıklayıp “Görev çubuğuna sabitle”yi seç."
    LangString afFinishText 1033 "Setup is complete.$\r$\n$\r$\nOn first launch, connect your Claude, Meshy and ElevenLabs accounts in Settings → Accounts and API. For animation, start the Kimodo setup in Settings → Animation.$\r$\n$\r$\nTip: while the app is open, right-click its taskbar icon and choose “Pin to taskbar”."
    LangString afUpTitle 1055 "AssetForge güncellemesi"
    LangString afUpTitle 1033 "AssetForge update"
    LangString afUpText 1055 "Bu bilgisayarda AssetForge $afOldVer kurulu. Bu kurulum onu ${VERSION} sürümüne günceller.$\r$\n$\r$\nProjelerin, ayarların, API anahtarların ve kısayolların olduğu gibi kalır; kurulum klasörü değişmez. AssetForge açıksa kurulum kapatmanı ister.$\r$\n$\r$\nGüncellemek için Güncelle'ye tıkla."
    LangString afUpText 1033 "AssetForge $afOldVer is installed on this computer. This setup updates it to version ${VERSION}.$\r$\n$\r$\nYour projects, settings, API keys and shortcuts stay as they are, and the install folder does not change. If AssetForge is open, setup asks you to close it.$\r$\n$\r$\nClick Update to continue."
    LangString afUpBtn 1055 "Güncelle"
    LangString afUpBtn 1033 "Update"
    LangString afRepTitle 1055 "AssetForge zaten kurulu"
    LangString afRepTitle 1033 "AssetForge is already installed"
    LangString afRepText 1055 "AssetForge ${VERSION} bu bilgisayarda zaten kurulu.$\r$\n$\r$\nYeniden kurarsan uygulama dosyaları baştan yazılır (bozulmuş bir kurulumu onarmak için). Projelerin, ayarların ve anahtarların kalır.$\r$\n$\r$\nGerek yoksa Vazgeç'e tıkla."
    LangString afRepText 1033 "AssetForge ${VERSION} is already installed on this computer.$\r$\n$\r$\nReinstalling writes the app files again (to repair a broken install). Your projects, settings and keys stay.$\r$\n$\r$\nIf you do not need that, click Cancel."
    LangString afRepBtn 1055 "Yeniden kur"
    LangString afRepBtn 1033 "Reinstall"
    LangString afDownAsk 1055 "Bu bilgisayarda daha yeni bir AssetForge ($afOldVer) kurulu. Bu kurulum onun yerine eski ${VERSION} sürümünü kurar.$\r$\n$\r$\nProjelerin ve ayarların kalır, ama yeni sürümde kaydedilen bazı ayarlar eski sürümde görünmeyebilir. Devam edilsin mi?"
    LangString afDownAsk 1033 "A newer AssetForge ($afOldVer) is installed on this computer. This setup installs the older version ${VERSION} in its place.$\r$\n$\r$\nYour projects and settings stay, but some settings saved by the newer version may not show in the older one. Continue?"
    LangString afDownTitle 1055 "Eski sürüme dönüş"
    LangString afDownTitle 1033 "Going back to an older version"
    LangString afDownText 1055 "AssetForge $afOldVer yerine ${VERSION} sürümü kurulacak. Projelerin, ayarların ve kısayolların kalır.$\r$\n$\r$\nDevam etmek için Kur'a tıkla."
    LangString afDownText 1033 "AssetForge ${VERSION} will be installed in place of $afOldVer. Your projects, settings and shortcuts stay.$\r$\n$\r$\nClick Install to continue."
    LangString afDownBtn 1055 "Kur"
    LangString afDownBtn 1033 "Install"
    LangString afUpDoneTitle 1055 "AssetForge güncellendi"
    LangString afUpDoneTitle 1033 "AssetForge is updated"
    LangString afUpDoneText 1055 "AssetForge ${VERSION} kuruldu. Projelerin, ayarların ve anahtarların yerinde.$\r$\n$\r$\nBundan sonraki sürümler uygulamanın içinden kendiliğinden iner ve kapanışta kurulur (Ayarlar → Hakkında → Güncellemeler)."
    LangString afUpDoneText 1033 "AssetForge ${VERSION} is installed. Your projects, settings and keys are where you left them.$\r$\n$\r$\nFuture versions download inside the app by themselves and install when you close it (Settings → About → Updates)."
  !else
    LangString afUnData 1055 "AssetForge'un ayarlarını, şifreli API anahtarlarını ve günlüklerini de silmek ister misin?$\r$\n$\r$\nVarsayılan klasördeyse Kimodo modelleri (~25 GB) de silinir. Proje klasörlerin ve ürettiğin asset'ler silinmez.$\r$\n$\r$\nUygulamayı daha sonra yeniden kuracaksan Hayır'ı seç."
    LangString afUnData 1033 "Also delete AssetForge's settings, encrypted API keys and logs?$\r$\n$\r$\nIf they are in the default folder, Kimodo models (~25 GB) are deleted too. Your project folders and generated assets are not deleted.$\r$\n$\r$\nChoose No if you plan to install the app again."
  !endif
!macroend

!ifndef BUILD_UNINSTALLER

  ; .onInit'te, initMultiUser'dan sonra: önceki kurulumu ($INSTDIR ve kurulum türü oradan gelir) ve sürümünü bul
  !macro customInit
    StrCpy $afMode ""
    StrCpy $afOldVer ""
    StrCpy $afWelTitle "$(afWelcomeTitle)"
    StrCpy $afWelText "$(afWelcomeText)"
    StrCpy $afFinTitle "$(afFinishTitle)"
    StrCpy $afFinText "$(afFinishText)"
    ${ifNot} ${isUpdated}
    ${andIfNot} ${Silent}
      ${if} $hasPerUserInstallation == "1"
        ReadRegStr $afOldVer HKCU "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
      ${elseIf} $hasPerMachineInstallation == "1"
      ${andIf} ${UAC_IsAdmin}
        ; Tüm kullanıcılar için kurulu: kısa yol yalnızca yönetici olarak açıldıysa (yoksa kurulum türü sayfası yükseltir)
        ReadRegStr $afOldVer HKLM "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
      ${endIf}
    ${endIf}
    ${if} $afOldVer != ""
      ${VersionCompare} "${VERSION}" "$afOldVer" $R0
      ${if} $R0 == "1"
        StrCpy $afMode "update"
        StrCpy $afWelTitle "$(afUpTitle)"
        StrCpy $afWelText "$(afUpText)"
      ${elseIf} $R0 == "0"
        StrCpy $afMode "repair"
        StrCpy $afWelTitle "$(afRepTitle)"
        StrCpy $afWelText "$(afRepText)"
      ${else}
        MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "$(afDownAsk)" IDYES afDownOk
        Quit
        afDownOk:
        StrCpy $afMode "downgrade"
        StrCpy $afWelTitle "$(afDownTitle)"
        StrCpy $afWelText "$(afDownText)"
      ${endIf}
      StrCpy $afFinTitle "$(afUpDoneTitle)"
      StrCpy $afFinText "$(afUpDoneText)"
      StrCpy $afHadDesktop "0"
      ${if} ${FileExists} "$DESKTOP\${SHORTCUT_NAME}.lnk"
        StrCpy $afHadDesktop "1"
      ${endIf}
    ${endIf}
  !macroend

  !macro customWelcomePage
    !define MUI_WELCOMEPAGE_TITLE "$afWelTitle"
    !define MUI_WELCOMEPAGE_TITLE_3LINES
    !define MUI_WELCOMEPAGE_TEXT "$afWelText"
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW afWelcomeShow
    !define MUI_PAGE_CUSTOMFUNCTION_LEAVE afWelcomeLeave
    !insertmacro skipPageIfUpdated
    !insertmacro MUI_PAGE_WELCOME

    ; Güncellemede İleri düğmesi "Güncelle" / "Yeniden kur" / "Kur" olur
    Function afWelcomeShow
      GetDlgItem $0 $HWNDPARENT 1
      ${if} $afMode == "update"
        SendMessage $0 ${WM_SETTEXT} 0 "STR:$(afUpBtn)"
      ${elseIf} $afMode == "repair"
        SendMessage $0 ${WM_SETTEXT} 0 "STR:$(afRepBtn)"
      ${elseIf} $afMode == "downgrade"
        SendMessage $0 ${WM_SETTEXT} 0 "STR:$(afDownBtn)"
      ${endIf}
    FunctionEnd

    ; Güncellemede lisans, kurulum türü, klasör ve seçenek sayfalarını atlayıp doğrudan kuruluma geç.
    ; 0x408 (WM_NOTIFY_OUTER_NEXT) sayfa sayısı kadar ileri götürür; atlanan sayfaların işlevleri çalışmaz, hedef
    ; sayfanın (kurulum) ön işlevi çalışır. Ardından Abort: normal "İleri" adımı ayrıca yürümesin.
    ; Karşılama → [Lisans, Kurulum türü, Klasör, Seçenekler] → Kurulum: 5 sayfa ileri.
    Function afWelcomeLeave
      ${if} $afMode != ""
        SendMessage $HWNDPARENT 0x408 5 ""
        Abort
      ${endIf}
    FunctionEnd
  !macroend

  ; Klasör seçiminden sonra: kısayol seçenekleri
  ; Fonksiyonlar makro içinde: bu dosya MUI2/common.nsh'den önce dahil edilir, makro ise sayfalar tanımlanırken açılır
  !macro customPageAfterChangeDir
    Page custom afOptionsShow afOptionsLeave
    Function afOptionsShow
      ${if} ${isUpdated}
        Abort
      ${endif}
      ${if} $afDesktop == ""
        StrCpy $afDesktop ${BST_CHECKED}
      ${endif}
      !insertmacro MUI_HEADER_TEXT "$(afOptTitle)" "$(afOptSub)"
      nsDialogs::Create 1018
      Pop $0
      ${if} $0 == error
        Abort
      ${endif}

      ${NSD_CreateCheckbox} 0 6u 100% 12u "$(afOptDesktop)"
      Pop $afDesktopBox
      ${NSD_SetState} $afDesktopBox $afDesktop

      ${NSD_CreateLabel} 12u 24u -12u 12u "$(afOptStart)"
      Pop $0

      ${NSD_CreateHLine} 0 46u 100% 1u ""
      Pop $0

      ${NSD_CreateLabel} 0 56u 100% 60u "$(afOptTaskbar)"
      Pop $0

      nsDialogs::Show
    FunctionEnd

    Function afOptionsLeave
      ${NSD_GetState} $afDesktopBox $afDesktop
    FunctionEnd
  !macroend

  ; Bitiş sayfası: kendi başlığı ve ipuçlarıyla (uygulamayı başlat kutusu korunur)
  !macro customFinishPage
    Function StartApp
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd

    !define MUI_FINISHPAGE_TITLE "$afFinTitle"
    !define MUI_FINISHPAGE_TITLE_3LINES
    !define MUI_FINISHPAGE_TEXT "$afFinText"
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
    !insertmacro MUI_PAGE_FINISH
  !macroend

  ; Masaüstü kısayolunu electron-builder oluşturur (doğru AppUserModelID ile); istenmediyse kaldır.
  ; Elle açılan güncellemede seçenek sayfası yok: güncellemeden önce kısayol yoksa yine olmasın.
  !macro customInstall
    ${ifNot} ${isUpdated}
      ${if} $afMode == ""
      ${andIf} $afDesktop == ${BST_UNCHECKED}
        WinShell::UninstShortcut "$newDesktopLink"
        Delete "$newDesktopLink"
      ${elseIf} $afMode != ""
      ${andIf} $afHadDesktop == "0"
        WinShell::UninstShortcut "$newDesktopLink"
        Delete "$newDesktopLink"
      ${endIf}
    ${endif}
  !macroend

!else

  ; Kaldırırken kullanıcı verisini silmeyi sor (güncellemede ve sessiz kaldırmada sorma)
  !macro customUnInstall
    ${ifNot} ${isUpdated}
    ${andIfNot} ${Silent}
      MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(afUnData)" IDNO afKeepData
      SetShellVarContext current
      RMDir /r "$APPDATA\AssetForge"
      afKeepData:
    ${endif}
  !macroend

!endif
