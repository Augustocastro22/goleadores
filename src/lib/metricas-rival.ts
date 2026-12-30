import type { SupabaseClient } from "@supabase/supabase-js";
import { esPartidoInterno } from "@/lib/config";
import type { OrigenEnvio } from "@/lib/mensajes-rival";
import { diaDe, sumarDias, todas } from "@/lib/metricas";
import { diaArgentina } from "@/lib/visitas";

/**
 * Para /metricas: cuántos partidos se le mandan al rival con el link y cuántos
 * grupos nuevos traen (ver "Cómo medimos si funciona" en docs/plan-link-rival.md).
 */

export interface InvitacionMedida {
  partido_id: string;
  created_at: string;
  enviada_en: string | null;
  origen: OrigenEnvio | null;
  abierta_en: string | null;
  aceptada_en: string | null;
  aceptada_por_grupo_id: string | null;
  grupo_nuevo: boolean;
  /** Es un partido viejo que confirmaron, no un link. */
  viejo: boolean;
  /** Se le avisó directo a un grupo conocido, sin link. */
  invitada_en: string | null;
  recordada_en: string | null;
}

export interface PartidoMedido {
  id: string;
  grupo_id: string | null;
  created_at: string;
  jugado: boolean;
  desafio_id: string | null;
  /** Contra un equipo de afuera (no entre ellos). */
  contraOtro: boolean;
}

/** Cuántos en los últimos 14 días y desde que existe el link. */
export interface Conteo {
  reciente: number;
  total: number;
}

export interface MetricasLinks {
  /** Desde cuándo se cuenta (AAAA-MM-DD), o null si todavía no se usó. */
  desde: string | null;
  partidos: Conteo;
  mandados: Conteo;
  porOrigen: Record<OrigenEnvio, Conteo>;
  abiertos: Conteo;
  aceptados: Conteo;
  gruposNuevos: Conteo;
  /** De los grupos nuevos, los que ya tienen un partido jugado. */
  nuevosQueJugaron: Conteo;
  avisosDirectos: Conteo;
  avisosAceptados: Conteo;
  viejosConfirmados: Conteo;
  recordatorios: Conteo;
  /** De los recordados, los que lo mandaron después. */
  recordatoriosQueSirvieron: Conteo;
}

/** `partidos`: todos. `desde14`: el primer día de los últimos 14. */
export function medirLinks(invitaciones: InvitacionMedida[], partidos: PartidoMedido[], desde14: string): MetricasLinks {
  const contar = (fechas: (string | null)[]): Conteo => {
    const dias = fechas.filter((f) => f !== null).map(diaDe);
    return { reciente: dias.filter((d) => d >= desde14).length, total: dias.length };
  };
  const desde = invitaciones.reduce<string | null>((min, i) => {
    const dia = diaDe(i.created_at);
    return min === null || dia < min ? dia : min;
  }, null);

  const conInvitacion = new Set(invitaciones.map((i) => i.partido_id));
  // Los que se crearon al aceptar un link no se le pueden mandar a nadie.
  const ofrecidos =
    desde === null
      ? []
      : partidos.filter(
          (p) => p.contraOtro && diaDe(p.created_at) >= desde && (p.desafio_id === null || conInvitacion.has(p.id))
        );

  const mandados = invitaciones.filter((i) => i.enviada_en !== null);
  const directos = invitaciones.filter((i) => i.invitada_en !== null);
  const conLink = invitaciones.filter((i) => !i.viejo && i.invitada_en === null);

  // Un grupo cuenta una sola vez, el día que aceptó su primer partido.
  const nuevos = new Map<string, string>();
  for (const i of invitaciones) {
    if (!i.grupo_nuevo || !i.aceptada_por_grupo_id || !i.aceptada_en) continue;
    const antes = nuevos.get(i.aceptada_por_grupo_id);
    if (!antes || i.aceptada_en < antes) nuevos.set(i.aceptada_por_grupo_id, i.aceptada_en);
  }
  const jugaron = new Set(partidos.filter((p) => p.jugado).map((p) => p.grupo_id));
  const recordados = invitaciones.filter((i) => i.recordada_en !== null);
  const deOrigen = (origen: OrigenEnvio) => contar(mandados.filter((i) => i.origen === origen).map((i) => i.enviada_en));

  return {
    desde,
    partidos: contar(ofrecidos.map((p) => p.created_at)),
    mandados: contar(mandados.map((i) => i.enviada_en)),
    porOrigen: { programar: deOrigen("programar"), resultado: deOrigen("resultado"), historial: deOrigen("historial") },
    abiertos: contar(conLink.map((i) => i.abierta_en)),
    aceptados: contar(conLink.map((i) => i.aceptada_en)),
    gruposNuevos: contar([...nuevos.values()]),
    nuevosQueJugaron: contar([...nuevos].filter(([id]) => jugaron.has(id)).map(([, cuando]) => cuando)),
    avisosDirectos: contar(directos.map((i) => i.invitada_en)),
    avisosAceptados: contar(directos.map((i) => i.aceptada_en)),
    viejosConfirmados: contar(invitaciones.filter((i) => i.viejo).map((i) => i.aceptada_en)),
    recordatorios: contar(recordados.map((i) => i.recordada_en)),
    recordatoriosQueSirvieron: contar(
      recordados.filter((i) => i.enviada_en !== null && i.enviada_en > i.recordada_en!).map((i) => i.enviada_en)
    ),
  };
}

/** null si falta alguna migración del link (0050 a 0054). */
export async function getMetricasLinks(admin: SupabaseClient): Promise<MetricasLinks | null> {
  const [invitaciones, partidos, equipo2] = await Promise.all([
    todas<InvitacionMedida>((a, b) =>
      admin
        .from("invitaciones_rival")
        .select(
          "partido_id, created_at, enviada_en, origen, abierta_en, aceptada_en, aceptada_por_grupo_id, grupo_nuevo, viejo, invitada_en, recordada_en"
        )
        .order("partido_id")
        .range(a, b)
    ),
    todas<Omit<PartidoMedido, "contraOtro"> & { nombre_equipo: string | null }>((a, b) =>
      admin.from("partidos").select("id, grupo_id, created_at, jugado, desafio_id, nombre_equipo").order("id").range(a, b)
    ),
    // Los que juegan entre ellos desde antes de que se eligiera: tienen jugadores en el segundo equipo.
    todas<{ partido_id: string }>((a, b) =>
      admin.from("partido_jugadores").select("partido_id").eq("equipo", 2).order("id").range(a, b)
    ),
  ]);
  const error = invitaciones.error ?? partidos.error ?? equipo2.error;
  if (error) {
    console.error("No se pudieron leer las métricas del link para el rival:", error);
    return null;
  }
  const conDosEquipos = new Set(equipo2.data.map((j) => j.partido_id));
  return medirLinks(
    invitaciones.data,
    partidos.data.map((p) => ({
      ...p,
      contraOtro: !esPartidoInterno(conDosEquipos.has(p.id) ? 1 : 0, p.desafio_id, p.nombre_equipo),
    })),
    sumarDias(diaArgentina(), -13)
  );
}
