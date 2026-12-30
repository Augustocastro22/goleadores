"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { randomBytes } from "node:crypto";
import { enviarPush } from "@/lib/push/send";
import { getContexto, rolEn } from "@/lib/grupo";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { claveDeNombre } from "@/lib/historial-rivales";
import { avisarInvitado, getInvitado, retirarInvitado } from "@/lib/invitados";
import { filasConfig, parseConfig, parseModoJuego } from "@/lib/config";
import { revisarTrasSalida } from "@/lib/votaciones";
import { hoyArgentina, puedeCargarResultado } from "@/lib/confirmacion";

/**
 * Todo lo de /admin opera sobre el grupo que se estaba mirando (el grupo_id
 * que manda el form, ver ActionForm), y solo si es admin ahí. No sobre el de
 * la cookie: si cambió de grupo en otra pestaña, "Guardar" pisaba el otro
 * grupo. Sin grupo_id (una pantalla vieja) se usa el activo.
 */
async function requireAdmin(desde: FormData | string) {
  const ctx = await getContexto();
  const grupoId = typeof desde === "string" ? desde : String(desde.get("grupo_id") ?? "");
  const pedido = grupoId ? ctx.grupos.find((g) => g.id === grupoId) : ctx.grupo;
  const grupo = ctx.user && pedido?.rol === "admin" ? pedido : null;
  return { ctx, supabase: ctx.supabase, grupo, userId: ctx.user?.id ?? null };
}

export async function guardarConfig(formData: FormData) {
  const { supabase, grupo, userId } = await requireAdmin(formData);
  if (!grupo || !userId) return { error: "Solo el admin puede cambiar la configuración." };

  const config = parseConfig(formData);
  if ("error" in config) return config;

  const { error } = await supabase.from("config").upsert(filasConfig(grupo.id, config, userId));
  if (error) return { error: error.message };

  // Prender/apagar la votación cambia qué se muestra en estadísticas y plantel.
  revalidatePath("/", "layout");
  return { success: true };
}

/** La pregunta única "¿Cómo juegan?" (ver PreguntaModoJuego): guarda solo eso. */
export async function elegirModoJuego(formData: FormData) {
  const { supabase, grupo, userId } = await requireAdmin(formData);
  if (!grupo || !userId) return { error: "Solo el admin puede elegir cómo juega el grupo." };

  const modo = parseModoJuego(formData);
  if ("error" in modo) return modo;

  const { error } = await supabase.from("config").upsert(filasConfig(grupo.id, modo, userId));
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return { success: true };
}

