"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { enviarPush } from "@/lib/push/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { getContexto, rolEn } from "@/lib/grupo";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { extraerCodigo, fechaDesafio } from "@/lib/desafios";
import { crearDesafio } from "@/lib/actions/desafios";
import { adminsDe, apodoDe } from "@/lib/admins";
import { hoyArgentina } from "@/lib/confirmacion";

/*
 * Propuestas de partido (0047_propuestas_desafio.sql y 0053_rivales_conocidos.sql):
 * un jugador que no es admin propone contra quién jugar y los admins de su
 * grupo la aprueban armando el partido (createPartido la marca aprobada) o la
 * rechazan. Las que vienen de un link de desafío (/desafiar/<codigo>) llevan el
 * código y al aprobarlas se manda el desafío.
 */

const DESAFIOS_URL = "/partidos/desafios";

interface PropuestaRow {
  id: string;
  grupo_id: string;
  autor_id: string;
  /** El del link de desafío (null = se propuso con el nombre del rival). */
  codigo: string | null;
  rival_nombre: string | null;
  fecha: string;
  hora: string | null;
  lugar: string;
  estado: string;
}

async function nombreRival(supabase: SupabaseClient, codigo: string): Promise<string | null> {
  const { data } = await supabase
    .rpc("get_grupo_por_codigo_desafio", { p_codigo: codigo })
    .maybeSingle<{ nombre: string }>();
  return data?.nombre ?? null;
}

function revalidar() {
  revalidatePath("/partidos", "layout");
}

/** Un jugador propone un partido, con el rival a mano o de los que ya jugaron. */
export async function proponerPartido(formData: FormData) {
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  const grupo = ctx.grupos.find((g) => g.id === String(formData.get("grupo_id") ?? ""));
  if (!user || !grupo) return { error: "Tenés que ser parte del grupo para proponer un partido." };
  const rival = String(formData.get("rival") ?? "").trim();
  const fecha = String(formData.get("fecha") ?? "");
  const hora = String(formData.get("hora") ?? "").trim() || null;
  const lugar = String(formData.get("lugar") ?? "").trim();
  if (!rival || !fecha || !lugar) return { error: "Completá rival, fecha y lugar." };
  if (rival.length > 80) return { error: "El nombre del rival es muy largo." };
  if (fecha < hoyArgentina()) return { error: "Esa fecha ya pasó." };

  const { error } = await supabase.from("propuestas_desafio").insert({
    grupo_id: grupo.id,
    autor_id: user.id,
    rival_nombre: rival,
    rival_grupo_id: String(formData.get("rival_grupo_id") ?? "") || null,
    fecha,
    hora,
    lugar,
  });
  if (error) {
    if (error.code === "23505") return { error: `Ya propusiste jugar contra ${rival}: esperá que respondan los admins.` };
    if (error.code === "42501") return { error: "Ya tenés 3 propuestas esperando. Esperá que respondan los admins." };
    return { error: "No se pudo mandar la propuesta." };
  }

  after(async () => {
    await enviarPush((await adminsDe(grupo.id)).filter((id) => id !== user.id), {
      title: "Proponen un partido",
      body: `${await apodoDe(user.id)} quiere jugar contra ${rival} el ${fechaDesafio(fecha, hora)} en ${lugar}. Aprobalo o rechazalo.`,
      url: urlConGrupo(DESAFIOS_URL, grupo.id),
    });
  });

  revalidar();
  redirect(urlConGrupo(DESAFIOS_URL, grupo.id));
}

