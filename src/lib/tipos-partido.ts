import type { SupabaseClient } from "@supabase/supabase-js";

/** Qué partidos cuentan las tablas (ver get_goleadores en 0032_modo_juego.sql). */
export type FiltroPartidos = "todos" | "rivales" | "entre_nosotros";

export function leerFiltroPartidos(valor: string | undefined | null): FiltroPartidos {
  return valor === "rivales" || valor === "entre_nosotros" ? valor : "todos";
}

/** Los partidos jugados de un grupo y cuáles de ellos fueron entre ellos. */
export interface TiposDePartidos {
  jugados: string[];
  internos: Set<string>;
}

/**
 * Entre ellos = alguien del grupo jugó en el segundo equipo y no es un
 * desafío (como partido_es_interno en 0032, que usa get_goleadores).
 */
export async function tiposDePartidos(supabase: SupabaseClient, grupoId: string): Promise<TiposDePartidos> {
  const { data: partidos } = await supabase
    .from("partidos")
    .select("id, desafio_id")
    .eq("grupo_id", grupoId)
    .eq("jugado", true);
  const lista = partidos ?? [];
  const candidatos = lista.filter((p) => !p.desafio_id).map((p) => p.id);
  const { data: equipo2 } =
    candidatos.length > 0
      ? await supabase.from("partido_jugadores").select("partido_id").in("partido_id", candidatos).eq("equipo", 2)
      : { data: [] };
  return { jugados: lista.map((p) => p.id), internos: new Set((equipo2 ?? []).map((r) => r.partido_id)) };
}

/** Si el grupo jugó de los dos tipos (contra otros equipos y entre ellos): solo entonces se ofrece el filtro. */
export function hayDosTipos({ jugados, internos }: TiposDePartidos): boolean {
  return internos.size > 0 && internos.size < jugados.length;
}

/** Si un partido entra en el filtro. */
export function entraEnFiltro(filtro: FiltroPartidos, interno: boolean): boolean {
  return filtro === "todos" || (filtro === "entre_nosotros") === interno;
}

export interface GanadorVotacion {
  partido_id: string;
  tipo: "MVP" | "PEOR";
  jugador_id: string;
}

const PAGINA = 1000;

/**
 * Quién ganó MVP y Peor en cada partido del grupo (get_ganadores_periodo,
 * 0046): la misma regla que get_ranking_votos, pero por partido, para poder
 * contar solo los de un tipo.
 */
export async function ganadoresDeVotaciones(supabase: SupabaseClient, grupoId: string): Promise<GanadorVotacion[]> {
  const filas: GanadorVotacion[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .rpc("get_ganadores_periodo", { p_grupo_id: grupoId, p_desde: "2000-01-01", p_hasta: "9999-12-31" })
      .order("partido_id")
      .range(desde, desde + PAGINA - 1);
    if (error) throw error;
    filas.push(...((data ?? []) as GanadorVotacion[]));
    if (!data || data.length < PAGINA) return filas;
  }
}

/** Cuántas veces ganó cada jugador una categoría, contando solo los partidos dados. */
export function vecesElegido(
  ganadores: GanadorVotacion[],
  tipo: "MVP" | "PEOR",
  partidos: Set<string>
): Map<string, number> {
  const veces = new Map<string, number>();
  for (const g of ganadores) {
    if (g.tipo === tipo && partidos.has(g.partido_id)) veces.set(g.jugador_id, (veces.get(g.jugador_id) ?? 0) + 1);
  }
  return veces;
}
