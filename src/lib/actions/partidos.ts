"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { enviarPush } from "@/lib/push/send";
import {
  esPartidoInterno,
  getConfig,
  nombresDelPartido,
  validarNombresEquipos,
  votacionDelPartido,
} from "@/lib/config";
import { categoriasTexto, VOTACION_HORAS, votacionVencida } from "@/lib/votacion";
import { cerrarVotacionSiCorresponde } from "@/lib/votaciones";
import { createAdminClient } from "@/lib/supabase/admin";
import { getContexto, rolEn } from "@/lib/grupo";
import { apodoDe } from "@/lib/admins";
import { avisarInvitado, getInvitado, retirarInvitado } from "@/lib/invitados";
import { invitarGrupoRival, sumarPartidosViejos } from "@/lib/actions/rival";
import { urlConGrupo } from "@/lib/grupo-cookie";
import {
  formatearMomento,
  hoyArgentina,
  partidoYaPaso,
  puedeCargarResultado,
  resultadoHabilitadoDesde,
} from "@/lib/confirmacion";
import type { Respuesta } from "@/lib/types";
import type { DesafioVista } from "@/lib/desafios";
import type { Ocupado } from "@/components/AvisosConvocado";

function errorResultadoAntesDeTiempo(fecha: string, hora: string | null) {
  return `Ese partido todavía no terminó: el resultado se puede cargar desde el ${formatearMomento(
    resultadoHabilitadoDesde(fecha, hora)
  )}.`;
}

/** Si el usuario es admin del grupo al que pertenece el partido. */
async function requireAdminDePartido(partidoId: string) {
  const ctx = await getContexto();
  const { data } = await ctx.supabase
    .from("partidos")
    .select("grupo_id")
    .eq("id", partidoId)
    .maybeSingle();
  const grupoId: string | null = data?.grupo_id ?? null;
  return {
    supabase: ctx.supabase,
    userId: ctx.user?.id ?? null,
    grupoId,
    isAdmin: !!grupoId && rolEn(ctx, grupoId) === "admin",
  };
}

/**
 * Respuesta con la que entra un convocado nuevo. El admin que arma la
 * convocatoria y se convoca a sí mismo ya está diciendo que juega. `pedir`
 * es false si el grupo no pide confirmación o el partido ya pasó.
 */
function respuestaInicial(jugadorId: string, pedir: boolean, quienConvoca: string | null) {
  return pedir && jugadorId !== quienConvoca ? "pendiente" : "juega";
}

/** Aviso de convocatoria: si el grupo pide confirmación, se lo pide. */
function avisoConvocatoria(
  partido: { fecha: string; hora: string | null; rival: string; lugar: string },
  pedirConfirmacion: boolean,
  /** Entre ellos: los dos equipos y en cuál juega quien recibe el aviso (sin `mio`: equipos sin armar). */
  equipo?: { nombres: [string, string]; mio?: 1 | 2 }
) {
  const fecha = new Date(partido.fecha + "T00:00:00").toLocaleDateString("es-AR", {
    day: "numeric",
    month: "long",
  });
  const hora = partido.hora ? ` a las ${partido.hora.slice(0, 5)}` : "";
  const cierre = pedirConfirmacion ? "Estás convocado: confirmá si jugás." : "¡Ya estás convocado!";
  const cruce = equipo ? `${equipo.nombres[0]} vs ${equipo.nombres[1]}` : `vs ${partido.rival}`;
  const tuEquipo = equipo
    ? equipo.mio
      ? ` Jugás en ${equipo.nombres[equipo.mio - 1]}.`
      : " Los equipos se arman más adelante."
    : "";
  return {
    title: "Nuevo partido",
    body: `${fecha}${hora} ${cruce} en ${partido.lugar}.${tuEquipo} ${cierre}`,
  };
}

/**
 * Avisa a los convocados. Entre ellos (`nombresInterno`), cada uno recibe el
 * aviso con su equipo ("Jugás en Blancos").
 */
async function avisarConvocatoria(
  convocados: { jugadorId: string; equipo: 1 | 2 }[],
  partido: { fecha: string; hora: string | null; rival: string; lugar: string },
  pedirConfirmacion: boolean,
  url: string,
  nombresInterno: [string, string] | null,
  /** Entre ellos con los equipos todavía sin armar: se avisa sin decir en cuál juega. */
  equiposArmados = true
) {
  if (nombresInterno && !equiposArmados) {
    await enviarPush(
      convocados.map((c) => c.jugadorId),
      { ...avisoConvocatoria(partido, pedirConfirmacion, { nombres: nombresInterno }), url }
    );
    return;
  }
  if (!nombresInterno) {
    await enviarPush(
      convocados.map((c) => c.jugadorId),
      { ...avisoConvocatoria(partido, pedirConfirmacion), url }
    );
    return;
  }
  for (const mio of [1, 2] as const) {
    await enviarPush(
      convocados.filter((c) => c.equipo === mio).map((c) => c.jugadorId),
      { ...avisoConvocatoria(partido, pedirConfirmacion, { nombres: nombresInterno, mio }), url }
    );
  }
}

