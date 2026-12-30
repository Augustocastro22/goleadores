import type { SupabaseClient } from "@supabase/supabase-js";
import { claveDeNombre } from "@/lib/historial-rivales";

/**
 * Los rivales con los que el grupo ya jugó, para elegirlos al armar un partido
 * (0053_rivales_conocidos.sql y etapa 4 de docs/plan-link-rival.md). A los que
 * son un grupo de la app se les avisa directo; a los escritos a mano, por link.
 */

/** Un grupo de la app con el que ya están vinculados. */
export interface RivalConocido {
  id: string;
  nombre: string;
  logoUrl: string | null;
  /** Cómo lo tenían escrito antes de vincularlo. */
  otrosNombres: string[];
}

export async function getRivalesConocidos(supabase: SupabaseClient, grupoId: string): Promise<RivalConocido[]> {
  const { data, error } = await supabase.rpc("get_rivales_conocidos", { p_grupo_id: grupoId });
  // Sin la lista se puede escribir el nombre igual: no se corta por esto.
  if (error) console.error("No se pudieron leer los rivales conocidos:", error);
  return ((data ?? []) as { id: string; nombre: string; logo_url: string | null; otros_nombres: string[] }[]).map((r) => ({
    id: r.id,
    nombre: r.nombre,
    logoUrl: r.logo_url,
    otrosNombres: r.otros_nombres,
  }));
}

/** Los nombres que el grupo escribió a mano como rival, del más nuevo al más viejo. */
export async function nombresDeRivales(supabase: SupabaseClient, grupoId: string): Promise<string[]> {
  const { data } = await supabase
    .from("partidos")
    .select("rival")
    .eq("grupo_id", grupoId)
    .is("desafio_id", null)
    // El de un partido entre ellos es el nombre del segundo equipo.
    .is("nombre_equipo", null)
    .order("fecha", { ascending: false })
    .limit(300);
  return (data ?? []).map((p) => p.rival as string);
}

/** Lo que se ofrece en el campo Rival. */
export interface SugerenciaRival {
  nombre: string;
  /** Si es un grupo de la app. */
  grupo: { id: string; logoUrl: string | null; otrosNombres: string[] } | null;
}

/** Primero los grupos de la app; después los nombres a mano, sin repetir ni los que ya son un grupo. */
export function sugerenciasDeRival(conocidos: RivalConocido[], nombres: string[]): SugerenciaRival[] {
  const vistos = new Set(conocidos.flatMap((c) => [c.nombre, ...c.otrosNombres]).map(claveDeNombre));
  const lista: SugerenciaRival[] = conocidos.map((c) => ({
    nombre: c.nombre,
    grupo: { id: c.id, logoUrl: c.logoUrl, otrosNombres: c.otrosNombres },
  }));
  for (const nombre of nombres) {
    const clave = claveDeNombre(nombre);
    if (!nombre.trim() || vistos.has(clave)) continue;
    vistos.add(clave);
    lista.push({ nombre: nombre.trim(), grupo: null });
  }
  return lista;
}

/** Las que contienen lo escrito, también por el nombre que tenían antes ("halcones" encuentra a Los Perros). */
export function filtrarRivales(sugerencias: SugerenciaRival[], texto: string): SugerenciaRival[] {
  if (!texto.trim()) return sugerencias;
  const buscado = claveDeNombre(texto).replace(/^nombre:/, "");
  return sugerencias.filter((s) =>
    [s.nombre, ...(s.grupo?.otrosNombres ?? [])].some((n) => claveDeNombre(n).includes(buscado))
  );
}

/** Los grupos de la app que tienen ese nombre o, si no hay, los que tenían escritos así. */
export function conocidosPorNombre(conocidos: RivalConocido[], nombre: string): RivalConocido[] {
  const clave = claveDeNombre(nombre);
  const exactos = conocidos.filter((c) => claveDeNombre(c.nombre) === clave);
  return exactos.length > 0 ? exactos : conocidos.filter((c) => c.otrosNombres.some((n) => claveDeNombre(n) === clave));
}

/** El grupo de la app que tiene ese nombre (o que tenían escrito así). Con dos posibles, ninguno. */
export function conocidoPorNombre(conocidos: RivalConocido[], nombre: string): RivalConocido | null {
  const posibles = conocidosPorNombre(conocidos, nombre);
  return posibles.length === 1 ? posibles[0] : null;
}

/** Un partido al que otro grupo invitó a este y espera respuesta (get_invitaciones_recibidas). */
export interface InvitacionRecibida {
  partido_id: string;
  codigo: string;
  rival_id: string;
  rival_nombre: string;
  rival_logo_url: string | null;
  fecha: string;
  hora: string | null;
  lugar: string;
  jugado: boolean;
  /** Con el resultado ya cargado, desde este grupo. */
  mios: number | null;
  suyos: number | null;
}

export async function invitacionesRecibidas(supabase: SupabaseClient, grupoId: string): Promise<InvitacionRecibida[]> {
  const { data, error } = await supabase.rpc("get_invitaciones_recibidas", { p_grupo_id: grupoId });
  if (error) console.error("No se pudieron leer las invitaciones a partidos:", error);
  return (data ?? []) as InvitacionRecibida[];
}
