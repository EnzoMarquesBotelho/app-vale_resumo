import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ARG_INICIO_SISTEMA,
  MENSAGEM_ERRO_INICIALIZACAO,
  NOME_ENTRADA,
} from "@shared/inicializacao";

let packaged = true;
let userData = "";
let itens: { name: string; path: string; args: string[]; enabled: boolean }[] = [];
const setLoginItemSettings = vi.fn();
const getLoginItemSettings = vi.fn();

vi.mock("electron", () => ({
  app: {
    get isPackaged() {
      return packaged;
    },
    getPath: () => userData,
    setLoginItemSettings: (...a: unknown[]) => setLoginItemSettings(...a),
    getLoginItemSettings: (...a: unknown[]) => getLoginItemSettings(...a),
  },
}));

import {
  definirAtivo,
  obterEstado,
  reconciliarNoBoot,
} from "../../src/main/services/inicializacao.js";
import {
  carregarInicializacao,
  salvarInicializacao,
} from "../../src/main/services/inicializacaoStorage.js";

const plataformaOriginal = process.platform;
function plataforma(valor: string): void {
  Object.defineProperty(process, "platform", { value: valor });
}
const itemOk = () => ({
  name: NOME_ENTRADA,
  path: process.execPath,
  args: [ARG_INICIO_SISTEMA],
  enabled: true,
});

beforeEach(async () => {
  userData = await mkdtemp(join(tmpdir(), "inicializacao-svc-"));
  packaged = true;
  plataforma("win32");
  itens = [];
  setLoginItemSettings.mockReset();
  getLoginItemSettings.mockReset();
  getLoginItemSettings.mockImplementation(() => ({ launchItems: itens }));
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(async () => {
  plataforma(plataformaOriginal);
  vi.restoreAllMocks();
  await rm(userData, { recursive: true, force: true });
});

describe("indisponível", () => {
  it("em dev não chama as APIs de login nem muda nada", async () => {
    packaged = false;
    expect(await obterEstado()).toEqual({ disponivel: false, motivo: "dev", ativo: false });
    expect((await definirAtivo(true)).disponivel).toBe(false);
    await reconciliarNoBoot();
    expect(setLoginItemSettings).not.toHaveBeenCalled();
    expect(getLoginItemSettings).not.toHaveBeenCalled();
    expect(await carregarInicializacao()).toBe(false);
  });
  it("fora do Windows não chama as APIs de login", async () => {
    plataforma("linux");
    expect(await obterEstado()).toEqual({
      disponivel: false,
      motivo: "plataforma",
      ativo: false,
    });
    await definirAtivo(true);
    await reconciliarNoBoot();
    expect(setLoginItemSettings).not.toHaveBeenCalled();
    expect(getLoginItemSettings).not.toHaveBeenCalled();
  });
});

describe("definirAtivo", () => {
  it("true registra com name, path e args esperados e salva", async () => {
    setLoginItemSettings.mockImplementation(() => {
      itens = [itemOk()];
    });
    const r = await definirAtivo(true);
    expect(setLoginItemSettings).toHaveBeenCalledWith({
      openAtLogin: true,
      name: NOME_ENTRADA,
      path: process.execPath,
      args: [ARG_INICIO_SISTEMA],
    });
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: true });
    expect(await carregarInicializacao()).toBe(true);
  });
  it("false remove e salva false", async () => {
    await salvarInicializacao(true);
    itens = [itemOk()];
    setLoginItemSettings.mockImplementation(() => {
      itens = [];
    });
    const r = await definirAtivo(false);
    expect(setLoginItemSettings).toHaveBeenCalledWith(
      expect.objectContaining({ openAtLogin: false, name: NOME_ENTRADA }),
    );
    expect(r.ativo).toBe(false);
    expect(r.erro).toBeUndefined();
    expect(await carregarInicializacao()).toBe(false);
  });
  it("exceção devolve erro e não salva", async () => {
    setLoginItemSettings.mockImplementation(() => {
      throw new Error("boom");
    });
    const r = await definirAtivo(true);
    expect(r.erro).toBe(MENSAGEM_ERRO_INICIALIZACAO);
    expect(r.ativo).toBe(false);
    expect(await carregarInicializacao()).toBe(false);
  });
  it("releitura divergente devolve erro com o estado real e não salva", async () => {
    setLoginItemSettings.mockImplementation(() => undefined);
    const r = await definirAtivo(true);
    expect(r.erro).toBe(MENSAGEM_ERRO_INICIALIZACAO);
    expect(r.ativo).toBe(false);
    expect(await carregarInicializacao()).toBe(false);
  });
  it("falha de disco não gera erro visível", async () => {
    userData = join(userData, "arquivo-bloqueando");
    // userData aponta para um caminho dentro de um arquivo: mkdir falha.
    const { writeFile } = await import("node:fs/promises");
    await writeFile(userData, "x");
    setLoginItemSettings.mockImplementation(() => {
      itens = [itemOk()];
    });
    const r = await definirAtivo(true);
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: true });
    expect(console.warn).toHaveBeenCalled();
  });
  it("valor não booleano é ignorado", async () => {
    const r = await definirAtivo("sim");
    expect(setLoginItemSettings).not.toHaveBeenCalled();
    expect(r.ativo).toBe(false);
  });
});

