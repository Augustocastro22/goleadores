import { createAdminClient } from "@/lib/supabase/admin";
import { enviarPush } from "@/lib/push/send";
import { sumarDias } from "@/lib/metricas";
import { anioDelResumen, diaDeSalida } from "@/lib/resumen";
import { diaArgentina } from "@/lib/visitas";

/** Si el cron no corrió el día de salida, se manda igual en los días siguientes (después ya no tiene gracia). */
export const DIAS_PARA_AVISAR = 3;

/** ¿Hoy toca mandar la notificación del resumen? Devuelve el año, o null. */
export function anioParaAvisar(hoy: string, salida: string | null = diaDeSalida()): number | null {
  const anio = anioDelResumen(hoy, salida);
  if (anio === null || !salida) return null;
  return hoy < sumarDias(salida, DIAS_PARA_AVISAR) ? anio : null;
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

  const ids: string[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .rpc("jugadores_del_periodo", { p_desde: `${anio}-01-01`, p_hasta: `${anio}-12-31` })
      .order("jugador_id")
      .range(desde, desde + 999);
    if (error) {
      console.error("Resumen: no se pudo leer quiénes jugaron.", error);
      break;
    }
    ids.push(...(data ?? []).map((r: { jugador_id: string }) => r.jugador_id));
    if (!data || data.length < 1000) break;
  }

  // De a tandas: enviarPush busca las suscripciones con todos los ids en un solo pedido.
  for (let i = 0; i < ids.length; i += 100) {
    await enviarPush(ids.slice(i, i + 100), {
      title: `Tu ${anio} en Goleadores`,
      body: "Ya está tu resumen de la temporada: tus goles, tu socio y los premios del grupo.",
      url: "/resumen",
    });
  }
  return ids.length;
}
