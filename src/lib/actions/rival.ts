"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { adminsDe, apodoDe } from "@/lib/admins";
import { formatearDiaPartido } from "@/lib/confirmacion";
import { fechaDesafio } from "@/lib/desafios";
import { getContexto, rolEn } from "@/lib/grupo";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { CODIGO_RIVAL, getInvitacionRival } from "@/lib/invitacion-rival";
import type { OrigenEnvio } from "@/lib/mensajes-rival";
import { partidosPorConfirmar } from "@/lib/partidos-viejos";
import { avisarInvitado, getInvitado } from "@/lib/invitados";
import { enviarPush } from "@/lib/push/send";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * El link que el admin le manda al rival (ver docs/plan-link-rival.md y
 * supabase/migrations/0050_link_rival.sql) y los partidos que ya habían jugado
 * (0051_partidos_viejos_rival.sql), y la invitación directa a un grupo con el que
 * ya jugaron (0053_rivales_conocidos.sql). Las reglas las valida la base.
 */

const texto = (formData: FormData, campo: string) => String(formData.get(campo) ?? "").trim();

function revalidar() {
  revalidatePath("/partidos", "layout");
  revalidatePath("/estadisticas");
}

/**
 * Anota que el admin lo mandó, y qué partidos viejos van con el link. No corta
 * nada si falla: el link ya se compartió.
 */
export async function registrarEnvioRival(partidoId: string, origen: OrigenEnvio, viejos: string[]) {
  const { supabase, user } = await getContexto();
  if (!user) return;
  const { error } = await supabase.rpc("registrar_envio_rival", { p_partido_id: partidoId, p_origen: origen });
  if (error) console.error("No se pudo registrar el envío al rival:", error);
  await elegirPartidosViejos(partidoId, viejos);
}

/** Qué partidos ya jugados van con el link de este (reemplaza lo que había elegido). */
export async function elegirPartidosViejos(partidoId: string, viejos: string[]) {
  const { supabase, user } = await getContexto();
  if (!user) return;
  const { error } = await supabase.rpc("elegir_partidos_viejos", { p_partido_id: partidoId, p_viejos: viejos });
  if (error) console.error("No se pudieron guardar los partidos viejos:", error);
  revalidatePath(`/partidos/${partidoId}`);
}

/** "No mandar": no se lo ofrece más para este partido. */
export async function noMandarAlRival(partidoId: string) {
  const { supabase, user } = await getContexto();
  if (!user) return;
  const { error } = await supabase.rpc("descartar_envio_rival", { p_partido_id: partidoId });
  if (error) console.error("No se pudo guardar que no lo manda:", error);
  revalidatePath(`/partidos/${partidoId}`);
}

/**
 * Alguien abrió el link. La llama el navegador y no el servidor al armar la
 * página: WhatsApp también la visita, para la vista previa.
 */
export async function registrarAperturaRival(codigo: string) {
  if (typeof codigo !== "string" || !CODIGO_RIVAL.test(codigo)) return;
  const { error } = await createAdminClient().rpc("registrar_apertura_rival", { p_codigo: codigo });
  if (error) console.error("No se pudo registrar que abrieron el link:", error);
}

/** Avisarle de un partido por jugar a un grupo con el que ya jugaron, sin mandar el link. */
export async function invitarGrupoRival(partidoId: string, rivalGrupoId: string): Promise<{ error?: string }> {
  const { supabase, user } = await getContexto();
  if (!user) return { error: "Solo un admin puede invitar a otro grupo." };
  const { error } = await supabase.rpc("invitar_grupo_rival", {
    p_partido_id: partidoId,
    p_rival_grupo_id: rivalGrupoId,
  });
  if (error) return { error: error.message };
  after(async () => avisarInvitado(await getInvitado(partidoId), "invitacion", user.id));
  revalidatePath(`/partidos/${partidoId}`);
  return {};
}

/** El botón "Avisarles" del partido: por jugar, los invita; ya jugado, se lo manda a confirmar. */
export async function avisarAlRival(formData: FormData) {
  const partidoId = texto(formData, "partido_id");
  const rivalGrupoId = texto(formData, "rival_grupo_id");
  const res =
    formData.get("jugado") === "true"
      ? await sumarPartidosViejos(texto(formData, "grupo_id"), rivalGrupoId, [partidoId])
      : await invitarGrupoRival(partidoId, rivalGrupoId);
  if (res.error) return { error: res.error };
  revalidatePath(`/partidos/${partidoId}`);
  return { success: true };
}

