import { describe, expect, it } from "vitest";
import { atributos, calcularCartas, mediaDe, nivelDe, MEDIA_MAX, MEDIA_MIN } from "./carta";
import type { DatosResumen, GanadorFila, GrupoDatos, JugadorFila, PartidoFila } from "./resumen-calculo";

function grupo(extra: Partial<GrupoDatos> = {}): GrupoDatos {
  return {
    id: "g1",
    nombre: "Martes FC",
    logoUrl: null,
    nombreEquipo1: "Blancos",
    votaMvp: true,
    votaPeor: true,
    miembros: ["nico", "lucho", "fede"].map((id) => ({ id, desde: "2026-01-01" })),
    ...extra,
  };
}

let n = 0;
function partido(fecha: string, nuestros: [string, number][], golesRival: number) {
  const id = `p${++n}`;
  const fila: PartidoFila = {
    id,
    grupo_id: "g1",
    fecha,
    hora: "21:00",
    rival: "Fernet",
    nombre_equipo: null,
    goles_rival: golesRival,
    goles_otros: 0,
    desafio_id: null,
    lugar: "Once",
    cancha_id: null,
  };
  const jugadores: JugadorFila[] = nuestros.map(([jugador_id, goles]) => ({ partido_id: id, jugador_id, goles, equipo: 1 }));
  return { fila, jugadores };
}

function datos(ps: ReturnType<typeof partido>[], extra: Partial<DatosResumen> = {}): DatosResumen {
  return {
    anio: 2026,
    grupos: [grupo()],
    partidos: ps.map((p) => p.fila),
    jugadores: ps.flatMap((p) => p.jugadores),
    ganadores: [],
    personas: {},
    canchas: {},
    ...extra,
  };
}

describe("atributos y media", () => {
  it("cada atributo en su escala, sin pasarse de 40–99", () => {
    const a = Object.fromEntries(
      atributos({ partidos: 10, goles: 30, puntos: 1, presencia: 1, mvp: 10, peor: 0, racha: 40 }).map((x) => [x.clave, x.valor])
    );
    expect(a).toEqual({ GOL: 99, GAN: 99, PRE: 99, MVP: 99, CON: 95, RAC: 99 });

    const b = Object.fromEntries(
      atributos({ partidos: 10, goles: 0, puntos: 0, presencia: 0, mvp: 0, peor: 10, racha: 0 }).map((x) => [x.clave, x.valor])
    );
    expect(b).toEqual({ GOL: 40, GAN: 40, PRE: 40, MVP: 45, CON: 40, RAC: 40 });
  });

  it("la media queda entre 45 y 95 aunque todo esté al máximo o al mínimo", () => {
    const todo = atributos({ partidos: 10, goles: 30, puntos: 1, presencia: 1, mvp: 10, peor: 0, racha: 40 });
    expect(mediaDe(todo)).toBe(MEDIA_MAX);
    const nada = atributos({ partidos: 10, goles: 0, puntos: 0, presencia: 0, mvp: 0, peor: 10, racha: 0 });
    expect(mediaDe(nada)).toBe(MEDIA_MIN);
  });

  it("si el grupo no vota MVP ni peor, la media sale de los otros atributos", () => {
    const lista = atributos({ partidos: 10, goles: 6, puntos: 0.5, presencia: 1, mvp: null, peor: null, racha: 10 });
    expect(lista.find((a) => a.clave === "MVP")!.valor).toBeNull();
    expect(lista.find((a) => a.clave === "CON")!.valor).toBeNull();
    // GOL 70, GAN 70, PRE 99, RAC 78 con pesos 0.2, 0.3, 0.15, 0.05 sobre 0.7.
    expect(mediaDe(lista)).toBe(Math.round((70 * 0.2 + 70 * 0.3 + 99 * 0.15 + 78 * 0.05) / 0.7));
  });

  it("bronce hasta 64, plata de 65 a 74, oro desde 75", () => {
    expect(nivelDe(64)).toBe("bronce");
    expect(nivelDe(65)).toBe("plata");
    expect(nivelDe(74)).toBe("plata");
    expect(nivelDe(75)).toBe("oro");
  });
});

describe("cartas del grupo", () => {
  it("con lo jugado en el año: goles, puntos, presencia, MVP, peor y racha", () => {
    const ps = [
      partido("2026-03-01", [["nico", 2], ["lucho", 0]], 1), // G
      partido("2026-03-08", [["nico", 1], ["lucho", 1]], 1), // G 2-1
      partido("2026-03-15", [["nico", 0]], 2), // P, Lucho faltó
      partido("2026-03-22", [["nico", 1], ["lucho", 0]], 0), // G
    ];
    const ganadores: GanadorFila[] = [
      { partido_id: ps[0].fila.id, tipo: "MVP", jugador_id: "nico" },
      { partido_id: ps[1].fila.id, tipo: "PEOR", jugador_id: "lucho" },
    ];
    const cartas = calcularCartas(datos(ps, { ganadores }), "g1");
    const nico = cartas.get("nico")!;
    expect(nico.partidos).toBe(4);
    const a = Object.fromEntries(nico.atributos.map((x) => [x.clave, x.valor]));
    // 4 goles en 4 partidos: 1 por partido → 40 + 59 × (1 / 1.2).
    expect(a.GOL).toBe(Math.round(40 + 59 * (1 / 1.2)));
    // 9 de 12 puntos.
    expect(a.GAN).toBe(Math.round(40 + 59 * 0.75));
    expect(a.PRE).toBe(99);
    expect(a.CON).toBe(95);
    expect(nico.media).not.toBeNull();

    const lucho = cartas.get("lucho")!;
    expect(lucho.partidos).toBe(3);
    expect(Object.fromEntries(lucho.atributos.map((x) => [x.clave, x.valor])).PRE).toBe(Math.round(40 + 59 * 0.75));
  });

  it("con menos de 3 partidos la carta no tiene media ni color", () => {
    const cartas = calcularCartas(datos([partido("2026-03-01", [["fede", 1]], 0), partido("2026-03-08", [["fede", 0]], 0)]), "g1");
    expect(cartas.get("fede")!.media).toBeNull();
    expect(cartas.get("fede")!.nivel).toBeNull();
    // Los miembros que no jugaron también tienen carta (gris).
    expect(cartas.get("nico")!.partidos).toBe(0);
  });
});