/** Los que ese día ya están convocados en otro grupo, para avisarlo al armar la convocatoria. */
export async function ocupadosEnFecha(fecha: string): Promise<Ocupado[]> {
  const { supabase, user, grupo } = await getContexto();
  if (!user || grupo?.rol !== "admin" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return [];
  const { data } = await supabase.rpc("get_ocupados_otro_grupo", { p_grupo_id: grupo.id, p_fecha: fecha });
  return (data ?? []) as Ocupado[];
}

/**
 * Alta de un partido (ver NuevoPartidoForm). Con modo "programar" es una
 * convocatoria; con modo "jugado" se carga un partido que ya se jugó, con
 * quiénes jugaron y los goles, y queda jugado de una.
 */
export async function createPartido(formData: FormData) {
  const { supabase, user, grupo } = await getContexto();
  if (!user || grupo?.rol !== "admin") return { error: "Solo el admin puede cargar partidos." };

  const jugado = formData.get("modo") === "jugado";
  const fecha = String(formData.get("fecha") ?? "");
  const hora = String(formData.get("hora") ?? "").trim() || null;
  const lugar = String(formData.get("lugar") ?? "").trim();
  const rival = String(formData.get("rival") ?? "").trim();

  const participantes: { jugador_id: string; equipo: 1 | 2 }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("equipo-")) continue;
    const equipo = Number(value);
    if (equipo !== 1 && equipo !== 2) continue;
    participantes.push({ jugador_id: key.slice("equipo-".length), equipo });
  }

  // Entre ellos (dos equipos del grupo) o contra otro equipo (ver NuevoPartidoForm).
  const interno = formData.get("interno") === "1";
  // Entre ellos se puede convocar primero y armar los equipos después (con los
  // que confirmen): todos entran al primero hasta que se arman.
  const equiposDespues = interno && !jugado && formData.get("equipos_despues") === "1";
  if (equiposDespues) for (const p of participantes) p.equipo = 1;
  if (!fecha || !lugar || !rival || participantes.length === 0) {
    return {
      error: interno ? "Completá fecha, lugar y quién juega en cada equipo." : "Completá fecha, lugar, rival y quién juega.",
    };
  }
  if (
    interno &&
    !equiposDespues &&
    !(participantes.some((p) => p.equipo === 1) && participantes.some((p) => p.equipo === 2))
  ) {
    return { error: "Armá los dos equipos: tiene que haber al menos uno en cada uno." };
  }
  if (!participantes.some((p) => p.equipo === 1)) {
    return { error: "Tiene que haber al menos un jugador en el Equipo 1 (nuestro equipo)." };
  }
  // Entre ellos: el primer equipo se llama nombre_equipo y el segundo es el "rival".
  const nombreEquipo = interno ? String(formData.get("nombre_equipo") ?? "").trim() : null;
  if (nombreEquipo !== null) {
    const errorNombres = validarNombresEquipos(nombreEquipo, rival);
    if (errorNombres) return { error: errorNombres };
  }
  const hoy = hoyArgentina();
  if (jugado && fecha > hoy) {
    return { error: "Ese partido todavía no se jugó: cargalo con \"Programar\"." };
  }
  if (jugado && !puedeCargarResultado(fecha, hora)) {
    return { error: errorResultadoAntesDeTiempo(fecha, hora) };
  }
  if (!jugado && fecha < hoy) {
    return { error: "Esa fecha ya pasó: para cargar un partido que ya se jugó, elegí \"Ya se jugó\"." };
  }

  // Goles (solo modo jugado): de cada uno de los que jugaron y de los invitados.
  const leerGoles = (campo: string) => Number(formData.get(campo) ?? 0);
  const goles = participantes.map((p) => ({
    jugadorId: p.jugador_id,
    goles: leerGoles(`goles-${p.jugador_id}`),
  }));
  const golesOtros = leerGoles("goles_otros");
  const golesRival = leerGoles("goles_rival");
  const todos = [golesOtros, golesRival, ...goles.map((g) => g.goles)];
  if (jugado && todos.some((n) => !Number.isInteger(n) || n < 0)) {
    return { error: "Revisá los goles: tienen que ser números enteros, 0 o más." };
  }

  // Si lo propuso un jugador, primero se toma la propuesta (para que dos admins no armen el
  // mismo partido); si después no se puede crear, vuelve a quedar pendiente.
  const propuestaId = String(formData.get("propuesta_id") ?? "");
  let autorPropuesta: string | null = null;
  if (propuestaId) {
    const { data: tomada } = await supabase
      .from("propuestas_desafio")
      .update({ estado: "aprobada", resuelta_por: user.id, resuelta_en: new Date().toISOString() })
      .eq("id", propuestaId)
      .eq("grupo_id", grupo.id)
      .eq("estado", "pendiente")
      .select("autor_id")
      .maybeSingle();
    if (!tomada) return { error: "Esa propuesta ya no está: otro admin la respondió o la retiraron." };
    autorPropuesta = tomada.autor_id;
  }

  const { data: partido, error } = await supabase
    .from("partidos")
    .insert({ grupo_id: grupo.id, fecha, hora, lugar, rival, nombre_equipo: nombreEquipo, created_by: user.id })
    .select()
    .single();

  if (error) {
    if (propuestaId) {
      await supabase
        .from("propuestas_desafio")
        .update({ estado: "pendiente", resuelta_por: null, resuelta_en: null })
        .eq("id", propuestaId);
    }
    return { error: error.message };
  }
  if (autorPropuesta && autorPropuesta !== user.id) {
    const autor = autorPropuesta;
    after(async () => {
      const quien = await apodoDe(user.id);
      await enviarPush([autor], {
        title: "Aprobaron tu partido",
        body: `${quien} armó el partido contra ${rival} para el ${fechaCorta(fecha)}${hora ? ` a las ${hora.slice(0, 5)}` : ""} en ${lugar}.`,
        url: urlConGrupo(`/partidos/${partido.id}`, grupo.id),
      });
    });
  }

  // Un partido que ya pasó no es una convocatoria: entran todos como que
  // jugaron y no se avisa a nadie (los avisa guardarGolesPartido, más abajo).
  const yaPaso = jugado || partidoYaPaso(fecha, hora);
  const { pedir_confirmacion } = await getConfig(supabase, grupo.id);
  const pedir = pedir_confirmacion && !yaPaso;
  const { error: pjError } = await supabase.from("partido_jugadores").insert(
    participantes.map(({ jugador_id, equipo }) => ({
      partido_id: partido.id,
      jugador_id,
      equipo,
      goles: 0,
      respuesta: respuestaInicial(jugador_id, pedir, user.id),
    }))
  );

  if (pjError) return { error: pjError.message };

  // Al que lo cargó no le avisa: ya sabe que se convocó.
  if (!yaPaso) {
    await avisarConvocatoria(
      participantes.filter((p) => p.jugador_id !== user.id).map((p) => ({ jugadorId: p.jugador_id, equipo: p.equipo })),
      { fecha, hora, rival, lugar },
      pedir,
      urlConGrupo(`/partidos/${partido.id}`, grupo.id),
      nombreEquipo !== null ? [nombreEquipo, rival] : null,
      !equiposDespues
    );
  }

  if (jugado) {
    // Lo mismo que cargar los goles desde el partido: lo marca jugado, decide
    // la votación y avisa el resultado.
    const resultado = await guardarGolesPartido({
      partidoId: partido.id,
      goles,
      golesOtros,
      golesRival,
      votar: { mvp: formData.get("votar_mvp") !== "0", peor: formData.get("votar_peor") !== "0" },
    });
    if (resultado.error) {
      revalidatePath("/partidos");
      return { error: `Se creó el partido pero no se pudieron guardar los goles: ${resultado.error}` };
    }
  }

  // Un rival que ya está en la app: se le avisa directo, sin link. Si no sale, el partido
  // queda igual y se le puede avisar desde su página (ver AvisarRival).
  const rivalGrupoId = interno ? "" : String(formData.get("rival_grupo_id") ?? "");
  if (rivalGrupoId) {
    const { error: avisoError } = jugado
      ? await sumarPartidosViejos(grupo.id, rivalGrupoId, [partido.id])
      : await invitarGrupoRival(partido.id, rivalGrupoId);
    if (avisoError) console.error("No se le pudo avisar al rival:", avisoError);
  }

  revalidatePath("/partidos");
  // Con el resultado ya cargado y un rival de afuera, se le ofrece mandárselo (ver MandarAlRival).
  redirect(`/partidos/${partido.id}${jugado && !interno ? "?resultado=nuevo" : ""}`);
}

