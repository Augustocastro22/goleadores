import type { SupabaseClient } from "@supabase/supabase-js";
import { CONFIG_DEFAULTS, esPartidoInterno, getConfig, nombresDelPartido, type AppConfig } from "@/lib/config";
import { ganadoresDeEmpate } from "@/lib/desempate";
import { todas } from "@/lib/metricas";
import type { Equipo, Partido, Respuesta, Rol, TipoVoto } from "@/lib/types";
import { votacionCerrada } from "@/lib/votacion";

/**
 * Los grupos vistos desde afuera por el dueño de la app (/metricas/grupos).
 *
 * - Solo lee: no suma al dueño como miembro ni cierra votaciones o desempates
 *   vencidos (la pantalla del partido sí lo hace, y manda avisos).
 * - Las funciones de la base (get_ranking_votos, get_goleadores…) no devuelven
 *   nada a quien no es miembro, así que las cuentas se hacen acá con las
 *   mismas reglas (0040_cancelar_partido_tope_empates.sql).
 * - Los votos son secretos (ver /privacidad): quién votó se usa solo para
 *   contar y no sale de este archivo.
 */

export interface VotoCrudo {
  partido_id: string;
  tipo: TipoVoto;
  jugador_votado_id: string;
  jugador_que_vota_id: string;
}

export interface DesempateCrudo {
  partido_id: string;
  tipo: TipoVoto;
  candidatos: string[];
  resuelto: boolean;
  ganador_id: string | null;
}

/** Cómo terminó una categoría (MVP o Peor) de un partido con la votación cerrada. */
export interface ResultadoCategoria {
  ganadores: string[];
  /** Empate que todavía se está definiendo: los candidatos (y no hay ganadores). */
  porDefinir: string[];
  /** Cuántos votos recibió cada uno, de más a menos. */
  votos: { jugadorId: string; votos: number }[];
}

export interface VotacionPartido {
  cerrada: boolean;
  participantes: number;
  votaron: number;
  /** null mientras la votación está abierta, igual que para los miembros. */
  mvp: ResultadoCategoria | null;
  peor: ResultadoCategoria | null;
}

/** La misma regla que get_ganadores_votacion y get_ranking_votos (0040). */
export function resultadoCategoria(votados: string[], desempate: DesempateCrudo | undefined): ResultadoCategoria {
  const conteo = new Map<string, number>();
  for (const id of votados) conteo.set(id, (conteo.get(id) ?? 0) + 1);
  const votos = [...conteo].map(([jugadorId, n]) => ({ jugadorId, votos: n })).sort((a, b) => b.votos - a.votos);
  if (desempate && !desempate.resuelto) return { ganadores: [], porDefinir: desempate.candidatos, votos };
  if (desempate?.ganador_id) return { ganadores: [desempate.ganador_id], porDefinir: [], votos };
  const primeros = votos.filter((v) => v.votos === votos[0].votos).map((v) => v.jugadorId);
  return { ganadores: ganadoresDeEmpate(primeros), porDefinir: [], votos };
}

/** Cómo va o cómo terminó la votación de un partido (null: no tiene, o no se jugó). */
export function votacionDe(
  partido: Pick<Partido, "jugado" | "con_votacion" | "con_mvp" | "con_peor" | "votacion_cierra_en">,
  jugaron: string[],
  votos: VotoCrudo[],
  desempates: DesempateCrudo[],
  miembros: Set<string>,
  ahora: Date = new Date()
): VotacionPartido | null {
  if (!partido.jugado || !partido.con_votacion) return null;
  // Para saber si votaron todos cuentan solo los que siguen en el grupo (votacion_cerrada, 0029).
  const participantes = jugaron.filter((id) => miembros.has(id)).length;
  const votaronEn = (tipo: TipoVoto) => votos.filter((v) => v.tipo === tipo && miembros.has(v.jugador_que_vota_id)).length;
  const votosMvp = votaronEn("MVP");
  const votosPeor = votaronEn("PEOR");
  const { con_mvp: conMvp, con_peor: conPeor } = partido;
  const cerrada = votacionCerrada({
    cierraEn: partido.votacion_cierra_en,
    totalParticipantes: participantes,
    votosMvp,
    votosPeor,
    conMvp,
    conPeor,
    ahora,
  });
  const categoria = (tipo: TipoVoto) =>
    cerrada
      ? resultadoCategoria(
          votos.filter((v) => v.tipo === tipo).map((v) => v.jugador_votado_id),
          desempates.find((d) => d.tipo === tipo)
        )
      : null;
  return {
    cerrada,
    participantes,
    votaron: conMvp && conPeor ? Math.min(votosMvp, votosPeor) : conMvp ? votosMvp : votosPeor,
    mvp: categoria("MVP"),
    peor: categoria("PEOR"),
  };
}

async function leer<T>(pedido: ReturnType<typeof todas<T>>): Promise<T[]> {
  const { data, error } = await pedido;
  // Mejor que se vea el error a mostrar un grupo a medias.
  if (error) throw new Error(`No se pudo leer el grupo: ${error}`);
  return data;
}

