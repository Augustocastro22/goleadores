import { describe, expect, it } from "vitest";
import { aplicarSugerencia, cambiosDeSugerencia, textoCambio, type EstadoGoles } from "./sugerencias-goles";

// Nosotros 3 – 2 Rival: Lucho 1, Santi 1, uno de otros; del rival no hay jugadores del grupo.
const actual: EstadoGoles = {
  jugadores: [
    { jugadorId: "lucho", equipo: 1, goles: 1 },
    { jugadorId: "santi", equipo: 1, goles: 1 },
    { jugadorId: "nico", equipo: 1, goles: 0 },
  ],
  golesEquipo1: 3,
  golesEquipo2: 2,
};

describe("cambiosDeSugerencia", () => {
  it("sin diferencias no hay cambios", () => {
    const propuesta = {
      goles: actual.jugadores.map((j) => ({ jugador_id: j.jugadorId, goles: j.goles })),
      goles_equipo1: 3,
      goles_equipo2: 2,
    };
    expect(cambiosDeSugerencia(actual, propuesta)).toEqual([]);
  });

  it("muestra el resultado y los jugadores que cambian", () => {
    const propuesta = {
      goles: [
        { jugador_id: "lucho", goles: 2 },
        { jugador_id: "santi", goles: 1 },
        { jugador_id: "nico", goles: 0 },
      ],
      goles_equipo1: 4,
      goles_equipo2: 2,
    };
    expect(cambiosDeSugerencia(actual, propuesta)).toEqual([
      { tipo: "resultado", antes: [3, 2], despues: [4, 2] },
      { tipo: "jugador", jugadorId: "lucho", antes: 1, despues: 2 },
    ]);
  });

  it("en un desafío (sin resultado propuesto) solo cuentan los jugadores", () => {
    const propuesta = { goles: [{ jugador_id: "nico", goles: 1 }], goles_equipo1: null, goles_equipo2: null };
    expect(cambiosDeSugerencia(actual, propuesta)).toEqual([
      { tipo: "jugador", jugadorId: "nico", antes: 0, despues: 1 },
    ]);
  });

  it("ignora a quien ya no está en el partido", () => {
    const propuesta = { goles: [{ jugador_id: "fede", goles: 2 }], goles_equipo1: 3, goles_equipo2: 2 };
    expect(cambiosDeSugerencia(actual, propuesta)).toEqual([]);
  });
});

describe("aplicarSugerencia", () => {
  it("pasa un gol de otros a un jugador", () => {
    const propuesta = {
      goles: [
        { jugador_id: "lucho", goles: 1 },
        { jugador_id: "santi", goles: 1 },
        { jugador_id: "nico", goles: 1 },
      ],
      goles_equipo1: 3,
      goles_equipo2: 2,
    };
    expect(aplicarSugerencia(actual, propuesta)).toEqual({
      goles: [
        { jugadorId: "lucho", goles: 1 },
        { jugadorId: "santi", goles: 1 },
        { jugadorId: "nico", goles: 1 },
      ],
      golesOtros: 0,
      golesRival: 2,
    });
  });

  it("cambia el resultado y deja lo que falta en otros", () => {
    const propuesta = { goles: [{ jugador_id: "lucho", goles: 2 }], goles_equipo1: 5, goles_equipo2: 1 };
    expect(aplicarSugerencia(actual, propuesta)).toEqual({
      goles: [
        { jugadorId: "lucho", goles: 2 },
        { jugadorId: "santi", goles: 1 },
        { jugadorId: "nico", goles: 0 },
      ],
      golesOtros: 2,
      golesRival: 1,
    });
  });

  it("no se aplica si los jugadores suman más que el resultado", () => {
    const propuesta = { goles: [{ jugador_id: "lucho", goles: 3 }], goles_equipo1: null, goles_equipo2: null };
    expect(aplicarSugerencia(actual, propuesta)).toHaveProperty("error");
  });
});

describe("textoCambio", () => {
  it("arma el texto de cada cambio", () => {
    const apodo = (id: string) => (id === "lucho" ? "Lucho" : id);
    expect(textoCambio({ tipo: "resultado", antes: [3, 2], despues: [4, 2] }, apodo)).toBe("Resultado: 3 – 2 → 4 – 2");
    expect(textoCambio({ tipo: "jugador", jugadorId: "lucho", antes: 0, despues: 1 }, apodo)).toBe("Lucho: 0 → 1 gol");
  });
});
