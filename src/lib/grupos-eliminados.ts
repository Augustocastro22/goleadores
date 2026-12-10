import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Grupos eliminados hace más de 30 días (ver 0048_eliminar_grupo.sql): se
 * borran de verdad, con todo lo suyo en cascada y el escudo del storage.
 * Lo llama el cron diario.
 */
export async function borrarGruposVencidos(): Promise<number> {
  const admin = createAdminClient();
  const limite = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin.from("grupos").select("id").lt("eliminado_en", limite);
  if (error) {
    console.error("No se pudieron leer los grupos eliminados:", error);
    return 0;
  }
  let borrados = 0;
  for (const { id } of data ?? []) {
    await admin.storage.from("logos").remove([`${id}/logo.png`]);
    const { error: e } = await admin.from("grupos").delete().eq("id", id);
    if (e) console.error("No se pudo borrar el grupo eliminado", id, e);
    else borrados += 1;
  }
  return borrados;
}
