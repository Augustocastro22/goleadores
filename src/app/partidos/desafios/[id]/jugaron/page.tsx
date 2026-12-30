import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Volver from "@/components/Volver";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { fechaDesafio, type DesafioVista } from "@/lib/desafios";
import { getMiembros, requireGrupo } from "@/lib/grupo";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { linksDeDesafios } from "@/lib/links-rival";
import JugaronForm from "./JugaronForm";

export const metadata: Metadata = { title: "Quiénes jugaron · Goleadores" };

/**
 * Un partido que ya se había jugado y lo mandó el rival está solo en el
 * historial: el admin marca quiénes jugaron y sus goles, y pasa a estar también
 * en Partidos y en las estadísticas (cargar_quienes_jugaron, 0054).
 */
export default async function JugaronPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, grupo } = await requireGrupo();
  const volver = urlConGrupo("/partidos/desafios", grupo.id);
  if (grupo.rol !== "admin") redirect(volver);

  const { data } = await supabase.rpc("get_desafios", { p_grupo_id: grupo.id, p_desafio_id: id });
  const d = ((data ?? []) as DesafioVista[])[0];
  if (!d) redirect(volver);
  if (d.partido_id) redirect(urlConGrupo(`/partidos/${d.partido_id}`, grupo.id));
  const [links, miembros] = await Promise.all([linksDeDesafios([d.id]), getMiembros(supabase, grupo.id)]);
  if (!links.get(d.id)?.vinculado || d.marcador_mios === null || d.marcador_rival === null) redirect(volver);

  return (
    <div className="flex flex-col gap-5">
      <Volver href="/partidos/desafios">Desafíos</Volver>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">¿Quiénes jugaron?</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Marcá a los que estuvieron y sus goles. El partido les suma a sus estadísticas.
        </p>
      </div>
      <Card className="flex items-center gap-3 p-4">
        <GrupoLogo src={d.rival_logo_url} nombre={d.rival_nombre} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">vs {d.rival_nombre}</p>
          <p className="text-xs text-zinc-500">
            {fechaDesafio(d.fecha, d.hora)} · {d.lugar}
          </p>
        </div>
        <p className="shrink-0 text-2xl font-extrabold text-white tabular-nums">
          {d.marcador_mios} – {d.marcador_rival}
        </p>
      </Card>
      <JugaronForm
        desafioId={d.id}
        grupoId={grupo.id}
        golesDelEquipo={d.marcador_mios}
        jugadores={miembros.map((m) => ({
          id: m.id,
          nombre: `${m.nombre} ${m.apellido}`.trim(),
          apodo: m.apodo,
          fotoUrl: m.foto_url,
        }))}
      />
    </div>
  );
}
