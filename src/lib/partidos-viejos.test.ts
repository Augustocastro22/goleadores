import { describe, expect, it } from "vitest";
import type { PartidoContraRival } from "./historial-rivales";
import { resumenDePartidos, viejosParaElGrupo, viejosParaElLink, type EnEspera } from "./partidos-viejos";

const partido = (id: string, rival: string): PartidoContraRival => ({
  id,
  rival,
  fecha: "2026-10-01",
  golesMios: 3,
  golesRival: 4,
});
const partidos = [partido("hoy", "Los Halcones"), partido("a", "los halcónes "), partido("b", "Los Leones"), partido("c", "Los Halcones")];
const espera = (partidoId: string, e: Partial<EnEspera>): EnEspera => ({
  partidoId,
  invitacionId: null,
  destino: null,
  rechazadoPor: null,
  ...e,
});
const elegidos = (l: { id: string; elegido: boolean }[]) => l.filter((o) => o.elegido).map((o) => o.id);
const ids = (l: { id: string }[]) => l.map((o) => o.id);

describe("viejosParaElLink", () => {
  const hoy = { id: "hoy", rival: "Los Halcones" };

  it("la primera vez arrancan elegidos los del mismo rival, sin el del link", () => {
    const lista = viejosParaElLink(partidos, [], hoy, false);
    expect(ids(lista)).toEqual(["a", "b", "c"]);
    expect(elegidos(lista)).toEqual(["a", "c"]);
  });

  it("después respeta lo que había dejado", () => {
    expect(elegidos(viejosParaElLink(partidos, [espera("b", { invitacionId: "hoy" })], hoy, true))).toEqual(["b"]);
    expect(elegidos(viejosParaElLink(partidos, [], hoy, true))).toEqual([]);
  });

  it("saca los que espera otro grupo, y vuelve a ofrecer los rechazados", () => {
    const lista = viejosParaElLink(
      partidos,
      [espera("a", { destino: "g1" }), espera("c", { destino: "g1", rechazadoPor: "g1" })],
      hoy,
      false
    );
    expect(ids(lista)).toEqual(["b", "c"]);
  });
});

describe("viejosParaElGrupo", () => {
  it("marca los anotados con sus nombres y saca los que ya dijo que no", () => {
    const lista = viejosParaElGrupo(partidos, [espera("c", { destino: "g1", rechazadoPor: "g1" })], {
      id: "g1",
      nombres: ["Los Perros", "Los Halcones"],
    });
    expect(ids(lista)).toEqual(["hoy", "a", "b"]);
    expect(elegidos(lista)).toEqual(["hoy", "a"]);
  });
});

describe("resumenDePartidos", () => {
  it("cuenta desde el lado de quien lee", () => {
    const g = { mios: 2, suyos: 1 };
    const e = { mios: 1, suyos: 1 };
    const p = { mios: 0, suyos: 1 };
    expect(resumenDePartidos([g])).toBe("1 partido: ganaron 1");
    expect(resumenDePartidos([g, p])).toBe("2 partidos: ganaron 1 y perdieron 1");
    expect(resumenDePartidos([g, g, e, p])).toBe("4 partidos: ganaron 2, empataron 1 y perdieron 1");
  });
});
