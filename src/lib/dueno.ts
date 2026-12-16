import { notFound } from "next/navigation";
import { getContexto } from "@/lib/grupo";
import { puedeVerMetricas } from "@/lib/metricas";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Para las pantallas del dueño de la app (/metricas y lo que cuelga de ahí):
 * devuelve el cliente que lee toda la base, y solo si el mail está en
 * METRICAS_EMAILS. Para el resto la pantalla no existe. Va todo junto para
 * que ninguna pantalla pueda leer de otros grupos sin pasar por el control.
 */
export async function requireDueno() {
  const { user } = await getContexto();
  if (!puedeVerMetricas(user?.email)) notFound();
  return createAdminClient();
}