export async function editarPartido(formData: FormData) {
  const { ctx, supabase } = await requireAdmin(formData);

  const partidoId = String(formData.get("partido_id") ?? "");
  const fecha = String(formData.get("fecha") ?? "");
  const hora = String(formData.get("hora") ?? "").trim() || null;
  const lugar = String(formData.get("lugar") ?? "").trim();
  const rival = String(formData.get("rival") ?? "").trim();
  const avisar = formData.get("avisar") === "on";
  const reconfirmar = formData.get("reconfirmar") === "on";
  if (!partidoId || !fecha || !lugar || !rival) {
    return { error: "Completá fecha, lugar y rival." };
  }

  const { data: anterior } = await supabase
    .from("partidos")
    .select("grupo_id, fecha, hora, lugar, rival, jugado, desafio_id, nombre_equipo")
    .eq("id", partidoId)
    .single();
  if (!anterior) return { error: "Partido no encontrado." };
  if (rolEn(ctx, anterior.grupo_id) !== "admin") {
    return { error: "Solo el admin puede editar partidos." };
  }
  // La fecha y el lugar los acuerdan los dos grupos (y el rival es el otro grupo).
  if (anterior.desafio_id) {
    return { error: "Es un partido de un desafío: no se puede editar desde acá." };
  }

  // Las mismas reglas de fecha que al crearlo: uno jugado no puede quedar en
  // el futuro (ni antes de que termine) y uno programado no puede pasar a una
  // fecha que ya pasó.
  const cambioHorario = anterior.fecha !== fecha || (anterior.hora?.slice(0, 5) ?? null) !== hora;
  if (cambioHorario) {
    if (anterior.jugado && !puedeCargarResultado(fecha, hora)) {
      return { error: "El partido ya tiene resultado: no puede quedar en una fecha u hora que todavía no pasó." };
    }
    if (!anterior.jugado && fecha < hoyArgentina()) {
      return { error: "Esa fecha ya pasó: un partido programado tiene que ser de hoy en adelante." };
    }
  }

  const { error } = await supabase
    .from("partidos")
    .update({ fecha, hora, lugar, rival })
    .eq("id", partidoId);
  if (error) return { error: error.message };

  // El grupo invitado directo que todavía no respondió: si ya no es contra ellos se retira, y
  // si cambió cuándo o dónde se juega, que lo sepan.
  const adminId = ctx.user!.id;
  if (claveDeNombre(anterior.rival) !== claveDeNombre(rival)) {
    const invitado = await retirarInvitado(supabase, partidoId);
    after(() => avisarInvitado(invitado, "retirada", adminId));
  } else if (!anterior.jugado && (cambioHorario || anterior.lugar !== lugar)) {
    after(async () => avisarInvitado(await getInvitado(partidoId), "cambio", adminId));
  }

  // Cambió el día o la hora: si el admin lo pide, todos vuelven a confirmar
  // (menos él, que ya sabe). Los que dijeron que no, también: puede que ahora sí puedan.
  const reconfirma = reconfirmar && cambioHorario && !anterior.jugado;
  if (reconfirma) {
    await supabase
      .from("partido_jugadores")
      .update({ respuesta: "pendiente" })
      .eq("partido_id", partidoId)
      .neq("jugador_id", ctx.user!.id)
      .neq("respuesta", "pendiente");
  }

  // Solo se avisa el cambio de horario de un partido que todavía no se jugó;
  // cambiar lugar o rival no manda nada.
  if ((avisar || reconfirma) && cambioHorario && !anterior.jugado) {
    const { data: convocados } = await supabase
      .from("partido_jugadores")
      .select("jugador_id")
      .eq("partido_id", partidoId)
      .neq("jugador_id", ctx.user!.id);
    const fechaFormateada = new Date(fecha + "T00:00:00").toLocaleDateString("es-AR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    const horaFormateada = hora ? ` a las ${hora}` : "";
    await enviarPush(
      (convocados ?? []).map((c) => c.jugador_id),
      {
        title: "Cambió el horario del partido",
        body: `El partido ${anterior.nombre_equipo ? `${anterior.nombre_equipo} vs ${rival}` : `vs ${rival}`} ahora es el ${fechaFormateada}${horaFormateada} en ${lugar}.${reconfirma ? " Confirmá de nuevo si jugás." : ""}`,
        url: urlConGrupo(`/partidos/${partidoId}`, anterior.grupo_id),
      }
    );
  }

  revalidatePath("/admin");
  revalidatePath("/partidos");
  revalidatePath(`/partidos/${partidoId}`);
  return { success: true };
}

// Canchas (ver 0026_canchas.sql). Renombrar y unificar cambian también el
// lugar de los partidos, así que van por RPC; la base valida que sea admin.

export async function renombrarCancha(formData: FormData) {
  const { supabase, grupo } = await requireAdmin(formData);
  if (!grupo) return { error: "Solo el admin puede editar las canchas." };
  const canchaId = String(formData.get("cancha_id") ?? "");
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!canchaId || !nombre) return { error: "Escribí el nombre." };

  const { error } = await supabase.rpc("renombrar_cancha", { p_cancha_id: canchaId, p_nombre: nombre });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { success: true };
}

/** También desde un partido de desafío, que puede no ser del grupo activo: la base valida que sea admin. */
export async function unificarCanchas(formData: FormData) {
  const { supabase, userId } = await requireAdmin(formData);
  if (!userId) return { error: "Solo el admin puede editar las canchas." };
  const desde = String(formData.get("cancha_id") ?? "");
  const hacia = String(formData.get("hacia_id") ?? "");
  if (!desde || !hacia) return { error: "Elegí con qué cancha unificarla." };

  const { error } = await supabase.rpc("unificar_canchas", { p_desde: desde, p_hacia: hacia });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { success: true };
}

