import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { EMBUDO_COOKIE, esCuentaNueva, leerMarca, origenDe } from "@/lib/embudo";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Cuenta una cuenta recién creada con el origen que quedó en la cookie.
 * Se guarda después de responder: si falla, el registro sigue igual.
 */
export async function contarCuentaNueva(creada: string | undefined, next: string | null) {
  if (!esCuentaNueva(creada)) return;
  const marca = leerMarca((await cookies()).get(EMBUDO_COOKIE)?.value);
  const userAgent = (await headers()).get("user-agent") ?? "";
  const origen = origenDe({ next, userAgent, hostPropio: "" }, marca);
  after(async () => {
    const { error } = await createAdminClient().rpc("sumar_embudo", { p_origen: origen, p_paso: "cuenta" });
    if (error) console.error("embudo: no se pudo contar la cuenta", error.message);
  });
}
