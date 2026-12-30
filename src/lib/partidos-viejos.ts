import type { SupabaseClient } from "@supabase/supabase-js";
import { esPartidoInterno } from "@/lib/config";
import { claveDeNombre, type PartidoContraRival } from "@/lib/historial-rivales";
import { calcularResultado } from "@/lib/resultado";

/**
 * Los partidos ya jugados contra un rival escrito a mano que se le mandan a su
 * grupo para que los confirme (0051_partidos_viejos_rival.sql y etapa 3 de
 * docs/plan-link-rival.md).
 */

/** Un partido que se puede mandar, en la hoja para elegirlos. */
export interface OpcionVieja {
  id: string;
  fecha: string;
  rival: string;
  mios: number;
  suyos: number;
  /** Está anotado con el nombre de este rival: va arriba y el resto, aparte. */
  delRival: boolean;
  /** Si arranca elegido. */
  elegido: boolean;
}

/** Un partido que ya se mandó y no se confirmó (partidos_viejos_rival). */
export interface EnEspera {
  partidoId: string;
  /** El partido con cuyo link va (null si se sumó desde el historial). */
  invitacionId: string | null;
  /** El grupo que lo tiene que responder (null si nadie aceptó el link). */
  destino: string | null;
  rechazadoPor: string | null;
}

/** Sigue esperando a un grupo que lo tiene para responder: no se le puede mandar a otro. */
const esperaRespuesta = (e: EnEspera | undefined) => !!e?.destino && e.rechazadoPor !== e.destino;

function opciones(
  partidos: PartidoContraRival[],
  claves: Set<string>,
  elegido: (p: PartidoContraRival, delRival: boolean) => boolean
): OpcionVieja[] {
  return partidos.map((p) => {
    const delRival = claves.has(claveDeNombre(p.rival));
    return {
      id: p.id,
      fecha: p.fecha,
      rival: p.rival,
      mios: p.golesMios,
      suyos: p.golesRival,
      delRival,
      elegido: elegido(p, delRival),
    };
  });
}

/**
 * Los que pueden ir con el link de un partido. La primera vez arrancan elegidos
 * los que tienen el mismo rival; después, los que había dejado.
 */
export function viejosParaElLink(
  partidos: PartidoContraRival[],
  espera: EnEspera[],
  partido: { id: string; rival: string },
  yaEligio: boolean
): OpcionVieja[] {
  const porId = new Map(espera.map((e) => [e.partidoId, e]));
  return opciones(
    partidos.filter((p) => p.id !== partido.id && !esperaRespuesta(porId.get(p.id))),
    new Set([claveDeNombre(partido.rival)]),
    (p, delRival) => (yaEligio ? porId.get(p.id)?.invitacionId === partido.id : delRival)
  );
}

/** Los que se le pueden sumar a un grupo ya vinculado. `nombres`: cómo lo tenían anotado. */
export function viejosParaElGrupo(
  partidos: PartidoContraRival[],
  espera: EnEspera[],
  grupo: { id: string; nombres: string[] }
): OpcionVieja[] {
  const porId = new Map(espera.map((e) => [e.partidoId, e]));
  return opciones(
    partidos.filter((p) => !esperaRespuesta(porId.get(p.id)) && porId.get(p.id)?.rechazadoPor !== grupo.id),
    new Set(grupo.nombres.map(claveDeNombre)),
    (_, delRival) => delRival
  );
}

/** Lo que el grupo mandó y falta responder (o le rechazaron). RLS: solo para sus admins. */
export async function partidosEnEspera(supabase: SupabaseClient, grupoId: string): Promise<EnEspera[]> {
  const { data, error } = await supabase
    .from("partidos_viejos_rival")
    .select("partido_id, invitacion_id, rival_grupo_id, rechazado_por_grupo_id, invitaciones_rival(aceptada_por_grupo_id)")
    .eq("grupo_id", grupoId);
  if (error) console.error("No se pudieron leer los partidos viejos mandados:", error);
  // Los que se le avisaron a un grupo antes de jugar y todavía no respondió (0053): lo hace desde la invitación.
  const { data: avisados } = await supabase
    .from("invitaciones_rival")
    .select("partido_id, grupo_destino_id")
    .eq("grupo_id", grupoId)
    .not("grupo_destino_id", "is", null)
    .is("rechazada_en", null)
    .is("aceptada_en", null);
  const enInvitacion = (avisados ?? []).map((a) => ({
    partidoId: a.partido_id as string,
    invitacionId: null,
    destino: a.grupo_destino_id as string,
    rechazadoPor: null,
  }));
  const mandados = (data ?? []).map((v) => ({
    partidoId: v.partido_id,
    invitacionId: v.invitacion_id,
    destino:
      v.rival_grupo_id ??
      (v.invitaciones_rival as unknown as { aceptada_por_grupo_id: string | null } | null)?.aceptada_por_grupo_id ??
      null,
    rechazadoPor: v.rechazado_por_grupo_id,
  }));
  return [...mandados, ...enInvitacion];
}

