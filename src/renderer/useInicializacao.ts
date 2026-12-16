import { useEffect, useState } from "react";
import type { EstadoInicializacao } from "@shared/inicializacao";
import { getApi } from "./api";

/** O que o hook da inicialização expõe para a UI. */
export interface UsoInicializacao {
  /** Último estado conhecido (null até a primeira resposta). */
  estado: EstadoInicializacao | null;
  /** Há uma chamada em andamento (evita clique duplo). */
  ocupado: boolean;
  /** Liga ou desliga a opção. */
  definir: (ativo: boolean) => void;
}

/** Hook da opção "abrir ao ligar o computador" (molde: `useUpdater.ts`). */
export function useInicializacao(): UsoInicializacao {
  const [estado, setEstado] = useState<EstadoInicializacao | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let ativo = true;
    void getApi()
      .obterInicializacao()
      .then((inicial) => {
        if (ativo) setEstado(inicial);
      });
    return () => {
      ativo = false;
    };
  }, []);

  function definir(ativo: boolean): void {
    setOcupado(true);
    void getApi()
      .definirInicializacao(ativo)
      .then((novo) => setEstado(novo))
      .finally(() => setOcupado(false));
  }

  return { estado, ocupado, definir };
}