/** "No son ellos", antes de que respondan. */
export async function retirarInvitacionRival(formData: FormData) {
  const { supabase, user } = await getContexto();
  const partidoId = texto(formData, "partido_id");
  if (!user || !partidoId) return { error: "Solo un admin puede hacer esto." };
  const invitado = await getInvitado(partidoId);
  const { error } = await supabase.rpc("retirar_invitacion_rival", { p_partido_id: partidoId });
  if (error) return { error: error.message };
  after(() => avisarInvitado(invitado, "retirada", user.id));
  revalidatePath(`/partidos/${partidoId}`);
  return { success: true };
}

/** El grupo invitado directo dice que no puede (o, si ya se jugó, que no fueron ellos). */
export async function rechazarInvitacionRival(formData: FormData) {
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  const codigo = texto(formData, "codigo");
  const grupo = ctx.grupos.find((g) => g.id === texto(formData, "grupo_id"));
  if (!user || grupo?.rol !== "admin") return { error: "Solo un admin del grupo puede responder." };
  const invitacion = await getInvitacionRival(codigo);
  if (!invitacion) return { error: "Esta invitación ya no está." };
  const { error } = await supabase.rpc("rechazar_invitacion_rival", {
    p_partido_id: invitacion.partidoId,
    p_grupo_id: grupo.id,
  });
  if (error) return { error: error.message };

  after(async () => {
    const dia = formatearDiaPartido(invitacion.fecha);
    await enviarPush((await adminsDe(invitacion.grupo.id)).filter((id) => id !== user.id), {
      title: invitacion.resultado ? "No fueron ellos" : `${grupo.nombre} no puede jugar`,
      body: invitacion.resultado
        ? `${grupo.nombre} dice que el partido del ${dia} no fue contra ellos.`
        : `Es el partido del ${dia}. Sigue cargado: cambiale la fecha o busquen otro rival.`,
      url: urlConGrupo(`/partidos/${invitacion.partidoId}`, invitacion.grupo.id),
    });
  });
  revalidar();
  redirect(urlConGrupo("/partidos/desafios", grupo.id));
}

/** Un admin del rival acepta el partido con uno de sus grupos (los campos los arma AceptarPartido). */
export async function aceptarInvitacionRival(formData: FormData) {
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  const codigo = texto(formData, "codigo");
  const grupoId = texto(formData, "grupo_id");
  const grupo = ctx.grupos.find((g) => g.id === grupoId);
  if (!user || grupo?.rol !== "admin") return { error: "Solo un admin del grupo puede aceptar el partido." };

  const goles = (campo: string) => {
    const valor = texto(formData, campo);
    return valor === "" ? null : Number(valor);
  };
  const golesMios = goles("goles_mios");
  const golesRival = goles("goles_rival");
  if ([golesMios, golesRival].some((n) => n !== null && (!Number.isInteger(n) || n < 0 || n > 99))) {
    return { error: "Revisá los goles: números enteros de 0 a 99." };
  }
  const otraFecha = texto(formData, "otra_fecha") || null;

  // Se lee antes de aceptar: es lo que les va a decir el aviso.
  const invitacion = await getInvitacionRival(codigo);

  const { data, error } = await supabase
    .rpc("aceptar_invitacion_rival", {
      p_codigo: codigo,
      p_grupo_id: grupo.id,
      p_fecha: texto(formData, "fecha"),
      p_hora: texto(formData, "hora") || null,
      p_lugar: String(formData.get("lugar") ?? ""),
      p_mi_partido_id: texto(formData, "mi_partido_id") || null,
      p_goles_mios: golesMios,
      p_goles_rival: golesRival,
      p_otra_fecha: otraFecha,
      p_otra_hora: otraFecha ? texto(formData, "otra_hora") || null : null,
      p_otro_lugar: otraFecha ? texto(formData, "otro_lugar") : null,
    })
    .single<{ desafio_id: string; partido_id: string | null }>();
  if (error) return { error: error.message };

  if (invitacion) {
    after(async () => {
      const dia = formatearDiaPartido(invitacion.fecha);
      let body: string;
      if (invitacion.resultado) {
        const { data: d } = await supabase
          .from("desafios")
          .select("resultado_estado")
          .eq("id", data.desafio_id)
          .maybeSingle();
        body =
          d?.resultado_estado === "verificado"
            ? `${grupo.nombre} confirmó el resultado del ${dia}: queda verificado.`
            : `${grupo.nombre} tiene otro resultado para el partido del ${dia}: queda sin verificar.`;
      } else if (otraFecha) {
        body = `${grupo.nombre} aceptó el partido, pero propone jugarlo el ${fechaDesafio(otraFecha, texto(formData, "otra_hora") || null)}. Respondeles.`;
      } else {
        body = `${grupo.nombre} aceptó el partido del ${dia}.`;
      }
      // El grupo puede llamarse distinto de como lo escribieron: que sepan de quién se trata.
      if (grupo.nombre.trim().toLowerCase() !== invitacion.rivalEscrito.trim().toLowerCase()) {
        body += ` Los tenías como ${invitacion.rivalEscrito}.`;
      }
      await enviarPush((await adminsDe(invitacion.grupo.id)).filter((id) => id !== user.id), {
        title: invitacion.resultado ? "Respondieron el resultado" : "¡Confirmaron el partido!",
        body,
        url: urlConGrupo(`/partidos/${invitacion.partidoId}`, invitacion.grupo.id),
      });
    });
  }

  revalidar();
  // Si mandaron partidos que ya habían jugado, lo primero es confirmarlos (se puede dejar para después).
  if ((await partidosPorConfirmar(supabase, grupo.id)).some((p) => p.rival_id === invitacion?.grupo.id)) {
    redirect(urlConGrupo("/partidos/desafios", grupo.id));
  }
  if (data.partido_id) redirect(urlConGrupo(`/partidos/${data.partido_id}`, grupo.id));
  // Uno que ya se había jugado queda solo en el historial. En un grupo recién creado, lo que sigue es invitar.
  const { count } = await supabase
    .from("grupo_miembros")
    .select("jugador_id", { count: "exact", head: true })
    .eq("grupo_id", grupo.id);
  redirect(urlConGrupo(count === 1 ? "/admin?tab=grupo" : "/estadisticas", grupo.id));
}