describe("obterEstado", () => {
  it("sem arquivo e sem entrada: desligado", async () => {
    expect(await obterEstado()).toEqual({ disponivel: true, motivo: null, ativo: false });
    expect(setLoginItemSettings).not.toHaveBeenCalled();
  });
  it("falha ao ler o sistema usa a preferência salva, sem erro", async () => {
    await salvarInicializacao(true);
    getLoginItemSettings.mockImplementation(() => {
      throw new Error("ler");
    });
    const r = await obterEstado();
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: true });
  });
  it("arquivo corrompido mas entrada ok: exibe ligado e corrige o arquivo", async () => {
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(join(userData, "configuracoes"), { recursive: true });
    await writeFile(join(userData, "configuracoes", "inicializacao.json"), "{ruim");
    itens = [itemOk()];
    expect((await obterEstado()).ativo).toBe(true);
    expect(await carregarInicializacao()).toBe(true);
  });
  it("nunca repara o registro (só lê)", async () => {
    await salvarInicializacao(true);
    await obterEstado();
    expect(setLoginItemSettings).not.toHaveBeenCalled();
  });
});

describe("reconciliarNoBoot", () => {
  it("ligada + entrada ausente: regrava", async () => {
    await salvarInicializacao(true);
    await reconciliarNoBoot();
    expect(setLoginItemSettings).toHaveBeenCalledWith({
      openAtLogin: true,
      name: NOME_ENTRADA,
      path: process.execPath,
      args: [ARG_INICIO_SISTEMA],
    });
  });
  it("ligada + caminho diferente: regrava", async () => {
    await salvarInicializacao(true);
    itens = [{ ...itemOk(), path: "C:\\antigo\\Desenrola.exe" }];
    await reconciliarNoBoot();
    expect(setLoginItemSettings).toHaveBeenCalledTimes(1);
  });
  it("ligada + entrada ok: não chama set", async () => {
    await salvarInicializacao(true);
    itens = [itemOk()];
    await reconciliarNoBoot();
    expect(setLoginItemSettings).not.toHaveBeenCalled();
  });
  it("desabilitada no Gerenciador: salva false e não chama set", async () => {
    await salvarInicializacao(true);
    itens = [{ ...itemOk(), enabled: false }];
    await reconciliarNoBoot();
    expect(setLoginItemSettings).not.toHaveBeenCalled();
    expect(await carregarInicializacao()).toBe(false);
  });
  it("desligada + sem entrada: não faz nada", async () => {
    await reconciliarNoBoot();
    expect(setLoginItemSettings).not.toHaveBeenCalled();
  });
  it("nunca lança", async () => {
    await salvarInicializacao(true);
    getLoginItemSettings.mockImplementation(() => {
      throw new Error("x");
    });
    await expect(reconciliarNoBoot()).resolves.toBeUndefined();
    setLoginItemSettings.mockImplementation(() => {
      throw new Error("y");
    });
    getLoginItemSettings.mockImplementation(() => ({ launchItems: [] }));
    await expect(reconciliarNoBoot()).resolves.toBeUndefined();
  });
});