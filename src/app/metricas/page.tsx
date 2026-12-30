import type { Metadata } from "next";
import { requireDueno } from "@/lib/dueno";
import { getMetricas } from "@/lib/metricas";
import { getMetricasLinks } from "@/lib/metricas-rival";
import MetricasVista from "./MetricasVista";

export const metadata: Metadata = {
  title: "Métricas · Goleadores",
  robots: { index: false },
};

// Uso de toda la app, solo para el dueño (METRICAS_EMAILS). Para el resto
// la pantalla no existe.
export default async function MetricasPage() {
  const admin = await requireDueno();
  const [metricas, links] = await Promise.all([getMetricas(admin), getMetricasLinks(admin)]);
  return <MetricasVista m={metricas} links={links} />;
}
