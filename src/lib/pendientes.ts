import type { SupabaseClient } from "@supabase/supabase-js";
import { hoyArgentina, partidoYaPaso } from "@/lib/confirmacion";
import { votacionVencida } from "@/lib/votacion";
import type { Respuesta } from "@/lib/types";

/**
 * Cuántos días para atrás se miran los partidos: la votación dura 48 h desde
 * que se carga el resultado, y el resultado se carga a lo sumo unos días después.
 */
const DIAS_ATRAS = 14;

export interface FilaPendiente {
  respuesta: Respuesta;
  partido: {
    id: string;
    fecha: string;
    hora: string | null;
    jugado: boolean;
    cancelado_en: string | null;
    con_votacion: boolean;
    votacion_cierra_en: string | null;
  };
}

/**
 * Si la persona tiene algo para hacer en el grupo: confirmar si juega un
 * partido que viene, o votar en uno que jugó con la votación abierta.
 * `votados`: los partidos en los que ya votó.
 */
export function hayPendientes(filas: FilaPendiente[], votados: Set<string>, ahora: Date = new Date()): boolean {
  return filas.some(({ respuesta, partido: p }) => {
    if (!p.jugado) return respuesta === "pendiente" && !p.cancelado_en && !partidoYaPaso(p.fecha, p.hora, ahora);
    return (
      respuesta !== "no_juega" &&
      p.con_votacion &&
      !!p.votacion_cierra_en &&
      !votacionVencida(p.votacion_cierra_en, ahora) &&
      !votados.has(p.id)
    );
  });
}

/** Para el puntito de "Partidos" en la barra de abajo (ver hayPendientes). */
export async function tienePendientes(
  supabase: SupabaseClient,
  grupoId: string,
  userId: string,
  ahora: Date = new Date()
): Promise<boolean> {
  const desde = new Date(hoyArgentina(ahora) + "T00:00:00Z");
  desde.setUTCDate(desde.getUTCDate() - DIAS_ATRAS);

  const { data } = await supabase
    .from("partido_jugadores")
    .select(
      "respuesta, partidos!inner(id, grupo_id, fecha, hora, jugado, cancelado_en, con_votacion, votacion_cierra_en)"
    )
    .eq("jugador_id", userId)
    .eq("partidos.grupo_id", grupoId)
    .gte("partidos.fecha", desde.toISOString().slice(0, 10));
  const filas = ((data ?? []) as unknown as { respuesta: Respuesta; partidos: FilaPendiente["partido"] }[]).map(
    (f) => ({ respuesta: f.respuesta, partido: f.partidos })
  );
  if (filas.length === 0) return false;

  // Solo hace falta saber si votó en los que tienen la votación abierta.
  const conVotacion = filas.filter((f) => f.partido.jugado && f.partido.con_votacion).map((f) => f.partido.id);
  let votados = new Set<string>();
  if (conVotacion.length > 0) {
    const { data: votos } = await supabase
      .from("votos")
      .select("partido_id")
      .eq("jugador_que_vota_id", userId)
      .in("partido_id", conVotacion);
    votados = new Set((votos ?? []).map((v) => v.partido_id as string));
  }
  return hayPendientes(filas, votados, ahora);
}
