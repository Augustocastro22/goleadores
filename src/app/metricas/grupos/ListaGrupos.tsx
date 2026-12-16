"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { IconChevronRight } from "@/components/icons";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import type { GrupoResumen } from "@/lib/ver-grupos";
import { Buscador, coincide, Controles, Orden, porNombre } from "../Listas";

type GrupoFila = GrupoResumen & { ultimoTexto: string | null; proximoTexto: string | null };
type OrdenGrupos = "ultimo" | "jugados" | "miembros" | "nuevos" | "nombre";

const ORDENES: Record<OrdenGrupos, (a: GrupoFila, b: GrupoFila) => number> = {
  ultimo: (a, b) => (b.ultimo ?? "").localeCompare(a.ultimo ?? ""),
  jugados: (a, b) => b.jugados - a.jugados,
  miembros: (a, b) => b.miembros - a.miembros,
  nuevos: (a, b) => b.creado.localeCompare(a.creado),
  nombre: porNombre,
};

export default function ListaGrupos({ grupos }: { grupos: GrupoFila[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<OrdenGrupos>("ultimo");
  const visibles = useMemo(
    () => grupos.filter((g) => coincide(busqueda, g.nombre)).sort((a, b) => ORDENES[orden](a, b) || porNombre(a, b)),
    [grupos, busqueda, orden]
  );

  return (
    <Card className="overflow-hidden">
      <Controles>
        <div className="flex items-center gap-2">
          <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar grupo" />
          <Orden
            actual={orden}
            onCambiar={setOrden}
            opciones={[
              { valor: "ultimo", texto: "Último partido" },
              { valor: "jugados", texto: "Más partidos" },
              { valor: "miembros", texto: "Más miembros" },
              { valor: "nuevos", texto: "Más nuevos" },
              { valor: "nombre", texto: "Nombre" },
            ]}
          />
        </div>
      </Controles>
      <div className="divide-y divide-border/60">
        {visibles.length === 0 && <p className="p-4 text-sm text-zinc-500">Ningún grupo coincide con la búsqueda.</p>}
        {visibles.map((g) => (
          <Link
            key={g.id}
            href={`/metricas/grupos/${g.id}`}
            transitionTypes={["adelante"]}
            className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03]"
          >
            <GrupoLogo src={g.logoUrl} nombre={g.nombre} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{g.nombre}</p>
              <p className="truncate text-xs text-zinc-500">
                {g.miembros} {g.miembros === 1 ? "miembro" : "miembros"} · {g.jugados}{" "}
                {g.jugados === 1 ? "partido" : "partidos"}
              </p>
            </div>
            <div className="shrink-0 text-right text-xs text-zinc-400 tabular-nums">
              {g.ultimoTexto ? `últ. ${g.ultimoTexto}` : "sin jugar"}
              {g.proximoTexto && <div className="text-primary-400">próx. {g.proximoTexto}</div>}
            </div>
            <IconChevronRight className="h-4 w-4 shrink-0 text-zinc-600" />
          </Link>
        ))}
      </div>
    </Card>
  );
}
