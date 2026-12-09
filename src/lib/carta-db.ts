import type { SupabaseClient } from "@supabase/supabase-js";
import { calcularCartas, type Carta } from "@/lib/carta";
import { cargarDatosAnio } from "@/lib/resumen-db";
import { anioParaRevisar } from "@/lib/resumen";
import { diaArgentina } from "@/lib/visitas";

/**
 * Las cartas de jugador de un grupo, con lo jugado en el año (en enero,
 * todavía el que terminó: recién empezado no hay con qué medir a nadie).
 * Con la sesión de quien mira: los votos llegan contados (0046).
 */
export async function cargarCartas(
  supabase: SupabaseClient,
  grupo: { id: string; nombre: string; logo_url: string | null }
): Promise<{ anio: number; cartas: Map<string, Carta> }> {
  const anio = anioParaRevisar(diaArgentina());
  const datos = await cargarDatosAnio(supabase, [grupo], anio);
  return { anio, cartas: datos ? calcularCartas(datos, grupo.id) : new Map() };
}
