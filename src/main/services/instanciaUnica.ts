import { app, type BrowserWindow } from "electron";
import { decidirAcaoSegundaInstancia } from "@shared/instanciaUnica";

export interface DepsInstanciaUnica {
  obterJanela: () => BrowserWindow | null;
  criarJanela: () => void;
  /** `false` enquanto o boot (IPC + primeira janela) nao terminou. */
  bootConcluido: () => boolean;
}

/**
 * Pede a trava de instância única. Devolve `false` (e encerra o app) quando
 * outra instância já está aberta; nesse caso o boot não deve prosseguir.
 * Fora do app empacotado não pede a trava (o hot reload do dev reinicia o main).
 */
export function iniciarInstanciaUnica(deps: DepsInstanciaUnica): boolean {
  if (!app.isPackaged) return true;
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return false;
  }
  app.on("second-instance", (_evento, argv) => {
    // Boot em andamento: a janela aparece sozinha; criar aqui duplicaria a janela.
    if (!deps.bootConcluido()) return;
    const janela = deps.obterJanela();
    const destruida = janela ? janela.isDestroyed() : false;
    const viva = janela !== null && !destruida;
    const acao = decidirAcaoSegundaInstancia(argv, {
      existe: janela !== null,
      destruida,
      minimizada: viva && janela.isMinimized(),
      visivel: viva && janela.isVisible(),
    });
    if (acao === "criar") {
      deps.criarJanela();
    } else if (viva) {
      if (acao === "restaurar") janela.restore();
      else if (acao === "mostrar") janela.show();
      if (acao !== "ignorar") janela.focus();
    }
  });
  return true;
}
