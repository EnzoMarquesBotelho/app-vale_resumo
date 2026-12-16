/**
 * Persistência local da escolha "abrir ao ligar o computador". Grava
 * `app.getPath('userData')/configuracoes/inicializacao.json`, no molde de
 * `themeStorage.ts`: `baseDir` injetável, escrita atômica (`.tmp` + rename) e
 * leitura tolerante (ausente, corrompido ou inválido devolve `false`).
 */
import { app } from "electron";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SUBPASTA_CONFIGURACOES = "configuracoes";
const ARQUIVO = "inicializacao.json";
const VERSAO_SCHEMA = 1;

interface ArquivoInicializacao {
  versao: 1;
  ativo: boolean;
}

function diretorioConfiguracoes(baseDir?: string): string {
  return join(baseDir ?? app.getPath("userData"), SUBPASTA_CONFIGURACOES);
}

function caminhoArquivo(baseDir?: string): string {
  return join(diretorioConfiguracoes(baseDir), ARQUIVO);
}

/** Lê a escolha salva; qualquer falha ou valor não booleano devolve `false`. */
export async function carregarInicializacao(baseDir?: string): Promise<boolean> {
  try {
    const conteudo = await readFile(caminhoArquivo(baseDir), "utf-8");
    const dados = JSON.parse(conteudo) as unknown;
    if (
      typeof dados === "object" &&
      dados !== null &&
      (dados as { ativo?: unknown }).ativo === true
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Salva a escolha de forma atômica (`.tmp` + `rename`). */
export async function salvarInicializacao(
  ativo: boolean,
  baseDir?: string,
): Promise<void> {
  await mkdir(diretorioConfiguracoes(baseDir), { recursive: true });
  const destino = caminhoArquivo(baseDir);
  const temporario = `${destino}.tmp`;
  const registro: ArquivoInicializacao = { versao: VERSAO_SCHEMA, ativo };
  await writeFile(temporario, JSON.stringify(registro, null, 2), "utf-8");
  await rename(temporario, destino);
}