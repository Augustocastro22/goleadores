"use client";

import { useMemo, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import Card from "@/components/ui/Card";
import { promedioGoles } from "@/lib/promedio";
import type { JugadorVisto } from "@/lib/ver-grupos";
import { porNombre } from "../../Listas";

type Columna = "partidos" | "goles" | "mvp" | "peor";

/** Los jugadores de un grupo con lo que hicieron; tocar un título ordena por esa columna. */
export default function TablaJugadores({
  jugadores,
  conMvp,
  conPeor,
}: {
  jugadores: JugadorVisto[];
  conMvp: boolean;
  conPeor: boolean;
}) {
  const [orden, setOrden] = useState<Columna>("goles");
  const columnas: { clave: Columna; texto: string }[] = [
    { clave: "partidos", texto: "PJ" },
    { clave: "goles", texto: "Goles" },
    ...(conMvp ? [{ clave: "mvp" as const, texto: "MVP" }] : []),
    ...(conPeor ? [{ clave: "peor" as const, texto: "Peor" }] : []),
  ];
  const filas = useMemo(
    () => [...jugadores].sort((a, b) => b[orden] - a[orden] || b.goles - a.goles || b.partidos - a.partidos || porNombre(a, b)),
    [jugadores, orden]
  );

  return (
    <Card className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="border-b border-border text-[11px] text-zinc-500">
            <th className="px-3 py-2 text-left font-medium">Jugador</th>
            {columnas.map((c) => (
              <th key={c.clave} className="px-2 py-2 text-right font-medium last:pr-4">
                <button
                  type="button"
                  onClick={() => setOrden(c.clave)}
                  className={`whitespace-nowrap transition ${orden === c.clave ? "text-primary-400" : "hover:text-white"}`}
                >
                  {c.texto}
                  {orden === c.clave && " ▼"}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="text-zinc-300">
          {filas.map((j) => (
            <tr key={j.id} className="border-b border-border/50 last:border-0">
              <td className="w-full max-w-0 px-3 py-2">
                <div className="flex items-center gap-2.5">
                  <Avatar src={j.fotoUrl} alt={j.apodo} size={30} className={j.rol ? "" : "opacity-50 grayscale"} />
                  <div className="min-w-0">
                    <p className="truncate text-white">{j.nombre}</p>
                    <p className="truncate text-[11px] text-zinc-500">
                      {j.apodo}
                      {j.rol === "admin" && " · admin"}
                      {!j.rol && " · ya no está en el grupo"}
                      {j.goles > 0 && ` · prom. ${promedioGoles(j.goles, j.partidos)}`}
                    </p>
                  </div>
                </div>
              </td>
              {columnas.map(({ clave }) => (
                <td
                  key={clave}
                  className={`px-2 py-2 text-right last:pr-4 ${
                    j[clave] === 0 ? "text-zinc-600" : orden === clave ? "font-semibold text-white" : ""
                  }`}
                >
                  {j[clave]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
