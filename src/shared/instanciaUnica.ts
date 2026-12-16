/**
 * Lógica PURA da instância única: decide o que a primeira instância faz quando
 * uma segunda tentativa de abrir o app chega (evento `second-instance`).
 */
import { ehInicioPeloSistema } from "./inicializacao";

/** Estado da janela da primeira instância. */
export interface EstadoJanela {
  existe: boolean;
  destruida: boolean;
  minimizada: boolean;
  visivel: boolean;
}

export type AcaoSegundaInstancia =
  | "ignorar"
  | "criar"
  | "restaurar"
  | "mostrar"
  | "focar";

/**
 * `argv` é o da SEGUNDA instância. Início silencioso do sistema é ignorado;
 * qualquer outra abertura traz a janela existente para a frente.
 */
export function decidirAcaoSegundaInstancia(
  argv: readonly string[],
  janela: EstadoJanela,
): AcaoSegundaInstancia {
  if (ehInicioPeloSistema(argv)) return "ignorar";
  if (!janela.existe || janela.destruida) return "criar";
  if (janela.minimizada) return "restaurar";
  if (!janela.visivel) return "mostrar";
  return "focar";
}
