import type { ConvocadoHero } from "@/components/partido/HeroProximoPartido";
import type { DatosSobre, GanadorSobre, PortadaSobre } from "@/components/sobres/comun";
import type { Insignia } from "@/components/Insignias";
import type { PuestoPodio } from "@/components/Podio";
import { atributos, mediaDe, nivelDe, type Carta } from "@/lib/carta";
import type { DesafioVista } from "@/lib/desafios";
import type { Bloqueo, ModoDisponibilidad } from "@/lib/types";
import { diaArgentina } from "@/lib/visitas";

/*
 * Los datos de ejemplo de la landing: un grupo inventado ("Martes FC") con el
 * que se dibujan los componentes reales de la app. Las caras son generadas,
 * no son de nadie. Las fechas se calculan al abrir la página, así el próximo
 * partido siempre es el martes que viene.
 */

export const GRUPO = { nombre: "Martes FC", logoUrl: "/landing/escudo-martes.webp" };
export const RIVAL = "Los Leones";
export const CANCHA = "Once Unidos";

export interface JugadorDemo {
  id: string;
  apodo: string;
  nombre: string;
  apellido: string;
  fotoUrl: string | null;
}

const jugador = (id: string, apodo: string, nombre: string, apellido: string, conFoto = true): JugadorDemo => ({
  id,
  apodo,
  nombre,
  apellido,
  fotoUrl: conFoto ? `/landing/caras/${id}.webp` : null,
});

export const J = {
  martin: jugador("martin", "Martín", "Martín", "Correa"),
  mati: jugador("mati", "Mati", "Matías", "Fernández"),
  lucho: jugador("lucho", "Lucho", "Lucas", "Romero"),
  nico: jugador("nico", "Nico", "Nicolás", "Acosta"),
  fede: jugador("fede", "Fede", "Federico", "Díaz"),
  bauti: jugador("bauti", "Bauti", "Bautista", "Ledesma"),
  facu: jugador("facu", "Facu", "Facundo", "Ríos"),
  juampi: jugador("juampi", "Juampi", "Juan Pablo", "Sosa", false),
  gonza: jugador("gonza", "Gonza", "Gonzalo", "Herrera", false),
  santi: jugador("santi", "Santi", "Santiago", "Paz", false),
};

/** La portada: el equipo en media cancha. `largo` va del medio (0) al arco (100); `ancho`, de lado a lado. */
export const EN_LA_CANCHA: { jugador: JugadorDemo; largo: number; ancho: number; confirmo: boolean }[] = [
  { jugador: J.mati, largo: 12, ancho: 50, confirmo: true },
  { jugador: J.lucho, largo: 37, ancho: 18, confirmo: true },
  { jugador: J.nico, largo: 39, ancho: 50, confirmo: true },
  { jugador: J.martin, largo: 37, ancho: 82, confirmo: true },
  { jugador: J.fede, largo: 66, ancho: 18, confirmo: true },
  { jugador: J.gonza, largo: 64, ancho: 50, confirmo: true },
  { jugador: J.juampi, largo: 66, ancho: 82, confirmo: false },
  { jugador: J.bauti, largo: 90, ancho: 50, confirmo: true },
];

/** Los dos equipos para jugar entre ellos, en el orden de las posiciones (primero el arquero). */
export const EQUIPOS: [JugadorDemo[], JugadorDemo[]] = [
  [J.bauti, J.fede, J.lucho, J.gonza, J.mati],
  [J.santi, J.juampi, J.martin, J.facu, J.nico],
];

export const CONVOCADOS: ConvocadoHero[] = EN_LA_CANCHA.map(({ jugador: j, confirmo }) => ({
  jugadorId: j.id,
  respuesta: confirmo ? "juega" : "pendiente",
  perfil: { apodo: j.apodo, foto_url: j.fotoUrl },
}));

/* ── Fechas ────────────────────────────────────────────────────────────── */

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const texto = (fecha: string, opciones: Intl.DateTimeFormatOptions) =>
  new Date(`${fecha}T00:00:00Z`).toLocaleDateString("es-AR", { ...opciones, timeZone: "UTC" });