// ─── La lista de grupos ──────────────────────────────────────────────────────

export interface GrupoResumen {
  id: string;
  nombre: string;
  logoUrl: string | null;
  creado: string;
  miembros: number;
  jugados: number;
  /** Fecha del último partido jugado. */
  ultimo: string | null;
  /** Fecha del próximo partido programado. */
  proximo: string | null;
}

/** Todos los grupos de la app, sin los eliminados (nadie los ve). */
export async function getGruposResumen(admin: SupabaseClient, hoy: string): Promise<GrupoResumen[]> {
  const [grupos, miembros, partidos] = await Promise.all([
    leer(
      todas<{ id: string; nombre: string; logo_url: string | null; created_at: string }>((a, b) =>
        admin.from("grupos").select("id, nombre, logo_url, created_at").is("eliminado_en", null).order("id").range(a, b)
      )
    ),
    leer(
      todas<{ grupo_id: string }>((a, b) =>
        admin.from("grupo_miembros").select("grupo_id").order("grupo_id").order("jugador_id").range(a, b)
      )
    ),
    leer(
      todas<Pick<Partido, "grupo_id" | "fecha" | "jugado" | "cancelado_en">>((a, b) =>
        admin.from("partidos").select("grupo_id, fecha, jugado, cancelado_en").order("id").range(a, b)
      )
    ),
  ]);
  const porId = new Map<string, GrupoResumen>(
    grupos.map((g) => [
      g.id,
      { id: g.id, nombre: g.nombre, logoUrl: g.logo_url, creado: g.created_at, miembros: 0, jugados: 0, ultimo: null, proximo: null },
    ])
  );
  for (const m of miembros) {
    const g = porId.get(m.grupo_id);
    if (g) g.miembros++;
  }
  for (const p of partidos) {
    const g = porId.get(p.grupo_id);
    if (!g) continue;
    if (p.jugado) {
      g.jugados++;
      if (!g.ultimo || p.fecha > g.ultimo) g.ultimo = p.fecha;
    } else if (!p.cancelado_en && p.fecha >= hoy && (!g.proximo || p.fecha < g.proximo)) {
      g.proximo = p.fecha;
    }
  }
  return [...porId.values()];
}

// ─── Un grupo ────────────────────────────────────────────────────────────────

export interface JugadorVisto {
  id: string;
  /** "Juan Pérez"; el apodo va aparte. */
  nombre: string;
  apodo: string;
  fotoUrl: string | null;
  /** null: ya no está en el grupo (sigue en las tablas con lo que hizo). */
  rol: Rol | null;
  partidos: number;
  goles: number;
  mvp: number;
  peor: number;
}

export interface PartidoVisto {
  id: string;
  fecha: string;
  hora: string | null;
  lugar: string;
  estado: "jugado" | "programado" | "cancelado";
  esDesafio: boolean;
  interno: boolean;
  nosotros: string;
  rival: string;
  /** Los goles de cada lado; null si no se jugó. */
  marcador: { nosotros: number; rival: number } | null;
  conMvp: boolean;
  conPeor: boolean;
  votacion: VotacionPartido | null;
  votacionCierraEn: string | null;
  jugadores: { jugadorId: string; equipo: Equipo; goles: number; respuesta: Respuesta }[];
}

export interface GrupoVisto {
  id: string;
  nombre: string;
  logoUrl: string | null;
  creado: string;
  miembros: number;
  config: AppConfig;
  /** Del más nuevo al más viejo. */
  partidos: PartidoVisto[];
  jugadores: JugadorVisto[];
}

type PerfilCrudo = { id: string; nombre: string; apellido: string; apodo: string; foto_url: string | null };

/** Un grupo con todos sus partidos y las tablas de sus jugadores. null si no existe o está eliminado. */
export async function getGrupoVisto(admin: SupabaseClient, grupoId: string): Promise<GrupoVisto | null> {
  const { data: grupo } = await admin
    .from("grupos")
    .select("id, nombre, logo_url, created_at")
    .eq("id", grupoId)
    .is("eliminado_en", null)
    .maybeSingle();
  if (!grupo) return null;

  const perfil = "profiles(id, nombre, apellido, apodo, foto_url)";
  const [config, partidos, jugadores, votos, desempates, miembros] = await Promise.all([
    getConfig(admin, grupoId),
    leer(todas<Partido>((a, b) => admin.from("partidos").select("*").eq("grupo_id", grupoId).order("id").range(a, b))),
    leer(
      todas<{ partido_id: string; jugador_id: string; goles: number; equipo: Equipo; respuesta: Respuesta; profiles: PerfilCrudo }>(
        (a, b) =>
          admin
            .from("partido_jugadores")
            .select(`partido_id, jugador_id, goles, equipo, respuesta, ${perfil}, partidos!inner(grupo_id)`)
            .eq("partidos.grupo_id", grupoId)
            .order("id")
            .range(a, b) as never
      )
    ),
    leer(
      todas<VotoCrudo>(
        (a, b) =>
          admin
            .from("votos")
            .select("partido_id, tipo, jugador_votado_id, jugador_que_vota_id, partidos!inner(grupo_id)")
            .eq("partidos.grupo_id", grupoId)
            .order("id")
            .range(a, b) as never
      )
    ),
    leer(
      todas<DesempateCrudo>(
        (a, b) =>
          admin
            .from("desempates")
            .select("partido_id, tipo, candidatos, resuelto, ganador_id, partidos!inner(grupo_id)")
            .eq("partidos.grupo_id", grupoId)
            .order("id")
            .range(a, b) as never
      )
    ),
    leer(
      todas<{ rol: Rol; profiles: PerfilCrudo }>(
        (a, b) =>
          admin.from("grupo_miembros").select(`rol, ${perfil}`).eq("grupo_id", grupoId).order("jugador_id").range(a, b) as never
      )
    ),
  ]);

  return armarGrupo({ grupo, config, partidos, jugadores, votos, desempates, miembros });
}

