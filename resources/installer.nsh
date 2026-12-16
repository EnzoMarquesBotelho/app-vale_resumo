; Include do instalador NSIS (ligado por `nsis.include` em electron-builder.yml).
; Na DESINSTALAÇÃO (não na atualização) remove a entrada "Desenrola" de
; inicialização do Windows, para o app não ficar órfão no login.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Desenrola"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Desenrola"
  ${endIf}
!macroend