const diaYMes = (fecha: string) => `${Number(fecha.slice(8, 10))}/${Number(fecha.slice(5, 7))}`;

export function fechasDemo() {
  const hoy = diaArgentina();
  const dia = new Date(`${hoy}T00:00:00Z`).getUTCDay();
  // El martes que viene; si hoy es martes, el de la otra semana.
  const proximo = sumarDias(hoy, (2 - dia + 7) % 7 || 7);
  const ultimo = sumarDias(proximo, dia === 2 ? -14 : -7);
  return {
    hoy,
    proximo,
    proximoCorto: `mar ${diaYMes(proximo)}`,
    proximoLargo: texto(proximo, { day: "numeric", month: "long" }),
    ultimoCorto: `martes ${diaYMes(ultimo)}`,
    ultimoLargo: `Martes, ${texto(ultimo, { day: "numeric", month: "long" })}`,
    desafio: sumarDias(proximo, 4),
    /** La semana entera que viene, para la agenda. */
    lunes: sumarDias(proximo, -1),
  };
}
export type FechasDemo = ReturnType<typeof fechasDemo>;

/* ── Después del partido ───────────────────────────────────────────────── */

export const GOLES: { jugador: JugadorDemo; goles: number }[] = [
  { jugador: J.mati, goles: 3 },
  { jugador: J.lucho, goles: 1 },
  { jugador: J.fede, goles: 1 },
];

const votado = ({ id, apodo, nombre, apellido, fotoUrl }: JugadorDemo, votos: number): GanadorSobre => ({
  id,
  apodo,
  nombre,
  apellido,
  fotoUrl,
  votos,
});

export const SOBRE: DatosSobre = {
  id: "landing-mvp",
  titulo: "Mejor Jugador",
  ganadores: [votado(J.mati, 4)],
  candidatos: [votado(J.mati, 4), votado(J.lucho, 2), votado(J.bauti, 1), votado(J.fede, 1)],
};

export const portada = (f: FechasDemo): PortadaSobre => ({
  grupo: GRUPO.nombre,
  logoUrl: GRUPO.logoUrl,
  fecha: f.ultimoCorto,
});

/* ── Los números de cada uno ───────────────────────────────────────────── */

/** La carta sale de la misma cuenta que en la app (lib/carta.ts). */
function carta(j: JugadorDemo, datos: Parameters<typeof atributos>[0]): { jugador: JugadorDemo; carta: Carta } {
  const lista = atributos(datos);
  const media = mediaDe(lista);
  return { jugador: j, carta: { jugadorId: j.id, partidos: datos.partidos, media, nivel: nivelDe(media), atributos: lista } };
}

export const CARTAS = [
  carta(J.mati, { partidos: 17, goles: 18, puntos: 0.69, presencia: 0.94, mvp: 4, peor: 0, racha: 10 }),
  carta(J.lucho, { partidos: 17, goles: 12, puntos: 0.67, presencia: 0.94, mvp: 5, peor: 1, racha: 12 }),
  carta(J.nico, { partidos: 18, goles: 10, puntos: 0.67, presencia: 1, mvp: 2, peor: 1, racha: 18 }),
  carta(J.bauti, { partidos: 15, goles: 1, puntos: 0.64, presencia: 0.83, mvp: 1, peor: 1, racha: 7 }),
  carta(J.facu, { partidos: 9, goles: 2, puntos: 0.41, presencia: 0.5, mvp: 0, peor: 1, racha: 3 }),
];

export const PODIO: PuestoPodio[] = [
  { jugadorId: J.mati.id, apodo: J.mati.apodo, fotoUrl: J.mati.fotoUrl, valor: 18, puesto: 1 },
  { jugadorId: J.lucho.id, apodo: J.lucho.apodo, fotoUrl: J.lucho.fotoUrl, valor: 12, puesto: 2 },
  { jugadorId: J.nico.id, apodo: J.nico.apodo, fotoUrl: J.nico.fotoUrl, valor: 10, puesto: 3 },
];

