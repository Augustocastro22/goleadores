/**
 * De dónde llega la gente que todavía no tiene cuenta y hasta dónde avanza:
 * abre la portada (o el link que le mandó un rival) → abre "Crear cuenta" → crea la cuenta. Se ve en /metricas.
 *
 * Solo se guardan contadores por día (migración 0052). La cookie tampoco
 * identifica a nadie: dice de dónde vino y qué pasos ya se contaron hoy, para
 * no contar dos veces al que recarga la página.
 * Vive aparte (sin next/headers) para poder probarse sola.
 */

export const PASOS = ["visita", "registro", "cuenta"] as const;
export type Paso = (typeof PASOS)[number];

export const ORIGENES = {
  anuncio_instagram: "Anuncio en Instagram",
  anuncio_facebook: "Anuncio en Facebook",
  anuncio_otros: "Anuncio en otras apps",
  instagram: "Instagram (sin anuncio)",
  facebook: "Facebook (sin anuncio)",
  whatsapp: "WhatsApp",
  google: "Google",
  rival: "Link de un rival",
  invitacion: "Invitación de un grupo",
  otro: "Otra página",
  directo: "Directo o sin dato",
} as const;
export type Origen = keyof typeof ORIGENES;

export const EMBUDO_COOKIE = "origen";
export const EMBUDO_COOKIE_OPTIONS = {
  path: "/",
  maxAge: 60 * 60 * 24 * 7,
  sameSite: "lax" as const,
  httpOnly: true,
};

const esAnuncio = (o: Origen) => o.startsWith("anuncio_");

/** Los links que mandan los grupos: la persona viene invitada, no por publicidad. */
function origenPorLink(next: string | null | undefined): Origen | null {
  if (/^\/rival\//.test(next ?? "")) return "rival";
  return /^\/(unirse|desafiar)\//.test(next ?? "") ? "invitacion" : null;
}

/**
 * El link de los anuncios lleva utm_medium=anuncio y utm_source con dónde
 * salió. Meta lo completa solo con {{site_source_name}}: ig, fb, an, msg...
 */
function origenPorUtm(busqueda: string): Origen | null {
  const params = new URLSearchParams(busqueda);
  const fuente = (params.get("utm_source") ?? "").toLowerCase();
  const medio = (params.get("utm_medium") ?? "").toLowerCase();
  const deInstagram = fuente === "ig" || fuente.includes("instagram");
  const deFacebook = fuente === "fb" || fuente.includes("facebook");
  if (["anuncio", "paid", "cpc"].includes(medio)) {
    return deInstagram ? "anuncio_instagram" : deFacebook ? "anuncio_facebook" : "anuncio_otros";
  }
  if (deInstagram) return "instagram";
  if (deFacebook) return "facebook";
  if (fuente.includes("whatsapp")) return "whatsapp";
  return fuente ? "otro" : null;
}

function origenPorReferencia(referencia: string, hostPropio: string): Origen | null {
  let host: string;
  try {
    host = new URL(referencia).hostname.toLowerCase();
  } catch {
    return null;
  }
  // La vuelta de "Continuar con Google" no es alguien que llega desde el buscador.
  if (!host || host === hostPropio || host === "accounts.google.com" || host.endsWith(".supabase.co")) return null;
  if (host.includes("instagram")) return "instagram";
  if (host.includes("facebook")) return "facebook";
  if (host.includes("whatsapp") || host === "wa.me") return "whatsapp";
  if (/(^|\.)google\./.test(host)) return "google";
  return "otro";
}

/** El navegador de adentro de Instagram o Facebook, cuando no hay otra pista. */
function origenPorNavegador(userAgent: string): Origen | null {
  if (/Instagram/i.test(userAgent)) return "instagram";
  if (/FBAN|FBAV/.test(userAgent)) return "facebook";
  return null;
}

export function esRobot(userAgent: string): boolean {
  return !userAgent || /bot|crawl|spider|facebookexternalhit|facebookcatalog|headless|lighthouse/i.test(userAgent);
}

type Marca = { origen: Origen; dia: string; pasos: Paso[] };

export function leerMarca(valor: string | undefined): Marca | null {
  const [origen, dia, pasos = ""] = (valor ?? "").split(".");
  if (!Object.hasOwn(ORIGENES, origen) || !/^\d{4}-\d{2}-\d{2}$/.test(dia ?? "")) return null;
  return { origen: origen as Origen, dia, pasos: pasos.split("-").filter((p): p is Paso => PASOS.includes(p as Paso)) };
}

export type Llegada = {
  busqueda?: string;
  referencia?: string;
  next?: string | null;
  userAgent: string;
  hostPropio: string;
};

export function origenDe(llegada: Llegada, marca: Marca | null): Origen {
  const invitado = origenPorLink(llegada.next);
  if (invitado) return invitado;
  const nuevo =
    origenPorUtm(llegada.busqueda ?? "") ?? origenPorReferencia(llegada.referencia ?? "", llegada.hostPropio);
  // Si vino por un anuncio y vuelve en la semana por otro lado, sigue siendo del anuncio.
  if (marca && esAnuncio(marca.origen) && !(nuevo && esAnuncio(nuevo))) return marca.origen;
  return nuevo ?? marca?.origen ?? origenPorNavegador(llegada.userAgent) ?? "directo";
}

/** Si hay que contar este paso, y cómo queda la cookie. */
export function avanzar(valorCookie: string | undefined, paso: Paso, llegada: Llegada, hoy: string) {
  const marca = leerMarca(valorCookie);
  const origen = origenDe(llegada, marca);
  const hechos = marca && marca.origen === origen && marca.dia === hoy ? marca.pasos : [];
  const contar = !hechos.includes(paso);
  const pasos = contar ? [...hechos, paso] : hechos;
  return { origen, contar, cookie: `${origen}.${hoy}.${pasos.join("-")}` };
}

/**
 * La cuenta se acaba de crear. Con Google se pasa por el mismo lugar para
 * entrar y para registrarse, y repetir el registro sin confirmar el mail
 * devuelve la cuenta que ya existía: en los dos casos la fecha los distingue.
 */
export function esCuentaNueva(creada: string | undefined, ahora: Date = new Date()): boolean {
  if (!creada) return false;
  return Math.abs(ahora.getTime() - new Date(creada).getTime()) < 60_000;
}

export type FilaEmbudo = { dia: string; origen: string; paso: string; cantidad: number };
export type EmbudoOrigen = { origen: string; label: string } & Record<Paso, number>;

/** Suma los días de cada origen, del que más gente trajo al que menos. */
export function resumirEmbudo(filas: FilaEmbudo[]): { total: Record<Paso, number>; origenes: EmbudoOrigen[] } {
  const total = { visita: 0, registro: 0, cuenta: 0 };
  const porOrigen = new Map<string, EmbudoOrigen>();
  for (const f of filas) {
    const paso = PASOS.find((p) => p === f.paso);
    if (!paso) continue;
    const label = (ORIGENES as Record<string, string>)[f.origen] ?? f.origen;
    const fila = porOrigen.get(f.origen) ?? { origen: f.origen, label, visita: 0, registro: 0, cuenta: 0 };
    fila[paso] += f.cantidad;
    total[paso] += f.cantidad;
    porOrigen.set(f.origen, fila);
  }
  const origenes = [...porOrigen.values()].sort(
    (a, b) => b.visita - a.visita || b.registro - a.registro || b.cuenta - a.cuenta || a.label.localeCompare(b.label)
  );
  return { total, origenes };
}
