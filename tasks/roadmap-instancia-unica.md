# Roadmap — Instância única do app

Implementação: commits `77b5c8a` + `b5badc6` (guarda de boot; 1075 testes em `77b5c8a`, 1076 em `b5badc6`) (branch `feat/instancia-unica`, base master `9d26fb0`).
Resultado: **1076 testes** (1059 + 17, 67 arquivos); build e lint passaram.

## Motivo
O app grava JSON atômico em `userData`. Duas instâncias leem e gravam os mesmos
arquivos e a última a gravar sobrescreve a outra sem aviso. O auto-start aumenta
a chance: o app abre minimizado no login e um clique no atalho abria outra cópia.

## Decisões
1. **Segunda instância encerra em silêncio**, sem diálogo e sem tocar em disco.
   A primeira reage ao evento `second-instance`: minimizada → `restore()` +
   `focus()`; oculta → `show()` + `focus()`; visível → `focus()`; sem janela ou
   destruída (após o boot) → cria a janela de novo.
2. **`--iniciado-pelo-sistema`:** o handler usa o `argv` da segunda instância.
   Com a flag (início silencioso redundante) não faz nada. Clique manual não tem
   a flag e traz a janela, mesmo que a primeira tenha iniciado minimizada.
3. **Atualização:** nenhum retry. O instalador NSIS espera o processo antigo
   terminar antes de relançar e o lock é liberado com o processo.
4. **Dev/outros sistemas:** a trava só é pedida com `app.isPackaged` (o hot reload
   do `electron-vite` reinicia o main). Sem gate de plataforma.
5. **Ponto da trava:** no topo de `src/main/index.ts`. Se negada, `app.quit()` e
   `whenReady`/`activate`/`window-all-closed` não são registrados; nada de
   `migrarCadernos`, IPC, janela, `verificarNoBoot` ou `reconciliarNoBoot` roda.
6. **Pure vs. main:** `src/shared/instanciaUnica.ts` (`decidirAcaoSegundaInstancia`);
   `src/main/services/instanciaUnica.ts` (`iniciarInstanciaUnica`, usa Electron).
   Nenhum canal IPC, nada no preload ou renderer, nenhuma dependência nova.

## Coberto por testes
Lógica pura com entradas fixas; serviço do main com `electron` mockado: dev sem
trava, trava negada (quit, sem handler), trava obtida, janela minimizada/oculta/
visível/destruída/nula e argv com a flag.

## NÃO coberto
- Abrir de verdade duas vezes no app instalado (precisa de `npm run package`).
- Relançamento após "Reiniciar" do auto-update: se o processo antigo ainda
  estiver encerrando quando o novo pedir a trava, o novo sai e o usuário reabre
  pelo atalho. Não verificável sem duas versões instaláveis.
- Segunda instância que chega antes de a janela da primeira existir (poucos
  segundos de boot): o handler ignora (`bootConcluido` ainda falso), para nao
  duplicar a janela; a janela da primeira aparece sozinha.
- Foco pode apenas piscar na barra de tarefas (regras do Windows).
- Perfis/sessões distintas do Windows e pastas `userData` diferentes.

## Verificação manual
1. Instale o app (`npm run package`) e abra o Desenrola.
2. Abra de novo pelo atalho: nenhuma segunda janela surge; a existente vai para a frente.
3. Minimize a janela e repita: ela é restaurada.
4. Ative "Abrir ao ligar o computador", reinicie o Windows: o app abre minimizado;
   clique no atalho: a janela existente aparece, sem segunda instância.
5. (Opcional) Atualização com duas versões: após "Reiniciar", o app reabre.
