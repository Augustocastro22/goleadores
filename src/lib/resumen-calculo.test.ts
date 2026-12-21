import { describe, expect, it } from "vitest";
import {
  alCorte,
  calcularResumenGrupo,
  calcularResumenPersonal,
  type DatosResumen,
  type GanadorFila,
  type GrupoDatos,
  type JugadorFila,
  type PartidoFila,
} from "./resumen-calculo";
import { abrirResumenAlEntrar, anioDelResumen, anioParaRevisar, diaDeSalida, numerosDelCierre } from "./resumen";

const persona = (id: string) => ({ id, apodo: id[0].toUpperCase() + id.slice(1), fotoUrl: null });

function grupo(extra: Partial<GrupoDatos> = {}): GrupoDatos {
  return {
    id: "g1",
    nombre: "Martes FC",
    logoUrl: null,
    nombreEquipo1: "Blancos",
    votaMvp: true,
    votaPeor: true,
    miembros: ["nico", "lucho", "fede", "bauti", "gonza"].map((id) => ({ id, desde: "2026-01-01" })),
    ...extra,
  };
}

let n = 0;
/** Un partido contra otro equipo: `[jugador, goles]` del grupo, y los goles del rival. */
function partido(
  fecha: string,
  nuestros: [string, number][],
  golesRival: number,
  extra: Partial<PartidoFila> = {},
  equipo2: [string, number][] = []
): { fila: PartidoFila; jugadores: JugadorFila[] } {
  const id = `p${++n}`;
  return {
    fila: {
      id,
      grupo_id: "g1",
      fecha,
      hora: "21:00",
      rival: "Atlético Fernet",
      nombre_equipo: null,
      goles_rival: golesRival,
      goles_otros: 0,
      desafio_id: null,
      lugar: "Once Unidos",
      cancha_id: null,
      ...extra,
    },
    jugadores: [
      ...nuestros.map(([jugador_id, goles]) => ({ partido_id: id, jugador_id, goles, equipo: 1 as const })),
      ...equipo2.map(([jugador_id, goles]) => ({ partido_id: id, jugador_id, goles, equipo: 2 as const })),
    ],
  };
}

function datos(
  partidos: { fila: PartidoFila; jugadores: JugadorFila[] }[],
  extra: Partial<DatosResumen> = {}
): DatosResumen {
  return {
    anio: 2026,
    grupos: [grupo()],
    partidos: partidos.map((p) => p.fila),
    jugadores: partidos.flatMap((p) => p.jugadores),
    ganadores: [],
    personas: Object.fromEntries(["nico", "lucho", "fede", "bauti", "gonza", "ex"].map((id) => [id, persona(id)])),
    canchas: {},
    ...extra,
  };
}

describe("cuándo se ve", () => {
  it("desde el día de salida hasta el 15 de enero", () => {
    const salida = "2026-12-23";
    expect(anioDelResumen("2026-12-22", salida)).toBeNull();
    expect(anioDelResumen("2026-12-23", salida)).toBe(2026);
    expect(anioDelResumen("2027-01-15", salida)).toBe(2026);
    expect(anioDelResumen("2027-01-16", salida)).toBeNull();
    // Si sale en enero, es el resumen del año que terminó.
    expect(anioDelResumen("2027-01-05", "2027-01-05")).toBe(2026);
  });

  it("sin día de salida (o mal escrito) no sale", () => {
    expect(anioDelResumen("2026-12-23", null)).toBeNull();
    expect(diaDeSalida(undefined)).toBeNull();
    expect(diaDeSalida("23/12")).toBeNull();
    expect(diaDeSalida(" 2026-12-23 ")).toBe("2026-12-23");
  });

  describe("se abre solo la primera vez que entra a la app", () => {
    const entrada = { anio: 2026, ruta: "/partidos", busqueda: "", modo: "navigate", cookie: undefined };

    it("al abrir la app en Partidos, si en ese navegador no lo abrió", () => {
      expect(abrirResumenAlEntrar(entrada)).toBe(true);
      // La cookie de un año anterior no cuenta.
      expect(abrirResumenAlEntrar({ ...entrada, cookie: "2025" })).toBe(true);
    });

    it("una sola vez: después queda el cartel", () => {
      expect(abrirResumenAlEntrar({ ...entrada, cookie: "2026" })).toBe(false);
    });

    it("fuera de época no", () => {
      expect(abrirResumenAlEntrar({ ...entrada, anio: null })).toBe(false);
    });

    it("no al moverse adentro de la app ni si vino a otra pantalla", () => {
      // Navegar a Partidos desde otra pantalla (o el prefetch) no es "navigate".
      expect(abrirResumenAlEntrar({ ...entrada, modo: "cors" })).toBe(false);
      // Navegadores que no mandan el encabezado: solo el cartel.
      expect(abrirResumenAlEntrar({ ...entrada, modo: null })).toBe(false);
      // Una notificación que lleva a un partido, a desafíos o a otra pantalla.
      expect(abrirResumenAlEntrar({ ...entrada, ruta: "/partidos/abc" })).toBe(false);
      expect(abrirResumenAlEntrar({ ...entrada, ruta: "/partidos/desafios" })).toBe(false);
      expect(abrirResumenAlEntrar({ ...entrada, ruta: "/estadisticas" })).toBe(false);
      expect(abrirResumenAlEntrar({ ...entrada, busqueda: "?tab=historial" })).toBe(false);
    });
  });

  it("el dueño lo revisa antes: el año que se está jugando", () => {
    expect(anioParaRevisar("2026-07-10")).toBe(2026);
    expect(anioParaRevisar("2027-01-10")).toBe(2026);
    expect(anioParaRevisar("2027-03-01")).toBe(2027);
  });
});

