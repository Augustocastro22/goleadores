import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isRecoverySession } from "@/lib/recovery";
import { GRUPO_COOKIE, GRUPO_COOKIE_OPTIONS } from "@/lib/grupo-cookie";
import { diaArgentina, VISITA_COOKIE, VISITA_COOKIE_OPTIONS } from "@/lib/visitas";
import {
  abrirResumenAlEntrar,
  anioDelResumen,
  diaDeSalida,
  RESUMEN_ABIERTO_COOKIE,
  RESUMEN_ABIERTO_COOKIE_OPTIONS,
} from "@/lib/resumen";

// No requieren sesión para poder verse.
const NO_AUTH_REQUIRED_PATHS = [
  "/login",
  "/signup",
  "/recuperar",
  "/auth/callback",
  "/actualizar-password",
  // La invitación se ve sin sesión: muestra el grupo y ofrece entrar o crear
  // la cuenta (ver src/app/unirse/[codigo]/page.tsx).
  "/unirse/",
  // Lo mismo con el link de desafío (ver src/app/desafiar/[codigo]/page.tsx).
  "/desafiar/",
  "/privacidad",
  "/contacto",
  // Cómo activar los avisos: el admin manda el link por WhatsApp. Los pasos se
  // ven sin sesión (en iPhone conviene agregarla al inicio antes de entrar).
  "/avisos",
  // La imagen de la vista previa de los links: la pide WhatsApp, sin sesión.
  "/opengraph-image",
];
// Si ya hay una sesión normal, no tiene sentido quedarse ahí (se manda a
// /partidos). "/actualizar-password" queda afuera a propósito: durante el
// primer render todavía no hay sesión (el token viaja en el fragmento de
// la URL, el navegador la crea recién al procesar el link), y una vez
// creada tampoco queremos sacarlo de esa pantalla hasta que termine.
const REDIRECT_IF_LOGGED_IN_PATHS = ["/login", "/signup", "/recuperar"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getClaims verifica el token acá mismo con la clave pública del proyecto
  // (firma ES256), sin ir al servidor de Supabase en cada pantalla como
  // getUser. Si el token venció, lo renueva y actualiza las cookies.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;

  // La portada (goleadores.ar) es la landing para quien no tiene cuenta; con
  // sesión se va directo a los partidos. Va aparte porque "/" con startsWith
  // dejaría pasar cualquier ruta.
  const esPortada = request.nextUrl.pathname === "/";
  const noAuthRequired =
    esPortada || NO_AUTH_REQUIRED_PATHS.some((path) => request.nextUrl.pathname.startsWith(path));
  const redirectIfLoggedIn =
    esPortada || REDIRECT_IF_LOGGED_IN_PATHS.some((path) => request.nextUrl.pathname.startsWith(path));

  if (!user && !noAuthRequired) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (user && redirectIfLoggedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/partidos";
    return NextResponse.redirect(url);
  }

  // Una sesión creada por el link de "recuperar contraseña" no debe poder
  // navegar el resto de la app hasta que se defina la contraseña nueva.
  if (user) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (isRecoverySession(session?.access_token) && request.nextUrl.pathname !== "/actualizar-password") {
      const url = request.nextUrl.clone();
      url.pathname = "/actualizar-password";
      return NextResponse.redirect(url);
    }
  }

  // Anota que entró hoy (para /metricas): una vez por día y por navegador,
  // el resto del día lo evita la cookie. Si falla (o la migración 0043 no
  // está), no se guarda la cookie y se reintenta en la próxima pantalla.
  if (user) {
    const hoy = diaArgentina();
    if (request.cookies.get(VISITA_COOKIE)?.value !== hoy) {
      const { error } = await supabase.rpc("registrar_visita");
      if (!error) supabaseResponse.cookies.set(VISITA_COOKIE, hoy, VISITA_COOKIE_OPTIONS);
    }
  }

  // ?grupo=<id> (lo traen los links de las notificaciones push) cambia el
  // grupo activo y se saca de la URL. Si no es miembro de ese grupo,
  // getContexto() lo ignora y usa otro.
  const grupoParam = request.nextUrl.searchParams.get("grupo");
  if (user && grupoParam) {
    const url = request.nextUrl.clone();
    url.searchParams.delete("grupo");
    const response = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
    response.cookies.set(GRUPO_COOKIE, grupoParam, GRUPO_COOKIE_OPTIONS);
    return response;
  }

  // Resumen de temporada: la primera vez que entra a la app en época se abre
  // solo; después queda el cartel en Partidos. La cookie marca que ya lo abrió
  // en este navegador (también si entró por el cartel, el link o la notificación).
  if (user) {
    const anio = anioDelResumen(diaArgentina(), diaDeSalida());
    const cookie = request.cookies.get(RESUMEN_ABIERTO_COOKIE)?.value;
    if (anio !== null && cookie !== String(anio) && request.nextUrl.pathname === "/resumen") {
      supabaseResponse.cookies.set(RESUMEN_ABIERTO_COOKIE, String(anio), RESUMEN_ABIERTO_COOKIE_OPTIONS);
    } else if (
      abrirResumenAlEntrar({
        anio,
        ruta: request.nextUrl.pathname,
        busqueda: request.nextUrl.search,
        modo: request.headers.get("sec-fetch-mode"),
        cookie,
      })
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/resumen";
      url.search = "?solo=1";
      const response = NextResponse.redirect(url);
      supabaseResponse.cookies.getAll().forEach((c) => response.cookies.set(c));
      response.cookies.set(RESUMEN_ABIERTO_COOKIE, String(anio), RESUMEN_ABIERTO_COOKIE_OPTIONS);
      return response;
    }
  }

  return supabaseResponse;
}
