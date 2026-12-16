import { readFileSync } from "node:fs";
import { join } from "node:path";
import { normalizarCaminho } from "@shared/inicializacao";

/** Caminho do executável na fixture capturada do Electron real. */
export const CAMINHO_FIXTURE = "C:\\Dev\\release\\win-unpacked\\Desenrola.exe";

interface EntradaFake {
  name: string;
  path: string;
  args: string[];
  enabled: boolean;
  scope: "user" | "machine";
}

interface OpcoesGet {
  path?: string;
  args?: string[];
}

interface OpcoesSet {
  openAtLogin?: boolean;
  name?: string;
  path?: string;
  args?: string[];
  enabled?: boolean;
}

/** Lê a fixture capturada do Electron real (formato literal). */
export function lerFixture(): Record<string, unknown> {
  const arquivo = join(
    __dirname,
    "..",
    "fixtures",
    "inicializacao",
    "login-item-settings.win32.json",
  );
  return JSON.parse(readFileSync(arquivo, "utf8")) as Record<string, unknown>;
}

/**
 * Fake fiel ao Electron real no Windows: `launchItems` só traz entradas do
 * executável consultado, `args` sempre `[]`, `openAtLogin` sempre `false` para
 * entradas com nome próprio.
 */
export function criarFakeLoginItems(opcoes: { execPath: string }) {
  let entradas: EntradaFake[] = [];
  const estado = {
    naoGravar: false,
    lancarNoSet: false,
    lancarNoGet: false,
    /** Quando definido, só o set com `openAtLogin:false` lança. */
    lancarNaRemocao: false,
  };

  const mesmoNome = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

  function getLoginItemSettings(consulta?: OpcoesGet) {
    if (estado.lancarNoGet) throw new Error("get falhou");
    const alvo = normalizarCaminho(consulta?.path ?? opcoes.execPath);
    const launchItems = entradas
      .filter((e) => normalizarCaminho(e.path) === alvo)
      .map((e) => ({
        name: e.name,
        path: e.path,
        args: [] as string[],
        scope: e.scope,
        enabled: e.enabled,
      }));
    return {
      launchItems,
      executableWillLaunchAtLogin: launchItems.some((i) => i.enabled),
      openAtLogin: false,
      wasOpenedAtLogin: false,
    };
  }

  function setLoginItemSettings(o: OpcoesSet): void {
    if (estado.lancarNoSet) throw new Error("set falhou");
    if (o.openAtLogin === false && estado.lancarNaRemocao) throw new Error("remoção falhou");
    if (estado.naoGravar) return;
    const nome = o.name ?? "";
    if (o.openAtLogin) {
      entradas = entradas.filter((e) => !(mesmoNome(e.name, nome) && e.scope === "user"));
      entradas.push({
        name: nome,
        path: o.path ?? opcoes.execPath,
        args: o.args ?? [],
        enabled: o.enabled ?? true,
        scope: "user",
      });
    } else {
      entradas = entradas.filter((e) => !(mesmoNome(e.name, nome) && e.scope === "user"));
    }
  }

  return {
    estado,
    getLoginItemSettings,
    setLoginItemSettings,
    /** Carrega a entrada da fixture capturada. */
    carregarDaFixture(): void {
      const itens = lerFixture().launchItems as Array<{
        name: string;
        path: string;
        args: string[];
        scope: "user" | "machine";
        enabled: boolean;
      }>;
      entradas = itens.map((i) => ({ ...i }));
    },
    adicionar(e: Partial<EntradaFake> & { name: string; path: string }): void {
      entradas.push({ args: [], enabled: true, scope: "user", ...e });
    },
    desabilitarNoGerenciador(nome: string): void {
      for (const e of entradas) if (mesmoNome(e.name, nome)) e.enabled = false;
    },
    entradas: () => entradas.map((e) => ({ ...e })),
  };
}