/** Solo una cancha sin partidos (por ejemplo, una que se agregó por error). */
export async function borrarCancha(formData: FormData) {
  const { supabase, grupo } = await requireAdmin(formData);
  if (!grupo) return { error: "Solo el admin puede editar las canchas." };
  const canchaId = String(formData.get("cancha_id") ?? "");

  const { count } = await supabase
    .from("partidos")
    .select("id", { count: "exact", head: true })
    .eq("cancha_id", canchaId);
  if (count) return { error: "Tiene partidos: si es la misma que otra, unificalas." };

  const { error } = await supabase.from("canchas").delete().eq("id", canchaId).eq("grupo_id", grupo.id);
  if (error) return { error: error.message };
  revalidatePath("/admin");
  return { success: true };
}

export async function cambiarRol(formData: FormData) {
  const { supabase, grupo, userId } = await requireAdmin(formData);
  if (!grupo) return { error: "Solo el admin puede cambiar roles." };

  const jugadorId = String(formData.get("jugador_id") ?? "");
  const rol = String(formData.get("rol") ?? "");
  if (!jugadorId || (rol !== "admin" && rol !== "jugador")) return { error: "Datos inválidos." };
  // Evita quedarse sin acceso a /admin por error.
  if (jugadorId === userId && rol !== "admin") {
    return { error: "No podés sacarte el rol de admin a vos mismo." };
  }

  const { error } = await supabase
    .from("grupo_miembros")
    .update({ rol })
    .eq("grupo_id", grupo.id)
    .eq("jugador_id", jugadorId);
  if (error) return { error: error.message };

  revalidatePath("/admin");
  revalidatePath("/jugadores");
  return { success: true };
}

export async function sacarDelGrupo(formData: FormData) {
  const { supabase, grupo, userId } = await requireAdmin(formData);
  if (!grupo) return { error: "Solo el admin puede sacar gente del grupo." };

  const jugadorId = String(formData.get("jugador_id") ?? "");
  if (!jugadorId) return { error: "Datos inválidos." };
  if (jugadorId === userId) return { error: "Para irte del grupo usá la pantalla de grupos." };

  // Sus partidos jugados quedan en el historial; solo deja de ser miembro.
  const { error } = await supabase
    .from("grupo_miembros")
    .delete()
    .eq("grupo_id", grupo.id)
    .eq("jugador_id", jugadorId);
  if (error) return { error: error.message };

  // Votaciones o desempates que solo esperaban su voto pueden cerrarse ahora.
  await revisarTrasSalida(grupo.id);

  revalidatePath("/admin");
  revalidatePath("/jugadores");
  return { success: true };
}