/** "No son ellos", o desvincular un partido que ya estaba jugado. */
export async function desvincularRival(formData: FormData) {
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  const desafioId = texto(formData, "desafio_id");
  const grupoId = texto(formData, "grupo_id");
  if (!user || !desafioId || rolEn(ctx, grupoId) !== "admin") return { error: "Solo un admin puede hacer esto." };

  // Se lee antes: al separarlos el desafío se borra.
  const { data: d } = await supabase
    .from("desafios")
    .select("grupo_desafiante_id, grupo_desafiado_id, nombre_desafiante, nombre_desafiado, fecha")
    .eq("id", desafioId)
    .maybeSingle();
  if (!d) return { error: "Ese partido ya no está vinculado. Actualizá la página." };

  const { error } = await supabase.rpc("desvincular_rival", { p_desafio_id: desafioId, p_grupo_id: grupoId });
  if (error) return { error: error.message };

  const soyDesafiante = d.grupo_desafiante_id === grupoId;
  const otroId = soyDesafiante ? d.grupo_desafiado_id : d.grupo_desafiante_id;
  const miNombre = soyDesafiante ? d.nombre_desafiante : d.nombre_desafiado;
  const otroNombre = soyDesafiante ? d.nombre_desafiado : d.nombre_desafiante;
  after(async () => {
    const dia = formatearDiaPartido(d.fecha);
    if (otroId) {
      await enviarPush((await adminsDe(otroId)).filter((id) => id !== user.id), {
        title: "Separaron un partido",
        body: `${miNombre} dice que el partido del ${dia} no fue contra ustedes.`,
        url: urlConGrupo("/partidos/desafios", otroId),
      });
    }
    await enviarPush((await adminsDe(grupoId)).filter((id) => id !== user.id), {
      title: "Separaron un partido",
      body: `${await apodoDe(user.id)} separó el partido del ${dia} de ${otroNombre}.`,
      url: urlConGrupo("/partidos", grupoId),
    });
  });

  revalidar();
  return { success: true };
}

/** Sí (con el mismo resultado o con otro) o no fuimos nosotros, a un partido viejo. */
export async function responderPartidoViejo(formData: FormData) {
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  const grupoId = texto(formData, "grupo_id");
  const grupo = ctx.grupos.find((g) => g.id === grupoId);
  if (!user || grupo?.rol !== "admin") return { error: "Solo un admin del grupo puede responder." };

  const goles = ["visto_mios", "visto_suyos", "goles_mios", "goles_rival"].map((campo) => Number(texto(formData, campo) || 0));
  if (goles.some((n) => !Number.isInteger(n) || n < 0 || n > 99)) {
    return { error: "Revisá los goles: números enteros de 0 a 99." };
  }
  const { error } = await supabase.rpc("responder_partido_viejo", {
    p_partido_id: texto(formData, "partido_id"),
    p_grupo_id: grupo.id,
    p_fuimos: texto(formData, "fuimos") === "true",
    p_visto_mios: goles[0],
    p_visto_suyos: goles[1],
    p_goles_mios: goles[2],
    p_goles_rival: goles[3],
    p_mi_partido_id: texto(formData, "mi_partido_id") || null,
  });
  if (error) return { error: error.message };

  // Un solo aviso a los que los mandaron, cuando ya no queda ninguno por responder.
  const rivalId = texto(formData, "rival_id");
  after(async () => {
    const faltan = (await partidosPorConfirmar(supabase, grupo.id)).some((p) => p.rival_id === rivalId);
    if (faltan || !(await jugaronContra(grupo.id, rivalId))) return;
    await enviarPush((await adminsDe(rivalId)).filter((id) => id !== user.id), {
      title: "Respondieron los partidos viejos",
      body: `${grupo.nombre} ya respondió los partidos que tenían anotados contra ellos. Mirá cómo quedó el historial.`,
      url: urlConGrupo("/estadisticas", rivalId),
    });
  });

  revalidar();
  return { success: true };
}

