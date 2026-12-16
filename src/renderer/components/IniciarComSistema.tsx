import {
  rotuloInterruptor,
  textoAjuda,
  textoIndisponivel,
} from "@shared/inicializacao";
import { useInicializacao } from "../useInicializacao";

/**
 * Interruptor acessível (`role="switch"`) da opção "abrir ao ligar o
 * computador", no rodapé da sidebar. Botão nativo: Tab, Espaço e Enter
 * funcionam. Fica visível porém desativado quando indisponível (dev/fora do
 * Windows). A ajuda fica sempre visível e associada por `aria-describedby`.
 */
export function IniciarComSistema(): React.JSX.Element | null {
  const { estado, ocupado, definir } = useInicializacao();
  if (!estado) return null;

  const desativado = !estado.disponivel || ocupado;
  return (
    <div className="inicializacao">
      <button
        type="button"
        role="switch"
        aria-checked={estado.ativo}
        aria-describedby="inicializacao-ajuda"
        aria-disabled={desativado}
        disabled={desativado}
        className={`inicializacao-botao ${estado.ativo ? "ativo" : ""}`}
        onClick={() => definir(!estado.ativo)}
      >
        <span className="inicializacao-trilho" aria-hidden="true">
          <span className="inicializacao-marcador" />
        </span>
        <span className="inicializacao-rotulo">{rotuloInterruptor()}</span>
      </button>
      <p id="inicializacao-ajuda" className="inicializacao-ajuda">
        {estado.disponivel ? textoAjuda() : textoIndisponivel()}
      </p>
      {estado.erro ? (
        <p className="inicializacao-erro" role="alert">
          {estado.erro}
        </p>
      ) : null}
    </div>
  );
}