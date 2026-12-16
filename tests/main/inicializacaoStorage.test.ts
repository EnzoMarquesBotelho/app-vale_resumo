import { mkdtemp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({ app: { getPath: () => "" } }));

import {
  carregarInicializacao,
  salvarInicializacao,
} from "../../src/main/services/inicializacaoStorage.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "inicializacao-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function escrever(conteudo: string): Promise<void> {
  await mkdir(join(dir, "configuracoes"), { recursive: true });
  await writeFile(join(dir, "configuracoes", "inicializacao.json"), conteudo);
}

describe("inicializacaoStorage", () => {
  it("arquivo ausente devolve false", async () => {
    expect(await carregarInicializacao(dir)).toBe(false);
  });
  it("JSON corrompido devolve false", async () => {
    await escrever("{nao é json");
    expect(await carregarInicializacao(dir)).toBe(false);
  });
  it("valor não booleano devolve false", async () => {
    await escrever(JSON.stringify({ versao: 1, ativo: "sim" }));
    expect(await carregarInicializacao(dir)).toBe(false);
    await escrever(JSON.stringify({ versao: 1, ativo: 1 }));
    expect(await carregarInicializacao(dir)).toBe(false);
    await escrever("null");
    expect(await carregarInicializacao(dir)).toBe(false);
  });
  it("round-trip true e false", async () => {
    await salvarInicializacao(true, dir);
    expect(await carregarInicializacao(dir)).toBe(true);
    await salvarInicializacao(false, dir);
    expect(await carregarInicializacao(dir)).toBe(false);
  });
  it("não deixa arquivo .tmp", async () => {
    await salvarInicializacao(true, dir);
    const arquivos = await readdir(join(dir, "configuracoes"));
    expect(arquivos).toEqual(["inicializacao.json"]);
  });
});