/** Si los dos grupos tienen algún partido vinculado (rival_id viene del form: no se le avisa a cualquiera). */
async function jugaronContra(grupoId: string, rivalId: string): Promise<boolean> {
  const { data } = await createAdminClient()
    .from("desafios")
    .select("grupo_desafiante_id, grupo_desafiado_id")
    .in("grupo_desafiante_id", [grupoId, rivalId])
    .in("grupo_desafiado_id", [grupoId, rivalId])
    .limit(1);
  return (data ?? []).length > 0;
}

/** Desde el historial: mandarle más partidos viejos a un grupo ya vinculado. */
export async function sumarPartidosViejos(grupoId: string, rivalId: string, viejos: string[]): Promise<{ error?: string }> {
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  const grupo = ctx.grupos.find((g) => g.id === grupoId);
  if (!user || grupo?.rol !== "admin") return { error: "Solo un admin puede mandar partidos." };
  const { data, error } = await supabase.rpc("proponer_partidos_viejos", {
    p_grupo_id: grupo.id,
    p_rival_grupo_id: rivalId,
    p_viejos: viejos,
  });
  if (error) return { error: error.message };

  after(async () => {
    const cantidad = data as number;
    await enviarPush((await adminsDe(rivalId)).filter((id) => id !== user.id), {
      title: cantidad === 1 ? "¿Jugaron este partido?" : "¿Jugaron estos partidos?",
      body: `${grupo.nombre} tiene anotados ${cantidad === 1 ? "un partido" : `${cantidad} partidos`} más contra ustedes. Confirmalos para sumarlos al historial.`,
      url: urlConGrupo("/partidos/desafios", rivalId),
    });
  });
  revalidatePath("/estadisticas");
  return {};
}

/** "Tenían razón": en uno viejo sin verificar, tomar el resultado del otro grupo. */
export async function tomarVersionRival(formData: FormData) {
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  const desafioId = texto(formData, "desafio_id");
  const grupoId = texto(formData, "grupo_id");
  const grupo = ctx.grupos.find((g) => g.id === grupoId);
  if (!user || grupo?.rol !== "admin") return { error: "Solo un admin puede hacer esto." };
  const { error } = await supabase.rpc("tomar_version_rival", { p_desafio_id: desafioId, p_grupo_id: grupo.id });
  if (error) return { error: error.message };

  after(async () => {
    const { data: d } = await supabase
      .from("desafios")
      .select("grupo_desafiante_id, grupo_desafiado_id, fecha")
      .eq("id", desafioId)
      .maybeSingle();
    const otroId = d?.grupo_desafiante_id === grupo.id ? d?.grupo_desafiado_id : d?.grupo_desafiante_id;
    if (!d || !otroId) return;
    await enviarPush((await adminsDe(otroId)).filter((id) => id !== user.id), {
      title: "Les dieron la razón",
      body: `${grupo.nombre} tomó el resultado de ustedes en el partido del ${formatearDiaPartido(d.fecha)}: queda verificado.`,
      url: urlConGrupo("/partidos/desafios", otroId),
    });
  });
  revalidar();
  return { success: true };
}

/**
 * En uno ya jugado que mandó el rival: quiénes jugaron y sus goles. El partido
 * pasa a estar también en Partidos. No se avisa a nadie: puede ser de hace meses.
 */
export async function cargarQuienesJugaron(
  desafioId: string,
  grupoId: string,
  jugadores: { id: string; goles: number }[]
): Promise<{ error?: string }> {
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  if (!user || rolEn(ctx, grupoId) !== "admin") return { error: "Solo un admin puede cargar quiénes jugaron." };
  if (jugadores.some((j) => !Number.isInteger(j.goles) || j.goles < 0 || j.goles > 99)) {
    return { error: "Revisá los goles: números enteros de 0 a 99." };
  }
  const { data, error } = await supabase.rpc("cargar_quienes_jugaron", {
    p_desafio_id: desafioId,
    p_grupo_id: grupoId,
    p_jugadores: jugadores.map((j) => j.id),
    p_goles: jugadores.map((j) => j.goles),
  });
  if (error) return { error: error.message };
  revalidar();
  redirect(urlConGrupo(`/partidos/${data as string}`, grupoId));
}
