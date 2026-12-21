import { calcularResultado, type Resultado } from "@/lib/resultado";
import {
  plural,
  type GrupoResumen,
  type PersonaResumen,
  type PremioResumen,
  type ResumenGrupo,
  type ResumenPersonal,
} from "@/lib/resumen";

/*
 * Las cuentas del resumen de temporada, sin base de datos: reciben las filas
 * del año (ver src/lib/resumen-db.ts) y arman lo que muestran las tarjetas.
 * Se calcula en cada visita, pero una vez que sale queda como salió: entra
 * solo lo que estaba cargado y cerrado en ese momento (ver alCorte).
 */

/** Un partido jugado del año, con lo que hace falta para el resumen. */
export interface PartidoFila {
  id: string;
  grupo_id: string;
  fecha: string;
  hora: string | null;
  rival: string;
  nombre_equipo: string | null;
  goles_rival: number;
  goles_otros: number;
  desafio_id: string | null;
  lugar: string;
  cancha_id: string | null;
}

export interface JugadorFila {
  partido_id: string;
  jugador_id: string;
  goles: number;
  equipo: 1 | 2;
}

/** Quién ganó MVP o Peor en un partido (get_ganadores_periodo, 0046). */
export interface GanadorFila {
  partido_id: string;
  tipo: "MVP" | "PEOR";
  jugador_id: string;
}

/** Un partido con las dos fechas que hacen falta para congelar el resumen (ver alCorte). */
export interface PartidoConFechas extends PartidoFila {
  /** Cuándo se cargó el resultado; null en los que se cargaron antes de que se guardara (0043). */
  resultado_cargado_en: string | null;
  /** Cuándo cierra (o cerró) la votación por tiempo; null en los de antes de que se guardara (0029). */
  votacion_cierra_en: string | null;
}

/** ¿Algo de la base (fecha y hora, o null si es de antes de que se guardara) pasó antes del corte? */
function antesDelCorte(momento: string | null, corte: string): boolean {
  return momento === null || Date.parse(momento) <= Date.parse(corte);
}

/**
 * El resumen queda como salió (`corte`: cuándo se mandó la notificación,
 * resumen_avisos). Solo entran los partidos con el resultado ya cargado a esa
 * hora, y MVP y Peor de las votaciones que ya habían cerrado por tiempo: una
 * que estaba abierta no suma después aunque cierre. Sin corte (todavía no
 * salió, lo está revisando el dueño) va todo, en vivo.
 *
 * No lo frena: un gol corregido después en un partido que ya contaba, ni una
 * votación que cerró antes de tiempo porque votaron todos dentro de las 48 h
 * previas al corte (esa queda afuera; no se guarda cuándo se completó).
 */
export function alCorte(
  partidos: PartidoConFechas[],
  ganadores: GanadorFila[],
  corte: string | null
): { partidos: PartidoConFechas[]; ganadores: GanadorFila[] } {
  if (!corte) return { partidos, ganadores };
  const quedan = partidos.filter((p) => antesDelCorte(p.resultado_cargado_en, corte));
  const votacionCerrada = new Set(quedan.filter((p) => antesDelCorte(p.votacion_cierra_en, corte)).map((p) => p.id));
  return { partidos: quedan, ganadores: ganadores.filter((g) => votacionCerrada.has(g.partido_id)) };
}

export interface GrupoDatos extends GrupoResumen {
  /** El nombre del primer equipo cuando juegan entre ellos (config del grupo). */
  nombreEquipo1: string;
  votaMvp: boolean;
  votaPeor: boolean;
  /** Los miembros de ahora y desde qué día están (AAAA-MM-DD). */
  miembros: { id: string; desde: string }[];
}

export interface DatosResumen {
  anio: number;
  grupos: GrupoDatos[];
  partidos: PartidoFila[];
  jugadores: JugadorFila[];
  ganadores: GanadorFila[];
  personas: Record<string, PersonaResumen>;
  /** Nombre de cada cancha por id. */
  canchas: Record<string, string>;
}

/** Desde cuántos partidos del año hay resumen del grupo. */
export const MIN_PARTIDOS_GRUPO = 3;
/** "Los que menos" (sequía, peor) solo entre los que jugaron al menos esto: con cariño, no al que vino una vez. */
export const MIN_PARTIDOS_MENOS = 3;
/** El fantasma: solo si pudo venir a esta cantidad y fue a menos de la mitad. */
export const MIN_POSIBLES_FANTASMA = 5;
/** Sequía: hasta este promedio de goles por partido. */
export const MAX_PROMEDIO_SEQUIA = 0.2;
/** Goleada: ganar por esta diferencia o más. */
export const DIFERENCIA_GOLEADA = 3;
/** Un premio con más empatados que esto no tiene ganador (no es de nadie). */
const MAX_EMPATADOS = 2;

