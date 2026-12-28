import { NextResponse, type NextRequest } from "next/server";
import { avanzar, EMBUDO_COOKIE, EMBUDO_COOKIE_OPTIONS, esRobot } from "@/lib/embudo";
import { createAdminClient } from "@/lib/supabase/admin";
import { diaArgentina } from "@/lib/visitas";

const texto = (valor: unknown) => (typeof valor === "string" ? valor.slice(0, 2000) : "");

/**
 * Cuenta que alguien sin cuenta abrió la portada o la pantalla de registro
 * (lo llama MedirPaso). La creación de la cuenta no entra por acá: la cuenta
 * el servidor, en contarCuentaNueva().
 */
export async function POST(request: NextRequest) {
  const listo = () => new NextResponse(null, { status: 204 });
  const userAgent = request.headers.get("user-agent") ?? "";
  const sitio = request.headers.get("sec-fetch-site");
  if (esRobot(userAgent) || (sitio && sitio !== "same-origin")) return listo();

  const datos = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const paso = datos?.paso;
  if (paso !== "visita" && paso !== "registro") return new NextResponse(null, { status: 400 });

  const { origen, contar, cookie } = avanzar(
    request.cookies.get(EMBUDO_COOKIE)?.value,
    paso,
    {
      busqueda: texto(datos?.busqueda),
      referencia: texto(datos?.referencia),
      next: texto(datos?.next),
      userAgent,
      hostPropio: request.nextUrl.hostname,
    },
    diaArgentina()
  );

  if (contar) {
    const { error } = await createAdminClient().rpc("sumar_embudo", { p_origen: origen, p_paso: paso });
    if (error) console.error("embudo: no se pudo contar", error.message);
  }
  // La cookie va aunque falle la base: sin ella se pierde de dónde vino.
  const respuesta = listo();
  respuesta.cookies.set(EMBUDO_COOKIE, cookie, EMBUDO_COOKIE_OPTIONS);
  return respuesta;
}
