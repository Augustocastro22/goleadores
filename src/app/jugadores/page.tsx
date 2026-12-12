import { getMiembros, requireGrupo } from "@/lib/grupo";
import type { RankingRow } from "@/lib/types";
import { getConfig } from "@/lib/config";
import { cargarCartas } from "@/lib/carta-db";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/site-url";
import JugadoresTabs from "./JugadoresTabs";

export default async function JugadoresPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const { supabase, grupo } = await requireGrupo();

  const [jugadores, goleadoresRes, mvpRes, peorRes, config, cartas] = await Promise.all([
    getMiembros(supabase, grupo.id),
    supabase.rpc("get_goleadores", { p_grupo_id: grupo.id }),
    supabase.rpc("get_ranking_votos", { p_grupo_id: grupo.id, p_tipo: "MVP" }),
    supabase.rpc("get_ranking_votos", { p_grupo_id: grupo.id, p_tipo: "PEOR" }),
    getConfig(supabase, grupo.id),
    cargarCartas(supabase, grupo),
  ]);

  // El admin ve quiénes reciben los avisos. Cada uno solo puede leer sus propias
  // suscripciones, así que se cuentan con la service role (solo los ids).
  let avisos: { conAvisos: string[]; url: string } | null = null;
  if (grupo.rol === "admin" && jugadores.length > 0) {
    const { data } = await createAdminClient()
      .from("push_subscriptions")
      .select("user_id")
      .in(
        "user_id",
        jugadores.map((j) => j.id)
      );
    avisos = {
      conAvisos: [...new Set((data ?? []).map((s: { user_id: string }) => s.user_id))],
      url: `${await getSiteUrl()}/avisos`,
    };
  }

  return (
    <JugadoresTabs
      jugadores={jugadores}
      goleadores={(goleadoresRes.data ?? []) as RankingRow[]}
      mvpRows={(mvpRes.data ?? []) as RankingRow[]}
      peorRows={(peorRes.data ?? []) as RankingRow[]}
      votaMvp={config.vota_mvp}
      votaPeor={config.vota_peor}
      cartas={Object.fromEntries(cartas)}
      tabInicial={tab === "formacion" || tab === "cartas" ? tab : "plantel"}
      avisos={avisos}
    />
  );
}
