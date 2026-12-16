/**
 * Serviço do main que registra/remove a entrada de inicialização do Windows
 * (`app.setLoginItemSettings`) e guarda a escolha do aluno. Só toca o sistema
 * no app empacotado no Windows; nunca liga a opção sozinho. O `app` do Electron
 * é lido só dentro das funções.
 */
import { app } from "electron";
import {
  ARG_INICIO_SISTEMA,
  MENSAGEM_ERRO_INICIALIZACAO,
  NOME_ENTRADA,
  montarSnapshot,
  motivoIndisponivel,
  reconciliar,
  type EstadoInicializacao,
  type MotivoIndisponivel,
  type SnapshotInicializacao,
} from "@shared/inicializacao";
import {
  carregarInicializacao,
  salvarInicializacao,
} from "./inicializacaoStorage.js";

function motivoAtual(): MotivoIndisponivel {
  return motivoIndisponivel(process.platform, app.isPackaged);
}

/** Lê o que o sistema tem registrado (pode lançar). */
function lerSnapshot(): SnapshotInicializacao {
  const { launchItems } = app.getLoginItemSettings();
  return montarSnapshot(launchItems ?? [], process.execPath);
}

/** Grava a entrada no sistema (pode lançar). */
function gravarNoSistema(ativo: boolean): void {
  app.setLoginItemSettings({
    openAtLogin: ativo,
    name: NOME_ENTRADA,
    path: process.execPath,
    args: [ARG_INICIO_SISTEMA],
  });
}

async function salvarTolerante(ativo: boolean): Promise<void> {
  try {
    await salvarInicializacao(ativo);
  } catch (erro) {
    console.warn("inicializacao: falha ao salvar a preferência:", erro);
  }
}

function indisponivel(motivo: MotivoIndisponivel): EstadoInicializacao {
  return { disponivel: false, motivo, ativo: false };
}

/**
 * Estado atual para exibição. O sistema manda; a preferência salva é corrigida
 * quando diverge. Nunca lança nem repara o registro (isso é do boot).
 */
export async function obterEstado(): Promise<EstadoInicializacao> {
  const motivo = motivoAtual();
  if (motivo !== null) return indisponivel(motivo);
  const preferencia = await carregarInicializacao();
  try {
    const r = reconciliar(preferencia, lerSnapshot());
    if (r.novaPreferencia !== preferencia) await salvarTolerante(r.novaPreferencia);
    return { disponivel: true, motivo: null, ativo: r.ativoExibido };
  } catch (erro) {
    console.warn("inicializacao: falha ao ler o estado do sistema:", erro);
    return { disponivel: true, motivo: null, ativo: preferencia };
  }
}

/** Liga ou desliga. Sempre resolve com o estado; falha vira `erro`. */
export async function definirAtivo(ativo: unknown): Promise<EstadoInicializacao> {
  if (typeof ativo !== "boolean") {
    console.warn("inicializacao: valor inválido ignorado:", ativo);
    return obterEstado();
  }
  const motivo = motivoAtual();
  if (motivo !== null) return indisponivel(motivo);
  try {
    gravarNoSistema(ativo);
    const snapshot = lerSnapshot();
    const efetivo = snapshot.existe && snapshot.caminhoConfere && snapshot.habilitado;
    if (efetivo !== ativo) {
      console.warn("inicializacao: a releitura do sistema não bate com o pedido");
      return {
        disponivel: true,
        motivo: null,
        ativo: efetivo,
        erro: MENSAGEM_ERRO_INICIALIZACAO,
      };
    }
  } catch (erro) {
    console.warn("inicializacao: falha ao mudar a entrada do sistema:", erro);
    let atual = false;
    try {
      const s = lerSnapshot();
      atual = s.existe && s.caminhoConfere && s.habilitado;
    } catch {
      atual = await carregarInicializacao();
    }
    return {
      disponivel: true,
      motivo: null,
      ativo: atual,
      erro: MENSAGEM_ERRO_INICIALIZACAO,
    };
  }
  await salvarTolerante(ativo);
  return { disponivel: true, motivo: null, ativo };
}

/**
 * Reconciliação do boot: repara o registro quando a escolha é "ligada" mas a
 * entrada sumiu ou aponta para outro caminho. Nunca lança.
 */
export async function reconciliarNoBoot(): Promise<void> {
  try {
    if (motivoAtual() !== null) return;
    const preferencia = await carregarInicializacao();
    const r = reconciliar(preferencia, lerSnapshot());
    if (r.acao === "reparar") gravarNoSistema(true);
    if (r.novaPreferencia !== preferencia) await salvarTolerante(r.novaPreferencia);
  } catch (erro) {
    console.warn("inicializacao: falha na reconciliação do boot:", erro);
  }
}