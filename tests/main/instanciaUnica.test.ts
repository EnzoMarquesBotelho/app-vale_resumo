import { beforeEach, describe, expect, it, vi } from "vitest";
import { ARG_INICIO_SISTEMA } from "@shared/inicializacao";

let packaged = true;
let lock = true;
const requestSingleInstanceLock = vi.fn(() => lock);
const quit = vi.fn();
const on = vi.fn();

vi.mock("electron", () => ({
  app: {
    get isPackaged() {
      return packaged;
    },
    requestSingleInstanceLock: () => requestSingleInstanceLock(),
    quit: () => quit(),
    on: (...a: unknown[]) => on(...a),
  },
}));

import { iniciarInstanciaUnica } from "../../src/main/services/instanciaUnica.js";

function janelaFalsa(o: { min?: boolean; vis?: boolean; destroyed?: boolean } = {}) {
  return {
    isDestroyed: () => o.destroyed ?? false,
    isMinimized: () => o.min ?? false,
    isVisible: () => o.vis ?? true,
    restore: vi.fn(),
    show: vi.fn(),
    focus: vi.fn(),
  };
}

function registrar(janela: ReturnType<typeof janelaFalsa> | null, boot = true) {
  const criarJanela = vi.fn();
  const ok = iniciarInstanciaUnica({
    obterJanela: () => janela as never,
    criarJanela,
    bootConcluido: () => boot,
  });
  const handler = on.mock.calls[0]?.[1] as
    | ((e: unknown, argv: string[]) => void)
    | undefined;
  return { ok, criarJanela, handler };
}

beforeEach(() => {
  packaged = true;
  lock = true;
  vi.clearAllMocks();
});

describe("iniciarInstanciaUnica", () => {
  it("em dev não pede a trava e segue", () => {
    packaged = false;
    const { ok, handler } = registrar(null);
    expect(ok).toBe(true);
    expect(requestSingleInstanceLock).not.toHaveBeenCalled();
    expect(handler).toBeUndefined();
  });

  it("trava negada encerra e não registra handler", () => {
    lock = false;
    const { ok, handler } = registrar(null);
    expect(ok).toBe(false);
    expect(quit).toHaveBeenCalledOnce();
    expect(handler).toBeUndefined();
  });

  it("trava obtida segue e registra second-instance", () => {
    const { ok } = registrar(null);
    expect(ok).toBe(true);
    expect(quit).not.toHaveBeenCalled();
    expect(on).toHaveBeenCalledWith("second-instance", expect.any(Function));
  });

  it("janela minimizada: restore e focus", () => {
    const j = janelaFalsa({ min: true });
    registrar(j).handler?.({}, []);
    expect(j.restore).toHaveBeenCalledOnce();
    expect(j.focus).toHaveBeenCalledOnce();
  });

  it("janela oculta: show e focus", () => {
    const j = janelaFalsa({ vis: false });
    registrar(j).handler?.({}, []);
    expect(j.show).toHaveBeenCalledOnce();
    expect(j.focus).toHaveBeenCalledOnce();
  });

  it("janela visível: só focus", () => {
    const j = janelaFalsa();
    registrar(j).handler?.({}, []);
    expect(j.restore).not.toHaveBeenCalled();
    expect(j.show).not.toHaveBeenCalled();
    expect(j.focus).toHaveBeenCalledOnce();
  });

  it("janela destruída: cria de novo", () => {
    const j = janelaFalsa({ destroyed: true });
    const r = registrar(j);
    r.handler?.({}, []);
    expect(r.criarJanela).toHaveBeenCalledOnce();
    expect(j.focus).not.toHaveBeenCalled();
  });

  it("sem janela: cria", () => {
    const r = registrar(null);
    r.handler?.({}, []);
    expect(r.criarJanela).toHaveBeenCalledOnce();
  });

  it("boot em andamento: nao cria janela", () => {
    const r = registrar(null, false);
    r.handler?.({}, []);
    expect(r.criarJanela).not.toHaveBeenCalled();
  });
  it("argv com a flag do sistema: não faz nada", () => {
    const j = janelaFalsa({ min: true });
    const r = registrar(j);
    r.handler?.({}, [ARG_INICIO_SISTEMA]);
    expect(j.restore).not.toHaveBeenCalled();
    expect(j.focus).not.toHaveBeenCalled();
    expect(r.criarJanela).not.toHaveBeenCalled();
  });
});