describe("resumen personal", () => {
  it("sin partidos en el año no hay resumen", () => {
    expect(calcularResumenPersonal(datos([partido("2026-03-01", [["lucho", 1]], 0)]), "nico")).toBeNull();
  });

  it("partidos, goles, resultados y el mejor partido", () => {
    const r = calcularResumenPersonal(
      datos([
        partido("2026-03-01", [["nico", 2], ["lucho", 1]], 1), // G
        partido("2026-03-08", [["nico", 0], ["lucho", 1]], 1), // E
        partido("2026-03-15", [["nico", 2]], 3, { rival: "Los Pumas" }), // P, 2 goles: el más reciente gana el empate
      ]),
      "nico"
    )!;
    expect(r.partidos).toBe(3);
    expect(r.goles).toBe(4);
    expect([r.ganados, r.empatados, r.perdidos]).toEqual([1, 1, 1]);
    expect(r.mejorPartido).toEqual({ goles: 2, rival: "Los Pumas", fecha: "2026-03-15" });
  });

  it("entre ellos: el resultado y el rival desde su equipo", () => {
    const p = partido("2026-04-01", [["lucho", 1]], 0, { rival: "Negros", nombre_equipo: "Blancos" }, [["nico", 3]]);
    const r = calcularResumenPersonal(datos([p]), "nico")!;
    expect(r.ganados).toBe(1);
    expect(r.mejorPartido?.rival).toBe("Blancos");
    // Entre ellos no hay "rival de siempre".
    expect(r.rival).toBeNull();
  });

  it("las presencias cuentan desde que entró, y la racha es la más larga", () => {
    const g = grupo({ miembros: [{ id: "nico", desde: "2026-03-05" }, { id: "lucho", desde: "2026-01-01" }] });
    const r = calcularResumenPersonal(
      datos(
        [
          partido("2026-03-01", [["lucho", 0]], 0), // antes de que entre: no cuenta
          partido("2026-03-08", [["nico", 0]], 0),
          partido("2026-03-15", [["nico", 0]], 0),
          partido("2026-03-22", [["lucho", 0]], 0), // faltó
          partido("2026-03-29", [["nico", 0]], 0),
          partido("2026-04-05", [["nico", 0]], 0),
          partido("2026-04-12", [["nico", 0]], 0),
        ],
        { grupos: [g] }
      ),
      "nico"
    )!;
    expect(r.presencias).toEqual([true, true, false, true, true, true]);
    expect(r.racha).toEqual({ partidos: 3, desde: "2026-03-29", hasta: "2026-04-12" });
  });

  it("si jugó antes de entrar oficialmente, cuenta desde ese partido", () => {
    const g = grupo({ miembros: [{ id: "nico", desde: "2026-06-01" }] });
    const r = calcularResumenPersonal(
      datos([partido("2026-03-01", [["nico", 0]], 0), partido("2026-03-08", [["lucho", 0]], 0)], { grupos: [g] }),
      "nico"
    )!;
    expect(r.presencias).toEqual([true, false]);
  });

  it("el socio: con el que más ganó, desde dos partidos juntos", () => {
    const r = calcularResumenPersonal(
      datos([
        partido("2026-03-01", [["nico", 1], ["lucho", 0], ["fede", 0]], 0),
        partido("2026-03-08", [["nico", 1], ["lucho", 0], ["fede", 0]], 0),
        partido("2026-03-15", [["nico", 0], ["fede", 0]], 2),
        partido("2026-03-22", [["nico", 1], ["lucho", 0]], 0),
        partido("2026-03-29", [["nico", 1], ["bauti", 0]], 0), // uno solo juntos: no alcanza
      ]),
      "nico"
    )!;
    expect(r.socio).toEqual({ persona: persona("lucho"), juntos: 3, ganados: 3 });
  });

  it("MVP: cuántas veces y si nadie del grupo tuvo más", () => {
    const ps = [partido("2026-03-01", [["nico", 0], ["lucho", 0]], 0), partido("2026-03-08", [["nico", 0], ["lucho", 0]], 0)];
    const ganadores: GanadorFila[] = [
      { partido_id: ps[0].fila.id, tipo: "MVP", jugador_id: "nico" },
      { partido_id: ps[1].fila.id, tipo: "MVP", jugador_id: "lucho" },
      { partido_id: ps[1].fila.id, tipo: "PEOR", jugador_id: "nico" },
    ];
    const r = calcularResumenPersonal(datos(ps, { ganadores }), "nico")!;
    expect(r.mvp).toBe(1);
    // Empatado con Lucho cuenta como que nadie tuvo más.
    expect(r.mvpMaximo).toBe("Martes FC");

    const sinMvp = calcularResumenPersonal(datos(ps, { ganadores, grupos: [grupo({ votaMvp: false })] }), "nico")!;
    expect(sinMvp.mvp).toBe(0);
    expect(sinMvp.mvpMaximo).toBeNull();

    // La carta de cierre no muestra "0 MVP": pone los ganados y la efectividad.
    expect(numerosDelCierre(r).map(([et]) => et)).toEqual(["Partidos", "Goles", "MVP", "Ganados", "Racha", "Socio"]);
    expect(numerosDelCierre(sinMvp).map(([et]) => et)).toEqual([
      "Partidos",
      "Goles",
      "Ganados",
      "Efectividad",
      "Racha",
      "Socio",
    ]);
  });

  it("cancha y rival: el que más se repite, desde dos veces", () => {
    const r = calcularResumenPersonal(
      datos(
        [
          partido("2026-03-01", [["nico", 0]], 0, { cancha_id: "c1", lugar: "once unidos", rival: "los pumas" }),
          partido("2026-03-08", [["nico", 0]], 0, { cancha_id: "c1", lugar: "Once Unidos", rival: "Los Pumas" }),
          partido("2026-03-15", [["nico", 0]], 0, { lugar: "Club Social", rival: "Fernet" }),
        ],
        { canchas: { c1: "Once Unidos" } }
      ),
      "nico"
    )!;
    expect(r.cancha).toEqual({ nombre: "Once Unidos", partidos: 2 });
    expect(r.rival).toEqual({ nombre: "Los Pumas", veces: 2 });

    const unaVez = calcularResumenPersonal(datos([partido("2026-03-01", [["nico", 0]], 0)]), "nico")!;
    expect(unaVez.cancha).toBeNull();
    expect(unaVez.rival).toBeNull();

    // Dos rivales con las mismas veces: ninguno es "el de siempre".
    const empate = calcularResumenPersonal(
      datos(["03-01", "03-08", "03-15", "03-22"].map((d, i) => partido(`2026-${d}`, [["nico", 0]], 0, { rival: i % 2 ? "Fernet" : "Pumas" }))),
      "nico"
    )!;
    expect(empate.rival).toBeNull();
  });
});

