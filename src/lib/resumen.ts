/**
 * Resumen de temporada ("tu 2026"): tarjetas tipo historia, una serie de
 * cada persona (suma todos sus grupos) y otra de cada grupo (los que más y
 * los que menos). Acá están los datos que muestran las tarjetas
 * (components/resumen).
 */

export interface PersonaResumen {
  id: string;
  apodo: string;
  fotoUrl: string | null;
}

export interface GrupoResumen {
  id: string;
  nombre: string;
  logoUrl: string | null;
}

export interface ResumenPersonal {
  anio: number;
  yo: PersonaResumen;
  grupos: GrupoResumen[];
  /** Partidos que jugó en el año. */
  partidos: number;
  /**
   * Un lugar por cada partido jugado de sus grupos desde que entró, en orden:
   * true si jugó. Para la grilla de presencias (y el % de asistencia).
   */
  presencias: boolean[];
  goles: number;
  mejorPartido: { goles: number; rival: string; fecha: string } | null;
  ganados: number;
  empatados: number;
  perdidos: number;
  mvp: number;
  /** El grupo donde nadie tuvo más MVP que él (con al menos uno), o null. */
  mvpMaximo: string | null;
  /** El compañero con el que más ganó. */
  socio: { persona: PersonaResumen; juntos: number; ganados: number } | null;
  /** Partidos seguidos sin faltar (la más larga del año). */
  racha: { partidos: number; desde: string; hasta: string } | null;
  cancha: { nombre: string; partidos: number } | null;
  rival: { nombre: string; veces: number } | null;
}

export interface PremioResumen {
  clave: "goleador" | "mvp" | "presente" | "dupla" | "fantasma" | "sequia" | "peor";
  personas: PersonaResumen[];
  /** "15 goles", "17 de 17". */
  valor: string;
}

/** Cómo se llama cada premio en las tarjetas y en el afiche. */
export const TITULO_PREMIO: Record<PremioResumen["clave"], string> = {
  goleador: "Goleador",
  mvp: "Más veces MVP",
  presente: "Nunca falta",
  dupla: "Mejor dupla",
  fantasma: "El fantasma",
  sequia: "Sequía",
  peor: "Más veces Peor",
};

export interface ResumenGrupo {
  anio: number;
  grupo: GrupoResumen;
  partidos: number;
  /** Los partidos contra otros equipos (los de entre ellos no tienen ganado ni perdido para el grupo). */
  externos: number;
  /** Cuántos jugaron al menos un partido. */
  jugadores: number;
  /** Los que le hizo a otros equipos; si solo juega entre ellos, todos los de esos partidos. */
  goles: number;
  golesEnContra: number;
  ganados: number;
  empatados: number;
  perdidos: number;
  partidoDelAnio: {
    nosotros: string;
    rival: string;
    golesNosotros: number;
    golesRival: number;
    fecha: string;
    /** "goleada": la diferencia más grande; "goles": el que más goles tuvo. */
    motivo: "goleada" | "goles";
  } | null;
  losQueMas: PremioResumen[];
  losQueMenos: PremioResumen[];
}

/*
 * Cuándo se ve: el día de salida lo decide el dueño con la variable de
 * entorno RESUMEN_SALIDA (AAAA-MM-DD). Ese día aparece para todos y llega la
 * notificación (src/lib/resumen-aviso.ts); queda hasta el 15 de enero. Sin la
 * variable no sale: solo el dueño de la app (METRICAS_EMAILS) lo ve, para
 * revisarlo.
 */

/** El día de salida configurado, o null si todavía no se definió (o está mal escrito). */
export function diaDeSalida(valor: string | undefined = process.env.RESUMEN_SALIDA): string | null {
  const dia = valor?.trim() ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : null;
}

/** El año que resume una salida: si sale en enero, el que terminó. */
function anioDeLaSalida(salida: string): number {
  const anio = Number(salida.slice(0, 4));
  return salida.slice(5, 7) === "01" ? anio - 1 : anio;
}

/** De qué año se muestra el resumen un día dado (AAAA-MM-DD, en Argentina); null si no es época. */
export function anioDelResumen(hoy: string, salida: string | null): number | null {
  if (!salida) return null;
  const anio = anioDeLaSalida(salida);
  return hoy >= salida && hoy <= `${anio + 1}-01-15` ? anio : null;
}

/** Marca, en cada navegador, que ya se abrió el resumen de ese año (el valor es el año). */
export const RESUMEN_ABIERTO_COOKIE = "resumen_abierto";

export const RESUMEN_ABIERTO_COOKIE_OPTIONS = {
  path: "/",
  maxAge: 60 * 60 * 24 * 60,
  sameSite: "lax" as const,
  httpOnly: true,
};

/**
 * Si al abrir la app hay que llevarlo directo al resumen: solo la primera vez
 * que entra en época y si en ese navegador todavía no lo abrió (por el
 * cartel, el link o la notificación). Después lo encuentra en el cartel de
 * Partidos. Es al entrar a la app (Partidos cargada de cero, sin nada en la
 * URL), nunca al moverse adentro, ni si viene a ver otra pantalla.
 */
export function abrirResumenAlEntrar(e: {
  anio: number | null;
  ruta: string;
  busqueda: string;
  /** El encabezado Sec-Fetch-Mode: "navigate" cuando el navegador abre la página. */
  modo: string | null;
  cookie: string | undefined;
}): boolean {
  if (e.anio === null || e.cookie === String(e.anio)) return false;
  return e.ruta === "/partidos" && e.busqueda === "" && e.modo === "navigate";
}

/** El año que ve el dueño fuera de época: el que se está jugando (en enero, el que terminó). */
export function anioParaRevisar(hoy: string): number {
  const anio = Number(hoy.slice(0, 4));
  return hoy.slice(5, 7) === "01" ? anio - 1 : anio;
}

/** "1 gol", "3 goles". */
export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** El porcentaje entero, sin dividir por cero. */
export function porcentaje(parte: number, total: number): number {
  return total > 0 ? Math.round((parte / total) * 100) : 0;
}

/**
 * Los seis números de la carta de cierre (la misma en la pantalla y en la
 * imagen para compartir). Sin MVP no mostramos un "0": va la cantidad de
 * ganados y el porcentaje pasa a llamarse efectividad.
 */
export function numerosDelCierre(r: ResumenPersonal): [string, string][] {
  const pct = `${porcentaje(r.ganados, r.partidos)}%`;
  return [
    ["Partidos", String(r.partidos)],
    ["Goles", String(r.goles)],
    ...(r.mvp > 0
      ? ([
          ["MVP", String(r.mvp)],
          ["Ganados", pct],
        ] as [string, string][])
      : ([
          ["Ganados", String(r.ganados)],
          ["Efectividad", pct],
        ] as [string, string][])),
    ["Racha", r.racha ? String(r.racha.partidos) : "–"],
    ["Socio", r.socio ? r.socio.persona.apodo.toUpperCase() : "–"],
  ];
}

/** "6 de octubre". */
export function fechaLarga(fecha: string): string {
  return new Date(fecha + "T00:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "long" });
}

/** "6 OCT". */
export function fechaCorta(fecha: string): string {
  return new Date(fecha + "T00:00:00")
    .toLocaleDateString("es-AR", { day: "numeric", month: "short" })
    .replace(".", "")
    .toUpperCase();
}
