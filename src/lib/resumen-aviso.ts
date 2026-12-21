import { createAdminClient } from "@/lib/supabase/admin";
import { enviarPush } from "@/lib/push/send";
import { sumarDias } from "@/lib/metricas";
import { anioDelResumen, diaDeSalida } from "@/lib/resumen";
import { diaArgentina } from "@/lib/visitas";

type Admin = ReturnType<typeof createAdminClient>;

/** Si el cron no corrió el día de salida, se manda igual en los días siguientes (después ya no tiene gracia). */
export const DIAS_PARA_AVISAR = 3;

/** El recordatorio sale a los dos días de la salida (si el cron falla ese día, al siguiente). */
export const DIAS_HASTA_RECORDATORIO = 2;

/** ¿Hoy toca mandar la notificación del resumen? Devuelve el año, o null. */
export function anioParaAvisar(hoy: string, salida: string | null = diaDeSalida()): number | null {
  const anio = anioDelResumen(hoy, salida);
  if (anio === null || !salida) return null;
  return hoy < sumarDias(salida, DIAS_PARA_AVISAR) ? anio : null;
}

/** ¿Hoy toca el recordatorio? Devuelve el año, o null. */
export function anioParaRecordar(hoy: string, salida: string | null = diaDeSalida()): number | null {
  const anio = anioDelResumen(hoy, salida);
  if (anio === null || !salida) return null;
  const desde = sumarDias(salida, DIAS_HASTA_RECORDATORIO);
  return hoy >= desde && hoy < sumarDias(desde, 2) ? anio : null;
}

/** A quiénes les llega el recordatorio: los que jugaron en el año y no entraron a la app desde que salió. */
export function aQuienesRecordar(jugaron: string[], entraron: Iterable<string>): string[] {
  const vinieron = new Set(entraron);
  return [...new Set(jugaron)].filter((id) => !vinieron.has(id));
}

/** Los que jugaron algún partido en el año (de a 1000: la API no devuelve más por pedido). */
async function jugaronEnElAnio(supabase: Admin, anio: number): Promise<string[] | null> {
  const ids: string[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .rpc("jugadores_del_periodo", { p_desde: `${anio}-01-01`, p_hasta: `${anio}-12-31` })
      .order("jugador_id")
      .range(desde, desde + 999);
    if (error) {
      console.error("Resumen: no se pudo leer quiénes jugaron.", error);
      return null;
    }
    ids.push(...(data ?? []).map((r: { jugador_id: string }) => r.jugador_id));
    if (!data || data.length < 1000) return ids;
  }
}

/** Los que entraron a la app desde un día (visitas_diarias, 0043). */
async function entraronDesde(supabase: Admin, dia: string): Promise<string[] | null> {
  const ids: string[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .from("visitas_diarias")
      .select("jugador_id")
      .gte("dia", dia)
      .order("jugador_id")
      .order("dia")
      .range(desde, desde + 999);
    if (error) {
      console.error("Resumen: no se pudo leer quiénes entraron.", error);
      return null;
    }
    ids.push(...(data ?? []).map((r: { jugador_id: string }) => r.jugador_id));
    if (!data || data.length < 1000) return ids;
  }
}

/** De a tandas: enviarPush busca las suscripciones con todos los ids en un solo pedido. */
async function mandar(ids: string[], payload: { title: string; body: string; url: string }) {
  for (let i = 0; i < ids.length; i += 100) await enviarPush(ids.slice(i, i + 100), payload);
}

/**
 * La notificación del día que sale el resumen, a todos los que jugaron algún
 * partido en el año. La llama el cron diario (src/app/api/cron); se manda una
 * sola vez por año (resumen_avisos, 0046). Devuelve a cuántos se mandó.
 */
export async function avisarResumen(hoy: string = diaArgentina()): Promise<number> {
  const anio = anioParaAvisar(hoy);
  if (anio === null) return 0;
  const supabase = createAdminClient();

  // Se marca antes de mandar: si el cron corre dos veces, la segunda choca con la clave y no manda nada.
  const { error: marca } = await supabase.from("resumen_avisos").insert({ anio });
  if (marca) {
    if (marca.code !== "23505") console.error("Resumen: no se pudo marcar el aviso.", marca);
    return 0;
  }

  const ids = (await jugaronEnElAnio(supabase, anio)) ?? [];
  await mandar(ids, {
    title: `Tu ${anio} en Goleadores`,
    body: "Ya está tu resumen de la temporada: tus goles, tu socio y los premios del grupo.",
    url: "/resumen",
  });
  return ids.length;
}

/**
 * El recordatorio, a los dos días de la salida: a los que jugaron en el año y
 * todavía no entraron a la app desde ese día (los que entraron ya lo vieron:
 * se les abre solo o tienen el cartel en Partidos). Una sola vez por año
 * (resumen_avisos.recordatorio_en, 0049), y solo si el aviso de la salida se
 * mandó. Devuelve a cuántos se mandó.
 */
export async function recordarResumen(hoy: string = diaArgentina()): Promise<number> {
  const salida = diaDeSalida();
  const anio = anioParaRecordar(hoy, salida);
  if (anio === null || !salida) return 0;
  const supabase = createAdminClient();

  // Primero se lee: si algo falla no se marca, y lo reintenta el cron del día siguiente.
  const jugaron = await jugaronEnElAnio(supabase, anio);
  const entraron = await entraronDesde(supabase, salida);
  if (!jugaron || !entraron) return 0;

  // Se marca antes de mandar: si el cron corre dos veces, la segunda no encuentra la fila sin marcar.
  const { data: marca, error } = await supabase
    .from("resumen_avisos")
    .update({ recordatorio_en: new Date().toISOString() })
    .eq("anio", anio)
    .is("recordatorio_en", null)
    .select("anio");
  if (error) {
    console.error("Resumen: no se pudo marcar el recordatorio.", error);
    return 0;
  }
  if (!marca?.length) return 0;

  const ids = aQuienesRecordar(jugaron, entraron);
  await mandar(ids, {
    title: `¿Ya viste tu ${anio}?`,
    body: "Tus goles, tu socio y los premios del grupo te esperan en Goleadores. Está hasta el 15 de enero.",
    url: "/resumen",
  });
  return ids.length;
}