describe("resumen del grupo", () => {
  it("hace falta un mínimo de partidos", () => {
    expect(calcularResumenGrupo(datos([partido("2026-03-01", [["nico", 0]], 0), partido("2026-03-08", [["nico", 0]], 0)]), "g1")).toBeNull();
  });

  it("totales: G/E/P y goles solo contra otros; si solo juegan entre ellos, todos los goles", () => {
    const r = calcularResumenGrupo(
      datos([
        partido("2026-03-01", [["nico", 2], ["lucho", 1]], 1), // G 3-1
        partido("2026-03-08", [["nico", 0]], 2), // P 0-2
        partido("2026-03-15", [["lucho", 2]], 0, { rival: "Negros", nombre_equipo: "Blancos" }, [["fede", 1]]), // entre ellos 2-1
      ]),
      "g1"
    )!;
    expect(r.partidos).toBe(3);
    expect(r.externos).toBe(2);
    expect(r.jugadores).toBe(3);
    // El 2-1 entre ellos no suma a los goles del equipo.
    expect(r.goles).toBe(3 + 0);
    expect(r.golesEnContra).toBe(3);
    expect([r.ganados, r.empatados, r.perdidos]).toEqual([1, 0, 1]);

    const soloEntreEllos = calcularResumenGrupo(
      datos(
        ["03-01", "03-08", "03-15"].map((d) =>
          partido(`2026-${d}`, [["lucho", 2]], 0, { rival: "Negros", nombre_equipo: "Blancos" }, [["fede", 1]])
        )
      ),
      "g1"
    )!;
    expect(soloEntreEllos.externos).toBe(0);
    expect(soloEntreEllos.goles).toBe(9);
  });

  it("el partido del año: la goleada más grande, o si no, el de más goles", () => {
    const conGoleada = calcularResumenGrupo(
      datos([
        partido("2026-03-01", [["nico", 6]], 3, { rival: "Los Pumas" }),
        partido("2026-03-08", [["nico", 5]], 1, { rival: "Fernet" }), // +4 con más goles: la del año
        partido("2026-03-15", [["nico", 7]], 6),
        partido("2026-03-22", [["nico", 4]], 0), // +4 también, pero con menos goles
      ]),
      "g1"
    )!;
    expect(conGoleada.partidoDelAnio).toMatchObject({ rival: "Fernet", golesNosotros: 5, golesRival: 1, motivo: "goleada", nosotros: "Martes FC" });

    const sinGoleada = calcularResumenGrupo(
      datos([
        partido("2026-03-01", [["nico", 2]], 1),
        partido("2026-03-08", [["nico", 4]], 4, { rival: "Los Pumas" }),
        partido("2026-03-15", [["nico", 1]], 0),
      ]),
      "g1"
    )!;
    expect(sinGoleada.partidoDelAnio).toMatchObject({ rival: "Los Pumas", golesNosotros: 4, golesRival: 4, motivo: "goles" });
  });

  it("los que más: goleador, MVP, presente y dupla; con más de dos empatados no hay premio", () => {
    const ps = [
      partido("2026-03-01", [["nico", 2], ["lucho", 1], ["fede", 0]], 0),
      partido("2026-03-08", [["nico", 1], ["lucho", 2], ["fede", 0]], 0),
      partido("2026-03-15", [["nico", 1], ["lucho", 1]], 0),
    ];
    const ganadores: GanadorFila[] = ps.map((p) => ({ partido_id: p.fila.id, tipo: "MVP", jugador_id: "nico" }));
    const r = calcularResumenGrupo(datos(ps, { ganadores }), "g1")!;
    const premio = (clave: string) => r.losQueMas.find((p) => p.clave === clave);
    expect(premio("goleador")).toEqual({ clave: "goleador", personas: [persona("nico"), persona("lucho")], valor: "4 goles" });
    expect(premio("mvp")).toEqual({ clave: "mvp", personas: [persona("nico")], valor: "3 veces" });
    expect(premio("presente")?.personas.map((p) => p.id)).toEqual(["nico", "lucho"]);
    expect(premio("presente")?.valor).toBe("3 de 3");
    expect(premio("dupla")).toEqual({ clave: "dupla", personas: [persona("lucho"), persona("nico")], valor: "3 ganados" });

    const tresEmpatados = calcularResumenGrupo(
      datos([
        partido("2026-03-01", [["nico", 1], ["lucho", 1], ["fede", 1]], 0),
        partido("2026-03-08", [["nico", 0], ["lucho", 0], ["fede", 0]], 0),
        partido("2026-03-15", [["nico", 0], ["lucho", 0], ["fede", 0]], 0),
      ]),
      "g1"
    )!;
    expect(tresEmpatados.losQueMas.find((p) => p.clave === "goleador")).toBeUndefined();
  });

  it("los que menos: solo los que siguen, con mínimos, y cada uno una sola vez", () => {
    const fechas = ["03-01", "03-08", "03-15", "03-22", "03-29", "04-05"].map((d) => `2026-${d}`);
    const ps = fechas.map((f, i) =>
      partido(
        f,
        [
          ["nico", 2],
          ["lucho", 1],
          // Bauti juega todos y no hace goles; Gonza viene a 2 de 6; el ex no sigue en el grupo.
          ["bauti", 0],
          ...(i < 2 ? ([["gonza", 0]] as [string, number][]) : []),
          ...(i < 1 ? ([["ex", 0]] as [string, number][]) : []),
        ],
        0
      )
    );
    const ganadores: GanadorFila[] = [
      { partido_id: ps[0].fila.id, tipo: "PEOR", jugador_id: "gonza" },
      { partido_id: ps[1].fila.id, tipo: "PEOR", jugador_id: "bauti" },
      { partido_id: ps[2].fila.id, tipo: "PEOR", jugador_id: "lucho" },
      { partido_id: ps[3].fila.id, tipo: "PEOR", jugador_id: "lucho" },
    ];
    const r = calcularResumenGrupo(datos(ps, { ganadores }), "g1")!;
    expect(r.losQueMenos).toEqual([
      { clave: "fantasma", personas: [persona("gonza")], valor: "Vino a 2 de 6" },
      { clave: "sequia", personas: [persona("bauti")], valor: "0 goles en 6 partidos" },
      { clave: "peor", personas: [persona("lucho")], valor: "2 veces" },
    ]);
  });

  it("sin goles cargados por jugador no hay goleador ni sequía", () => {
    const ps = [1, 2, 3].map((i) => partido(`2026-03-0${i}`, [["nico", 0], ["lucho", 0], ["bauti", 0]], 0, { goles_otros: 3 }));
    const r = calcularResumenGrupo(datos(ps), "g1")!;
    expect(r.goles).toBe(9);
    expect(r.losQueMas.find((p) => p.clave === "goleador")).toBeUndefined();
    expect(r.losQueMenos.find((p) => p.clave === "sequia")).toBeUndefined();
  });
});

