import type { SupabaseClient } from "@supabase/supabase-js";
import { adminsDe } from "@/lib/admins";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { cuandoSeJuega } from "@/lib/mensajes-rival";
import { enviarPush } from "@/lib/push/send";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Los avisos al grupo invitado directo a un partido (0053_rivales_conocidos.sql).
 * Leen con la service role: las llaman acciones que ya comprobaron que quien las
 * usa es admin del grupo que cargó el partido.
 */

export interface Invitado {
  grupoId: string;
  /** El grupo que invita. */
  de: string;
  codigo: string;
  fecha: string;
  hora: string | null;
  lugar: string;
}

/** El grupo avisado de este partido que todavía no respondió (null si no hay). */
export async function getInvitado(partidoId: string): Promise<Invitado | null> {
  const { data } = await createAdminClient()
    .from("invitaciones_rival")
    .select("grupo_destino_id, partidos!inner(codigo_rival, fecha, hora, lugar, desafio_id), grupos!invitaciones_rival_grupo_id_fkey(nombre)")
    .eq("partido_id", partidoId)
    .not("grupo_destino_id", "is", null)
    .is("rechazada_en", null)
    .maybeSingle();
  const p = data?.partidos as unknown as
    | { codigo_rival: string; fecha: string; hora: string | null; lugar: string; desafio_id: string | null }
    | undefined;
  if (!data || !p || p.desafio_id) return null;
  return {
    grupoId: data.grupo_destino_id,
    de: (data.grupos as unknown as { nombre: string } | null)?.nombre ?? "El otro equipo",
    codigo: p.codigo_rival,
    fecha: p.fecha,
    hora: p.hora,
    lugar: p.lugar,
  };
}

export type Novedad = "invitacion" | "cambio" | "cancelado" | "repuesto" | "resultado" | "retirada";

/** Le avisa a los admins del grupo invitado. `excluir`: quien hizo el cambio, por si es admin de los dos. */
export async function avisarInvitado(invitado: Invitado | null, novedad: Novedad, excluir: string | null) {
  if (!invitado) return;
  const { de } = invitado;
  const cuando = cuandoSeJuega(invitado.fecha, invitado.hora);
  const dia = cuandoSeJuega(invitado.fecha, null);
  const avisos: Record<Novedad, { title: string; body: string }> = {
    invitacion: { title: `Partido contra ${de}`, body: `${cuando} en ${invitado.lugar}. Confirmen si juegan.` },
    cambio: { title: `Cambió el partido contra ${de}`, body: `Ahora es ${cuando} en ${invitado.lugar}. Confirmen si juegan.` },
    cancelado: { title: "Se canceló el partido", body: `${de} canceló el partido del ${dia}.` },
    repuesto: { title: "Al final se juega", body: `El partido contra ${de} del ${cuando} vuelve a estar en pie. Confirmen si juegan.` },
    resultado: { title: `${de} cargó el resultado`, body: `Es el del partido del ${dia}. Confirmen si fue así.` },
    retirada: { title: "Ya no juegan ese partido", body: `${de} retiró la invitación para el ${dia}.` },
  };
  const conLink = novedad !== "cancelado" && novedad !== "retirada";
  await enviarPush((await adminsDe(invitado.grupoId)).filter((id) => id !== excluir), {
    ...avisos[novedad],
    url: urlConGrupo(conLink ? `/rival/${invitado.codigo}` : "/partidos/desafios", invitado.grupoId),
  });
}

/** El partido pasó a ser contra otro (o entre ellos): el grupo avisado ya no va. Devuelve a quién avisarle. */
export async function retirarInvitado(supabase: SupabaseClient, partidoId: string): Promise<Invitado | null> {
  const invitado = await getInvitado(partidoId);
  const { error } = await supabase.rpc("retirar_invitacion_rival", { p_partido_id: partidoId });
  if (error) {
    console.error("No se pudo retirar la invitación:", error);
    return null;
  }
  return invitado;
}