export async function deletePartido(formData: FormData) {
  const partidoId = String(formData.get("partido_id") ?? "");
  if (!partidoId) return { error: "Partido inválido." };

  const { supabase, userId, isAdmin } = await requireAdminDePartido(partidoId);
  if (!isAdmin) return { error: "Solo el admin puede borrar partidos." };

  const { data: partido } = await supabase.from("partidos").select("desafio_id").eq("id", partidoId).single();
  if (partido?.desafio_id) {
    return { error: "Es un partido de un desafío: para que no se juegue, cancelá el desafío." };
  }

  // Se lee antes: la invitación se borra con el partido.
  const invitado = await getInvitado(partidoId);
  const { error } = await supabase.from("partidos").delete().eq("id", partidoId);
  if (error) return { error: error.message };
  after(() => avisarInvitado(invitado, "cancelado", userId));

  revalidatePath("/partidos");
  revalidatePath("/estadisticas");
  redirect("/partidos");
}

function fechaCorta(fecha: string) {
  return new Date(fecha + "T00:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "long" });
}

/**
 * Un partido programado que no se juega: queda en el historial como
 * cancelado (no se borra) y se avisa a los convocados que no dijeron que no.
 * Borrar queda para un partido cargado por error.
 */
export async function cancelarPartido(formData: FormData) {
  const partidoId = String(formData.get("partido_id") ?? "");
  const motivo = String(formData.get("motivo") ?? "").trim().slice(0, 140);
  if (!partidoId) return { error: "Partido inválido." };

  const { supabase, userId, isAdmin, grupoId } = await requireAdminDePartido(partidoId);
  if (!isAdmin || !grupoId) return { error: "Solo el admin puede cancelar partidos." };

  const { data: partido } = await supabase
    .from("partidos")
    .select("fecha, hora, rival, jugado, desafio_id, cancelado_en")
    .eq("id", partidoId)
    .single();
  if (!partido) return { error: "Partido no encontrado." };
  if (partido.desafio_id) return { error: "Es un partido de un desafío: para que no se juegue, cancelá el desafío." };
  if (partido.jugado) return { error: "El partido ya tiene resultado: no se puede cancelar." };
  if (partido.cancelado_en) return { error: "El partido ya estaba cancelado." };

  const { error } = await supabase
    .from("partidos")
    .update({ cancelado_en: new Date().toISOString() })
    .eq("id", partidoId);
  if (error) return { error: error.message };
  after(async () => avisarInvitado(await getInvitado(partidoId), "cancelado", userId));

  const { data: convocados } = await supabase
    .from("partido_jugadores")
    .select("jugador_id, respuesta")
    .eq("partido_id", partidoId);
  const hora = partido.hora ? ` a las ${partido.hora.slice(0, 5)}` : "";
  await enviarPush(
    (convocados ?? []).filter((c) => c.respuesta !== "no_juega" && c.jugador_id !== userId).map((c) => c.jugador_id),
    {
      title: "Se canceló el partido",
      body: `El partido vs ${partido.rival} del ${fechaCorta(partido.fecha)}${hora} no se juega.${motivo ? ` ${motivo}` : ""}`,
      url: urlConGrupo(`/partidos/${partidoId}`, grupoId),
    }
  );

  revalidatePath("/partidos");
  revalidatePath(`/partidos/${partidoId}`);
  return { success: true };
}

/** Deshace la cancelación: el partido vuelve a estar programado (con la misma convocatoria). */
export async function reprogramarPartido(formData: FormData) {
  const partidoId = String(formData.get("partido_id") ?? "");
  if (!partidoId) return { error: "Partido inválido." };

  const { supabase, userId, isAdmin, grupoId } = await requireAdminDePartido(partidoId);
  if (!isAdmin || !grupoId) return { error: "Solo el admin puede volver a programar un partido." };

  const { data: partido } = await supabase
    .from("partidos")
    .select("fecha, hora, rival, cancelado_en")
    .eq("id", partidoId)
    .single();
  if (!partido) return { error: "Partido no encontrado." };
  if (!partido.cancelado_en) return { error: "El partido no está cancelado." };
  if (partido.fecha < hoyArgentina()) {
    return { error: "La fecha del partido ya pasó: cambiale la fecha (en Editar) antes de volver a programarlo." };
  }

  const { error } = await supabase.from("partidos").update({ cancelado_en: null }).eq("id", partidoId);
  if (error) return { error: error.message };
  after(async () => avisarInvitado(await getInvitado(partidoId), "repuesto", userId));

  const { data: convocados } = await supabase
    .from("partido_jugadores")
    .select("jugador_id, respuesta")
    .eq("partido_id", partidoId);
  const hora = partido.hora ? ` a las ${partido.hora.slice(0, 5)}` : "";
  await enviarPush(
    (convocados ?? []).filter((c) => c.respuesta !== "no_juega" && c.jugador_id !== userId).map((c) => c.jugador_id),
    {
      title: "Al final se juega",
      body: `El partido vs ${partido.rival} del ${fechaCorta(partido.fecha)}${hora} vuelve a estar en pie.`,
      url: urlConGrupo(`/partidos/${partidoId}`, grupoId),
    }
  );

  revalidatePath("/partidos");
  revalidatePath(`/partidos/${partidoId}`);
  return { success: true };
}

export interface ConvocadosInput {
  partidoId: string;
  participantes: { jugadorId: string; equipo: 1 | 2 }[];
  /**
   * Si es entre ellos o contra otro equipo, y los nombres (el primer equipo
   * en nombreEquipo, el segundo o el rival en rival). Sin esto quedan como
   * estaban (un desafío no lo manda: no se cambia).
   */
  equipos?: { interno: boolean; rival: string; nombreEquipo: string | null };
}

export async function actualizarConvocados({ partidoId, participantes, equipos }: ConvocadosInput) {
  if (!partidoId) return { error: "Partido inválido." };
  const { supabase, userId, isAdmin, grupoId } = await requireAdminDePartido(partidoId);
  if (!isAdmin || !grupoId) return { error: "Solo el admin puede editar la convocatoria." };
  if (!participantes.some((p) => p.equipo === 1)) {
    return { error: "Tiene que haber al menos un jugador en el Equipo 1 (nuestro equipo)." };
  }

  const { data: partido } = await supabase
    .from("partidos")
    .select("rival, nombre_equipo, fecha, hora, lugar, jugado, desafio_id, cancelado_en")
    .eq("id", partidoId)
    .single();
  if (!partido) return { error: "Partido no encontrado." };
  if (partido.jugado) {
    return { error: "El partido ya se jugó: corregí quiénes jugaron desde el resultado." };
  }
  if (partido.cancelado_en) return { error: "El partido está cancelado." };

  // Cambio de modo o de nombres (entre ellos / contra otro equipo).
  if (equipos && !partido.desafio_id) {
    const rival = equipos.rival.trim();
    if (equipos.interno) {
      const nombreEquipo = (equipos.nombreEquipo ?? "").trim();
      const errorNombres = validarNombresEquipos(nombreEquipo, rival);
      if (errorNombres) return { error: errorNombres };
      // Sin nadie en el segundo: los equipos se arman más adelante (antes del resultado).
    } else {
      if (!rival) return { error: "Poné contra quién juegan." };
      if (participantes.some((p) => p.equipo === 2)) {
        return { error: "Contra otro equipo, todos los convocados juegan juntos." };
      }
    }
    const nombreEquipo = equipos.interno ? (equipos.nombreEquipo ?? "").trim() : null;
    if (rival !== partido.rival || nombreEquipo !== partido.nombre_equipo) {
      const { error } = await supabase
        .from("partidos")
        .update({ rival, nombre_equipo: nombreEquipo })
        .eq("id", partidoId);
      if (error) return { error: error.message };
      // Era contra un grupo al que ya le habían avisado: ya no es contra ellos.
      const invitado = await retirarInvitado(supabase, partidoId);
      after(() => avisarInvitado(invitado, "retirada", userId));
      partido.rival = rival;
      partido.nombre_equipo = nombreEquipo;
    }
  }
  const nombresInterno: [string, string] | null =
    partido.nombre_equipo && !partido.desafio_id ? [partido.nombre_equipo, partido.rival] : null;
  const equiposArmados = participantes.some((p) => p.equipo === 2);
  // En un desafío el Equipo 2 es el otro grupo.
  if (partido.desafio_id && participantes.some((p) => p.equipo === 2)) {
    return { error: "En un desafío todos los convocados juegan en el mismo equipo." };
  }

  const { data: actualesRaw } = await supabase
    .from("partido_jugadores")
    .select("jugador_id, equipo")
    .eq("partido_id", partidoId);
  const actuales = actualesRaw ?? [];
  const actualesPorId = new Map(actuales.map((a) => [a.jugador_id, a.equipo]));
  const nuevosIds = new Set(participantes.map((p) => p.jugadorId));

  const aBorrar = actuales.filter((a) => !nuevosIds.has(a.jugador_id)).map((a) => a.jugador_id);
  const aAgregar = participantes.filter((p) => !actualesPorId.has(p.jugadorId));
  const aActualizar = participantes.filter(
    (p) => actualesPorId.has(p.jugadorId) && actualesPorId.get(p.jugadorId) !== p.equipo
  );

  if (aBorrar.length > 0) {
    const { error } = await supabase
      .from("partido_jugadores")
      .delete()
      .eq("partido_id", partidoId)
      .in("jugador_id", aBorrar);
    if (error) return { error: error.message };
  }

  const yaPaso = partidoYaPaso(partido.fecha, partido.hora);
  const { pedir_confirmacion } = await getConfig(supabase, grupoId);
  const pedir = pedir_confirmacion && !yaPaso;
  if (aAgregar.length > 0) {
    const { error } = await supabase.from("partido_jugadores").insert(
      aAgregar.map(({ jugadorId, equipo }) => ({
        partido_id: partidoId,
        jugador_id: jugadorId,
        equipo,
        goles: 0,
        respuesta: respuestaInicial(jugadorId, pedir, userId),
      }))
    );
    if (error) return { error: error.message };
  }

  for (const { jugadorId, equipo } of aActualizar) {
    const { error } = await supabase
      .from("partido_jugadores")
      .update({ equipo })
      .eq("partido_id", partidoId)
      .eq("jugador_id", jugadorId);
    if (error) return { error: error.message };
  }

  if (!yaPaso) {
    const fechaFormateada = fechaCorta(partido.fecha);
    const horaFormateada = partido.hora ? ` a las ${partido.hora.slice(0, 5)}` : "";
    const url = urlConGrupo(`/partidos/${partidoId}`, grupoId);

    if (aAgregar.length > 0) {
      await avisarConvocatoria(
        aAgregar.filter((p) => p.jugadorId !== userId),
        partido,
        pedir,
        url,
        nombresInterno,
        equiposArmados
      );
    }

    if (aBorrar.length > 0) {
      await enviarPush(aBorrar.filter((id) => id !== userId), {
        title: "Ya no estás convocado",
        body: `Te bajaron del partido ${nombresInterno ? `${nombresInterno[0]} vs ${nombresInterno[1]}` : `vs ${partido.rival}`} del ${fechaFormateada}${horaFormateada}.`,
        url,
      });
    }

    // Entre ellos: a los que ya estaban y les tocó (o les cambió) el equipo, en cuál juegan.
    if (nombresInterno && equiposArmados && aActualizar.length > 0) {
      const sinArmarAntes = !actuales.some((a) => a.equipo === 2);
      for (const mio of [1, 2] as const) {
        const ids = aActualizar.filter((p) => p.equipo === mio && p.jugadorId !== userId).map((p) => p.jugadorId);
        // Al armar los equipos por primera vez se avisa a todos los del primero (no cambiaron, pero recién ahora se sabe).
        if (sinArmarAntes && mio === 1) {
          for (const a of actuales) {
            if (a.equipo === 1 && nuevosIds.has(a.jugador_id) && a.jugador_id !== userId && !ids.includes(a.jugador_id)) {
              const sigue = participantes.find((p) => p.jugadorId === a.jugador_id);
              if (sigue?.equipo === 1) ids.push(a.jugador_id);
            }
          }
        }
        await enviarPush(ids, {
          title: sinArmarAntes ? "Ya están los equipos" : "Te cambiaron de equipo",
          body: `${nombresInterno[0]} vs ${nombresInterno[1]} del ${fechaFormateada}${horaFormateada}: jugás en ${nombresInterno[mio - 1]}.`,
          url,
        });
      }
    }
  }

  revalidatePath(`/partidos/${partidoId}`);
  return { success: true };
}

export interface GolesInput {
  partidoId: string;
  goles: { jugadorId: string; goles: number }[];
  golesOtros: number;
  golesRival: number;
  /**
   * Qué categorías eligió votar el admin en este partido (ver
   * VotacionPartidoFields). Solo cuenta la primera vez y solo puede sacar
   * categorías de las que dan las reglas del grupo, no agregar.
   */
  votar?: { mvp: boolean; peor: boolean };
}

export async function guardarGolesPartido({ partidoId, goles, golesOtros, golesRival, votar }: GolesInput) {
  if (!partidoId) return { error: "Partido inválido." };
  const { supabase, userId, isAdmin, grupoId } = await requireAdminDePartido(partidoId);
  if (!isAdmin || !grupoId) return { error: "Solo el admin puede cargar goles." };

  if (
    Number.isNaN(golesOtros) ||
    golesOtros < 0 ||
    Number.isNaN(golesRival) ||
    golesRival < 0 ||
    goles.some((g) => Number.isNaN(g.goles) || g.goles < 0)
  ) {
    return { error: "Datos de goles inválidos." };
  }

  const { data: partido } = await supabase
    .from("partidos")
    .select(
      "rival, nombre_equipo, fecha, hora, jugado, con_votacion, con_mvp, con_peor, votacion_abierta_notificada, desafio_id, cancelado_en"
    )
    .eq("id", partidoId)
    .single();
  if (!partido) return { error: "Partido no encontrado." };
  if (partido.cancelado_en) return { error: "El partido está cancelado: volvé a programarlo para cargar el resultado." };
  // El resultado se carga una hora después de la hora del partido. Uno ya
  // jugado se puede corregir siempre, salvo un desafío: cargarle el
  // resultado hace que ninguno de los dos grupos lo pueda cancelar.
  if (!puedeCargarResultado(partido.fecha, partido.hora) && (!partido.jugado || partido.desafio_id)) {
    return { error: errorResultadoAntesDeTiempo(partido.fecha, partido.hora) };
  }
  // En un desafío el marcador es el del desafío (el acordado, o la última
  // versión de este grupo): los goles del rival salen de ahí, y lo que no
  // suman los jugadores va a "otros". Se ignora lo que venga del form.
  if (partido.desafio_id) {
    const { data: desafioRaw } = await supabase.rpc("get_desafios", {
      p_grupo_id: grupoId,
      p_desafio_id: partido.desafio_id,
    });
    const desafio = ((desafioRaw ?? []) as DesafioVista[])[0];
    // Los goles se cargan contra la versión del resultado de este grupo (la
    // confirmada o su última propuesta), sin esperar a que el otro responda.
    // Si después el resultado cambia, aplicar_marcador_desafio recalcula
    // "otros" y el rival, y si los goles quedan de más se le avisa al admin
    // (ver goles-por-corregir.ts).
    if (!desafio || desafio.marcador_mios === null || desafio.marcador_rival === null) {
      return { error: "Primero cargá el resultado del desafío (arriba)." };
    }
    const deJugadores = goles.reduce((total, g) => total + g.goles, 0);
    if (deJugadores > desafio.marcador_mios) {
      return {
        error: `Cargaste ${deJugadores} goles de jugadores, pero en el resultado del desafío hicieron ${desafio.marcador_mios}.`,
      };
    }
    golesOtros = desafio.marcador_mios - deJugadores;
    golesRival = desafio.marcador_rival;
  }

  // La primera vez que se cargan los goles se decide qué vota el partido
  // (Mejor y/o Peor), según las reglas del grupo en /admin (qué categorías
  // vota y con qué mínimo de jugadores) menos lo que el admin sacó para este
  // partido (votar). Después ya no se reevalúa (ver
  // 0015_admin_config.sql y 0018_votacion_separada.sql): cambiar las reglas
  // no toca partidos ya jugados.
  let votacion = {
    con_votacion: partido.con_votacion,
    con_mvp: partido.con_mvp,
    con_peor: partido.con_peor,
  };
  if (!partido.jugado) {
    // Si el grupo pide confirmación: los que no respondieron los define el
    // admin antes de cargar el resultado, y los que no juegan salen del
    // partido (ver 0020_confirmacion.sql). Así, a partir de acá
    // partido_jugadores son solo los que jugaron.
    const { count: pendientes } = await supabase
      .from("partido_jugadores")
      .select("id", { count: "exact", head: true })
      .eq("partido_id", partidoId)
      .eq("respuesta", "pendiente");
    if (pendientes) {
      return { error: "Antes de cargar el resultado, definí si jugaron los que no respondieron." };
    }
    // Entre ellos con los equipos sin armar (se convocó primero): se arman antes del resultado.
    if (partido.nombre_equipo && !partido.desafio_id) {
      const { count: enEquipo2 } = await supabase
        .from("partido_jugadores")
        .select("id", { count: "exact", head: true })
        .eq("partido_id", partidoId)
        .eq("equipo", 2)
        .neq("respuesta", "no_juega");
      if (!enEquipo2) {
        return { error: "Antes de cargar el resultado, armá los dos equipos (podés sortearlos en Convocatoria → Editar)." };
      }
    }
    const { error: bajaError } = await supabase
      .from("partido_jugadores")
      .delete()
      .eq("partido_id", partidoId)
      .eq("respuesta", "no_juega");
    if (bajaError) return { error: bajaError.message };

    const [{ count }, config] = await Promise.all([
      supabase
        .from("partido_jugadores")
        .select("id", { count: "exact", head: true })
        .eq("partido_id", partidoId),
      getConfig(supabase, grupoId),
    ]);
    const segunReglas = votacionDelPartido(count ?? 0, config);
    const con_mvp = segunReglas.con_mvp && (votar?.mvp ?? true);
    const con_peor = segunReglas.con_peor && (votar?.peor ?? true);
    votacion = { con_votacion: con_mvp || con_peor, con_mvp, con_peor };
  }

  for (const { jugadorId, goles: cantidad } of goles) {
    const { error } = await supabase
      .from("partido_jugadores")
      .update({ goles: cantidad })
      .eq("partido_id", partidoId)
      .eq("jugador_id", jugadorId);
    if (error) return { error: error.message };
  }

  const { error: partidoError } = await supabase
    .from("partidos")
    .update({
      goles_otros: golesOtros,
      goles_rival: golesRival,
      jugado: true,
      ...votacion,
      // Sin votación no hay nada que avisar (ni apertura ni cierre).
      ...(votacion.con_votacion ? {} : { votacion_abierta_notificada: true, votacion_cerrada_notificada: true }),
    })
    .eq("id", partidoId);
  if (partidoError) return { error: partidoError.message };
  // El grupo invitado que todavía no respondió: ahora lo que confirma es el resultado.
  if (!partido.jugado) after(async () => avisarInvitado(await getInvitado(partidoId), "resultado", userId));

  const avisarVotacion = votacion.con_votacion && !partido.votacion_abierta_notificada;
  // Sin votación, la primera vez que se cargan los goles se avisa el resultado
  // (también si el partido se cargó después de jugarse).
  const avisarResultado = !votacion.con_votacion && !partido.jugado;
  if (avisarVotacion || avisarResultado) {
    const { data: participantesRaw } = await supabase
      .from("partido_jugadores")
      .select("jugador_id, equipo, goles")
      .eq("partido_id", partidoId);
    const participantes = participantesRaw ?? [];
    const golesDe = (equipo: number) =>
      participantes.filter((p) => p.equipo === equipo).reduce((total, p) => total + p.goles, 0);
    // Entre ellos, con el nombre del primer equipo del grupo; contra otro equipo, "Nosotros".
    const interno = esPartidoInterno(participantes.filter((p) => p.equipo === 2).length, partido.desafio_id, partido.nombre_equipo);
    const { nosotros } = nombresDelPartido(partido, interno, await getConfig(supabase, grupoId));
    const resultado = `${nosotros} ${golesDe(1) + golesOtros} – ${golesDe(2) + golesRival} ${partido.rival}`;

    await enviarPush(
      participantes.map((p) => p.jugador_id),
      avisarVotacion
        ? {
            title: "¡Se abrió la votación!",
            body: `${resultado}. Votá ${categoriasTexto({ conMvp: votacion.con_mvp, conPeor: votacion.con_peor })} del partido: tenés ${VOTACION_HORAS} horas.`,
            url: urlConGrupo(`/partidos/${partidoId}`, grupoId),
          }
        : {
            title: "Se cargó el resultado",
            body: `${resultado}. Mirá los goles del partido.`,
            url: urlConGrupo(`/partidos/${partidoId}`, grupoId),
          }
    );
  }

  if (avisarVotacion) {
    await supabase
      .from("partidos")
      .update({ votacion_abierta_notificada: true })
      .eq("id", partidoId);
  }

  revalidatePath(`/partidos/${partidoId}`);
  revalidatePath("/estadisticas");
  return { success: true };
}

/**
 * Corrige quiénes jugaron un partido que ya tiene resultado (alguien faltó, o
 * se olvidaron de alguien). Se puede mientras la votación esté abierta (o si
 * el partido no tiene votación): a quien se saca se le borran los goles y los
 * votos que dio y recibió en el partido; quien se suma entra con 0 goles y,
 * si se vota, ya puede votar. Lo que se vota no se reevalúa (ver guardarGolesPartido).
 */
export async function corregirJugaron({ partidoId, participantes }: Omit<ConvocadosInput, "equipos">) {
  if (!partidoId) return { error: "Partido inválido." };
  const { supabase, userId, isAdmin, grupoId } = await requireAdminDePartido(partidoId);
  if (!isAdmin || !grupoId) return { error: "Solo el admin puede corregir quiénes jugaron." };

  const { data: partido } = await supabase
    .from("partidos")
    .select("rival, nombre_equipo, jugado, desafio_id, con_votacion, votacion_cierra_en, votacion_cerrada_notificada")
    .eq("id", partidoId)
    .single();
  if (!partido) return { error: "Partido no encontrado." };
  if (!partido.jugado) return { error: "El partido todavía no tiene resultado: editá la convocatoria." };
  if (partido.con_votacion && (partido.votacion_cerrada_notificada || votacionVencida(partido.votacion_cierra_en))) {
    return { error: "La votación ya se cerró: ya no se puede cambiar quiénes jugaron." };
  }
  if (!participantes.some((p) => p.equipo === 1)) {
    return { error: "Tiene que haber al menos un jugador en el primer equipo." };
  }
  const { data: actualesRaw } = await supabase
    .from("partido_jugadores")
    .select("jugador_id, equipo")
    .eq("partido_id", partidoId);
  const actuales = actualesRaw ?? [];

  const interno = esPartidoInterno(
    actuales.filter((a) => a.equipo === 2).length,
    partido.desafio_id,
    partido.nombre_equipo
  );
  if (!interno && participantes.some((p) => p.equipo === 2)) {
    return { error: "En este partido todos los del grupo juegan en el mismo equipo." };
  }
  if (interno && !participantes.some((p) => p.equipo === 2)) {
    return { error: "Tiene que haber al menos uno en cada equipo." };
  }
  const actualesPorId = new Map(actuales.map((a) => [a.jugador_id, a.equipo]));
  const nuevosIds = new Set(participantes.map((p) => p.jugadorId));
  const aBorrar = actuales.filter((a) => !nuevosIds.has(a.jugador_id)).map((a) => a.jugador_id);
  const aAgregar = participantes.filter((p) => !actualesPorId.has(p.jugadorId));
  const aActualizar = participantes.filter(
    (p) => actualesPorId.has(p.jugadorId) && actualesPorId.get(p.jugadorId) !== p.equipo
  );
  if (aBorrar.length === 0 && aAgregar.length === 0 && aActualizar.length === 0) return { success: true };

  if (aBorrar.length > 0) {
    const lista = aBorrar.join(",");
    // Los votos son privados (cada uno ve solo los suyos) y la base no deja
    // borrar lo que no se ve: van con el cliente de servicio, ya chequeado
    // arriba que es admin del grupo del partido.
    const { error: votosError } = await createAdminClient()
      .from("votos")
      .delete()
      .eq("partido_id", partidoId)
      .or(`jugador_votado_id.in.(${lista}),jugador_que_vota_id.in.(${lista})`);
    if (votosError) return { error: votosError.message };
    const { error } = await supabase
      .from("partido_jugadores")
      .delete()
      .eq("partido_id", partidoId)
      .in("jugador_id", aBorrar);
    if (error) return { error: error.message };
  }
  if (aAgregar.length > 0) {
    const { error } = await supabase.from("partido_jugadores").insert(
      aAgregar.map(({ jugadorId, equipo }) => ({
        partido_id: partidoId,
        jugador_id: jugadorId,
        equipo,
        goles: 0,
        respuesta: "juega",
      }))
    );
    if (error) return { error: error.message };
  }
  for (const { jugadorId, equipo } of aActualizar) {
    const { error } = await supabase
      .from("partido_jugadores")
      .update({ equipo })
      .eq("partido_id", partidoId)
      .eq("jugador_id", jugadorId);
    if (error) return { error: error.message };
  }

  if (partido.con_votacion) {
    const nuevos = aAgregar.map((p) => p.jugadorId).filter((id) => id !== userId);
    if (nuevos.length > 0) {
      await enviarPush(nuevos, {
        title: "Te sumaron al partido",
        body: `Quedaste entre los que jugaron vs ${partido.rival}: ya podés votar.`,
        url: urlConGrupo(`/partidos/${partidoId}`, grupoId),
      });
    }
    // Si se sacó a alguien que faltaba votar, puede que ya hayan votado todos.
    await cerrarVotacionSiCorresponde(partidoId);
  }

  revalidatePath(`/partidos/${partidoId}`);
  revalidatePath("/partidos");
  revalidatePath("/estadisticas");
  return { success: true };
}

/** El convocado dice si juega. Si dice que no (o se arrepiente), se avisa a los admins. */
export async function responderConvocatoria(partidoId: string, juega: boolean) {
  const { supabase, user } = await getContexto();
  if (!user || !partidoId) return { error: "Partido inválido." };

  const { data: anterior } = await supabase
    .from("partido_jugadores")
    .select("respuesta, partidos(grupo_id, rival, fecha)")
    .eq("partido_id", partidoId)
    .eq("jugador_id", user.id)
    .maybeSingle<{ respuesta: Respuesta; partidos: { grupo_id: string; rival: string; fecha: string } }>();
  if (!anterior) return { error: "No estás convocado a este partido." };

  const { data: ok, error } = await supabase.rpc("responder_convocatoria", {
    p_partido_id: partidoId,
    p_juega: juega,
  });
  if (error) return { error: error.message };
  if (!ok) return { error: "El partido ya empezó: si hay que cambiar quién jugó, avisale a un admin." };

  const { grupo_id, rival, fecha } = anterior.partidos;
  const avisar = juega ? anterior.respuesta === "no_juega" : anterior.respuesta !== "no_juega";
  if (avisar) {
    const [{ data: admins }, { data: perfil }] = await Promise.all([
      supabase.from("grupo_miembros").select("jugador_id").eq("grupo_id", grupo_id).eq("rol", "admin"),
      supabase.from("profiles").select("apodo").eq("id", user.id).single(),
    ]);
    const fechaFormateada = new Date(fecha + "T00:00:00").toLocaleDateString("es-AR", {
      day: "numeric",
      month: "long",
    });
    const apodo = perfil?.apodo ?? "Un convocado";
    await enviarPush(
      (admins ?? []).map((a) => a.jugador_id).filter((id) => id !== user.id),
      {
        title: juega ? `${apodo} al final juega` : `${apodo} no juega`,
        body: `Partido vs ${rival} del ${fechaFormateada}.`,
        url: urlConGrupo(`/partidos/${partidoId}`, grupo_id),
      }
    );
  }

  revalidatePath(`/partidos/${partidoId}`);
  return { success: true };
}

/**
 * El admin define la respuesta de un convocado: para los que no respondieron
 * o para corregir imprevistos (dijo que sí y faltó, dijo que no y fue).
 */
export async function fijarRespuesta(partidoId: string, jugadorId: string, respuesta: Respuesta) {
  if (!partidoId || !jugadorId || !["pendiente", "juega", "no_juega"].includes(respuesta)) {
    return { error: "Datos inválidos." };
  }
  const { supabase, isAdmin } = await requireAdminDePartido(partidoId);
  if (!isAdmin) return { error: "Solo el admin puede cambiar la respuesta de otro." };

  const { data: partido } = await supabase.from("partidos").select("jugado, cancelado_en").eq("id", partidoId).single();
  if (!partido) return { error: "Partido no encontrado." };
  if (partido.jugado) return { error: "El partido ya se jugó, no se puede cambiar." };
  if (partido.cancelado_en) return { error: "El partido está cancelado." };

  const { error } = await supabase
    .from("partido_jugadores")
    .update({ respuesta })
    .eq("partido_id", partidoId)
    .eq("jugador_id", jugadorId);
  if (error) return { error: error.message };

  revalidatePath(`/partidos/${partidoId}`);
  return { success: true };
}
