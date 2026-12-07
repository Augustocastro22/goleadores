import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getContexto } from "@/lib/grupo";
import { cargarResumen, resumenVisible } from "@/lib/resumen-db";
import Card from "@/components/ui/Card";
import VistaResumen from "./VistaResumen";

export const metadata: Metadata = {
  title: "Tu temporada · Goleadores",
  robots: { index: false },
};

/**
 * El resumen de temporada: primero el de la persona (todos sus grupos) y
 * después el de cada grupo. Se ve desde RESUMEN_SALIDA hasta el 31 de enero; antes,
 * solo el dueño de la app, para revisarlo (ver src/lib/resumen.ts).
 */
export default async function ResumenPage({ searchParams }: { searchParams: Promise<{ grupo?: string }> }) {
  const { supabase, user, grupos, grupo } = await getContexto();
  if (!user) redirect("/login");
  const visible = resumenVisible(user.email);
  if (!visible) notFound();
  const { anio } = visible;

  const resumen = await cargarResumen(supabase, user.id, grupos, anio);
  if (!resumen.personal && resumen.grupos.length === 0) {
    return (
      <Card className="mx-auto mt-6 flex max-w-md flex-col items-center gap-3 px-5 py-8 text-center">
        <p className="text-lg font-bold text-white">Tu {anio}, en blanco</p>
        <p className="text-sm text-zinc-400">
          Este año no jugaste partidos en Goleadores. Cuando juegues, a fin de año vas a tener tu resumen.
        </p>
        <Link href="/partidos" className="text-sm font-semibold text-primary-400 hover:text-primary-300">
          Ir a los partidos
        </Link>
      </Card>
    );
  }

  // El grupo que se ve después del personal: el pedido, el que está mirando o el primero con resumen.
  const pedido = (await searchParams).grupo;
  const conResumen = (id?: string) => resumen.grupos.find((r) => r.grupo.id === id);
  const grupoInicial = (conResumen(pedido) ?? conResumen(grupo?.id) ?? resumen.grupos[0])?.grupo.id ?? null;

  return (
    <VistaResumen
      personal={resumen.personal}
      grupos={resumen.grupos}
      grupoInicial={grupoInicial}
      // Con ?grupo= se abre directo el del grupo.
      empezarPorGrupo={!!pedido && !!conResumen(pedido)}
    />
  );
}