/** Nombre del grupo y si el link de invitación pide aprobación del admin. */
export async function guardarGrupo(formData: FormData) {
  const { supabase, grupo } = await requireAdmin(formData);
  if (!grupo) return { error: "Solo el admin puede cambiar los datos del grupo." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const requiereAprobacion = formData.get("requiere_aprobacion") === "on";
  if (!nombre) return { error: "Poné un nombre para el grupo." };
  if (nombre.length > 60) return { error: "El nombre puede tener hasta 60 caracteres." };

  const { error } = await supabase
    .from("grupos")
    .update({ nombre, requiere_aprobacion: requiereAprobacion })
    .eq("id", grupo.id);
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return { success: true };
}

/** Invalida el link de invitación anterior (por si se filtró) y genera uno nuevo. */
export async function regenerarInvitacion(formData: FormData) {
  const { supabase, grupo } = await requireAdmin(formData);
  if (!grupo) return { error: "Solo el admin puede renovar la invitación." };

  const { error } = await supabase
    .from("grupos")
    .update({ codigo_invitacion: randomBytes(5).toString("hex") })
    .eq("id", grupo.id);
  if (error) return { error: error.message };

  revalidatePath("/admin");
  return { success: true };
}

export async function aceptarSolicitud(formData: FormData) {
  const { supabase, grupo } = await requireAdmin(formData);
  if (!grupo) return { error: "Solo el admin puede aceptar solicitudes." };

  const jugadorId = String(formData.get("jugador_id") ?? "");
  if (!jugadorId) return { error: "Datos inválidos." };

  const { data: aceptada, error } = await supabase.rpc("aceptar_solicitud", {
    p_grupo_id: grupo.id,
    p_jugador_id: jugadorId,
  });
  if (error) return { error: error.message };
  if (!aceptada) return { error: "Esa solicitud ya no existe (quizás la canceló)." };

  await enviarPush([jugadorId], {
    title: `Ya sos parte de ${grupo.nombre}`,
    body: "Te aceptaron en el grupo. Entrá para ver los partidos.",
    url: urlConGrupo("/partidos", grupo.id),
  });

  revalidatePath("/admin");
  revalidatePath("/jugadores");
  return { success: true };
}

export async function rechazarSolicitud(formData: FormData) {
  const { supabase, grupo } = await requireAdmin(formData);
  if (!grupo) return { error: "Solo el admin puede rechazar solicitudes." };

  const jugadorId = String(formData.get("jugador_id") ?? "");
  if (!jugadorId) return { error: "Datos inválidos." };

  // Sin aviso al que pidió: simplemente deja de figurar como pendiente.
  const { error } = await supabase
    .from("grupo_solicitudes")
    .delete()
    .eq("grupo_id", grupo.id)
    .eq("jugador_id", jugadorId);
  if (error) return { error: error.message };

  revalidatePath("/admin");
  return { success: true };
}

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB (llega ya redimensionado a 256px)

/** Sube (o reemplaza) el escudo del grupo activo. */
export async function subirLogoGrupo(formData: FormData) {
  const { supabase, grupo } = await requireAdmin(formData);
  if (!grupo) return { error: "Solo el admin puede cambiar el escudo." };

  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) return { error: "Elegí una imagen." };
  if (file.size > MAX_LOGO_BYTES) return { error: "La imagen no puede superar los 2 MB." };

  // Siempre el mismo path: el nuevo pisa al anterior en vez de acumular.
  const path = `${grupo.id}/logo.png`;
  const { error: uploadError } = await supabase.storage
    .from("logos")
    .upload(path, await file.arrayBuffer(), { contentType: "image/png", upsert: true });
  if (uploadError) return { error: uploadError.message };

  const { data } = supabase.storage.from("logos").getPublicUrl(path);
  const logo_url = `${data.publicUrl}?v=${Date.now()}`;

  const { error } = await supabase.from("grupos").update({ logo_url }).eq("id", grupo.id);
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return { success: true, logo_url };
}

export async function quitarLogoGrupo(grupoId: string) {
  const { supabase, grupo } = await requireAdmin(grupoId);
  if (!grupo) return { error: "Solo el admin puede cambiar el escudo." };

  await supabase.storage.from("logos").remove([`${grupo.id}/logo.png`]);
  const { error } = await supabase.from("grupos").update({ logo_url: null }).eq("id", grupo.id);
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return { success: true };
}

/**
 * El nivel a mano (1 a 10) de un jugador para "Equipos parejos", mientras no
 * tiene historial suficiente (ver lib/nivel.ts). null lo borra.
 */
export async function guardarNivelManual({
  grupoId,
  jugadorId,
  nivel,
  partidoId,
}: {
  grupoId: string;
  jugadorId: string;
  nivel: number | null;
  /** Para refrescar la página del partido desde donde se cambió. */
  partidoId?: string;
}) {
  const { supabase, grupo } = await requireAdmin(grupoId);
  if (!grupo) return { error: "Solo el admin puede ponerle un nivel a un jugador." };
  if (nivel !== null && (!Number.isInteger(nivel) || nivel < 1 || nivel > 10)) {
    return { error: "El nivel va del 1 al 10." };
  }

  const { error } =
    nivel === null
      ? await supabase.from("niveles_manuales").delete().eq("grupo_id", grupo.id).eq("jugador_id", jugadorId)
      : await supabase
          .from("niveles_manuales")
          .upsert({ grupo_id: grupo.id, jugador_id: jugadorId, nivel, updated_at: new Date().toISOString() });
  if (error) return { error: error.message };

  if (partidoId) revalidatePath(`/partidos/${partidoId}`);
  return { success: true };
}
