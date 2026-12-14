/**
 * Cuántos tienen los avisos activados, por plataforma. La plataforma sale de
 * la dirección a la que se manda el aviso: Apple para iPhone (y Safari en la
 * Mac), Google para Chrome (Android y compu), Mozilla para Firefox.
 */

export type PlataformaAviso = "apple" | "google" | "mozilla" | "otro";

export const ETIQUETA_PLATAFORMA: Record<PlataformaAviso, string> = {
  apple: "iPhone",
  google: "Android o Chrome",
  mozilla: "Firefox",
  otro: "Otros",
};

export function plataformaDeEndpoint(endpoint: string): PlataformaAviso {
  let host: string;
  try {
    host = new URL(endpoint).hostname;
  } catch {
    return "otro";
  }
  if (host.endsWith("push.apple.com")) return "apple";
  if (host.endsWith("googleapis.com")) return "google";
  if (host.endsWith("mozilla.com")) return "mozilla";
  return "otro";
}

export interface ResumenAvisos {
  /** Usuarios que entraron en el período. */
  activos: number;
  /** De esos, cuántos tienen los avisos en algún celular o navegador. */
  conAvisos: number;
  /** De esos, cuántos los tienen en cada plataforma (uno puede estar en dos). */
  porPlataforma: Record<PlataformaAviso, number>;
  /** Cuántos los tienen en más de una plataforma: por ellos la suma de porPlataforma pasa a conAvisos. */
  enVarias: number;
}

export function resumenAvisos(
  suscripciones: { user_id: string; endpoint: string }[],
  activos: Iterable<string>
): ResumenAvisos {
  const idsActivos = new Set(activos);
  const plataformasDe = new Map<string, Set<PlataformaAviso>>();
  for (const s of suscripciones) {
    if (!idsActivos.has(s.user_id)) continue;
    if (!plataformasDe.has(s.user_id)) plataformasDe.set(s.user_id, new Set());
    plataformasDe.get(s.user_id)!.add(plataformaDeEndpoint(s.endpoint));
  }
  const porPlataforma: Record<PlataformaAviso, number> = { apple: 0, google: 0, mozilla: 0, otro: 0 };
  for (const plataformas of plataformasDe.values()) for (const p of plataformas) porPlataforma[p]++;
  const enVarias = [...plataformasDe.values()].filter((plataformas) => plataformas.size > 1).length;
  return { activos: idsActivos.size, conAvisos: plataformasDe.size, porPlataforma, enVarias };
}
