import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ARG_INICIO_SISTEMA,
  MENSAGEM_ERRO_INICIALIZACAO,
  NOME_ENTRADA,
} from "@shared/inicializacao";
import { CAMINHO_FIXTURE, criarFakeLoginItems, lerFixture } from "../helpers/fakeLoginItems";

let packaged = true;
let userData = "";
let fake = criarFakeLoginItems({ execPath: CAMINHO_FIXTURE });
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
const execPathOriginal = Object.getOwnPropertyDescriptor(process, "execPath");
function plataforma(valor: string): void {
  Object.defineProperty(process, "platform", { value: valor });
}

const SET_LIGAR = {
  openAtLogin: true,
  name: NOME_ENTRADA,
  path: CAMINHO_FIXTURE,
  args: [ARG_INICIO_SISTEMA],
  enabled: true,
};

beforeEach(async () => {
  userData = await mkdtemp(join(tmpdir(), "inicializacao-svc-"));
  packaged = true;
  plataforma("win32");
  Object.defineProperty(process, "execPath", { value: CAMINHO_FIXTURE, configurable: true });
  fake = criarFakeLoginItems({ execPath: CAMINHO_FIXTURE });
  setLoginItemSettings.mockReset();
  getLoginItemSettings.mockReset();
  setLoginItemSettings.mockImplementation((o) => fake.setLoginItemSettings(o));
  getLoginItemSettings.mockImplementation((o) => fake.getLoginItemSettings(o));
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(async () => {
  plataforma(plataformaOriginal);
  if (execPathOriginal) Object.defineProperty(process, "execPath", execPathOriginal);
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

describe("fake x fixture capturada do Electron real", () => {
  it("o fake devolve as mesmas chaves e args [] da fixture", () => {
    fake.carregarDaFixture();
    const real = lerFixture();
    const lido = fake.getLoginItemSettings({ path: CAMINHO_FIXTURE });
    expect(Object.keys(lido).sort()).toEqual(Object.keys(real).sort());
    expect(lido).toEqual(real);
    expect(lido.launchItems[0].args).toEqual([]);
    expect(lido.openAtLogin).toBe(false);
  });

  it("de outro executável a leitura vem vazia", () => {
    fake.carregarDaFixture();
    const lido = fake.getLoginItemSettings({ path: "C:\\outro\\electron.exe" });
    expect(lido.launchItems).toEqual([]);
    expect(lido.executableWillLaunchAtLogin).toBe(false);
  });
});

describe("definirAtivo", () => {
  it("REGRESSÃO: ligar com o formato real (args [] / openAtLogin false) confirma e salva sem erro", async () => {
    const r = await definirAtivo(true);
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: true });
    expect(await carregarInicializacao()).toBe(true);
    expect(fake.entradas()).toHaveLength(1);
  });

  it("true registra com name, path, args e enabled:true e salva", async () => {
    await definirAtivo(true);
    expect(setLoginItemSettings).toHaveBeenCalledTimes(1);
    expect(setLoginItemSettings).toHaveBeenCalledWith(SET_LIGAR);
    expect(getLoginItemSettings).toHaveBeenCalledWith({ path: CAMINHO_FIXTURE });
  });

  it("false remove e salva false", async () => {
    await salvarInicializacao(true);
    fake.carregarDaFixture();
    const r = await definirAtivo(false);
    expect(setLoginItemSettings).toHaveBeenCalledWith(
      expect.objectContaining({ openAtLogin: false, name: NOME_ENTRADA }),
    );
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: false });
    expect(await carregarInicializacao()).toBe(false);
    expect(fake.entradas()).toHaveLength(0);
  });

  it("set lança e a releitura não confirma: erro, estado lido, preferência = efetivo", async () => {
    fake.estado.lancarNoSet = true;
    const r = await definirAtivo(true);
    expect(r.erro).toBe(MENSAGEM_ERRO_INICIALIZACAO);
    expect(r.ativo).toBe(false);
    expect(await carregarInicializacao()).toBe(false);
    expect(setLoginItemSettings).toHaveBeenCalledTimes(1);
  });

  it("set lança mas a releitura confirma o pedido: sucesso sem erro", async () => {
    setLoginItemSettings.mockImplementation((o) => {
      fake.setLoginItemSettings(o);
      throw new Error("lançou depois de gravar");
    });
    const r = await definirAtivo(true);
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: true });
    expect(await carregarInicializacao()).toBe(true);
    expect(console.warn).toHaveBeenCalled();
  });

  it("ligar gravou mas a releitura diverge: reverte, erro, preferência false", async () => {
    fake.estado.naoGravar = true;
    const r = await definirAtivo(true);
    expect(setLoginItemSettings).toHaveBeenCalledTimes(2);
    expect(setLoginItemSettings).toHaveBeenLastCalledWith(
      expect.objectContaining({ openAtLogin: false, name: NOME_ENTRADA }),
    );
    expect(r).toEqual({
      disponivel: true,
      motivo: null,
      ativo: false,
      erro: MENSAGEM_ERRO_INICIALIZACAO,
    });
    expect(await carregarInicializacao()).toBe(false);
  });

  it("reversão falha com a entrada ainda visível: ativo true + erro + preferência true", async () => {
    // Entrada grava mas fica desabilitada na releitura; a remoção lança.
    setLoginItemSettings.mockImplementation((o) => {
      fake.setLoginItemSettings(o);
      if (o.openAtLogin) fake.desabilitarNoGerenciador(NOME_ENTRADA);
      else throw new Error("remoção falhou");
    });
    const r = await definirAtivo(true);
    // Efetivo lido = desabilitada = false; entrada continua no fake mas inativa.
    expect(r.erro).toBe(MENSAGEM_ERRO_INICIALIZACAO);
    expect(r.ativo).toBe(false);
    expect(await carregarInicializacao()).toBe(false);
  });

  it("reversão falha e a entrada fica válida: ativo true + erro + preferência true", async () => {
    let leituras = 0;
    getLoginItemSettings.mockImplementation((o) => {
      leituras += 1;
      const lido = fake.getLoginItemSettings(o);
      // 1ª releitura (após ligar) vem sem a entrada; depois a verdade aparece.
      return leituras === 1 ? { ...lido, launchItems: [] } : lido;
    });
    fake.estado.lancarNaRemocao = true;
    const r = await definirAtivo(true);
    expect(r).toEqual({
      disponivel: true,
      motivo: null,
      ativo: true,
      erro: MENSAGEM_ERRO_INICIALIZACAO,
    });
    expect(await carregarInicializacao()).toBe(true);
  });

  it("get lança ao ligar: erro e preferência salva", async () => {
    fake.estado.lancarNoGet = true;
    const r = await definirAtivo(true);
    expect(r.erro).toBe(MENSAGEM_ERRO_INICIALIZACAO);
    expect(r.ativo).toBe(false);
  });

  it("desligar divergente não reverte e salva o efetivo lido", async () => {
    await salvarInicializacao(true);
    fake.carregarDaFixture();
    fake.estado.naoGravar = true;
    const r = await definirAtivo(false);
    expect(setLoginItemSettings).toHaveBeenCalledTimes(1);
    expect(r).toEqual({
      disponivel: true,
      motivo: null,
      ativo: true,
      erro: MENSAGEM_ERRO_INICIALIZACAO,
    });
    expect(await carregarInicializacao()).toBe(true);
  });

  it("religar depois de desabilitar no Gerenciador reabilita sem erro", async () => {
    fake.carregarDaFixture();
    fake.desabilitarNoGerenciador(NOME_ENTRADA);
    const r = await definirAtivo(true);
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: true });
    expect(setLoginItemSettings).toHaveBeenCalledWith(SET_LIGAR);
  });

  it("ligar com entrada de outro executável sobrescreve (uma só entrada)", async () => {
    fake.adicionar({ name: NOME_ENTRADA, path: "C:\\antigo\\Desenrola.exe" });
    const r = await definirAtivo(true);
    expect(r.ativo).toBe(true);
    expect(fake.entradas()).toHaveLength(1);
    expect(fake.entradas()[0].path).toBe(CAMINHO_FIXTURE);
  });

  it("entrada de scope machine é ignorada; a de user vale", async () => {
    fake.adicionar({ name: NOME_ENTRADA, path: CAMINHO_FIXTURE, scope: "machine", enabled: false });
    fake.adicionar({ name: NOME_ENTRADA, path: CAMINHO_FIXTURE, scope: "user", enabled: true });
    expect((await obterEstado()).ativo).toBe(true);
  });

  it("falha de disco não gera erro visível", async () => {
    userData = join(userData, "arquivo-bloqueando");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(userData, "x");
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

  it("REGRESSÃO: entrada já ativa (formato real) e sem arquivo: exibe ligado e cria o arquivo", async () => {
    fake.carregarDaFixture();
    expect(await obterEstado()).toEqual({ disponivel: true, motivo: null, ativo: true });
    expect(await carregarInicializacao()).toBe(true);
    expect(setLoginItemSettings).not.toHaveBeenCalled();
  });

  it("entrada de outro executável: desligado e sem chamar set", async () => {
    fake.adicionar({ name: NOME_ENTRADA, path: "C:\\antigo\\Desenrola.exe" });
    expect((await obterEstado()).ativo).toBe(false);
    expect(setLoginItemSettings).not.toHaveBeenCalled();
  });

  it("falha ao ler o sistema usa a preferência salva, sem erro", async () => {
    await salvarInicializacao(true);
    fake.estado.lancarNoGet = true;
    const r = await obterEstado();
    expect(r).toEqual({ disponivel: true, motivo: null, ativo: true });
  });

  it("arquivo corrompido mas entrada ok: exibe ligado e corrige o arquivo", async () => {
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(join(userData, "configuracoes"), { recursive: true });
    await writeFile(join(userData, "configuracoes", "inicializacao.json"), "{ruim");
    fake.carregarDaFixture();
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
    expect(setLoginItemSettings).toHaveBeenCalledWith(SET_LIGAR);
  });

  it("ligada + caminho diferente: regrava", async () => {
    await salvarInicializacao(true);
    fake.adicionar({ name: NOME_ENTRADA, path: "C:\\antigo\\Desenrola.exe" });
    await reconciliarNoBoot();
    expect(setLoginItemSettings).toHaveBeenCalledTimes(1);
  });

  it("ligada + entrada ok (formato real): não chama set", async () => {
    await salvarInicializacao(true);
    fake.carregarDaFixture();
    await reconciliarNoBoot();
    expect(setLoginItemSettings).not.toHaveBeenCalled();
  });

  it("desabilitada no Gerenciador: salva false e não chama set", async () => {
    await salvarInicializacao(true);
    fake.carregarDaFixture();
    fake.desabilitarNoGerenciador(NOME_ENTRADA);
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
    fake.estado.lancarNoGet = true;
    await expect(reconciliarNoBoot()).resolves.toBeUndefined();
    fake.estado.lancarNoGet = false;
    fake.estado.lancarNoSet = true;
    await expect(reconciliarNoBoot()).resolves.toBeUndefined();
  });
});