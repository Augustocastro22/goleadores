import type { SupabaseClient } from "@supabase/supabase-js";
import { esPartidoInterno } from "@/lib/config";
import type { DesafioVista } from "@/lib/desafios";
import { calcularResultado, type Resultado } from "@/lib/resultado";

/**
 * Historial contra cada rival (ver docs/plan-link-rival.md): junta los
 * desafíos contra otros grupos de la app y los partidos contra rivales
 * escritos a mano, que se agrupan por nombre.
 */

/** Un partido jugado contra un equipo de afuera, con el rival escrito a mano. */
export interface PartidoContraRival {
  id: string;
  fecha: string;
  rival: string;
  golesMios: number;
  golesRival: number;
}

export interface PartidoDelHistorial {
  /** null si el partido no está en este grupo. */
  partidoId: string | null;
  /** null si es contra un rival escrito a mano. */
  desafioId: string | null;
  fecha: string;
  /** El marcador desde este grupo (null si no se sabe). */
  mios: number | null;
  rival: number | null;
  /** null = sin verificar: no cuenta como ganado ni perdido. */
  resultado: Resultado | null;
}

export interface HistorialRival {
  clave: string;
  nombre: string;
  logoUrl: string | null;
  /** Si es un grupo de la app (y no un nombre escrito a mano). */
  esGrupo: boolean;
  ganados: number;
  empatados: number;
  perdidos: number;
  sinVerificar: number;
  /** Del más nuevo al más viejo. */
  partidos: PartidoDelHistorial[];
}

/**
 * El mismo rival escrito distinto ("Los Halcones", "los halcónes ") es uno
 * solo: sin mayúsculas, acentos, espacios ni signos. Si no queda nada (un
 * nombre de puros emojis) se usa tal cual.
 */
export function claveDeNombre(nombre: string): string {
  const limpio = nombre
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
  return `nombre:${limpio || nombre.trim()}`;
}

/** La clave de un desafío: el grupo rival, o su nombre si ya no existe. */
export function claveDeDesafio(d: Pick<DesafioVista, "rival_id" | "rival_nombre">): string {
  return d.rival_id ? `grupo:${d.rival_id}` : claveDeNombre(d.rival_nombre);
}

type DesafioDelHistorial = Pick<
  DesafioVista,
  | "id"
  | "fecha"
  | "partido_id"
  | "rival_id"
  | "rival_nombre"
  | "rival_logo_url"
  | "resultado_estado"
  | "marcador_mios"
  | "marcador_rival"
>;

export function historialRivales(partidos: PartidoContraRival[], desafios: DesafioDelHistorial[]): HistorialRival[] {
  const porRival = new Map<string, HistorialRival>();

  // De lo más nuevo a lo más viejo: el nombre que se muestra es el último que se usó.
  const jugados = [
    ...partidos.map((p) => ({
      clave: claveDeNombre(p.rival),
      nombre: p.rival.trim(),
      logoUrl: null as string | null,
      esGrupo: false,
      partido: {
        partidoId: p.id as string | null,
        desafioId: null as string | null,
        fecha: p.fecha,
        mios: p.golesMios as number | null,
        rival: p.golesRival as number | null,
        resultado: calcularResultado(p.golesMios, p.golesRival) as Resultado | null,
      },
    })),
    // Un desafío entra cuando su resultado quedó cerrado.
    ...desafios
      .filter((d) => d.resultado_estado === "verificado" || d.resultado_estado === "sin_verificar")
      .map((d) => ({
        clave: claveDeDesafio(d),
        nombre: d.rival_nombre,
        logoUrl: d.rival_logo_url,
        esGrupo: d.rival_id !== null,
        partido: {
          partidoId: d.partido_id,
          desafioId: d.id,
          fecha: d.fecha,
          mios: d.marcador_mios,
          rival: d.marcador_rival,
          resultado:
            d.resultado_estado === "verificado" && d.marcador_mios !== null && d.marcador_rival !== null
              ? calcularResultado(d.marcador_mios, d.marcador_rival)
              : null,
        },
      })),
  ].sort((a, b) => b.partido.fecha.localeCompare(a.partido.fecha));

  for (const { clave, nombre, logoUrl, esGrupo, partido } of jugados) {
    const fila = porRival.get(clave) ?? {
      clave,
      nombre,
      logoUrl,
      esGrupo,
      ganados: 0,
      empatados: 0,
      perdidos: 0,
      sinVerificar: 0,
      partidos: [],
    };
    fila.partidos.push(partido);
    if (partido.resultado === "G") fila.ganados += 1;
    else if (partido.resultado === "E") fila.empatados += 1;
    else if (partido.resultado === "P") fila.perdidos += 1;
    else fila.sinVerificar += 1;
    porRival.set(clave, fila);
  }

  // Primero contra quienes más jugaron; a igualdad, el más reciente.
  return [...porRival.values()].sort(
    (a, b) =>
      b.partidos.length - a.partidos.length ||
      b.partidos[0].fecha.localeCompare(a.partidos[0].fecha) ||
      a.nombre.localeCompare(b.nombre, "es")
  );
}

/** El historial sin un partido: en la página de ese partido se muestran los demás. */
export function sinPartido(h: HistorialRival, partidoId: string): HistorialRival | null {
  const partidos = h.partidos.filter((p) => p.partidoId !== partidoId);
  if (partidos.length === 0) return null;
  const contar = (r: Resultado | null) => partidos.filter((p) => p.resultado === r).length;
  return {
    ...h,
    partidos,
    ganados: contar("G"),
    empatados: contar("E"),
    perdidos: contar("P"),
    sinVerificar: contar(null),
  };
}

const PAGINA = 1000;

/** Los partidos jugados contra equipos de afuera que no son desafíos (los que jugaron entre ellos no van). */
export async function partidosContraRivales(supabase: SupabaseClient, grupoId: string): Promise<PartidoContraRival[]> {
  const lista: PartidoContraRival[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from("partidos")
      .select("id, fecha, rival, nombre_equipo, goles_otros, goles_rival, partido_jugadores(goles, equipo)")
      .eq("grupo_id", grupoId)
      .eq("jugado", true)
      .is("desafio_id", null)
      .order("fecha", { ascending: false })
      .order("id")
      .range(desde, desde + PAGINA - 1);
    // Sin el historial la pantalla sirve igual: no se corta por esto.
    if (error) {
      console.error("No se pudo leer el historial contra rivales:", error);
      return [];
    }
    for (const p of data ?? []) {
      const jugadores = p.partido_jugadores as { goles: number; equipo: number }[];
      if (esPartidoInterno(jugadores.filter((j) => j.equipo === 2).length, null, p.nombre_equipo)) continue;
      lista.push({
        id: p.id,
        fecha: p.fecha,
        rival: p.rival,
        golesMios: p.goles_otros + jugadores.reduce((total, j) => total + j.goles, 0),
        golesRival: p.goles_rival,
      });
    }
    if (!data || data.length < PAGINA) return lista;
  }
}
