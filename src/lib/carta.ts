import {
  armarPartidos,
  posiblesEnGrupo,
  rachaMasLarga,
  resultadoDe,
  type DatosResumen,
  type Partido,
} from "@/lib/resumen-calculo";

/*
 * La carta de jugador: una media del 45 al 95 y seis atributos del 40 al 99,
 * con lo que jugó en el año en un grupo. Al estilo de las cartas de los
 * juegos de fútbol: bronce hasta 64, plata de 65 a 74 y oro desde 75.
 *
 * Las escalas son fijas (no contra el resto del grupo): un 80 vale lo mismo
 * en cualquier grupo, y si todos juegan bien pueden ser todos oro.
 */

export type ClaveAtributo = "GOL" | "GAN" | "PRE" | "MVP" | "CON" | "RAC";
export type Nivel = "bronce" | "plata" | "oro";

export interface Atributo {
  clave: ClaveAtributo;
  /** null si el grupo no vota (MVP, CON). */
  valor: number | null;
}

export interface Carta {
  jugadorId: string;
  anio: number;
  partidos: number;
  /** null con menos de MIN_PARTIDOS_CARTA: todavía no hay con qué medirlo. */
  media: number | null;
  nivel: Nivel | null;
  atributos: Atributo[];
}

/** Con menos partidos que esto la carta queda gris, sin media. */
export const MIN_PARTIDOS_CARTA = 3;
export const MEDIA_MIN = 45;
export const MEDIA_MAX = 95;

export const NOMBRE_ATRIBUTO: Record<ClaveAtributo, string> = {
  GOL: "Goles por partido",
  GAN: "Puntos sacados",
  PRE: "Presencia",
  MVP: "Veces MVP",
  CON: "Confiable (pocas veces peor)",
  RAC: "Racha sin faltar",
};

/** Cuánto pesa cada atributo en la media. */
const PESOS: Record<ClaveAtributo, number> = { GAN: 0.3, GOL: 0.2, MVP: 0.2, PRE: 0.15, CON: 0.1, RAC: 0.05 };

/** Lleva `v` de [v0, v1] a [a0, a1], sin pasarse de los extremos. */
function escala(v: number, v0: number, v1: number, a0: number, a1: number): number {
  const t = Math.min(1, Math.max(0, (v - v0) / (v1 - v0)));
  return Math.round(a0 + (a1 - a0) * t);
}

export function nivelDe(media: number): Nivel {
  if (media >= 75) return "oro";
  if (media >= 65) return "plata";
  return "bronce";
}

/** Los atributos ya en la escala 40–99 (null si el grupo no vota eso). */
export function atributos(v: {
  partidos: number;
  goles: number;
  /** Puntos sacados sobre los posibles (ganar 3, empatar 1), de 0 a 1. */
  puntos: number;
  /** Partidos jugados sobre los que pudo jugar, de 0 a 1. */
  presencia: number;
  mvp: number | null;
  peor: number | null;
  racha: number;
}): Atributo[] {
  const porPartido = (n: number) => (v.partidos > 0 ? n / v.partidos : 0);
  return [
    { clave: "GOL", valor: escala(porPartido(v.goles), 0, 1.2, 40, 99) },
    { clave: "GAN", valor: escala(v.puntos, 0, 1, 40, 99) },
    { clave: "PRE", valor: escala(v.presencia, 0, 1, 40, 99) },
    { clave: "MVP", valor: v.mvp === null ? null : escala(porPartido(v.mvp), 0, 0.3, 45, 99) },
    { clave: "CON", valor: v.peor === null ? null : escala(porPartido(v.peor), 0, 0.3, 95, 40) },
    { clave: "RAC", valor: escala(v.racha, 1, 15, 40, 99) },
  ];
}

/** La media: promedio con pesos de los atributos que hay, entre MEDIA_MIN y MEDIA_MAX. */
export function mediaDe(lista: Atributo[]): number {
  let suma = 0;
  let pesos = 0;
  for (const a of lista) {
    if (a.valor === null) continue;
    suma += a.valor * PESOS[a.clave];
    pesos += PESOS[a.clave];
  }
  const media = pesos > 0 ? suma / pesos : MEDIA_MIN;
  return Math.min(MEDIA_MAX, Math.max(MEDIA_MIN, Math.round(media)));
}

function cartaDe(
  datos: DatosResumen,
  grupoId: string,
  jugadorId: string,
  partidos: Partido[],
  mvp: Map<string, number> | null,
  peor: Map<string, number> | null
): Carta {
  const grupo = datos.grupos.find((g) => g.id === grupoId)!;
  const jugados = partidos.filter((p) => p.equipoDe.has(jugadorId));
  const posibles = posiblesEnGrupo(grupo, jugadorId, partidos);
  let goles = 0;
  let puntos = 0;
  for (const p of jugados) {
    goles += p.golesDe.get(jugadorId) ?? 0;
    const r = resultadoDe(p, p.equipoDe.get(jugadorId)!);
    puntos += r === "G" ? 3 : r === "E" ? 1 : 0;
  }
  const lista = atributos({
    partidos: jugados.length,
    goles,
    puntos: jugados.length > 0 ? puntos / (3 * jugados.length) : 0,
    presencia: posibles.length > 0 ? jugados.length / posibles.length : 0,
    mvp: mvp ? (mvp.get(jugadorId) ?? 0) : null,
    peor: peor ? (peor.get(jugadorId) ?? 0) : null,
    racha: rachaMasLarga(posibles.map((p) => p.equipoDe.has(jugadorId))).largo,
  });
  const medible = jugados.length >= MIN_PARTIDOS_CARTA;
  const media = medible ? mediaDe(lista) : null;
  return {
    jugadorId,
    anio: datos.anio,
    partidos: jugados.length,
    media,
    nivel: media === null ? null : nivelDe(media),
    atributos: lista,
  };
}

/** Las cartas de todos los que jugaron en el grupo en el año (y de los miembros que no jugaron). */
export function calcularCartas(datos: DatosResumen, grupoId: string): Map<string, Carta> {
  const grupo = datos.grupos.find((g) => g.id === grupoId);
  const cartas = new Map<string, Carta>();
  if (!grupo) return cartas;
  const partidos = armarPartidos(datos).filter((p) => p.fila.grupo_id === grupoId);
  const ids = new Set(partidos.map((p) => p.fila.id));
  const contar = (tipo: "MVP" | "PEOR") => {
    const veces = new Map<string, number>();
    for (const g of datos.ganadores) {
      if (g.tipo === tipo && ids.has(g.partido_id)) veces.set(g.jugador_id, (veces.get(g.jugador_id) ?? 0) + 1);
    }
    return veces;
  };
  const mvp = grupo.votaMvp ? contar("MVP") : null;
  const peor = grupo.votaPeor ? contar("PEOR") : null;
  const jugadores = new Set([...grupo.miembros.map((m) => m.id), ...partidos.flatMap((p) => [...p.equipoDe.keys()])]);
  for (const id of jugadores) cartas.set(id, cartaDe(datos, grupoId, id, partidos, mvp, peor));
  return cartas;
}
