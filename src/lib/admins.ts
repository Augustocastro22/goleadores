import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Admins de un grupo, para avisarles. Con la service role: RLS no deja ver los
 * miembros de un grupo del que no sos parte, ni los roles de todos.
 */
export async function adminsDe(grupoId: string | null): Promise<string[]> {
  if (!grupoId) return [];
  const { data, error } = await createAdminClient()
    .from("grupo_miembros")
    .select("jugador_id")
    .eq("grupo_id", grupoId)
    .eq("rol", "admin");
  if (error) console.error("No se pudieron leer los admins para avisar:", error);
  return (data ?? []).map((m) => m.jugador_id);
}

/** Apodo de quien hizo un cambio, para el aviso a los demás admins de su grupo. */
export async function apodoDe(userId: string): Promise<string> {
  const { data } = await createAdminClient().from("profiles").select("apodo").eq("id", userId).maybeSingle();
  return data?.apodo || "Un admin";
}