export interface Partido {
  fila: PartidoFila;
  /** Entre ellos: alguien del grupo en el segundo equipo (o con los nombres de los dos equipos). */
  interno: boolean;
  golesEquipo1: number;
  golesEquipo2: number;
  equipoDe: Map<string, 1 | 2>;
  golesDe: Map<string, number>;
}

export function armarPartidos(datos: DatosResumen): Partido[] {
  const filasDe = new Map<string, JugadorFila[]>();
  for (const j of datos.jugadores) {
    const lista = filasDe.get(j.partido_id) ?? [];
    lista.push(j);
    filasDe.set(j.partido_id, lista);
  }
  return datos.partidos
    .map((fila) => {
      const filas = filasDe.get(fila.id) ?? [];
      const suma = (equipo: 1 | 2) => filas.filter((j) => j.equipo === equipo).reduce((t, j) => t + j.goles, 0);
      const hayEquipo2 = filas.some((j) => j.equipo === 2);
      return {
        fila,
        interno: !fila.desafio_id && (hayEquipo2 || !!fila.nombre_equipo?.trim()),
        golesEquipo1: suma(1) + fila.goles_otros,
        golesEquipo2: suma(2) + fila.goles_rival,
        equipoDe: new Map(filas.map((j) => [j.jugador_id, j.equipo])),
        golesDe: new Map(filas.map((j) => [j.jugador_id, j.goles])),
      };
    })
    .sort(
      (a, b) =>
        a.fila.fecha.localeCompare(b.fila.fecha) ||
        (a.fila.hora ?? "").localeCompare(b.fila.hora ?? "") ||
        a.fila.id.localeCompare(b.fila.id)
    );
}

/** El resultado visto desde un equipo. */
export function resultadoDe(p: Partido, equipo: 1 | 2): Resultado {
  return equipo === 1 ? calcularResultado(p.golesEquipo1, p.golesEquipo2) : calcularResultado(p.golesEquipo2, p.golesEquipo1);
}

/** Desde qué día cuentan sus faltas en un grupo: cuando entró o su primer partido, lo que sea antes. */
function inicioEnGrupo(grupo: GrupoDatos, jugadorId: string, partidos: Partido[]): string | null {
  const desde = grupo.miembros.find((m) => m.id === jugadorId)?.desde ?? null;
  const primero = partidos.find((p) => p.equipoDe.has(jugadorId))?.fila.fecha ?? null;
  if (desde && primero) return desde < primero ? desde : primero;
  return desde ?? primero;
}

/** Los partidos que pudo jugar (desde que empezó en el grupo). */
export function posiblesEnGrupo(grupo: GrupoDatos, jugadorId: string, partidos: Partido[]): Partido[] {
  const inicio = inicioEnGrupo(grupo, jugadorId, partidos);
  return inicio ? partidos.filter((p) => p.fila.fecha >= inicio) : [];
}

const normalizar = (texto: string) => texto.trim().toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "");

/**
 * Lo que más se repite (con al menos `minimo`): el nombre de la última vez y
 * cuántas veces. Si arriba hay empate no es "el de siempre": null.
 */
function masRepetido(nombres: string[], minimo: number): { nombre: string; veces: number } | null {
  const conteo = new Map<string, { nombre: string; veces: number }>();
  for (const nombre of nombres) {
    if (!nombre.trim()) continue;
    const clave = normalizar(nombre);
    const actual = conteo.get(clave);
    conteo.set(clave, { nombre: nombre.trim(), veces: (actual?.veces ?? 0) + 1 });
  }
  const orden = [...conteo.values()].sort((a, b) => b.veces - a.veces);
  const [mejor, segundo] = orden;
  if (!mejor || mejor.veces < minimo || segundo?.veces === mejor.veces) return null;
  return mejor;
}

/** La racha más larga de `true` seguidos, con dónde empieza y termina. */
export function rachaMasLarga(presencias: boolean[]): { largo: number; desde: number; hasta: number } {
  let mejor = { largo: 0, desde: -1, hasta: -1 };
  let largo = 0;
  presencias.forEach((jugo, i) => {
    largo = jugo ? largo + 1 : 0;
    if (largo > mejor.largo) mejor = { largo, desde: i - largo + 1, hasta: i };
  });
  return mejor;
}

