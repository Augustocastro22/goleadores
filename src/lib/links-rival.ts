import type { SupabaseClient } from "@supabase/supabase-js";
import { claveDeNombre } from "@/lib/historial-rivales";
import type { EnEspera } from "@/lib/partidos-viejos";
import { conocidoPorNombre, type RivalConocido } from "@/lib/rivales-conocidos";
import { createAdminClient } from "@/lib/supabase/admin";

/** Un desafío que nació de un link para el rival (0050_link_rival.sql). */
export interface LinkDeDesafio {
  /** Cómo lo habían escrito los que mandaron el link. */
  rivalEscrito: string | null;
  /** El partido ya se había jugado cuando lo aceptaron. */
  vinculado: boolean;
  /** Lo que cargó cada grupo cuando no coincidieron (vacío si coincidieron). */
  versiones: { grupoId: string; desafiante: number; desafiado: number }[];
}

/** El resultado que cargó el rival en uno sin verificar, visto desde este grupo. */
export function versionDelRival(
  link: LinkDeDesafio | undefined,
  grupoId: string,
  soyDesafiante: boolean
): { mios: number; suyos: number } | null {
  const v = link?.versiones.find((x) => x.grupoId !== grupoId);
  if (!v) return null;
  return soyDesafiante ? { mios: v.desafiante, suyos: v.desafiado } : { mios: v.desafiado, suyos: v.desafiante };
}

/**
 * Cuáles de estos desafíos nacieron de un link. Con la service role, porque la
 * invitación solo la ve el grupo que la mandó: pasarle solo ids de desafíos que
 * el usuario ya puede ver.
 */
export async function linksDeDesafios(ids: string[]): Promise<Map<string, LinkDeDesafio>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await createAdminClient()
    .from("invitaciones_rival")
    .select("desafio_id, rival_original, desafios(vinculado, desafio_resultados(propuesto_por_grupo_id, goles_desafiante, goles_desafiado))")
    .in("desafio_id", ids);
  if (error) console.error("No se pudieron leer los links de los desafíos:", error);
  return new Map(
    (data ?? []).map((i) => {
      const d = i.desafios as unknown as {
        vinculado: boolean;
        desafio_resultados: { propuesto_por_grupo_id: string; goles_desafiante: number; goles_desafiado: number }[];
      } | null;
      const link: LinkDeDesafio = {
        rivalEscrito: i.rival_original,
        vinculado: !!d?.vinculado,
        versiones: d?.vinculado
          ? d.desafio_resultados.map((r) => ({
              grupoId: r.propuesto_por_grupo_id,
              desafiante: r.goles_desafiante,
              desafiado: r.goles_desafiado,
            }))
          : [],
      };
      return [i.desafio_id as string, link];
    })
  );
}

/** Después de cuántos "No mandar" con el mismo rival se deja de ofrecer. */
const NO_MANDAR_MAX = 2;

/** Cómo ofrecerle al admin que mande este partido (ver MandarAlRival). */
export async function estadoDelEnvio(
  supabase: SupabaseClient,
  partido: { id: string; grupo_id: string; rival: string }
): Promise<"sin_mandar" | "mandado" | "discreto"> {
  const { data } = await supabase
    .from("invitaciones_rival")
    .select("partido_id, enviada_en, descartada_en, partidos(rival)")
    .eq("grupo_id", partido.grupo_id);
  const filas = data ?? [];
  const esta = filas.find((f) => f.partido_id === partido.id);
  if (esta?.descartada_en) return "discreto";
  if (esta?.enviada_en) return "mandado";
  const clave = claveDeNombre(partido.rival);
  const descartados = filas.filter(
    (f) => f.descartada_en && claveDeNombre((f.partidos as unknown as { rival: string } | null)?.rival ?? "") === clave
  );
  return descartados.length >= NO_MANDAR_MAX ? "discreto" : "sin_mandar";
}

/** Cómo está un partido con un grupo de la app con el que ya jugaron (ver AvisarRival). */
export interface EstadoConocido {
  rival: { id: string; nombre: string; logoUrl: string | null };
  /** "sin_avisar": tiene el nombre de un grupo conocido, pero no se les avisó. */
  estado: "sin_avisar" | "avisado" | "no_puede";
  /** Se lo invitó antes de jugar: se puede decir "no son ellos" mientras no responde. */
  sePuedeRetirar: boolean;
}

export async function estadoConConocido(
  supabase: SupabaseClient,
  partido: { id: string; rival: string },
  conocidos: RivalConocido[],
  espera: EnEspera[]
): Promise<EstadoConocido | null> {
  const { data } = await supabase
    .from("invitaciones_rival")
    .select("grupo_destino_id, rechazada_en, enviada_en")
    .eq("partido_id", partido.id)
    .maybeSingle();
  const datos = (id: string) => {
    const c = conocidos.find((x) => x.id === id);
    return { id, nombre: c?.nombre ?? partido.rival, logoUrl: c?.logoUrl ?? null };
  };
  if (data?.grupo_destino_id) {
    const rechazado = data.rechazada_en !== null;
    return { rival: datos(data.grupo_destino_id), estado: rechazado ? "no_puede" : "avisado", sePuedeRetirar: !rechazado };
  }
  // Ya jugado: se le mandó para que lo confirme (0051).
  const viejo = espera.find((e) => e.partidoId === partido.id && e.destino);
  if (viejo?.destino) {
    return {
      rival: datos(viejo.destino),
      estado: viejo.rechazadoPor === viejo.destino ? "no_puede" : "avisado",
      sePuedeRetirar: false,
    };
  }
  const conocido = data?.enviada_en ? null : conocidoPorNombre(conocidos, partido.rival);
  return conocido && { rival: datos(conocido.id), estado: "sin_avisar", sePuedeRetirar: false };
}
