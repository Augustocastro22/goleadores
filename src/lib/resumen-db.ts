import type { SupabaseClient } from "@supabase/supabase-js";
import { getConfig } from "@/lib/config";
import { puedeVerMetricas } from "@/lib/metricas";
import { createAdminClient } from "@/lib/supabase/admin";
import { diaArgentina } from "@/lib/visitas";
import { anioDelResumen, anioParaRevisar, diaDeSalida, type PersonaResumen, type ResumenGrupo, type ResumenPersonal } from "@/lib/resumen";
import {
  alCorte,
  calcularResumenGrupo,
  calcularResumenPersonal,
  type DatosResumen,
  type GanadorFila,
  type GrupoDatos,
  type JugadorFila,
  type PartidoConFechas,
} from "@/lib/resumen-calculo";

/*
 * Lee de la base lo del año para el resumen de temporada (las cuentas están
 * en resumen-calculo.ts). Todo con la sesión de quien lo pide: ve solo sus
 * grupos, y los votos llegan ya contados (get_ganadores_periodo, 0046).
 * Una vez que sale no cambia: ver corteDelResumen.
 */

export interface ResumenCompleto {
  anio: number;
  /** null si no jugó ningún partido en el año. */
  personal: ResumenPersonal | null;
  /** Los de sus grupos que tienen resumen (desde 3 partidos), en el orden de sus grupos. */
  grupos: ResumenGrupo[];
}

type GrupoBasico = { id: string; nombre: string; logo_url: string | null };

/**
 * Qué resumen ve alguien hoy: en época (de RESUMEN_SALIDA al 31/1) todos; antes, el
 * dueño de la app y, corriendo en local (npm run dev), cualquiera, para
 * probarlo. `vistaPrevia`: lo está viendo antes de que salga.
 */
export function resumenVisible(email: string | null | undefined): { anio: number; vistaPrevia: boolean } | null {
  const hoy = diaArgentina();
  const anio = anioDelResumen(hoy, diaDeSalida());
  if (anio !== null) return { anio, vistaPrevia: false };
  if (puedeVerMetricas(email) || process.env.NODE_ENV === "development") return { anio: anioParaRevisar(hoy), vistaPrevia: true };
  return null;
}

/**
 * Desde cuándo queda congelado el resumen de un año: el momento en que se
 * mandó la notificación (resumen_avisos, 0046). null si todavía no salió
 * (el dueño lo revisa en vivo) o si no se pudo leer (mejor en vivo que nada).
 */
export async function corteDelResumen(anio: number): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .from("resumen_avisos")
    .select("enviado_en")
    .eq("anio", anio)
    .maybeSingle();
  if (error) console.error("Resumen: no se pudo leer cuándo salió.", error);
  return data?.enviado_en ?? null;
}

const PAGINA = 1000;

/** Todas las filas, de a 1000 (la API no devuelve más por pedido). */
async function todas<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const filas: T[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await pedir(desde, desde + PAGINA - 1);
    if (error) throw error;
    filas.push(...(data ?? []));
    if (!data || data.length < PAGINA) return filas;
  }
}

function trozos<T>(lista: T[], tam: number): T[][] {
  const res: T[][] = [];
  for (let i = 0; i < lista.length; i += tam) res.push(lista.slice(i, i + tam));
  return res;
}

/**
 * Todo lo del año de unos grupos, como lo usan las cuentas (resumen y carta).
 * null si no hubo partidos. `incluir`: personas que van aunque no hayan jugado.
 * `corte`: solo lo que estaba cargado y cerrado a esa hora (ver alCorte).
 */
export function cargarDatosAnio(
  supabase: SupabaseClient,
  grupos: GrupoBasico[],
  anio: number,
  incluir: string[] = [],
  corte: string | null = null
): Promise<DatosResumen | null> {
  return cargarDatosPeriodo(supabase, grupos, { anio, desde: `${anio}-01-01`, hasta: `${anio}-12-31`, corte }, incluir);
}

/**
 * Lo mismo que cargarDatosAnio, entre dos fechas cualesquiera (la carta usa
 * todo lo jugado en el grupo). anio queda en los datos tal cual se pasa.
 */
