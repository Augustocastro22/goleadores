import { describe, expect, it } from "vitest";
import { entraEnFiltro, hayDosTipos, vecesElegido, type GanadorVotacion } from "./tipos-partido";

describe("entraEnFiltro", () => {
  it("todos entra siempre; cada filtro, solo su tipo", () => {
    expect(entraEnFiltro("todos", true)).toBe(true);
    expect(entraEnFiltro("todos", false)).toBe(true);
    expect(entraEnFiltro("entre_nosotros", true)).toBe(true);
    expect(entraEnFiltro("entre_nosotros", false)).toBe(false);
    expect(entraEnFiltro("rivales", false)).toBe(true);
    expect(entraEnFiltro("rivales", true)).toBe(false);
  });
});

describe("hayDosTipos", () => {
  it("solo con partidos de los dos tipos", () => {
    expect(hayDosTipos({ jugados: ["a", "b"], internos: new Set(["a"]) })).toBe(true);
    expect(hayDosTipos({ jugados: ["a", "b"], internos: new Set() })).toBe(false);
    expect(hayDosTipos({ jugados: ["a", "b"], internos: new Set(["a", "b"]) })).toBe(false);
  });
});

describe("vecesElegido", () => {
  const ganadores: GanadorVotacion[] = [
    { partido_id: "rival1", tipo: "MVP", jugador_id: "juan" },
    { partido_id: "interno1", tipo: "MVP", jugador_id: "juan" },
    { partido_id: "interno1", tipo: "MVP", jugador_id: "pedro" }, // empate sin definir: cuentan los dos
    { partido_id: "interno1", tipo: "PEOR", jugador_id: "juan" },
  ];

  it("cuenta solo los partidos dados y la categoría pedida", () => {
    const rivales = vecesElegido(ganadores, "MVP", new Set(["rival1"]));
    expect(rivales.get("juan")).toBe(1);
    expect(rivales.get("pedro")).toBeUndefined();

    const internos = vecesElegido(ganadores, "MVP", new Set(["interno1"]));
    expect(internos.get("juan")).toBe(1);
    expect(internos.get("pedro")).toBe(1);

    expect(vecesElegido(ganadores, "PEOR", new Set(["rival1"])).size).toBe(0);
    expect(vecesElegido(ganadores, "PEOR", new Set(["rival1", "interno1"])).get("juan")).toBe(1);
  });
});