/** Los que tienen el valor más alto (mayor a 0), si no son demasiados. */
function primeros(valores: Map<string, number>): string[] {
  const maximo = Math.max(0, ...valores.values());
  if (maximo <= 0) return [];
  const empatados = [...valores].filter(([, v]) => v === maximo).map(([id]) => id);
  return empatados.length <= MAX_EMPATADOS ? empatados : [];
}

function contarGanadores(ganadores: GanadorFila[], tipo: GanadorFila["tipo"], partidos: Set<string>) {
  const veces = new Map<string, number>();
  for (const g of ganadores) {
    if (g.tipo === tipo && partidos.has(g.partido_id)) veces.set(g.jugador_id, (veces.get(g.jugador_id) ?? 0) + 1);
  }
  return veces;
}

export function calcularResumenPersonal(datos: DatosResumen, yoId: string): ResumenPersonal | null {
  const yo = datos.personas[yoId];
  if (!yo) return null;
  const todos = armarPartidos(datos);
  const mios = todos.filter((p) => p.equipoDe.has(yoId));
  if (mios.length === 0) return null;

  const grupoDe = new Map(datos.grupos.map((g) => [g.id, g]));
  const jugueEn = new Set(mios.map((p) => p.fila.grupo_id));
  const grupos = datos.grupos.filter((g) => jugueEn.has(g.id));

  // Presencias y racha: en cada grupo, desde que empezó; la racha es la más larga de un mismo grupo.
  const presencias: { fecha: string; hora: string; jugo: boolean }[] = [];
  let racha: ResumenPersonal["racha"] = null;
  for (const grupo of grupos) {
    const delGrupo = todos.filter((p) => p.fila.grupo_id === grupo.id);
    const posibles = posiblesEnGrupo(grupo, yoId, delGrupo);
    const jugo = posibles.map((p) => p.equipoDe.has(yoId));
    posibles.forEach((p, i) => presencias.push({ fecha: p.fila.fecha, hora: p.fila.hora ?? "", jugo: jugo[i] }));
    const r = rachaMasLarga(jugo);
    if (r.largo > 0 && (!racha || r.largo > racha.partidos)) {
      racha = { partidos: r.largo, desde: posibles[r.desde].fila.fecha, hasta: posibles[r.hasta].fila.fecha };
    }
  }
  presencias.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));

  const conteo: Record<Resultado, number> = { G: 0, E: 0, P: 0 };
  const socios = new Map<string, { juntos: number; ganados: number }>();
  let goles = 0;
  let mejorPartido: ResumenPersonal["mejorPartido"] = null;
  for (const p of mios) {
    const miEquipo = p.equipoDe.get(yoId)!;
    const misGoles = p.golesDe.get(yoId) ?? 0;
    const resultado = resultadoDe(p, miEquipo);
    conteo[resultado] += 1;
    goles += misGoles;
    // El mejor: el de más goles; empatados, el más reciente.
    if (misGoles > 0 && (!mejorPartido || misGoles >= mejorPartido.goles)) {
      const grupo = grupoDe.get(p.fila.grupo_id);
      const rival =
        p.interno && miEquipo === 2 ? p.fila.nombre_equipo?.trim() || grupo?.nombreEquipo1 || "el otro equipo" : p.fila.rival;
      mejorPartido = { goles: misGoles, rival, fecha: p.fila.fecha };
    }
    for (const [otro, equipo] of p.equipoDe) {
      if (otro === yoId || equipo !== miEquipo) continue;
      const s = socios.get(otro) ?? { juntos: 0, ganados: 0 };
      s.juntos += 1;
      if (resultado === "G") s.ganados += 1;
      socios.set(otro, s);
    }
  }

  // El socio: con el que más ganó (y si empatan, con el que más jugó). Desde 2 partidos juntos.
  let socio: ResumenPersonal["socio"] = null;
  for (const [id, s] of socios) {
    const persona = datos.personas[id];
    if (!persona || s.juntos < 2) continue;
    if (!socio || s.ganados > socio.ganados || (s.ganados === socio.ganados && s.juntos > socio.juntos)) {
      socio = { persona, juntos: s.juntos, ganados: s.ganados };
    }
  }

  // MVP: solo en los grupos que lo votan.
  let mvp = 0;
  let mvpMaximo: string | null = null;
  for (const grupo of grupos) {
    if (!grupo.votaMvp) continue;
    const ids = new Set(todos.filter((p) => p.fila.grupo_id === grupo.id).map((p) => p.fila.id));
    const veces = contarGanadores(datos.ganadores, "MVP", ids);
    const mias = veces.get(yoId) ?? 0;
    mvp += mias;
    if (mias > 0 && !mvpMaximo && mias >= Math.max(...veces.values())) mvpMaximo = grupo.nombre;
  }

  const cancha = masRepetido(
    mios.map((p) => (p.fila.cancha_id && datos.canchas[p.fila.cancha_id]) || p.fila.lugar),
    2
  );
  const rival = masRepetido(
    mios.filter((p) => !p.interno).map((p) => p.fila.rival),
    2
  );

  return {
    anio: datos.anio,
    yo,
    grupos: grupos.map(({ id, nombre, logoUrl }) => ({ id, nombre, logoUrl })),
    partidos: mios.length,
    presencias: presencias.map((p) => p.jugo),
    goles,
    mejorPartido,
    ganados: conteo.G,
    empatados: conteo.E,
    perdidos: conteo.P,
    mvp,
    mvpMaximo,
    socio,
    racha,
    cancha: cancha && { nombre: cancha.nombre, partidos: cancha.veces },
    rival: rival && { nombre: rival.nombre, veces: rival.veces },
  };
}

