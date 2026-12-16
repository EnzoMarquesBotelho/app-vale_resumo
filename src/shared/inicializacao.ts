/**
 * Lógica PURA da opção "Abrir o Desenrola ao ligar o computador" (sem Electron,
 * disco ou registro do Windows): disponibilidade, reconciliação entre a escolha
 * salva e o que o sistema tem registrado, detecção do início pelo sistema e
 * textos da interface. O serviço do main só chama o Electron e traduz o resultado.
 */

/** Nome da entrada de inicialização no registro do Windows. */
export const NOME_ENTRADA = "Desenrola";

/** Argumento passado pelo Windows quando ele abre o app no login. */
export const ARG_INICIO_SISTEMA = "--iniciado-pelo-sistema";

/** Por que a opção não está disponível (null = disponível). */
export type MotivoIndisponivel = "dev" | "plataforma" | null;

/** Estado devolvido ao renderer pelos dois canais de IPC. */
export interface EstadoInicializacao {
  disponivel: boolean;
  motivo: MotivoIndisponivel;
  ativo: boolean;
  /** Mensagem em pt-BR quando a última tentativa de mudar falhou. */
  erro?: string;
}

/** Item de inicialização como o Electron o devolve em `launchItems` (Windows). */
export interface ItemInicializacao {
  name: string;
  path: string;
  /** Ignorado de propósito: o Electron devolve `[]` mesmo com o argumento gravado. */
  args?: readonly string[];
  scope?: "user" | "machine";
  enabled: boolean;
}

/** Resumo do que o sistema tem registrado para o Desenrola. */
export interface SnapshotInicializacao {
  existe: boolean;
  caminhoConfere: boolean;
  habilitado: boolean;
}

/** Ação que o boot deve tomar no sistema. */
export type AcaoInicializacao = "nenhuma" | "reparar";

/** Resultado da reconciliação. */
export interface ResultadoReconciliacao {
  ativoExibido: boolean;
  acao: AcaoInicializacao;
  novaPreferencia: boolean;
}

/** Mensagem exibida quando mudar a opção falha. */
export const MENSAGEM_ERRO_INICIALIZACAO =
  "Não consegui mudar isso agora. Tente de novo. Se continuar, confira em " +
  "Configurações do Windows > Aplicativos > Inicialização.";

/**
 * Motivo de a opção estar indisponível: `"dev"` fora do app empacotado,
 * `"plataforma"` fora do Windows, `null` quando disponível.
 */
export function motivoIndisponivel(
  platform: string,
  packaged: boolean,
): MotivoIndisponivel {
  if (!packaged) return "dev";
  if (platform !== "win32") return "plataforma";
  return null;
}

/** Texto exibido no lugar da ajuda quando a opção está indisponível. */
export function textoIndisponivel(): string {
  return "Disponível só no app instalado no Windows.";
}

/** Texto de ajuda exibido sob o interruptor quando disponível. */
export function textoAjuda(): string {
  return (
    "Assim os lembretes e as listas do plano de estudo não ficam esquecidos. " +
    "Ele abre minimizado na barra de tarefas e você pode desligar aqui quando quiser."
  );
}

/** Rótulo do interruptor. */
export function rotuloInterruptor(): string {
  return "Abrir o Desenrola ao ligar o computador";
}

/** Verdadeiro quando o app foi aberto pelo sistema no login. */
export function ehInicioPeloSistema(argv: readonly string[]): boolean {
  return argv.includes(ARG_INICIO_SISTEMA);
}

/** Compara caminhos de executável do Windows sem diferenciar maiúsculas. */
export function normalizarCaminho(caminho: string): string {
  let c = caminho.trim();
  if (c.length >= 2 && c.startsWith('"') && c.endsWith('"')) c = c.slice(1, -1);
  c = c.replace(/\//g, "\\");
  c = c.startsWith("\\\\")
    ? "\\\\" + c.slice(2).replace(/\\{2,}/g, "\\")
    : c.replace(/\\{2,}/g, "\\");
  if (c.endsWith("\\")) c = c.slice(0, -1);
  return c.toLowerCase();
}

function mesmoCaminho(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string" || !a.trim() || !b.trim()) {
    return false;
  }
  return normalizarCaminho(a) === normalizarCaminho(b);
}

/**
 * Monta o resumo a partir dos `launchItems` do Electron: acha a entrada
 * `NOME_ENTRADA` e confere caminho e argumentos esperados.
 */
export function montarSnapshot(
  itens: readonly ItemInicializacao[],
  execPath: string,
): SnapshotInicializacao {
  const nome = NOME_ENTRADA.toLowerCase();
  const doApp = (Array.isArray(itens) ? itens : []).filter(
    (i) => i && typeof i.name === "string" && i.name.toLowerCase() === nome,
  );
  // O app só escreve em HKCU: itens de máquina nunca valem.
  const item = doApp.find((i) => i.scope === "user") ?? doApp.find((i) => i.scope !== "machine");
  if (!item) return { existe: false, caminhoConfere: false, habilitado: false };
  return {
    existe: true,
    caminhoConfere: mesmoCaminho(item.path, execPath),
    habilitado: item.enabled === true,
  };
}

/**
 * Decide o que exibir e o que fazer, dada a escolha salva e o que o sistema
 * tem. O sistema manda na exibição; nunca reativa o que o aluno desativou no
 * Gerenciador de Tarefas.
 */
export function reconciliar(
  preferencia: boolean,
  snapshot: SnapshotInicializacao,
): ResultadoReconciliacao {
  const valida = snapshot.existe && snapshot.caminhoConfere;
  if (preferencia) {
    if (valida && snapshot.habilitado) {
      return { ativoExibido: true, acao: "nenhuma", novaPreferencia: true };
    }
    if (valida) {
      return { ativoExibido: false, acao: "nenhuma", novaPreferencia: false };
    }
    return { ativoExibido: true, acao: "reparar", novaPreferencia: true };
  }
  if (valida && snapshot.habilitado) {
    return { ativoExibido: true, acao: "nenhuma", novaPreferencia: true };
  }
  return { ativoExibido: false, acao: "nenhuma", novaPreferencia: false };
}