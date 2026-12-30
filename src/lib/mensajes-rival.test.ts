import { describe, expect, it } from "vitest";
import { cuandoSeJuega, linkWhatsApp, mensajeParaRival, pedidoAlAdmin, pedidoPorLosOtros, urlParaRival } from "./mensajes-rival";

const base = "https://goleadores.ar/rival/3fa9c01b2e";
const partido = {
  nosotros: "Martes FC",
  rival: "Los Halcones",
  fecha: "2026-12-31",
  hora: "21:00:00",
  lugar: "Green Park",
};

describe("cuandoSeJuega", () => {
  it("con hora y sin hora", () => {
    expect(cuandoSeJuega("2026-12-31", "21:00:00")).toBe("jueves 31/12 a las 21:00");
    expect(cuandoSeJuega("2026-12-31", null)).toBe("jueves 31/12");
  });
});

describe("urlParaRival", () => {
  it("con resultado cambia la dirección, para que WhatsApp no use la vista previa vieja", () => {
    expect(urlParaRival(base, null)).toBe(base);
    expect(urlParaRival(base, { mios: 5, suyos: 3 })).toBe(`${base}?resultado=5-3`);
  });
});

describe("mensajeParaRival", () => {
  it("antes de jugar pide que confirmen", () => {
    expect(mensajeParaRival({ ...partido, resultado: null }, base)).toBe(
      `¡Hola! Cargamos el partido contra ustedes: jueves 31/12 a las 21:00 en Green Park. ¿Nos lo confirman acá? ${base}`
    );
  });

  it("con resultado lleva el marcador, y si no ganaron pide la revancha", () => {
    const gano = mensajeParaRival({ ...partido, resultado: { mios: 5, suyos: 3 } }, base);
    const perdio = mensajeParaRival({ ...partido, resultado: { mios: 1, suyos: 3 } }, base);
    expect(gano).toContain("Martes FC 5 - 3 Los Halcones");
    expect(gano).not.toContain("revancha");
    expect(perdio).toContain("revancha");
    expect(perdio.endsWith(base)).toBe(true);
    const empato = mensajeParaRival({ ...partido, resultado: { mios: 2, suyos: 2 } }, base);
    expect(empato).toContain("desempatar");
    expect(empato).not.toContain("revancha");
  });
});

describe("linkWhatsApp", () => {
  it("escapa el mensaje", () => {
    expect(linkWhatsApp("¿Va? a&b")).toBe("https://wa.me/?text=%C2%BFVa%3F%20a%26b");
  });
});

describe("pedidoAlAdmin", () => {
  const titulo = (resultado: { mios: number; suyos: number } | null, mandado = false) =>
    pedidoAlAdmin({ rival: "Los Halcones", resultado }, mandado).titulo;

  it("cambia según el momento", () => {
    expect(titulo(null)).toBe("Mandáselo a Los Halcones");
    expect(titulo(null, true)).toBe("Los Halcones todavía no confirmó");
    expect(titulo({ mios: 5, suyos: 3 })).toBe("Ganaron 5 a 3. Que les llegue");
    expect(titulo({ mios: 2, suyos: 2 })).toBe("Empataron 2 a 2. Hay que desempatar");
    expect(titulo({ mios: 0, suyos: 1 })).toBe("Pediles la revancha");
    expect(titulo({ mios: 5, suyos: 3 }, true)).toBe("Los Halcones todavía no confirmó el resultado");
  });
});

describe("pedidoPorLosOtros", () => {
  it("dice para qué van, según cuántos eligió", () => {
    expect(pedidoPorLosOtros(0).boton).toBe("Elegir partidos");
    expect(pedidoPorLosOtros(1).detalle).toContain("otro partido que tenés cargado");
    expect(pedidoPorLosOtros(3).detalle).toContain("otros 3 partidos");
  });
});
