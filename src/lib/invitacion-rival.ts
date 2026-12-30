import { cache } from "react";
import { esPartidoInterno } from "@/lib/config";
import { conocidosPorNombre, type RivalConocido } from "@/lib/rivales-conocidos";
import { createAdminClient } from "@/lib/supabase/admin";

/** El partido de un link para el rival (/rival/<codigo>), visto desde el grupo que lo mandó. */
export interface InvitacionRival {
  partidoId: string;
  grupo: { id: string; nombre: string; logoUrl: string | null };
  /** Cómo escribieron al rival (el nombre sugerido si crea el grupo). */
  rivalEscrito: string;
  fecha: string;
  hora: string | null;
  lugar: string;
  cancelado: boolean;
  /** null = todavía no se cargó. "mios" son los del grupo que lo mandó. */
  resultado: { mios: number; suyos: number } | null;
  /** Ya lo aceptó un grupo (null si no, o si ese grupo ya no existe). */
  aceptado: boolean;
  aceptadoPorGrupoId: string | null;
  /** El grupo al que se le avisó directo y no respondió: el link es solo para ellos (0053). */
  destino: { id: string; nombre: string } | null;
  /** El marcador de los partidos que ya habían jugado y van con el link, desde quien lo abre. */
  viejos: { mios: number; suyos: number }[];
}

export const CODIGO_RIVAL = /^[0-9a-f]{10}$/;

/**
 * Lo que muestra el link a quien lo tenga, sin sesión: por eso se lee con la
 * service role, y solo con el código exacto (no permite listar ni buscar). Son
 * datos del partido y del grupo; nunca los jugadores ni quién hizo los goles.
 */
export const getInvitacionRival = cache(async (codigo: string): Promise<InvitacionRival | null> => {
  if (!CODIGO_RIVAL.test(codigo)) return null;
  const admin = createAdminClient();
  const { data: p } = await admin
    .from("partidos")
    .select(
      "id, fecha, hora, lugar, rival, nombre_equipo, jugado, cancelado_en, desafio_id, goles_otros, goles_rival, grupos!inner(id, nombre, logo_url, eliminado_en), partido_jugadores(goles, equipo)"
    )
    .eq("codigo_rival", codigo)
    .maybeSingle();
  if (!p) return null;

  const grupo = p.grupos as unknown as { id: string; nombre: string; logo_url: string | null; eliminado_en: string | null };
  const jugadores = p.partido_jugadores as { goles: number; equipo: number }[];
  // El que juegan entre ellos no tiene rival a quien mandárselo.
  const interno = esPartidoInterno(jugadores.filter((j) => j.equipo === 2).length, p.desafio_id, p.nombre_equipo);
  if (grupo.eliminado_en || interno) return null;

  let aceptadoPorGrupoId: string | null = null;
  if (p.desafio_id) {
    const { data: d } = await admin
      .from("desafios")
      .select("grupo_desafiante_id, grupo_desafiado_id")
      .eq("id", p.desafio_id)
      .maybeSingle();
    aceptadoPorGrupoId =
      (d?.grupo_desafiante_id === grupo.id ? d?.grupo_desafiado_id : d?.grupo_desafiante_id) ?? null;
  }

  const { data: aviso } = p.desafio_id
    ? { data: null }
    : await admin
        .from("invitaciones_rival")
        .select("destino:grupos!invitaciones_rival_grupo_destino_id_fkey(id, nombre)")
        .eq("partido_id", p.id)
        .is("rechazada_en", null)
        .maybeSingle();

  // Van solo los marcadores: cuáles son los ve recién quien acepta (0051_partidos_viejos_rival.sql).
  const { data: viejos } = await admin
    .from("partidos_viejos_rival")
    .select("partidos(jugado, desafio_id, goles_otros, goles_rival, partido_jugadores(goles, equipo))")
    .eq("invitacion_id", p.id);

  return {
    partidoId: p.id,
    grupo: { id: grupo.id, nombre: grupo.nombre, logoUrl: grupo.logo_url },
    rivalEscrito: p.rival,
    fecha: p.fecha,
    hora: p.hora,
    lugar: p.lugar,
    cancelado: !!p.cancelado_en && !p.jugado,
    resultado: p.jugado
      ? {
          mios: p.goles_otros + jugadores.reduce((total, j) => total + (j.equipo === 1 ? j.goles : 0), 0),
          suyos: p.goles_rival,
        }
      : null,
    aceptado: !!p.desafio_id,
    aceptadoPorGrupoId,
    destino: (aviso?.destino as unknown as { id: string; nombre: string } | null) ?? null,
    viejos: (viejos ?? [])
      .map(
        (v) =>
          v.partidos as unknown as {
            jugado: boolean;
            desafio_id: string | null;
            goles_otros: number;
            goles_rival: number;
            partido_jugadores: { goles: number; equipo: number }[];
          }
      )
      .filter((v) => v.jugado && !v.desafio_id)
      .map((v) => ({
        mios: v.goles_rival,
        suyos: v.goles_otros + v.partido_jugadores.reduce((total, j) => total + (j.equipo === 1 ? j.goles : 0), 0),
      })),
  };
});

/**
 * El grupo que ya jugó contra el que mandó el link y se llama como escribieron al
 * rival (o lo tenían escrito así). Es para que otro jugador de ese equipo no lo
 * cree de nuevo. Como get_rivales_conocidos (0053), pero con la service role:
 * quien abre el link no es del grupo que lo mandó. Con varios, el más reciente.
 */
export async function rivalYaEnLaApp(grupoId: string, rivalEscrito: string): Promise<RivalConocido | null> {
  const admin = createAdminClient();
  const [{ data: desafios, error }, { data: aceptadas }] = await Promise.all([
    admin
      .from("desafios")
      .select("grupo_desafiante_id, grupo_desafiado_id")
      .in("estado", ["aceptado", "suspendido"])
      .or(`grupo_desafiante_id.eq.${grupoId},grupo_desafiado_id.eq.${grupoId}`)
      .order("fecha", { ascending: false }),
    admin
      .from("invitaciones_rival")
      .select("aceptada_por_grupo_id, rival_original")
      .eq("grupo_id", grupoId)
      .not("aceptada_por_grupo_id", "is", null)
      .not("rival_original", "is", null),
  ]);
  // Sin este dato se ofrece crear el grupo, como siempre: no se corta por esto.
  if (error) console.error("No se pudo ver si el rival ya está en la app:", error);
  const ids = [
    ...new Set(
      (desafios ?? []).map((d) => (d.grupo_desafiante_id === grupoId ? d.grupo_desafiado_id : d.grupo_desafiante_id))
    ),
  ].filter((id): id is string => !!id);
  if (ids.length === 0) return null;

  const { data: grupos } = await admin.from("grupos").select("id, nombre, logo_url").in("id", ids).is("eliminado_en", null);
  const conocidos = ids.flatMap((id) => {
    const g = grupos?.find((x) => x.id === id);
    if (!g) return [];
    const otrosNombres = (aceptadas ?? []).filter((a) => a.aceptada_por_grupo_id === id).map((a) => a.rival_original as string);
    return [{ id, nombre: g.nombre as string, logoUrl: g.logo_url as string | null, otrosNombres }];
  });
  return conocidosPorNombre(conocidos, rivalEscrito)[0] ?? null;
}
