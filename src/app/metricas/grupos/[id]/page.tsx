import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireDueno } from "@/lib/dueno";
import { getGrupoVisto } from "@/lib/ver-grupos";
import GrupoVista from "./GrupoVista";

export const metadata: Metadata = { title: "Grupo · Goleadores", robots: { index: false } };

export default async function VerGrupoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ver?: string }>;
}) {
  const admin = await requireDueno();
  const [{ id }, { ver }] = await Promise.all([params, searchParams]);
  const grupo = await getGrupoVisto(admin, id);
  if (!grupo) notFound();
  return <GrupoVista grupo={grupo} ver={ver === "jugadores" ? "jugadores" : "partidos"} />;
}