describe("una vez que sale no entran partidos nuevos", () => {
  const corte = "2026-12-21T13:24:12.570811+00:00";

  function armar() {
    // Uno viejo (sin fecha de carga guardada), uno cargado antes de salir, uno
    // cargado antes con la votación todavía en curso al salir, y uno cargado después.
    const viejo = partido("2026-03-01", [["nico", 1], ["lucho", 0]], 0);
    const cerrado = partido("2026-12-13", [["nico", 2], ["lucho", 0]], 1);
    const enCurso = partido("2026-12-20", [["nico", 1], ["lucho", 1]], 0);
    const tarde = partido("2026-12-28", [["nico", 3], ["lucho", 0]], 0);
    const filas = [
      { ...viejo.fila, resultado_cargado_en: null },
      { ...cerrado.fila, resultado_cargado_en: "2026-12-14T01:00:00Z" },
      { ...enCurso.fila, resultado_cargado_en: "2026-12-21T05:36:08.201008+00:00" },
      { ...tarde.fila, resultado_cargado_en: "2026-12-29T02:00:00Z" },
    ];
    const ganadores: GanadorFila[] = [viejo, cerrado, enCurso, tarde].map((p) => ({
      partido_id: p.fila.id,
      tipo: "MVP",
      jugador_id: "nico",
    }));
    return { filas, ganadores, jugadores: [viejo, cerrado, enCurso, tarde].flatMap((p) => p.jugadores), ids: filas.map((f) => f.id) };
  }

  it("sin corte (todavía no salió) va todo", () => {
    const { filas, ganadores } = armar();
    expect(alCorte(filas, ganadores, null)).toEqual({ partidos: filas, ganadores });
  });

  it("solo los partidos cargados antes de salir, con su MVP y Peor", () => {
    const { filas, ganadores, ids } = armar();
    const r = alCorte(filas, ganadores, corte);
    expect(r.partidos.map((p) => p.id)).toEqual(ids.slice(0, 3));
    expect(r.ganadores.map((g) => g.partido_id)).toEqual(ids.slice(0, 3));
  });

  it("una votación en curso al salir suma cuando cierra; un partido cargado después no entra", () => {
    const { filas, ganadores, jugadores } = armar();
    const resumen = (g: GanadorFila[]) => {
      const x = alCorte(filas, g, corte);
      return calcularResumenPersonal({ ...datos([]), partidos: x.partidos, jugadores, ganadores: x.ganadores }, "nico");
    };
    // Al salir la votación del 20/12 estaba abierta: todavía sin ganador.
    expect(resumen(ganadores.slice(0, 2))).toMatchObject({ partidos: 3, goles: 4, mvp: 2 });
    // Cuando cierra suma su MVP; el del 28/12 sigue afuera aunque tenga el suyo.
    expect(resumen(ganadores)).toMatchObject({ partidos: 3, goles: 4, mvp: 3 });
  });
});
