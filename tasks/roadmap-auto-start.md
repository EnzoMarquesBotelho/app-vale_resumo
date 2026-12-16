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

## Verificação manual (a fazer pelo usuário)

1. `npm run package` e instalar o `.exe` gerado em `release/`.
2. Abrir o app e ligar **"Abrir o Desenrola ao ligar o computador"**.
3. Abrir o Gerenciador de Tarefas > aba **Inicializar**: deve existir
   "Desenrola", status Habilitado.
4. Reiniciar o Windows ou sair e entrar na conta: o app deve abrir minimizado
   na barra de tarefas, sem tomar o foco.
5. Desligar o interruptor: a entrada some (ou fica desabilitada) na aba
   Inicializar.
6. Ligar de novo, desabilitar pela aba Inicializar, reabrir o app: o interruptor
   deve aparecer desligado.
7. Desinstalar o app: a entrada "Desenrola" não deve mais aparecer em Inicializar.
