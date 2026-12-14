import { describe, expect, it } from "vitest";
import { COLOR_BASE, crearTema, DISENOS, leerTema, luminancia, TEMA_BASE } from "./temas";

describe("temas", () => {
  it("el acento se lee sobre fondo oscuro con cualquier color de camiseta", () => {
    for (const color of [COLOR_BASE, "ef4444", "2563eb", "1e3a8a", "38bdf8", "facc15", "9f1239", "000000", "ffffff", "7c3aed"]) {
      expect(luminancia(crearTema("estadio", color).acento)).toBeGreaterThanOrEqual(0.25);
    }
  });

  it("lo que llega en la URL: los diseños de antes van al nuevo más parecido, y lo inválido al de siempre", () => {
    expect(leerTema("marco", "ef4444").fondo).toBe(crearTema("estadio", "ef4444").fondo);
    expect(leerTema("franjas", null).fondo).toBe(crearTema("bastones", COLOR_BASE).fondo);
    expect(leerTema("cualquiera", "no-es-color").fondo).toBe(TEMA_BASE.fondo);
    expect(DISENOS[0].id).toBe("estadio");
  });
});
