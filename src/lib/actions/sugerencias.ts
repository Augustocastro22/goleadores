"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getContexto, rolEn } from "@/lib/grupo";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { enviarPush } from "@/lib/push/send";
import { guardarGolesPartido } from "@/lib/actions/partidos";
import type { DesafioVista } from "@/lib/desafios";
import {
  aplicarSugerencia,
  cambiosDeSugerencia,
  type EstadoGoles,
  type PropuestaGoles,
} from "@/lib/sugerencias-goles";

const MAX_GOLES = 99;
const MAX_COMENTARIO = 300;

interface PartidoSugerencia {
  id: string;
  grupo_id: string;
  rival: string;
  fecha: string;
  jugado: boolean;
  desafio_id: string | null;
  goles_otros: number;
  goles_rival: number;
}

/** Cómo están cargados los goles del partido ahora (en un desafío, con el marcador del desafío). */
async function estadoActual(supabase: SupabaseClient, partido: PartidoSugerencia): Promise<EstadoGoles | null> {
  const { data: pj } = await supabase
    .from("partido_jugadores")
    .select("jugador_id, equipo, goles")
    .eq("partido_id", partido.id);
  const jugadores = (pj ?? []).map((p) => ({ jugadorId: p.jugador_id as string, equipo: p.equipo as number, goles: p.goles as number }));
  const suma = (equipo: number) => jugadores.filter((j) => j.equipo === equipo).reduce((t, j) => t + j.goles, 0);

  if (partido.desafio_id) {
    const { data } = await supabase.rpc("get_desafios", {
      p_grupo_id: partido.grupo_id,
      p_desafio_id: partido.desafio_id,
    });
    const desafio = ((data ?? []) as DesafioVista[])[0];
    if (!desafio || desafio.marcador_mios === null || desafio.marcador_rival === null) return null;
    return { jugadores, golesEquipo1: desafio.marcador_mios, golesEquipo2: desafio.marcador_rival };
  }
  return {
    jugadores,
    golesEquipo1: partido.goles_otros + suma(1),
    golesEquipo2: partido.goles_rival + suma(2),
  };
}

