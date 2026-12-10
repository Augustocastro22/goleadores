import type { SupabaseClient } from "@supabase/supabase-js";
import { calcularCartas, type Carta } from "@/lib/carta";
import { cargarDatosPeriodo } from "@/lib/resumen-db";
import { diaArgentina } from "@/lib/visitas";

/**
 * Las cartas de jugador de un grupo, con todo lo jugado en el grupo (no se
 * reinician con el año). Con la sesión de quien mira: los votos llegan
 * contados (0046).
 */
export async function cargarCartas(
  supabase: SupabaseClient,
  grupo: { id: string; nombre: string; logo_url: string | null }
): Promise<Map<string, Carta>> {
  const hoy = diaArgentina();
  const datos = await cargarDatosPeriodo(supabase, [grupo], { anio: Number(hoy.slice(0, 4)), desde: "2000-01-01", hasta: hoy });
  return datos ? calcularCartas(datos, grupo.id) : new Map();
}
