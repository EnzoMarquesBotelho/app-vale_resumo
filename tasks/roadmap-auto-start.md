# Roadmap — Abrir o Desenrola ao ligar o computador (auto-start)

Implementação: commit `54a763c` (branch `feat/auto-start`, base master `01fa440`).
Design completo: `.agents/tasks/auto-start/design.md`.
Resultado: **1059 testes** (1015 + 44, 65 arquivos); build, lint e
`npm run package` passaram.

## Decisões

1. **Padrão desligado.** Sem arquivo de preferência, nada é registrado. O app
   nunca liga a opção sozinho, nem ao atualizar.
2. **Início pelo sistema abre minimizado, sem roubar o foco.** O registro usa o
   argumento `--iniciado-pelo-sistema`; com ele a janela faz `showInactive()` e
   `minimize()`. Início manual segue como antes. Abrir visível invadiria o login;
   abrir oculta deixaria o aluno sem como achar a janela (não há bandeja).
3. **Fonte da verdade.** O Windows manda para EXIBIR; o arquivo
   `configuracoes/inicializacao.json` guarda a intenção e permite auto-reparo.
   Se o aluno desativa em Gerenciador de Tarefas > Inicializar, o app respeita e
   nunca reativa. Entrada ausente ou com caminho diferente é regravada no boot.
   Lógica pura em `src/shared/inicializacao.ts` (`reconciliar`).
4. **Interface.** Interruptor `role="switch"` no rodapé da barra lateral, com
   texto de ajuda e mensagem de erro em `role="alert"`.
5. **Dev e outros sistemas.** O controle aparece desativado e o serviço não
   chama as APIs de login (evita registrar o `electron.exe` do `node_modules`).
6. **Desinstalação.** `resources/installer.nsh` (`nsis.include`) apaga a entrada
   em `Run` e `StartupApproved\Run`, exceto durante atualização.
7. **Falhas.** Erro ao gravar no sistema: não salva a preferência e mostra
   mensagem. Falha ao ler ou ao salvar o arquivo: só `console.warn`. O boot
   nunca lança nem atrasa a janela.

## Coberto

- Testes unitários com Electron mockado: regras de disponibilidade, a tabela de
  reconciliação, detecção do argumento, armazenamento (ausente, corrompido,
  round-trip, sem `.tmp`), serviço e canais IPC.
- Atualização pelo electron-updater e reinstalação em outra pasta (reparo no boot).
- O script NSIS compila (`npm run package`).

## NÃO coberto / não verificado

- Comportamento real no Windows: login, Gerenciador de Tarefas e desinstalador
  só se confirmam com o `.exe` instalado. Nenhum desses foi executado.
- A UI do interruptor não tem teste de componente (o projeto não tem essa
  infraestrutura); verificação manual.
- Desinstalação por outro meio que não o desinstalador (pasta apagada à mão)
  deixa entrada órfã. Mover a pasta à mão, instalação por máquina (administrador),
  Linux e macOS ficam fora.
- Sem bandeja nem notificação nativa: com o app minimizado, os lembretes só
  aparecem quando a janela é aberta.

## Correção pós-entrega

Commit de implementação: `cd49296` (branch `fix/auto-start-launchitems`, base
master `09b24d1`). Design: `.agents/tasks/fix-auto-start/design.md`.
**1099 testes** (67 arquivos; +23 sobre os 1076), conferidos com `npm test` no
worktree; build e lint passaram.

**Sintoma:** o interruptor não ligava, nem no `.exe`. Mostrava a mensagem de
erro e voltava a desligado, embora a entrada já tivesse sido gravada no Windows.

**Causa real:** o `app.getLoginItemSettings()` do Electron 44.7.2 no Windows
devolve cada item de `launchItems` com `args: []`, mesmo quando o registro foi
feito com `--iniciado-pelo-sistema`. O `montarSnapshot` exigia
`args === ["--iniciado-pelo-sistema"]`, então `caminhoConfere` era sempre
`false`, o estado efetivo divergia do pedido e o serviço devolvia erro sem
salvar a preferência. Os testes antigos passavam porque o mock usava o formato
que o design original supunha (`args` preenchido), não o real.

