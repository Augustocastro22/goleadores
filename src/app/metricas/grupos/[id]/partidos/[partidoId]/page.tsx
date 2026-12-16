import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireDueno } from "@/lib/dueno";
import { getGrupoVisto } from "@/lib/ver-grupos";
import PartidoVista from "./PartidoVista";

export const metadata: Metadata = { title: "Partido · Goleadores", robots: { index: false } };

export default async function VerPartidoPage({ params }: { params: Promise<{ id: string; partidoId: string }> }) {
  const admin = await requireDueno();
  const { id, partidoId } = await params;
  const grupo = await getGrupoVisto(admin, id);
  const partido = grupo?.partidos.find((p) => p.id === partidoId);
  if (!grupo || !partido) notFound();
  return <PartidoVista grupo={grupo} partido={partido} />;
}