/** Desde el link de desafío de otro grupo: un jugador propone desafiarlo; un admin lo desafía directo. */
export async function proponerDesafio(formData: FormData) {
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  const grupoElegido = String(formData.get("grupo_id") ?? "") || ctx.grupo?.id || "";
  const grupo = ctx.grupos.find((g) => g.id === grupoElegido);
  if (!user || !grupo) return { error: "Tenés que ser parte de un grupo para proponer un desafío." };
  // El admin no propone: desafía directamente.
  if (grupo.rol === "admin") return crearDesafio(formData);

  const codigo = extraerCodigo(String(formData.get("codigo") ?? ""));
  const fecha = String(formData.get("fecha") ?? "");
  const hora = String(formData.get("hora") ?? "").trim() || null;
  const lugar = String(formData.get("lugar") ?? "").trim();
  if (!codigo || !fecha || !lugar) return { error: "Completá fecha y lugar." };

  const { data: rival } = await supabase
    .rpc("get_grupo_por_codigo_desafio", { p_codigo: codigo })
    .maybeSingle<{ id: string; nombre: string }>();
  if (!rival) return { error: "No hay ningún grupo con ese código de desafío." };
  if (rival.id === grupo.id) return { error: "Ese es el código de tu propio grupo." };

  const { error } = await supabase.from("propuestas_desafio").insert({
    grupo_id: grupo.id,
    autor_id: user.id,
    codigo,
    fecha,
    hora,
    lugar,
  });
  if (error) {
    if (error.code === "23505") return { error: `Ya propusiste jugarle a ${rival.nombre}: esperá que respondan los admins.` };
    if (error.code === "42501") return { error: "Ya tenés 3 propuestas esperando. Esperá que respondan los admins." };
    return { error: "No se pudo mandar la propuesta." };
  }

  after(async () => {
    const { data: autor } = await createAdminClient().from("profiles").select("apodo").eq("id", user.id).maybeSingle();
    await enviarPush((await adminsDe(grupo.id)).filter((id) => id !== user.id), {
      title: "Proponen un desafío",
      body: `${autor?.apodo || "Un jugador"} quiere jugarle a ${rival.nombre} el ${fechaDesafio(fecha, hora)} en ${lugar}. Aprobalo o rechazalo.`,
      url: urlConGrupo(DESAFIOS_URL, grupo.id),
    });
  });

  revalidar();
  redirect(urlConGrupo(DESAFIOS_URL, grupo.id));
}

async function propuestaParaAdmin(id: string) {
  const ctx = await getContexto();
  const { data } = await ctx.supabase.from("propuestas_desafio").select("*").eq("id", id).maybeSingle<PropuestaRow>();
  if (!ctx.user || !data || rolEn(ctx, data.grupo_id) !== "admin") return null;
  return { ctx, propuesta: data };
}

/**
 * El admin aprueba (con la fecha, hora y lugar del formulario, que puede
 * haber cambiado): se manda el desafío como si lo hubiera hecho él.
 */