/** Cruza lo leído de la base. Aparte para poder probarlo sin base. */
export function armarGrupo({
  grupo,
  config = CONFIG_DEFAULTS,
  partidos,
  jugadores,
  votos,
  desempates,
  miembros,
  ahora = new Date(),
}: {
  grupo: { id: string; nombre: string; logo_url: string | null; created_at: string };
  config?: AppConfig;
  partidos: Partido[];
  jugadores: { partido_id: string; jugador_id: string; goles: number; equipo: Equipo; respuesta: Respuesta; profiles: PerfilCrudo }[];
  votos: VotoCrudo[];
  desempates: DesempateCrudo[];
  miembros: { rol: Rol; profiles: PerfilCrudo }[];
  ahora?: Date;
}): GrupoVisto {
  const porPartido = <T extends { partido_id: string }>(filas: T[]) => {
    const mapa = new Map<string, T[]>();
    for (const f of filas) {
      const lista = mapa.get(f.partido_id);
      if (lista) lista.push(f);
      else mapa.set(f.partido_id, [f]);
    }
    return (id: string) => mapa.get(id) ?? [];
  };
  const jugadoresDe = porPartido(jugadores);
  const votosDe = porPartido(votos);
  const desempatesDe = porPartido(desempates);

  const tabla = new Map<string, JugadorVisto>();
  const fila = (p: PerfilCrudo, rol: Rol | null = null) => {
    if (!tabla.has(p.id)) {
      tabla.set(p.id, {
        id: p.id,
        nombre: `${p.nombre} ${p.apellido}`.trim() || p.apodo,
        apodo: p.apodo || p.nombre,
        fotoUrl: p.foto_url,
        rol,
        partidos: 0,
        goles: 0,
        mvp: 0,
        peor: 0,
      });
    }
    return tabla.get(p.id)!;
  };
  for (const m of miembros) fila(m.profiles, m.rol);
  const idsMiembros = new Set(miembros.map((m) => m.profiles.id));

  const vistos = partidos.map((p): PartidoVisto => {
    const suyos = jugadoresDe(p.id);
    const golesDe = (equipo: Equipo) => suyos.filter((j) => j.equipo === equipo).reduce((t, j) => t + j.goles, 0);
    const interno = esPartidoInterno(suyos.filter((j) => j.equipo === 2).length, p.desafio_id, p.nombre_equipo);
    const votacion = votacionDe(p, suyos.map((j) => j.jugador_id), votosDe(p.id), desempatesDe(p.id), idsMiembros, ahora);
    for (const j of suyos) {
      const f = fila(j.profiles);
      if (p.jugado) {
        f.partidos++;
        f.goles += j.goles;
      }
    }
    for (const id of votacion?.mvp?.ganadores ?? []) if (tabla.has(id)) tabla.get(id)!.mvp++;
    for (const id of votacion?.peor?.ganadores ?? []) if (tabla.has(id)) tabla.get(id)!.peor++;
    return {
      id: p.id,
      fecha: p.fecha,
      hora: p.hora,
      lugar: p.lugar,
      estado: p.jugado ? "jugado" : p.cancelado_en ? "cancelado" : "programado",
      esDesafio: !!p.desafio_id,
      interno,
      ...nombresDelPartido(p, interno, config),
      marcador: p.jugado ? { nosotros: golesDe(1) + p.goles_otros, rival: golesDe(2) + p.goles_rival } : null,
      conMvp: p.con_votacion && p.con_mvp,
      conPeor: p.con_votacion && p.con_peor,
      votacion,
      votacionCierraEn: p.votacion_cierra_en,
      jugadores: suyos.map((j) => ({ jugadorId: j.jugador_id, equipo: j.equipo, goles: j.goles, respuesta: j.respuesta })),
    };
  });

  return {
    id: grupo.id,
    nombre: grupo.nombre,
    logoUrl: grupo.logo_url,
    creado: grupo.created_at,
    miembros: miembros.length,
    config,
    partidos: vistos.sort((a, b) => (b.fecha + (b.hora ?? "")).localeCompare(a.fecha + (a.hora ?? ""))),
    jugadores: [...tabla.values()],
  };
}