export async function cargarDatosPeriodo(
  supabase: SupabaseClient,
  grupos: GrupoBasico[],
  { anio, desde, hasta, corte = null }: { anio: number; desde: string; hasta: string; corte?: string | null },
  incluir: string[] = []
): Promise<DatosResumen | null> {
  if (grupos.length === 0) return null;

  const [filasPartidos, porGrupo] = await Promise.all([
    todas<PartidoConFechas>((a, b) =>
      supabase
        .from("partidos")
        .select(
          "id, grupo_id, fecha, hora, rival, nombre_equipo, goles_rival, goles_otros, desafio_id, lugar, cancha_id, resultado_cargado_en, votacion_cierra_en"
        )
        .in(
          "grupo_id",
          grupos.map((g) => g.id)
        )
        .eq("jugado", true)
        .gte("fecha", desde)
        .lte("fecha", hasta)
        .order("id")
        .range(a, b)
    ),
    Promise.all(
      grupos.map(async (g) => {
        const [config, miembros, ganadores, canchas] = await Promise.all([
          getConfig(supabase, g.id),
          supabase.from("grupo_miembros").select("jugador_id, created_at").eq("grupo_id", g.id),
          todas<GanadorFila>((a, b) =>
            supabase
              .rpc("get_ganadores_periodo", { p_grupo_id: g.id, p_desde: desde, p_hasta: hasta })
              .order("partido_id")
              .range(a, b)
          ).catch((error) => {
            // Sin los votos el resumen igual sale (sin MVP ni Peor): que no se caiga todo.
            console.error("Resumen: no se pudieron leer los ganadores de las votaciones.", error);
            return [] as GanadorFila[];
          }),
          supabase.from("canchas").select("id, nombre").eq("grupo_id", g.id),
        ]);
        const datos: GrupoDatos = {
          id: g.id,
          nombre: g.nombre,
          logoUrl: g.logo_url,
          nombreEquipo1: config.nombre_equipo_1,
          votaMvp: config.vota_mvp,
          votaPeor: config.vota_peor,
          miembros: (miembros.data ?? []).map((m) => ({ id: m.jugador_id, desde: diaArgentina(new Date(m.created_at)) })),
        };
        return { datos, ganadores, canchas: canchas.data ?? [] };
      })
    ),
  ]);
  const { partidos, ganadores } = alCorte(
    filasPartidos,
    porGrupo.flatMap((g) => g.ganadores),
    corte
  );
  if (partidos.length === 0) return null;

  // Los jugadores de cada partido, de a tandas (un pedido con miles de ids no entra en la URL).
  const jugadores = (
    await Promise.all(
      trozos(
        partidos.map((p) => p.id),
        50
      ).map((ids) =>
        todas<JugadorFila & { id: string }>((a, b) =>
          supabase
            .from("partido_jugadores")
            .select("id, partido_id, jugador_id, goles, equipo")
            .in("partido_id", ids)
            .order("id")
            .range(a, b)
        )
      )
    )
  ).flat();

  const idsPersonas = [...new Set([...incluir, ...jugadores.map((j) => j.jugador_id)])];
  const perfiles = (
    await Promise.all(
      trozos(idsPersonas, 100).map(async (ids) => {
        const { data } = await supabase.from("profiles").select("id, apodo, foto_url").in("id", ids);
        return data ?? [];
      })
    )
  ).flat();
  const personas: Record<string, PersonaResumen> = Object.fromEntries(
    perfiles.map((p) => [p.id, { id: p.id, apodo: p.apodo, fotoUrl: p.foto_url }])
  );

  return {
    anio,
    grupos: porGrupo.map((g) => g.datos),
    partidos,
    jugadores,
    ganadores,
    personas,
    canchas: Object.fromEntries(porGrupo.flatMap((g) => g.canchas.map((c) => [c.id, c.nombre]))),
  };
}

export async function cargarResumen(
  supabase: SupabaseClient,
  yoId: string,
  grupos: GrupoBasico[],
  anio: number
): Promise<ResumenCompleto> {
  const corte = await corteDelResumen(anio);
  const datos = await cargarDatosAnio(supabase, grupos, anio, [yoId], corte);
  if (!datos) return { anio, personal: null, grupos: [] };
  return {
    anio,
    personal: calcularResumenPersonal(datos, yoId),
    grupos: grupos.map((g) => calcularResumenGrupo(datos, g.id)).filter((r): r is ResumenGrupo => r !== null),
  };
}
