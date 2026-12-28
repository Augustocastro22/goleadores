"use server";

import { redirect } from "next/navigation";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { contarCuentaNueva } from "@/lib/embudo-cuenta";
import { getSiteUrl } from "@/lib/site-url";
import { rutaInterna } from "@/lib/ruta-interna";

/** Destino después de entrar: solo rutas internas (evita open redirects). */
function destino(formData: FormData) {
  return rutaInterna(String(formData.get("next") ?? "")) ?? "/partidos";
}

function conNext(path: string, formData: FormData) {
  const next = destino(formData);
  return next === "/partidos" ? path : `${path}&next=${encodeURIComponent(next)}`;
}

/**
 * Entrar (o crear la cuenta) con Google. Supabase manda a la pantalla de
 * Google y vuelve a /auth/callback con un código, que abre la sesión y
 * redirige a donde iba (por ejemplo la invitación a un grupo). Si ya había
 * una cuenta con ese mismo email, Supabase la vincula: es la misma cuenta.
 */
export async function loginConGoogle(formData: FormData) {
  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(destino(formData))}&oauth=1`,
    },
  });
  if (error || !data.url) {
    redirect(conNext(`/login?error=${encodeURIComponent("No se pudo entrar con Google. Probá de nuevo.")}`, formData));
  }
  redirect(data.url);
}

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    redirect(conNext(`/login?error=${encodeURIComponent(error.message)}`, formData));
  }

  redirect(destino(formData));
}

export async function signup(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const nombre = String(formData.get("nombre") ?? "").trim();
  const apellido = String(formData.get("apellido") ?? "").trim();
  const apodo = String(formData.get("apodo") ?? "").trim();

  if (!nombre || !apellido || !apodo) {
    redirect(conNext(`/signup?error=${encodeURIComponent("Completá nombre, apellido y apodo.")}`, formData));
  }
  if (formData.get("acepta_privacidad") !== "on") {
    redirect(
      conNext(`/signup?error=${encodeURIComponent("Para crear la cuenta tenés que aceptar la política de privacidad.")}`, formData)
    );
  }

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Cuándo aceptó la política de privacidad (consentimiento, Ley 25.326).
      data: { nombre, apellido, apodo, privacidad_aceptada_en: new Date().toISOString() },
      // El link del mail de confirmación vuelve a donde iba (por ejemplo la
      // invitación a un grupo) pasando por /auth/callback, que abre la sesión.
      emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(destino(formData))}`,
    },
  });

  if (error) {
    redirect(conNext(`/signup?error=${encodeURIComponent(error.message)}`, formData));
  }

  // Con "Confirm email" activado, si el email ya tenía cuenta Supabase no da
  // error (para no revelar qué emails existen): devuelve un usuario sin
  // identidades y no manda ningún mail. Acá sí conviene decirlo, si no la
  // persona se queda esperando un mail que nunca llega.
  if (data.user && data.user.identities?.length === 0) {
    redirect(
      conNext(
        "/login?error=" +
          encodeURIComponent(
            "Ya hay una cuenta con ese email. Entrá con tu contraseña, o recuperala si no te acordás."
          ),
        formData
      )
    );
  }

  await contarCuentaNueva(data.user?.created_at, destino(formData));

  if (!data.session) {
    // La cuenta se creó pero todavía no hay sesión hasta que confirme el mail.
    redirect(
      conNext(
        "/login?aviso=" +
          encodeURIComponent(
            `Te mandamos un mail a ${email}. Tocá el link de confirmación y entrás directo. Si no lo ves, revisá spam o promociones.`
          ),
        formData
      )
    );
  }

  redirect(destino(formData));
}

export async function logout(formData?: FormData) {
  const supabase = await createClient();
  // La suscripción push de este dispositivo deja de ser de quien sale (ver
  // PushEndpointCampo). Si vuelve a entrar alguien, se la reasigna al abrir la app.
  const endpoint = String(formData?.get("push_endpoint") ?? "");
  if (endpoint) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", user.id);
  }
  await supabase.auth.signOut();
  redirect("/login");
}

export async function solicitarRecuperacion(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Ingresá tu email." };

  const siteUrl = await getSiteUrl();

  // @supabase/ssr fuerza flowType "pkce" en sus clientes sin importar qué
  // opción le pases, y ese modo necesita una cookie guardada en el mismo
  // navegador que pidió el reset (falla si el link se abre en otro
  // navegador/dispositivo/app de mail). Para el link de recuperación
  // usamos el cliente base de supabase-js, que sí respeta flowType
  // "implicit": el link resultante trae el token en el propio link, sin
  // depender de nada guardado localmente.
  const supabase = createSupabaseJsClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { flowType: "implicit", persistSession: false } }
  );

  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/actualizar-password`,
  });

  // No confirmamos ni negamos si el email existe, por seguridad.
  return { success: true };
}

export async function actualizarPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const accessToken = String(formData.get("access_token") ?? "");
  const refreshToken = String(formData.get("refresh_token") ?? "");
  if (password.length < 6) return { error: "La contraseña tiene que tener al menos 6 caracteres." };
  if (!accessToken || !refreshToken) {
    return { error: "El link de recuperación venció. Pedí uno nuevo." };
  }

  const supabase = await createClient();

  // Estos tokens vienen del link (fragmento de la URL, nunca pasó por
  // nuestro servidor todavía) y son autosuficientes: al establecerlos acá
  // el cliente SSR los guarda como cookies normales de sesión.
  const { error: setSessionError } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (setSessionError) return { error: "El link de recuperación venció. Pedí uno nuevo." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { error: "El link de recuperación venció. Pedí uno nuevo." };

  const { error } = await supabase.auth.updateUser({ password });
  // Si ya tenía esa contraseña, Supabase lo rechaza (same_password) — no
  // hace falta tratarlo como error, total ya es la que quiere usar.
  if (error && error.code !== "same_password") return { error: error.message };

  // La sesión de recuperación queda marcada como tal para siempre; la
  // reemplazamos por una sesión normal para que no quede atrapado en esta
  // pantalla después de definir la contraseña.
  await supabase.auth.signOut();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password,
  });
  if (signInError) redirect("/login");

  redirect("/partidos");
}
