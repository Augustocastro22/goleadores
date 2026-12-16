import { describe, expect, it } from "vitest";
import type { Partido } from "./types";
import { armarGrupo, resultadoCategoria, votacionDe, type DesempateCrudo, type VotoCrudo } from "./ver-grupos";

const ahora = new Date("2026-12-10T12:00:00Z");
const VENCIDA = "2026-12-01T12:00:00Z";
const ABIERTA = "2026-12-11T12:00:00Z";

const voto = (quien: string, aQuien: string, tipo: "MVP" | "PEOR" = "MVP", partido = "p1"): VotoCrudo => ({
  partido_id: partido,
  tipo,
  jugador_votado_id: aQuien,
  jugador_que_vota_id: quien,
});
const desempate = (resuelto: boolean, ganador_id: string | null): DesempateCrudo => ({
  partido_id: "p1",
  tipo: "MVP",
  candidatos: ["a", "b"],
  resuelto,
  ganador_id,
});

describe("resultadoCategoria", () => {
  it("gana el más votado", () => {
    expect(resultadoCategoria(["a", "a", "b"], undefined).ganadores).toEqual(["a"]);
  });

  it("un empate sin definir lo ganan todos hasta 3, y nadie si son más", () => {
    expect(resultadoCategoria(["a", "b", "c"], undefined).ganadores).toEqual(["a", "b", "c"]);
    expect(resultadoCategoria(["a", "b", "c", "d"], undefined).ganadores).toEqual([]);
  });

  it("el desempate define al ganador; mientras está abierto no hay", () => {
    expect(resultadoCategoria(["a", "b"], desempate(true, "b")).ganadores).toEqual(["b"]);
    expect(resultadoCategoria(["a", "b"], desempate(true, null)).ganadores).toEqual(["a", "b"]);
    const abierto = resultadoCategoria(["a", "b"], desempate(false, null));
    expect(abierto.ganadores).toEqual([]);
    expect(abierto.porDefinir).toEqual(["a", "b"]);
  });

  it("sin votos no gana nadie", () => {
    expect(resultadoCategoria([], undefined)).toEqual({ ganadores: [], porDefinir: [], votos: [] });
  });
});

describe("votacionDe", () => {
  const partido = { jugado: true, con_votacion: true, con_mvp: true, con_peor: false, votacion_cierra_en: ABIERTA };

  it("abierta no adelanta resultados", () => {
    const v = votacionDe(partido, ["a", "b", "c"], [voto("a", "b")], [], new Set(["a", "b", "c"]), ahora)!;
    expect(v).toEqual({ cerrada: false, participantes: 3, votaron: 1, mvp: null, peor: null });
  });

  it("cierra cuando votaron todos los que siguen en el grupo", () => {
    const v = votacionDe(partido, ["a", "b", "c"], [voto("a", "b"), voto("b", "a")], [], new Set(["a", "b"]), ahora)!;
    expect(v.cerrada).toBe(true);
    expect(v.mvp!.ganadores.sort()).toEqual(["a", "b"]);
  });

  it("un partido sin jugar o sin votación no tiene", () => {
    expect(votacionDe({ ...partido, jugado: false }, ["a"], [], [], new Set(["a"]), ahora)).toBeNull();
    expect(votacionDe({ ...partido, con_votacion: false }, ["a"], [], [], new Set(["a"]), ahora)).toBeNull();
  });
});

describe("armarGrupo", () => {
  const perfil = (id: string) => ({ id, nombre: id.toUpperCase(), apellido: "X", apodo: id, foto_url: null });
  const base = {
    grupo_id: "g",
    hora: null,
    lugar: "Cancha",
    rival: "Rival",
    goles_otros: 1,
    goles_rival: 2,
    jugado: true,
    con_votacion: true,
    con_mvp: true,
    con_peor: true,
    votacion_cierra_en: VENCIDA,
    desafio_id: null,
    nombre_equipo: null,
    cancelado_en: null,
  };
  const juega = (partido_id: string, id: string, goles: number, equipo: 1 | 2 = 1) => ({
    partido_id,
    jugador_id: id,
    goles,
    equipo,
    respuesta: "juega" as const,
    profiles: perfil(id),
  });
  const grupo = armarGrupo({
    grupo: { id: "g", nombre: "Grupo", logo_url: null, created_at: VENCIDA },
    partidos: [
      { ...base, id: "p1", fecha: "2026-11-01" },
      { ...base, id: "p2", fecha: "2026-11-08", jugado: false },
      { ...base, id: "p3", fecha: "2026-11-05", goles_otros: 0, goles_rival: 0 },
    ] as Partido[],
    jugadores: [juega("p1", "a", 2), juega("p1", "ex", 1), juega("p2", "a", 0), juega("p3", "a", 1), juega("p3", "b", 3, 2)],
    votos: [voto("a", "ex"), voto("ex", "a", "PEOR")],
    desempates: [],
    miembros: [
      { rol: "admin", profiles: perfil("a") },
      { rol: "jugador", profiles: perfil("b") },
    ],
    ahora,
  });

  it("ordena los partidos del más nuevo al más viejo y arma el marcador", () => {
    expect(grupo.partidos.map((p) => p.id)).toEqual(["p2", "p3", "p1"]);
    expect(grupo.partidos.map((p) => p.marcador)).toEqual([null, { nosotros: 1, rival: 3 }, { nosotros: 4, rival: 2 }]);
    expect(grupo.partidos.map((p) => p.interno)).toEqual([false, true, false]);
  });

  it("suma goles y partidos solo de los jugados, y marca a los que se fueron", () => {
    const de = (id: string) => grupo.jugadores.find((j) => j.id === id)!;
    expect(de("a")).toMatchObject({ rol: "admin", partidos: 2, goles: 3, mvp: 0, peor: 1 });
    expect(de("ex")).toMatchObject({ rol: null, partidos: 1, goles: 1, mvp: 1, peor: 0 });
  });

  it("no expone quién votó a quién", () => {
    expect(JSON.stringify(grupo)).not.toContain("que_vota");
    expect(grupo.partidos.find((p) => p.id === "p1")!.votacion!.mvp!.votos).toEqual([{ jugadorId: "ex", votos: 1 }]);
  });
});