export async function aprobarPropuestaDesafio(formData: FormData) {
  const res = await propuestaParaAdmin(String(formData.get("propuesta_id") ?? ""));
  if (!res) return { error: "Solo un admin del grupo puede aprobar la propuesta." };
  const { ctx, propuesta } = res;
  if (!propuesta.codigo) return { error: "Esta propuesta se aprueba armando el partido." };
  const fecha = String(formData.get("fecha") ?? "");
  const hora = String(formData.get("hora") ?? "").trim() || null;
  const lugar = String(formData.get("lugar") ?? "").trim();
  if (!fecha || !lugar) return { error: "Completá fecha y lugar." };

  // Primero se toma (para que dos admins no la aprueben a la vez) y si el
  // desafío no sale, vuelve a pendiente.
  const { data: tomada } = await ctx.supabase
    .from("propuestas_desafio")
    .update({ estado: "aprobada", resuelta_por: ctx.user!.id, resuelta_en: new Date().toISOString() })
    .eq("id", propuesta.id)
    .eq("estado", "pendiente")
    .select("id");
  if (!tomada?.length) return { error: "Otro admin ya respondió esta propuesta." };

  const { data: desafioId, error } = await ctx.supabase.rpc("crear_desafio", {
    p_grupo_id: propuesta.grupo_id,
    p_codigo: propuesta.codigo,
    p_fecha: fecha,
    p_hora: hora,
    p_lugar: lugar,
  });
  if (error) {
    await ctx.supabase
      .from("propuestas_desafio")
      .update({ estado: "pendiente", resuelta_por: null, resuelta_en: null })
      .eq("id", propuesta.id);
    return { error: error.message };
  }
  await ctx.supabase.from("propuestas_desafio").update({ desafio_id: desafioId as string }).eq("id", propuesta.id);

  const userId = ctx.user!.id;
  after(async () => {
    const admin = createAdminClient();
    const [{ data: desafio }, { data: yo }] = await Promise.all([
      admin.from("desafios").select("grupo_desafiado_id, nombre_desafiante, nombre_desafiado").eq("id", desafioId as string).maybeSingle(),
      admin.from("profiles").select("apodo").eq("id", userId).maybeSingle(),
    ]);
    if (!desafio) return;
    const cuando = `${fechaDesafio(fecha, hora)} en ${lugar}`;
    // Al otro grupo, como cualquier desafío.
    if (desafio.grupo_desafiado_id) {
      await enviarPush(await adminsDe(desafio.grupo_desafiado_id), {
        title: "¡Los desafiaron!",
        body: `${desafio.nombre_desafiante} quiere jugar el ${cuando}. Aceptá o rechazá el desafío.`,
        url: urlConGrupo(DESAFIOS_URL, desafio.grupo_desafiado_id),
      });
    }
    // Al que lo propuso y a los demás admins del grupo.
    await enviarPush([propuesta.autor_id], {
      title: "Aprobaron tu desafío",
      body: `${yo?.apodo || "Un admin"} le mandó el desafío a ${desafio.nombre_desafiado} para el ${cuando}. Falta que acepten.`,
      url: urlConGrupo(DESAFIOS_URL, propuesta.grupo_id),
    });
    await enviarPush(
      (await adminsDe(propuesta.grupo_id)).filter((id) => id !== userId && id !== propuesta.autor_id),
      {
        title: "Mandaron un desafío",
        body: `${yo?.apodo || "Un admin"} desafió a ${desafio.nombre_desafiado} para el ${cuando}.`,
        url: urlConGrupo(DESAFIOS_URL, propuesta.grupo_id),
      }
    );
  });

  revalidar();
  return { success: true };
}

export async function rechazarPropuestaDesafio(formData: FormData) {
  const res = await propuestaParaAdmin(String(formData.get("propuesta_id") ?? ""));
  if (!res) return { error: "Solo un admin del grupo puede rechazar la propuesta." };
  const { ctx, propuesta } = res;
  const { data: tomada } = await ctx.supabase
    .from("propuestas_desafio")
    .update({ estado: "rechazada", resuelta_por: ctx.user!.id, resuelta_en: new Date().toISOString() })
    .eq("id", propuesta.id)
    .eq("estado", "pendiente")
    .select("id");
  if (!tomada?.length) return { error: "Otro admin ya respondió esta propuesta." };

  const rival = propuesta.codigo ? await nombreRival(ctx.supabase, propuesta.codigo) : propuesta.rival_nombre;
  after(async () => {
    await enviarPush([propuesta.autor_id], {
      title: "No va el partido",
      body: `Los admins no aprobaron jugar contra ${rival ?? "ese grupo"} el ${fechaDesafio(propuesta.fecha, propuesta.hora)}.`,
      url: urlConGrupo(DESAFIOS_URL, propuesta.grupo_id),
    });
  });

  revalidar();
  return { success: true };
}

/** Quien la mandó la retira mientras nadie la respondió. */
export async function retirarPropuestaDesafio(formData: FormData) {
  const { supabase, user } = await getContexto();
  if (!user) return { error: "No autenticado." };
  const { error } = await supabase
    .from("propuestas_desafio")
    .delete()
    .eq("id", String(formData.get("propuesta_id") ?? ""))
    .eq("autor_id", user.id)
    .eq("estado", "pendiente");
  if (error) return { error: "No se pudo retirar." };
  revalidar();
  return { success: true };
}