/** Un partido que otro grupo anotó contra este y espera respuesta (get_partidos_por_confirmar). */
export interface PorConfirmar {
  partido_id: string;
  rival_id: string;
  rival_nombre: string;
  rival_logo_url: string | null;
  /** Cómo los tenían anotados. */
  nos_dicen: string;
  fecha: string;
  hora: string | null;
  lugar: string;
  /** El marcador desde el grupo que responde. */
  mios: number;
  suyos: number;
}

export async function partidosPorConfirmar(supabase: SupabaseClient, grupoId: string): Promise<PorConfirmar[]> {
  const { data, error } = await supabase.rpc("get_partidos_por_confirmar", { p_grupo_id: grupoId });
  if (error) console.error("No se pudieron leer los partidos por confirmar:", error);
  return (data ?? []) as PorConfirmar[];
}

/** "3 partidos: ganaron 1, empataron 1 y perdieron 1", desde el lado de quien lee. */
export function resumenDePartidos(partidos: { mios: number; suyos: number }[]): string {
  const contar = (r: "G" | "E" | "P") => partidos.filter((p) => calcularResultado(p.mios, p.suyos) === r).length;
  const partes = [
    [contar("G"), "ganaron"],
    [contar("E"), "empataron"],
    [contar("P"), "perdieron"],
  ]
    .filter(([n]) => n !== 0)
    .map(([n, verbo]) => `${verbo} ${n}`);
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}` : partes[0];
  return `${partidos.length} ${partidos.length === 1 ? "partido" : "partidos"}: ${lista}`;
}

/** Un partido del grupo que puede ser el mismo que cargó el rival por su lado. */
export interface PartidoPropio {
  id: string;
  /** "vs Martes FC · 21:00" o "vs Martes FC · 3 - 5". */
  texto: string;
}

/** Los partidos de estos grupos en esas fechas, contra otro equipo y sin vincular. Clave: "grupo|fecha". */
export async function partidosDeEsosDias(
  supabase: SupabaseClient,
  grupoIds: string[],
  fechas: string[],
  jugado: boolean
): Promise<Map<string, PartidoPropio[]>> {
  const porDia = new Map<string, PartidoPropio[]>();
  if (grupoIds.length === 0 || fechas.length === 0) return porDia;
  const { data } = await supabase
    .from("partidos")
    .select("id, grupo_id, fecha, hora, rival, goles_otros, goles_rival, partido_jugadores(goles, equipo)")
    .in("grupo_id", grupoIds)
    .in("fecha", [...new Set(fechas)])
    .eq("jugado", jugado)
    .is("desafio_id", null)
    .is("cancelado_en", null)
    .is("nombre_equipo", null);
  for (const p of data ?? []) {
    const jugadores = p.partido_jugadores as { goles: number; equipo: number }[];
    if (esPartidoInterno(jugadores.filter((j) => j.equipo === 2).length, null, null)) continue;
    const goles = p.goles_otros + jugadores.reduce((total, j) => total + j.goles, 0);
    const detalle = jugado ? `${goles} - ${p.goles_rival}` : p.hora?.slice(0, 5);
    const clave = `${p.grupo_id}|${p.fecha}`;
    porDia.set(clave, [
      ...(porDia.get(clave) ?? []),
      { id: p.id, texto: `vs ${p.rival}${detalle ? ` · ${detalle}` : ""}` },
    ]);
  }
  return porDia;
}
