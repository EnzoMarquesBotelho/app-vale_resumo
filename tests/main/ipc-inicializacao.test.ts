import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IpcMainInvokeEvent } from "electron";
import { ARG_INICIO_SISTEMA, NOME_ENTRADA } from "@shared/inicializacao";
import { IPC_CHANNELS } from "@shared/ipc";

/**
 * Cadeia IPC da opção "abrir ao ligar o computador": handlers registrados,
 * serviço real (import dinâmico) e `app` do Electron mockado.
 */
let items: { name: string; path: string; args: string[]; enabled: boolean }[] = [];
const setLoginItemSettings = vi.fn();
const registered = new Map<
  string,
  (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
>();

vi.mock("../../src/main/services/inicializacaoStorage.js", () => {
  let salvo = false;
  return {
    carregarInicializacao: async () => salvo,
    salvarInicializacao: async (v: boolean) => {
      salvo = v;
    },
  };
});

vi.mock("electron", () => ({
  ipcMain: {
    handle: (
      channel: string,
      handler: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown,
    ) => {
      registered.set(channel, handler);
    },
  },
  app: {
    isPackaged: true,
    getPath: () => "",
    setLoginItemSettings: (...a: unknown[]) => setLoginItemSettings(...a),
    getLoginItemSettings: () => ({ launchItems: items }),
  },
}));

async function invocar(canal: string, ...args: unknown[]): Promise<unknown> {
  const handler = registered.get(canal);
  if (!handler) throw new Error(`handler não registrado: ${canal}`);
  return handler({} as IpcMainInvokeEvent, ...args);
}

beforeEach(async () => {
  registered.clear();
  items = [];
  setLoginItemSettings.mockReset();
  vi.spyOn(process, "platform", "get").mockReturnValue("win32");
  const { salvarInicializacao } = await import("../../src/main/services/inicializacaoStorage.js");
  await salvarInicializacao(false);
  vi.resetModules();
  const { registerIpcHandlers } = await import("../../src/main/ipc/index.js");
  registerIpcHandlers();
});

describe("IPC inicialização", () => {
  it("registra os dois canais", () => {
    expect(registered.has(IPC_CHANNELS.inicializacao.obter)).toBe(true);
    expect(registered.has(IPC_CHANNELS.inicializacao.definir)).toBe(true);
  });
  it("obter devolve o estado (desligado por padrão)", async () => {
    expect(await invocar(IPC_CHANNELS.inicializacao.obter)).toEqual({
      disponivel: true,
      motivo: null,
      ativo: false,
    });
  });
  it("definir(true) registra no sistema e devolve ligado", async () => {
    setLoginItemSettings.mockImplementation(() => {
      items = [
        {
          name: NOME_ENTRADA,
          path: process.execPath,
          args: [ARG_INICIO_SISTEMA],
          enabled: true,
        },
      ];
    });
    const r = await invocar(IPC_CHANNELS.inicializacao.definir, true);
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: true });
    expect(setLoginItemSettings).toHaveBeenCalledTimes(1);
  });
  it("definir com valor não booleano não altera nada", async () => {
    const r = await invocar(IPC_CHANNELS.inicializacao.definir, "true");
    expect(setLoginItemSettings).not.toHaveBeenCalled();
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: false });
  });
});