**O que mudou:**
- `montarSnapshot` julga só por nome (sem diferenciar caixa), caminho
  normalizado e `enabled`. `args` e `openAtLogin` não são mais lidos. Itens de
  `scope` `"machine"` são ignorados (o app só remove a entrada de HKCU).
- `lerSnapshot` consulta com `{ path: process.execPath }`.
- `gravarNoSistema(true)` envia `enabled: true`, inclusive no reparo do boot.
- `definirAtivo`: se a releitura diverge ao ligar, desfaz o que gravou; a
  preferência salva é o estado observado; se o `set` lança mas a releitura
  confirma, conta como sucesso.
- Testes usam uma fixture capturada do Electron 44.7.2 real e um fake fiel
  (`tests/helpers/fakeLoginItems.ts`). As regressões falham no código antigo
  (conferido com stash de `src`).
- UI, IPC, preload, storage e tipos não mudaram. O README não precisou mudar.

**Provado no Windows real** (`electron.exe` do repo, script em `%TEMP%`, entrada
temporária `Desenrola-teste-<id>`): antes `{existe:false}`; após gravar,
`launchItems` com `[{args:[], scope:"user", enabled:true}]`, `openAtLogin`
`false`, snapshot `{existe, caminhoConfere, habilitado:true}` e estado efetivo
confirmado; após remover, `{existe:false}`. A chave `Run` foi lida: a entrada
temporária sumiu e a entrada `Desenrola` original ficou intacta. Temporários
apagados.

**Provado na máquina do usuário** (saída crua do Electron 44.7.2, registrada no
design): com a entrada `Desenrola` em `Run`, a consulta com `path` (ou `path` e
`args: []`) devolve o item com `args: []`, `scope: "user"`, `enabled: true`,
`executableWillLaunchAtLogin: true`, `openAtLogin: false` e sem campo `status`.
Consultado sem `path` a partir de outro executável (`electron.exe` de
desenvolvimento), `launchItems` vem `[]`.

**Continua ASSUMIDO (não provado):**
- Clique real no interruptor no app empacotado/instalado.
- Reinício ou logoff/logon: que o app de fato abre minimizado, sem foco.
- Gerenciador de Tarefas: desabilitar e religar a entrada, e como o Windows
  reflete isso em `enabled` (`StartupApproved`).
- Entrada do mesmo nome apontando para outro `.exe` (reinstalação em outra
  pasta) e o reparo do boot com esse caso, só coberto por fake.
- Desinstalador removendo a entrada (script NSIS só compila).
- `tsc -p tsconfig.web.json` já tinha erros em outros arquivos antes desta
  correção; nenhum nos arquivos alterados.
- Continuam fora: Linux/macOS, instalação por máquina, bandeja e notificações.

## Verificação manual (a fazer pelo usuário)

Passos 1 a 7 valem para o app instalado; os passos 8 e 9 foram acrescentados
pela correção.

1. `npm run package` e instalar o `.exe` gerado em `release/`.
2. Abrir o app e ligar **"Abrir o Desenrola ao ligar o computador"**. O
   interruptor deve ficar ligado, sem mensagem de erro (era o defeito).
3. Abrir o Gerenciador de Tarefas > aba **Inicializar**: deve existir
   "Desenrola", status Habilitado.
4. Reiniciar o Windows ou sair e entrar na conta: o app deve abrir minimizado
   na barra de tarefas, sem tomar o foco.
5. Desligar o interruptor: a entrada some (ou fica desabilitada) na aba
   Inicializar.
6. Ligar de novo, desabilitar pela aba Inicializar, reabrir o app: o interruptor
   deve aparecer desligado.
7. Desinstalar o app: a entrada "Desenrola" não deve mais aparecer em Inicializar.
8. Após ligar (passo 2), fechar e reabrir o app: o interruptor continua ligado.
9. Com o interruptor ligado, mover/reinstalar o app em outra pasta e abrir: a
   entrada deve apontar para o novo caminho e o interruptor seguir ligado.