function fechaCorta(fecha: string) {
  return new Date(fecha + "T00:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "long" });
}

function golesValidos(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MAX_GOLES;
}

/**
 * Un jugador que jugó el partido propone cómo deberían haber quedado los
 * goles (los suyos o los de cualquiera) y el resultado. No cambia nada del
 * partido: le llega a los admins que jugaron (o, si no jugó ninguno, a todos
 * los admins) para que la acepten o la rechacen. Si ya tenía una pendiente en
 * ese partido, la reemplaza.
 */
export async function sugerirCorreccionGoles({
  partidoId,
  goles,
  golesEquipo1,
  golesEquipo2,
  comentario,
}: {
  partidoId: string;
  goles: { jugadorId: string; goles: number }[];
  golesEquipo1: number;
  golesEquipo2: number;
  comentario: string;
}) {
  const { supabase, user } = await getContexto();
  if (!user) return { error: "Tenés que iniciar sesión." };
  if (!partidoId) return { error: "Partido inválido." };

  const { data: partido } = await supabase
    .from("partidos")
    .select("id, grupo_id, rival, fecha, jugado, desafio_id, goles_otros, goles_rival")
    .eq("id", partidoId)
    .maybeSingle<PartidoSugerencia>();
  if (!partido) return { error: "Partido no encontrado." };
  if (!partido.jugado) return { error: "Todavía no se cargó el resultado de este partido." };

  const actual = await estadoActual(supabase, partido);
  if (!actual) return { error: "Este desafío todavía no tiene resultado." };
  if (!actual.jugadores.some((j) => j.jugadorId === user.id)) {
    return { error: "Solo pueden sugerir correcciones los que jugaron el partido." };
  }

  const texto = comentario.trim().slice(0, MAX_COMENTARIO);
  const jugaron = new Set(actual.jugadores.map((j) => j.jugadorId));
  if (goles.some((g) => !jugaron.has(g.jugadorId) || !golesValidos(g.goles))) {
    return { error: "Datos de goles inválidos." };
  }
  // En un desafío el resultado lo acuerdan los dos grupos: solo se sugiere quién hizo los goles.
  const propuesta: PropuestaGoles = {
    goles: goles.map((g) => ({ jugador_id: g.jugadorId, goles: g.goles })),
    goles_equipo1: partido.desafio_id ? null : golesEquipo1,
    goles_equipo2: partido.desafio_id ? null : golesEquipo2,
  };
  if (!partido.desafio_id && (!golesValidos(golesEquipo1) || !golesValidos(golesEquipo2))) {
    return { error: "Resultado inválido." };
  }
  if ("error" in aplicarSugerencia(actual, propuesta)) {
    return { error: "Los goles de los jugadores suman más que el resultado." };
  }
  if (cambiosDeSugerencia(actual, propuesta).length === 0 && !texto) {
    return { error: "No cambiaste nada: corregí los goles o contá qué está mal." };
  }

  // Una pendiente por jugador y partido: la nueva reemplaza a la anterior.
  await supabase
    .from("sugerencias_goles")
    .delete()
    .eq("partido_id", partidoId)
    .eq("autor_id", user.id)
    .eq("estado", "pendiente");
  const { error } = await supabase.from("sugerencias_goles").insert({
    partido_id: partidoId,
    grupo_id: partido.grupo_id,
    autor_id: user.id,
    ...propuesta,
    comentario: texto || null,
  });
  if (error) return { error: "No se pudo mandar la sugerencia. Probá de nuevo." };

  const [{ data: admins }, { data: perfil }] = await Promise.all([
    supabase.from("grupo_miembros").select("jugador_id").eq("grupo_id", partido.grupo_id).eq("rol", "admin"),
    supabase.from("profiles").select("apodo").eq("id", user.id).single(),
  ]);
  const idsAdmins = (admins ?? []).map((a) => a.jugador_id as string).filter((id) => id !== user.id);
  const jugaronAdmins = idsAdmins.filter((id) => jugaron.has(id));
  await enviarPush(jugaronAdmins.length > 0 ? jugaronAdmins : idsAdmins, {
    title: `${perfil?.apodo ?? "Un jugador"} sugiere corregir los goles`,
    body: `Partido vs ${partido.rival} del ${fechaCorta(partido.fecha)}. Revisala para aceptarla o rechazarla.`,
    url: urlConGrupo(`/partidos/${partidoId}`, partido.grupo_id),
  });

  revalidatePath(`/partidos/${partidoId}`);
  revalidatePath("/partidos");
  return { success: true };
}

/**
 * El admin acepta (se aplica a los goles del partido, con guardarGolesPartido)
 * o rechaza una sugerencia. Al que la mandó le llega un aviso.
 */
export async function resolverSugerenciaGoles(formData: FormData) {
  const id = String(formData.get("sugerencia_id") ?? "");
  const aceptar = formData.get("decision") === "aceptar";
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  if (!user) return { error: "Tenés que iniciar sesión." };

  const { data: sugerencia } = await supabase
    .from("sugerencias_goles")
    .select("id, partido_id, grupo_id, autor_id, goles, goles_equipo1, goles_equipo2, estado")
    .eq("id", id)
    .maybeSingle();
  if (!sugerencia) return { error: "Sugerencia no encontrada." };
  if (rolEn(ctx, sugerencia.grupo_id) !== "admin") return { error: "Solo un admin puede revisar sugerencias." };
  if (sugerencia.estado !== "pendiente") return { error: "Esta sugerencia ya se revisó." };

  const { data: partido } = await supabase
    .from("partidos")
    .select("id, grupo_id, rival, fecha, jugado, desafio_id, goles_otros, goles_rival")
    .eq("id", sugerencia.partido_id)
    .maybeSingle<PartidoSugerencia>();
  if (!partido) return { error: "Partido no encontrado." };

  // Aceptada sin nada que cambiar: ya estaba cargado así (otro admin lo corrigió, o solo dejó un comentario).
  let aplicada = false;
  if (aceptar) {
    const actual = await estadoActual(supabase, partido);
    if (!actual) return { error: "Este desafío todavía no tiene resultado." };
    const propuesta = sugerencia as unknown as PropuestaGoles;
    if (cambiosDeSugerencia(actual, propuesta).length > 0) {
      const nuevos = aplicarSugerencia(actual, propuesta);
      if ("error" in nuevos) return { error: nuevos.error };
      const guardado = await guardarGolesPartido({ partidoId: partido.id, ...nuevos });
      if (guardado.error) return { error: guardado.error };
      aplicada = true;
    }
  }

  const { data: resuelta, error } = await supabase
    .from("sugerencias_goles")
    .update({
      estado: aceptar ? "aceptada" : "rechazada",
      resuelta_por: user.id,
      resuelta_en: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("estado", "pendiente")
    .select("id");
  if (error) return { error: error.message };
  // Otro admin la resolvió al mismo tiempo: no se avisa dos veces.
  if (!resuelta || resuelta.length === 0) return { success: true };

  const { data: perfil } = await supabase.from("profiles").select("apodo").eq("id", user.id).single();
  const admin = perfil?.apodo ?? "Un admin";
  const delPartido = `del partido vs ${partido.rival} del ${fechaCorta(partido.fecha)}`;
  await enviarPush([sugerencia.autor_id], {
    title: aplicada ? "Se corrigieron los goles" : aceptar ? "Revisaron tu corrección" : "No se cambiaron los goles",
    body: aplicada
      ? `${admin} aceptó tu corrección ${delPartido}.`
      : aceptar
        ? `${admin} revisó tu corrección ${delPartido}: los goles ya estaban así.`
        : `${admin} no aceptó tu corrección ${delPartido}.`,
    url: urlConGrupo(`/partidos/${partido.id}`, partido.grupo_id),
  });

  revalidatePath(`/partidos/${partido.id}`);
  revalidatePath("/partidos");
  return { success: true };
}
