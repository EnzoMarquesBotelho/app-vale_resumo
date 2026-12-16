import { describe, expect, it } from "vitest";
import {
  ARG_INICIO_SISTEMA,
  MENSAGEM_ERRO_INICIALIZACAO,
  NOME_ENTRADA,
  ehInicioPeloSistema,
  montarSnapshot,
  normalizarCaminho,
  type ItemInicializacao,
  motivoIndisponivel,
  reconciliar,
  rotuloInterruptor,
  textoAjuda,
  textoIndisponivel,
} from "@shared/inicializacao";
import { CAMINHO_FIXTURE, lerFixture } from "../helpers/fakeLoginItems";

describe("motivoIndisponivel", () => {
  it("dev (não empacotado) tem prioridade", () => {
    expect(motivoIndisponivel("win32", false)).toBe("dev");
    expect(motivoIndisponivel("linux", false)).toBe("dev");
  });
  it("empacotado fora do Windows é plataforma", () => {
    expect(motivoIndisponivel("linux", true)).toBe("plataforma");
    expect(motivoIndisponivel("darwin", true)).toBe("plataforma");
  });
  it("empacotado no Windows está disponível", () => {
    expect(motivoIndisponivel("win32", true)).toBeNull();
  });
});

describe("reconciliar (tabela do design)", () => {
  const ok = { existe: true, caminhoConfere: true, habilitado: true };
  const desab = { existe: true, caminhoConfere: true, habilitado: false };
  const ausente = { existe: false, caminhoConfere: false, habilitado: false };
  const outro = { existe: true, caminhoConfere: false, habilitado: true };

  it("ligada + sistema ok: exibe ligado, nada a fazer", () => {
    expect(reconciliar(true, ok)).toEqual({
      ativoExibido: true,
      acao: "nenhuma",
      novaPreferencia: true,
    });
  });
  it("ligada + desabilitada no Gerenciador: desligado, salva false, nunca reativa", () => {
    expect(reconciliar(true, desab)).toEqual({
      ativoExibido: false,
      acao: "nenhuma",
      novaPreferencia: false,
    });
  });
  it("ligada + entrada ausente: repara", () => {
    expect(reconciliar(true, ausente)).toEqual({
      ativoExibido: true,
      acao: "reparar",
      novaPreferencia: true,
    });
  });
  it("ligada + caminho diferente: repara", () => {
    expect(reconciliar(true, outro).acao).toBe("reparar");
  });
  it("desligada + sem entrada: desligado", () => {
    expect(reconciliar(false, ausente)).toEqual({
      ativoExibido: false,
      acao: "nenhuma",
      novaPreferencia: false,
    });
  });
  it("desligada + entrada ok (arquivo perdido): exibe ligado e salva true", () => {
    expect(reconciliar(false, ok)).toEqual({
      ativoExibido: true,
      acao: "nenhuma",
      novaPreferencia: true,
    });
  });
  it("desligada + caminho diferente ou desabilitada: desligado, nada a fazer", () => {
    expect(reconciliar(false, outro).ativoExibido).toBe(false);
    expect(reconciliar(false, desab).ativoExibido).toBe(false);
    expect(reconciliar(false, outro).acao).toBe("nenhuma");
  });
});

describe("normalizarCaminho", () => {
  it("tira aspas, troca / por \\, ignora caixa e \\ final", () => {
    expect(normalizarCaminho('"C:/X//A.exe"')).toBe("c:\\x\\a.exe");
    expect(normalizarCaminho("  C:\\Pasta\\  ")).toBe("c:\\pasta");
  });
  it("preserva o prefixo UNC e colapsa o resto", () => {
    expect(normalizarCaminho("\\\\srv\\\\share\\\\a.exe")).toBe("\\\\srv\\share\\a.exe");
  });
  it("string vazia", () => {
    expect(normalizarCaminho("")).toBe("");
  });
});

describe("montarSnapshot", () => {
  const exe = "C:\\Users\\a\\AppData\\Local\\Programs\\Desenrola\\Desenrola.exe";
  const item = { name: NOME_ENTRADA, path: exe, args: [], enabled: true };

  it("REGRESSÃO: a fixture do Electron real (args []) é válida", () => {
    const real = lerFixture().launchItems as ItemInicializacao[];
    expect(montarSnapshot(real, CAMINHO_FIXTURE)).toEqual({
      existe: true,
      caminhoConfere: true,
      habilitado: true,
    });
  });

  it("sem a entrada ou launchItems vazio: não existe", () => {
    const vazio = { existe: false, caminhoConfere: false, habilitado: false };
    expect(montarSnapshot([], exe)).toEqual(vazio);
    expect(montarSnapshot([{ ...item, name: "Outro" }], exe)).toEqual(vazio);
  });

  it("ignora maiúsculas, barras, aspas e \\ final no caminho", () => {
    const s = montarSnapshot(
      [{ ...item, path: `"${exe.toUpperCase().replace(/\\/g, "/")}"` }],
      exe,
    );
    expect(s).toEqual({ existe: true, caminhoConfere: true, habilitado: true });
  });

  it("args é ignorado: [], ['x'] e ausente dão o mesmo resultado", () => {
    const a = montarSnapshot([{ ...item, args: [] }], exe);
    expect(montarSnapshot([{ ...item, args: ["x"] }], exe)).toEqual(a);
    expect(montarSnapshot([{ name: NOME_ENTRADA, path: exe, enabled: true }], exe)).toEqual(a);
    expect(a.caminhoConfere).toBe(true);
  });

  it("caminho diferente não confere", () => {
    expect(montarSnapshot([{ ...item, path: "C:\\outro.exe" }], exe).caminhoConfere).toBe(false);
  });

  it("nome em outra caixa vale", () => {
    expect(montarSnapshot([{ ...item, name: "DESENROLA" }], exe).existe).toBe(true);
  });

  it("propaga enabled=false", () => {
    expect(montarSnapshot([{ ...item, enabled: false }], exe).habilitado).toBe(false);
  });

  it("scope user vale mais que machine; machine sozinho é ignorado", () => {
    const maquina = { ...item, scope: "machine" as const, enabled: false };
    const usuario = { ...item, scope: "user" as const, enabled: true };
    expect(montarSnapshot([maquina, usuario], exe).habilitado).toBe(true);
    expect(montarSnapshot([maquina], exe).existe).toBe(false);
  });

  it("item com path inválido não confere e não lança", () => {
    const ruim = { name: NOME_ENTRADA, enabled: true } as unknown as ItemInicializacao;
    expect(montarSnapshot([ruim], exe).caminhoConfere).toBe(false);
  });
});
describe("ehInicioPeloSistema", () => {
  it("detecta a flag", () => {
    expect(ehInicioPeloSistema(["app.exe", ARG_INICIO_SISTEMA])).toBe(true);
  });
  it("sem a flag ou argv vazio", () => {
    expect(ehInicioPeloSistema(["app.exe"])).toBe(false);
    expect(ehInicioPeloSistema([])).toBe(false);
  });
});

describe("textos", () => {
  it("não vazios e em pt-BR", () => {
    expect(rotuloInterruptor()).toBe("Abrir o Desenrola ao ligar o computador");
    expect(textoAjuda()).toContain("minimizado");
    expect(textoIndisponivel()).toBe("Disponível só no app instalado no Windows.");
    expect(MENSAGEM_ERRO_INICIALIZACAO).toContain("Não consegui");
  });
});