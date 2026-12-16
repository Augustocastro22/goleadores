import type { Metadata } from "next";
import Volver from "@/components/Volver";
import { requireDueno } from "@/lib/dueno";
import { getGruposResumen } from "@/lib/ver-grupos";
import { diaArgentina } from "@/lib/visitas";
import ListaGrupos from "./ListaGrupos";
import { fechaCorta } from "./comun";

export const metadata: Metadata = { title: "Grupos · Goleadores", robots: { index: false } };

// Todos los grupos de la app, para que el dueño los mire sin ser miembro.
export default async function VerGruposPage() {
  const admin = await requireDueno();
  const grupos = await getGruposResumen(admin, diaArgentina());
  return (
    <div>
      <Volver href="/metricas">Métricas</Volver>
      <h1 className="mt-2 mb-1 text-2xl font-extrabold tracking-tight text-white">Grupos</h1>
      <p className="mb-4 text-sm text-zinc-500">
        Entrás solo a mirar: no figurás como miembro y al grupo no le llega ningún aviso.
      </p>
      <ListaGrupos
        grupos={grupos.map((g) => ({
          ...g,
          ultimoTexto: g.ultimo && fechaCorta(g.ultimo),
          proximoTexto: g.proximo && fechaCorta(g.proximo),
        }))}
      />
    </div>
  );
}