export function calcularResumenGrupo(datos: DatosResumen, grupoId: string): ResumenGrupo | null {
  const grupo = datos.grupos.find((g) => g.id === grupoId);
  if (!grupo) return null;
  const partidos = armarPartidos(datos).filter((p) => p.fila.grupo_id === grupoId);
  if (partidos.length < MIN_PARTIDOS_GRUPO) return null;

  const externos = partidos.filter((p) => !p.interno);
  const conteo: Record<Resultado, number> = { G: 0, E: 0, P: 0 };
  for (const p of externos) conteo[resultadoDe(p, 1)] += 1;

  // Por jugador: partidos, goles, ganados.
  const jugados = new Map<string, number>();
  const golesDe = new Map<string, number>();
  const duplas = new Map<string, { juntos: number; ganados: number }>();
  for (const p of partidos) {
    for (const [id, equipo] of p.equipoDe) {
      jugados.set(id, (jugados.get(id) ?? 0) + 1);
      golesDe.set(id, (golesDe.get(id) ?? 0) + (p.golesDe.get(id) ?? 0));
      const gano = resultadoDe(p, equipo) === "G";
      for (const [otro, suEquipo] of p.equipoDe) {
        if (otro <= id || suEquipo !== equipo) continue;
        const clave = `${id}|${otro}`;
        const d = duplas.get(clave) ?? { juntos: 0, ganados: 0 };
        d.juntos += 1;
        if (gano) d.ganados += 1;
        duplas.set(clave, d);
      }
    }
  }

  const ids = new Set(partidos.map((p) => p.fila.id));
  const mvp = grupo.votaMvp ? contarGanadores(datos.ganadores, "MVP", ids) : new Map<string, number>();
  const peor = grupo.votaPeor ? contarGanadores(datos.ganadores, "PEOR", ids) : new Map<string, number>();
  const personas = (lista: string[]) => lista.map((id) => datos.personas[id]).filter(Boolean);
  const posibles = (id: string) => posiblesEnGrupo(grupo, id, partidos).length;
  const hayGolesDeJugadores = [...golesDe.values()].some((g) => g > 0);

  const losQueMas: PremioResumen[] = [];
  const agregar = (lista: PremioResumen[], clave: PremioResumen["clave"], ganadores: string[], valor: (id: string) => string) => {
    const quienes = personas(ganadores);
    if (quienes.length > 0) lista.push({ clave, personas: quienes, valor: valor(ganadores[0]) });
  };
  agregar(losQueMas, "goleador", primeros(golesDe), (id) => plural(golesDe.get(id)!, "gol", "goles"));
  agregar(losQueMas, "mvp", primeros(mvp), (id) => plural(mvp.get(id)!, "vez", "veces"));
  agregar(losQueMas, "presente", primeros(jugados), (id) => `${jugados.get(id)} de ${posibles(id)}`);
  let mejorDupla: [string, { juntos: number; ganados: number }] | null = null;
  for (const entrada of duplas) {
    const [, d] = entrada;
    if (d.ganados < 2) continue;
    if (!mejorDupla || d.ganados > mejorDupla[1].ganados || (d.ganados === mejorDupla[1].ganados && d.juntos > mejorDupla[1].juntos)) {
      mejorDupla = entrada;
    }
  }
  if (mejorDupla) agregar(losQueMas, "dupla", mejorDupla[0].split("|"), () => plural(mejorDupla[1].ganados, "ganado", "ganados"));

  // Los que menos: solo los que siguen en el grupo, y cada uno en un solo premio.
  const losQueMenos: PremioResumen[] = [];
  const usados = new Set<string>();
  const miembros = new Set(grupo.miembros.map((m) => m.id));
  const candidatos = [...jugados.keys()].filter((id) => miembros.has(id));
  const menor = (valores: Map<string, number>, desempate?: (id: string) => number): string[] => {
    const libres = [...valores].filter(([id]) => !usados.has(id));
    if (libres.length === 0) return [];
    const minimo = Math.min(...libres.map(([, v]) => v));
    let empatados = libres.filter(([, v]) => v === minimo).map(([id]) => id);
    if (desempate && empatados.length > 1) {
      const mejor = Math.max(...empatados.map(desempate));
      empatados = empatados.filter((id) => desempate(id) === mejor);
    }
    return empatados.length <= MAX_EMPATADOS ? empatados : [];
  };
  const marcar = (lista: string[]) => lista.forEach((id) => usados.add(id));

  const asistencia = new Map(
    candidatos
      .filter((id) => posibles(id) >= MIN_POSIBLES_FANTASMA && jugados.get(id)! / posibles(id) < 0.5)
      .map((id) => [id, jugados.get(id)! / posibles(id)])
  );
  const fantasmas = menor(asistencia);
  agregar(losQueMenos, "fantasma", fantasmas, (id) => `Vino a ${jugados.get(id)} de ${posibles(id)}`);
  marcar(fantasmas);

  if (hayGolesDeJugadores) {
    const promedio = new Map(
      candidatos
        .filter((id) => jugados.get(id)! >= MIN_PARTIDOS_MENOS && (golesDe.get(id) ?? 0) / jugados.get(id)! <= MAX_PROMEDIO_SEQUIA)
        .map((id) => [id, (golesDe.get(id) ?? 0) / jugados.get(id)!])
    );
    const sequia = menor(promedio, (id) => jugados.get(id)!);
    agregar(losQueMenos, "sequia", sequia, (id) =>
      `${plural(golesDe.get(id) ?? 0, "gol", "goles")} en ${jugados.get(id)} partidos`
    );
    marcar(sequia);
  }

  const peores = new Map([...peor].filter(([id]) => miembros.has(id) && !usados.has(id) && (jugados.get(id) ?? 0) >= MIN_PARTIDOS_MENOS));
  agregar(losQueMenos, "peor", primeros(peores), (id) => plural(peor.get(id)!, "vez", "veces"));

  return {
    anio: datos.anio,
    grupo: { id: grupo.id, nombre: grupo.nombre, logoUrl: grupo.logoUrl },
    partidos: partidos.length,
    externos: externos.length,
    jugadores: jugados.size,
    // Los goles del equipo: si juega contra otros, solo los que les hizo a otros (un
    // partido entre ellos no es del equipo); si solo juega entre ellos, todos.
    goles:
      externos.length > 0
        ? externos.reduce((t, p) => t + p.golesEquipo1, 0)
        : partidos.reduce((t, p) => t + p.golesEquipo1 + p.golesEquipo2, 0),
    golesEnContra: externos.reduce((t, p) => t + p.golesEquipo2, 0),
    ganados: conteo.G,
    empatados: conteo.E,
    perdidos: conteo.P,
    partidoDelAnio: partidoDelAnio(partidos, grupo),
    losQueMas,
    losQueMenos,
  };
}

