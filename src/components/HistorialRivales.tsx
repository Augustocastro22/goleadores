import Link from "next/link";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { IconChevronRight } from "@/components/icons";
import type { ReactNode } from "react";
import { urlConGrupo } from "@/lib/grupo-cookie";
import type { HistorialRival, PartidoDelHistorial } from "@/lib/historial-rivales";
import { RESULTADO_CLASS, RESULTADO_LABEL, RESULTADO_PLURAL } from "@/lib/resultado";

/** Cuántos rivales se ven sin desplegar el resto. */
const VISIBLES = 5;

/** En Estadísticas: cómo les fue contra cada rival; al tocar uno, los partidos. */
export default function HistorialRivales({
  filas,
  acciones,
  insignia,
  grupoAdmin,
}: {
  filas: HistorialRival[];
  /** La insignia por los rivales que sumaron, al pie. */
  insignia?: ReactNode;
  /** El grupo, si lo mira un admin: puede cargar quiénes jugaron los que solo están en el historial. */
  grupoAdmin?: string;
  /** Lo que puede hacer el admin con cada rival, por clave (al pie de sus partidos). */
  acciones?: Map<string, ReactNode>;
}) {
  const resto = filas.slice(VISIBLES);
  return (
    <section>
      <h2 className="mb-1 text-lg font-bold text-white">Contra cada rival</h2>
      <p className="mb-3 text-xs text-zinc-500">
        Tocá un rival para ver los partidos.
        {filas.some((f) => f.sinVerificar > 0) &&
          " Los sin verificar (sin acuerdo en el resultado) no cuentan como ganados ni perdidos."}
      </p>
      <Card className="overflow-hidden">
        <div className="divide-y divide-border">
          {filas.slice(0, VISIBLES).map((f) => (
            <FilaRival key={f.clave} fila={f} pie={acciones?.get(f.clave)} grupoAdmin={grupoAdmin} />
          ))}
        </div>
        {resto.length > 0 && (
          <details className="group/resto border-t border-border">
            <summary className="cursor-pointer list-none px-4 py-3 text-center text-sm font-semibold text-primary-400 group-open/resto:hidden hover:text-primary-300 [&::-webkit-details-marker]:hidden">
              {resto.length === 1 ? "Ver el otro rival" : `Ver los otros ${resto.length} rivales`}
            </summary>
            <div className="divide-y divide-border">
              {resto.map((f) => (
                <FilaRival key={f.clave} fila={f} pie={acciones?.get(f.clave)} grupoAdmin={grupoAdmin} />
              ))}
            </div>
          </details>
        )}
        {insignia}
      </Card>
    </section>
  );
}

/** En la página de un partido: cómo les fue antes contra ese rival. */
export function HistorialContraRival({ fila }: { fila: HistorialRival }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold text-white">Otros partidos contra {fila.nombre}</h2>
      <Card className="overflow-hidden">
        <FilaRival fila={fila} />
      </Card>
    </section>
  );
}

function FilaRival({ fila: f, pie, grupoAdmin }: { fila: HistorialRival; pie?: ReactNode; grupoAdmin?: string }) {
  const jugados = f.partidos.length;
  return (
    <details className="group/rival">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 transition hover:bg-white/5 [&::-webkit-details-marker]:hidden">
        <GrupoLogo src={f.logoUrl} nombre={f.nombre} size={32} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{f.nombre}</p>
          <p className="text-xs text-zinc-500">
            {jugados} {jugados === 1 ? "partido" : "partidos"}
            {f.sinVerificar > 0 && ` · ${f.sinVerificar} sin verificar`}
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {(["G", "E", "P"] as const).map((r) => (
            <span
              key={r}
              className={`flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums ${RESULTADO_CLASS[r]}`}
              title={RESULTADO_PLURAL[r]}
            >
              {r === "G" ? f.ganados : r === "E" ? f.empatados : f.perdidos}
              {r}
            </span>
          ))}
        </div>
        <IconChevronRight className="h-4 w-4 shrink-0 text-zinc-600 transition group-open/rival:rotate-90" />
      </summary>
      <ul className="border-t border-border bg-black/20 py-1">
        {f.partidos.map((p, i) => (
          <li key={p.partidoId ?? p.desafioId ?? `${p.fecha}-${i}`}>
            {p.partidoId ? (
              <Link href={`/partidos/${p.partidoId}`} className="block transition hover:bg-white/5">
                <FilaPartido partido={p} />
              </Link>
            ) : p.desafioId && grupoAdmin ? (
              <Link
                href={urlConGrupo(`/partidos/desafios/${p.desafioId}/jugaron`, grupoAdmin)}
                className="block transition hover:bg-white/5"
              >
                <FilaPartido partido={p} />
                <span className="-mt-1.5 block px-4 pb-2 text-xs font-semibold text-primary-400">
                  Cargar quiénes jugaron
                </span>
              </Link>
            ) : (
              <FilaPartido partido={p} />
            )}
          </li>
        ))}
      </ul>
      {pie && <div className="bg-black/20 px-4 pt-1 pb-3">{pie}</div>}
    </details>
  );
}

function FilaPartido({ partido: p }: { partido: PartidoDelHistorial }) {
  return (
    <span className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
      <span className="text-zinc-400">{fechaConAnio(p.fecha)}</span>
      <span className="flex items-center gap-3">
        <span className="text-xs text-zinc-500">{p.resultado ? RESULTADO_LABEL[p.resultado] : "Sin verificar"}</span>
        <span className="min-w-12 text-right font-bold text-white tabular-nums">
          {p.mios !== null && p.rival !== null ? `${p.mios} – ${p.rival}` : "–"}
        </span>
      </span>
    </span>
  );
}

/** "3 dic 2026": con el año, porque el historial puede ser de hace varias temporadas. */
function fechaConAnio(fecha: string): string {
  return new Date(`${fecha}T12:00:00-03:00`)
    .toLocaleDateString("es-AR", {
      timeZone: "America/Argentina/Buenos_Aires",
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    .replace(/ de /g, " ")
    .replace(".", "");
}
