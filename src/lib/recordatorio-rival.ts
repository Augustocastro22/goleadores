import { esPartidoInterno } from "@/lib/config";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { estadoDelEnvio } from "@/lib/links-rival";
import { recordatorioAlAdmin } from "@/lib/mensajes-rival";
import { diaDe, sumarDias } from "@/lib/metricas";
import { enviarPush } from "@/lib/push/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { diaArgentina } from "@/lib/visitas";

/*
 * Al día siguiente de cargar el resultado, al admin que todavía no se lo mandó
 * al rival (ver "Límites, para que no canse" en docs/plan-link-rival.md). Lo
 * manda el cron una vez por día: una sola vez por partido, y uno solo por grupo
 * aunque hayan cargado varios.
 *
 * No es un archivo "use server": no chequea permisos (lo llama el cron).
 */

/** Uno de hace más días que esto se cargó para tener el historial: no apura mandarlo. */
const DIAS_DESDE_QUE_SE_JUGO = 4;

/** Si a un partido le toca hoy: el resultado se cargó ayer y se jugó hace poco. */
export function tocaRecordarAlRival(
  partido: { fecha: string; resultado_cargado_en: string | null },
  hoy: string
): boolean {
  return (
    partido.resultado_cargado_en !== null &&
    diaDe(partido.resultado_cargado_en) === sumarDias(hoy, -1) &&
    partido.fecha >= sumarDias(hoy, -DIAS_DESDE_QUE_SE_JUGO)
  );
}

export async function recordarMandarAlRival(ahora: Date = new Date()): Promise<number> {
  const admin = createAdminClient();
  const hoy = diaArgentina(ahora);

  const { data: partidos, error } = await admin
    .from("partidos")
    .select(
      "id, grupo_id, fecha, rival, created_by, nombre_equipo, goles_otros, goles_rival, resultado_cargado_en, partido_jugadores(goles, equipo), grupos!inner(eliminado_en)"
    )
    .is("grupos.eliminado_en", null)
    .eq("jugado", true)
    .is("desafio_id", null)
    .is("cancelado_en", null)
    .gte("resultado_cargado_en", ahoraMenos(ahora, 2))
    .order("fecha", { ascending: false });
  if (error) {
    console.error("No se pudieron leer los partidos para recordar que se los manden al rival:", error);
    return 0;
  }

  let avisados = 0;
  const gruposAvisados = new Set<string>();
  for (const partido of partidos ?? []) {
    const jugadores = partido.partido_jugadores as { goles: number; equipo: number }[];
    if (
      !tocaRecordarAlRival(partido, hoy) ||
      gruposAvisados.has(partido.grupo_id) ||
      esPartidoInterno(jugadores.filter((j) => j.equipo === 2).length, null, partido.nombre_equipo)
    ) {
      continue;
    }
    const [estado, { data: enEspera }] = await Promise.all([
      estadoDelEnvio(admin, partido),
      // Ya se lo mandaron para confirmar a un grupo con el que jugaron antes (0051).
      admin.from("partidos_viejos_rival").select("partido_id").eq("partido_id", partido.id).not("rival_grupo_id", "is", null),
    ]);
    if (estado !== "sin_mandar" || (enEspera ?? []).length > 0) continue;

    // Se marca antes de avisar, y solo si nadie lo marcó en el medio (el cron corriendo dos veces).
    await admin
      .from("invitaciones_rival")
      .upsert({ partido_id: partido.id, grupo_id: partido.grupo_id }, { onConflict: "partido_id", ignoreDuplicates: true });
    const { data: marcado } = await admin
      .from("invitaciones_rival")
      .update({ recordada_en: ahora.toISOString() })
      .eq("partido_id", partido.id)
      .is("recordada_en", null)
      .is("enviada_en", null)
      .is("descartada_en", null)
      .is("grupo_destino_id", null)
      .select("partido_id");
    if (!marcado || marcado.length === 0) continue;
    gruposAvisados.add(partido.grupo_id);

    // Al que cargó el partido; si ya no es admin, a los admins.
    const { data: miembros } = await admin
      .from("grupo_miembros")
      .select("jugador_id")
      .eq("grupo_id", partido.grupo_id)
      .eq("rol", "admin");
    const admins = (miembros ?? []).map((m) => m.jugador_id as string);
    const destinatarios = partido.created_by && admins.includes(partido.created_by) ? [partido.created_by] : admins;
    await enviarPush(destinatarios, {
      ...recordatorioAlAdmin(partido.rival, {
        mios: partido.goles_otros + jugadores.reduce((total, j) => total + j.goles, 0),
        suyos: partido.goles_rival,
      }),
      url: urlConGrupo(`/partidos/${partido.id}`, partido.grupo_id),
    });
    avisados += destinatarios.length;
  }
  return avisados;
}

function ahoraMenos(ahora: Date, dias: number): string {
  return new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000).toISOString();
}
