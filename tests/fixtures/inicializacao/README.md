# Fixture de getLoginItemSettings

`login-item-settings.win32.json` é a saída crua de
`app.getLoginItemSettings({ path, args: ["--iniciado-pelo-sistema"] })` no
Electron 44.7.2 real (Windows), com a entrada `Desenrola` já registrada na chave
Run. Repare: `args` vem `[]` e `openAtLogin` vem `false`, mesmo com o argumento
gravado no registro. Não reconstruir de memória; se o Electron mudar, recapturar.
