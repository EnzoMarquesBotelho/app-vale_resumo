import { describe, expect, it } from "vitest";
import { ARG_INICIO_SISTEMA } from "@shared/inicializacao";
import {
  decidirAcaoSegundaInstancia,
  type EstadoJanela,
} from "@shared/instanciaUnica";

const viva: EstadoJanela = {
  existe: true,
  destruida: false,
  minimizada: false,
  visivel: true,
};

describe("decidirAcaoSegundaInstancia", () => {
  it("ignora início pelo sistema, mesmo com a janela minimizada", () => {
    expect(
      decidirAcaoSegundaInstancia([ARG_INICIO_SISTEMA], { ...viva, minimizada: true }),
    ).toBe("ignorar");
  });
  it("a flag vence sobre janela inexistente", () => {
    expect(
      decidirAcaoSegundaInstancia([ARG_INICIO_SISTEMA], { ...viva, existe: false }),
    ).toBe("ignorar");
  });
  it("cria quando não há janela", () => {
    expect(decidirAcaoSegundaInstancia([], { ...viva, existe: false })).toBe("criar");
  });
  it("cria quando a janela foi destruída", () => {
    expect(decidirAcaoSegundaInstancia([], { ...viva, destruida: true })).toBe("criar");
  });
  it("restaura quando minimizada", () => {
    expect(decidirAcaoSegundaInstancia([], { ...viva, minimizada: true })).toBe(
      "restaurar",
    );
  });
  it("mostra quando oculta", () => {
    expect(decidirAcaoSegundaInstancia([], { ...viva, visivel: false })).toBe("mostrar");
  });
  it("foca quando visível", () => {
    expect(decidirAcaoSegundaInstancia([], viva)).toBe("focar");
  });
});
