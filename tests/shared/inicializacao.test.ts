import { describe, expect, it } from "vitest";
import {
  ARG_INICIO_SISTEMA,
  MENSAGEM_ERRO_INICIALIZACAO,
  NOME_ENTRADA,
  ehInicioPeloSistema,
  montarSnapshot,
  motivoIndisponivel,
  reconciliar,
  rotuloInterruptor,
  textoAjuda,
  textoIndisponivel,
} from "@shared/inicializacao";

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

describe("montarSnapshot", () => {
  const exe = "C:\\Users\\a\\AppData\\Local\\Programs\\Desenrola\\Desenrola.exe";
  it("sem a entrada: não existe", () => {
    expect(montarSnapshot([], exe)).toEqual({
      existe: false,
      caminhoConfere: false,
      habilitado: false,
    });
    expect(
      montarSnapshot(
        [{ name: "Outro", path: exe, args: [ARG_INICIO_SISTEMA], enabled: true }],
        exe,
      ).existe,
    ).toBe(false);
  });
  it("caminho e args certos (ignora maiúsculas e barras)", () => {
    const s = montarSnapshot(
      [
        {
          name: NOME_ENTRADA,
          path: exe.toUpperCase().replace(/\\/g, "/"),
          args: [ARG_INICIO_SISTEMA],
          enabled: true,
        },
      ],
      exe,
    );
    expect(s).toEqual({ existe: true, caminhoConfere: true, habilitado: true });
  });
  it("caminho ou args diferentes não conferem", () => {
    const item = { name: NOME_ENTRADA, path: exe, args: [], enabled: true };
    expect(montarSnapshot([item], exe).caminhoConfere).toBe(false);
    expect(
      montarSnapshot(
        [{ ...item, path: "C:\\outro.exe", args: [ARG_INICIO_SISTEMA] }],
        exe,
      ).caminhoConfere,
    ).toBe(false);
  });
  it("propaga enabled=false", () => {
    const s = montarSnapshot(
      [{ name: NOME_ENTRADA, path: exe, args: [ARG_INICIO_SISTEMA], enabled: false }],
      exe,
    );
    expect(s.habilitado).toBe(false);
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