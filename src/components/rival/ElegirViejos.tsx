"use client";

import Button from "@/components/ui/Button";
import Hoja from "@/components/ui/Hoja";
import { formatearDiaPartido } from "@/lib/confirmacion";
import type { OpcionVieja } from "@/lib/partidos-viejos";

/** Elegir qué partidos ya jugados se le mandan al rival para que los confirme. */
export default function ElegirViejos({
  abierta,
  onCerrar,
  rival,
  opciones,
  elegidos,
  onCambiar,
  boton,
  pendiente = false,
  onListo,
  error,
}: {
  abierta: boolean;
  onCerrar: () => void;
  rival: string;
  opciones: OpcionVieja[];
  elegidos: Set<string>;
  onCambiar: (elegidos: Set<string>) => void;
  boton: string;
  pendiente?: boolean;
  onListo: () => void;
  error?: string | null;
}) {
  const alternar = (id: string) => {
    const nuevos = new Set(elegidos);
    if (!nuevos.delete(id)) nuevos.add(id);
    onCambiar(nuevos);
  };
  const suyos = opciones.filter((o) => o.delRival);
  const otros = opciones.filter((o) => !o.delRival);
  const lista = (filas: OpcionVieja[]) => (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
      {filas.map((o) => (
        <li key={o.id}>
          <label className="flex cursor-pointer items-center gap-3 px-4 py-3 transition hover:bg-white/5">
            <input
              type="checkbox"
              checked={elegidos.has(o.id)}
              onChange={() => alternar(o.id)}
              className="h-5 w-5 shrink-0 accent-primary-500"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-white">{o.rival}</span>
              <span className="text-xs text-zinc-500">
                {formatearDiaPartido(o.fecha)}
                {o.fecha.slice(0, 4) !== String(new Date().getFullYear()) && ` de ${o.fecha.slice(0, 4)}`}
              </span>
            </span>
            <span className="font-bold text-white tabular-nums">
              {o.mios} – {o.suyos}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );

  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo={`Partidos que ya jugaron contra ${rival}`}>
      <p className="text-sm text-zinc-400">
        Los que elijas les llegan para que los confirmen uno por uno. Los confirmados quedan en el historial de los dos.
      </p>
      {suyos.length > 0 && lista(suyos)}
      {otros.length > 0 && (
        <details open={suyos.length === 0}>
          <summary className="cursor-pointer list-none text-sm font-semibold text-primary-400 hover:text-primary-300 [&::-webkit-details-marker]:hidden">
            {suyos.length > 0 ? "¿Alguno está con otro nombre?" : "Elegí los que fueron contra ellos"}
          </summary>
          <div className="mt-3">{lista(otros)}</div>
        </details>
      )}
      {error && (
        <p aria-live="polite" className="text-sm text-danger-400">
          {error}
        </p>
      )}
      <Button type="button" onClick={onListo} disabled={pendiente} className="w-full">
        {boton}
      </Button>
    </Hoja>
  );
}