/** Los logros de Mati, con los mismos textos que en el perfil (jugadores/[id]/page.tsx). */
export const INSIGNIAS: Insignia[] = [
  {
    id: "goleador",
    icono: "gol",
    titulo: "Goleador del grupo",
    detalle: "Máximo goleador del grupo, con 18 goles.",
    requisito: "",
    desbloqueada: true,
  },
  {
    id: "hat-trick",
    icono: "gol",
    titulo: "Hat-trick",
    detalle: "Metió 3 goles en un partido.",
    requisito: "",
    desbloqueada: true,
  },
  {
    id: "presente",
    icono: "presencia",
    titulo: "Siempre presente",
    detalle: "10 partidos seguidos sin faltar.",
    requisito: "",
    desbloqueada: true,
  },
  {
    id: "figura",
    icono: "trofeo",
    titulo: "Figura",
    detalle: "",
    requisito: "Ser elegido Mejor Jugador 5 veces.",
    desbloqueada: false,
    progreso: 4 / 5,
    textoProgreso: "4 de 5",
  },
];

/* ── Desafío entre grupos ──────────────────────────────────────────────── */

export const desafio = (f: FechasDemo): DesafioVista => ({
  id: "landing",
  estado: "aceptado",
  fecha: f.desafio,
  hora: "19:00",
  lugar: "Club Social",
  created_at: f.hoy,
  soy_desafiante: true,
  rival_id: null,
  rival_nombre: "Real Asado",
  rival_logo_url: "/landing/escudo-rival.webp",
  partido_id: null,
  cancelado_por_mi_grupo: null,
  resultado_cargado: false,
  suspendido_por_mi_grupo: null,
  propuesta_fecha: null,
  propuesta_hora: null,
  propuesta_lugar: null,
  propuesta_es_mia: null,
  propuesta_vence_en: null,
  resultado_estado: "sin_cargar",
  marcador_mios: null,
  marcador_rival: null,
  resultado_pendiente_mios: null,
  resultado_pendiente_rival: null,
  resultado_pendiente_es_mio: null,
  resultado_pendiente_vence_en: null,
  ambos_propusieron: false,
});

/* ── Agenda ────────────────────────────────────────────────────────────── */

/** Cuándo no puede cada uno, por día (0 = lunes) y horas. Todos a la vez pueden el martes a la noche y el sábado a la tarde. */
const NO_PUEDEN: [string, number[], number, number][] = [
  ["mati", [0, 1, 2, 3, 4], 10, 18],
  ["mati", [2, 5], 18, 24],
  ["lucho", [0, 1, 2, 3, 4], 10, 19],
  ["lucho", [0, 4], 19, 24],
  ["nico", [0, 1, 2, 3, 4], 10, 17],
  ["nico", [3, 6], 17, 24],
  ["martin", [0, 1, 2, 3, 4], 10, 18],
  ["martin", [0, 5], 20, 24],
  ["fede", [0, 1, 2, 3], 12, 20],
  ["fede", [4, 5, 6], 19, 24],
  ["gonza", [0, 1, 2, 3, 4], 10, 18],
  ["gonza", [5, 6], 10, 14],
  ["juampi", [0, 2, 3], 10, 21],
  ["juampi", [1], 10, 21],
  ["bauti", [0, 2, 4], 18, 22],
  ["bauti", [6], 10, 17],
];

export function agenda(f: FechasDemo): { jugadores: { id: string; apodo: string; modo: ModoDisponibilidad }[]; bloqueos: Bloqueo[] } {
  return {
    jugadores: EN_LA_CANCHA.map(({ jugador: j }) => ({ id: j.id, apodo: j.apodo, modo: "no_puedo" })),
    bloqueos: NO_PUEDEN.flatMap(([id, dias, desde, hasta], i) =>
      dias.map((d) => ({
        id: `${i}-${d}`,
        jugador_id: id,
        grupo_id: null,
        tipo: "puntual" as const,
        fecha_desde: sumarDias(f.lunes, d),
        fecha_hasta: null,
        dia_semana: null,
        hora_desde: `${desde}:00`,
        hora_hasta: `${hasta}:00`,
        nota: null,
        excepciones: [],
        created_at: f.hoy,
      }))
    ),
  };
}