/**
 * La goleada más grande contra otros (desde 3 de diferencia; con la misma
 * diferencia, la de más goles); si no hubo, el partido con más goles.
 * Empatados en todo, el más reciente.
 */
function partidoDelAnio(partidos: Partido[], grupo: GrupoDatos): ResumenGrupo["partidoDelAnio"] {
  let goleada: Partido | null = null;
  let masGoles: Partido | null = null;
  for (const p of partidos) {
    const diferencia = p.golesEquipo1 - p.golesEquipo2;
    if (!p.interno && diferencia >= DIFERENCIA_GOLEADA) {
      const actual = goleada ? goleada.golesEquipo1 - goleada.golesEquipo2 : -1;
      if (diferencia > actual || (diferencia === actual && p.golesEquipo1 >= goleada!.golesEquipo1)) goleada = p;
    }
    const total = p.golesEquipo1 + p.golesEquipo2;
    if (total > 0 && (!masGoles || total >= masGoles.golesEquipo1 + masGoles.golesEquipo2)) masGoles = p;
  }
  const elegido = goleada ?? masGoles;
  if (!elegido) return null;
  return {
    nosotros: elegido.interno ? elegido.fila.nombre_equipo?.trim() || grupo.nombreEquipo1 : grupo.nombre,
    rival: elegido.fila.rival,
    golesNosotros: elegido.golesEquipo1,
    golesRival: elegido.golesEquipo2,
    fecha: elegido.fila.fecha,
    motivo: goleada ? "goleada" : "goles",
  };
}
