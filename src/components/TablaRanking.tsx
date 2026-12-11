"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import Avatar from "@/components/ui/Avatar";
import ContadorAnimado from "@/components/ContadorAnimado";
import Podio from "@/components/Podio";
import { IconChevronRight, IconThumbsDown, IconTrophy } from "@/components/icons";
import { promedioGoles } from "@/lib/promedio";

export interface FilaTabla {
  jugadorId: string;
  nombre: string;
  apellido: string;
  apodo: string;
  fotoUrl: string | null;
  valor: number;
  puesto: number;
  partidosJugados: number;
  sigueEnGrupo: boolean;
}

/** De qué es la tabla: cambia cómo se dibuja lo que hizo cada uno. */
export type TipoTabla = "goles" | "mvp" | "peor";

type Vista = "podio" | "lista";

const RANK_BADGE = ["bg-gold-500/20 text-gold-400", "bg-white/10 text-zinc-300", "bg-orange-500/15 text-orange-400"];

/** Hasta cuántas veces elegido se dibuja un ícono por vez; con más, una línea como la de goles. */
const MAX_ICONOS = 10;

/**
 * El color de la línea (y de los íconos) de cada tabla (clases completas para
 * Tailwind). La del que va primero, llena y con un brillo; las demás, más apagadas.
 */
const COLOR: Record<TipoTabla, { lider: string; linea: string; icono: string }> = {
  goles: {
    lider: "bg-primary-400 shadow-[0_0_8px_var(--color-primary-400)]",
    linea: "bg-primary-400/60",
    icono: "text-primary-400",
  },
  mvp: {
    lider: "bg-gold-400 shadow-[0_0_8px_var(--color-gold-400)]",
    linea: "bg-gold-400/60",
    icono: "text-gold-400",
  },
  peor: {
    lider: "bg-danger-400 shadow-[0_0_8px_var(--color-danger-400)]",
    linea: "bg-danger-400/60",
    icono: "text-danger-400",
  },
};

/*
 * Podio o lista: una sola elección para todas las tablas de Estadísticas
 * (SelectorVista, arriba de la pantalla), que se recuerda en este dispositivo.
 */
const CLAVE = "estadisticas-vista";
const EVENTO = "estadisticas-vista";

function leerVista(): Vista {
  try {
    return localStorage.getItem(CLAVE) === "lista" ? "lista" : "podio";
  } catch {
    return "podio";
  }
}

function elegirVista(v: Vista) {
  try {
    localStorage.setItem(CLAVE, v);
  } catch {
    // Sin almacenamiento no se recuerda, pero el cambio se ve igual.
  }
  window.dispatchEvent(new Event(EVENTO));
}

function suscribir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

/** En el servidor, podio (localStorage no existe ahí). */
function useVista(): Vista {
  return useSyncExternalStore(suscribir, leerVista, () => "podio");
}

/** El selector Podio / Lista, uno solo para todas las tablas. */
export function SelectorVista() {
  const vista = useVista();
  return (
    <div className="flex rounded-lg border border-border bg-white/5 p-0.5" role="group" aria-label="Cómo ver las tablas">
      {(
        [
          ["podio", "Podio"],
          ["lista", "Lista"],
        ] as const
      ).map(([v, texto]) => (
        <button
          key={v}
          type="button"
          onClick={() => elegirVista(v)}
          aria-pressed={vista === v}
          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
            vista === v ? "bg-primary-500/15 text-primary-400" : "text-zinc-400 hover:text-white"
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  );
}

/**
 * Una tabla de Estadísticas (goleadores, MVP, peor): en podio (los tres
 * primeros arriba y el resto abajo) o en lista (todos en renglones), según
 * SelectorVista. Debajo del nombre, cuánto hizo cada uno al lado del primero:
 * una línea fina en los goles, y en MVP y peor (que son pocas veces) un ícono
 * por cada vez. Tocar a cualquiera abre su perfil.
 */
export default function TablaRanking({
  filas,
  tipo,
  unidad,
  etiquetaValor,
}: {
  filas: FilaTabla[];
  tipo: TipoTabla;
  /** "goles", "veces": debajo del número en el podio. */
  unidad: string;
  /** "Goles", "Veces": al lado del número en la lista. */
  etiquetaValor: string;
}) {
  const vista = useVista();
  const maximo = filas[0]?.valor || 1;
  const enPodio = vista === "podio";
  const resto = enPodio ? filas.slice(3) : filas;
  const conIconos = tipo !== "goles" && maximo <= MAX_ICONOS;
  const Icono = tipo === "peor" ? IconThumbsDown : IconTrophy;
  const color = COLOR[tipo];

  return (
    <div className={enPodio ? "" : "pt-1"}>
      {enPodio && (
        <Podio
          unidad={unidad}
          puestos={filas.slice(0, 3).map((f) => ({
            jugadorId: f.jugadorId,
            apodo: f.apodo,
            fotoUrl: f.fotoUrl,
            valor: f.valor,
            puesto: f.puesto,
          }))}
        />
      )}

      {resto.length > 0 && (
        <div key={vista} className={`divide-y divide-border ${enPodio ? "border-t border-border" : ""}`}>
          {resto.map((f, i) => (
            <Link
              key={f.jugadorId}
              href={`/jugadores/${f.jugadorId}`}
              transitionTypes={["adelante"]}
              className="entrada flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03]"
              style={{ "--i": i } as React.CSSProperties}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  RANK_BADGE[f.puesto - 1] ?? "text-zinc-500"
                }`}
              >
                {f.puesto}
              </span>
              <Avatar src={f.fotoUrl} alt={f.apodo} size={36} className={f.sigueEnGrupo ? "" : "opacity-50 grayscale"} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-white">
                  {f.nombre} {f.apellido}
                </p>
                <p className="truncate text-xs text-zinc-500">
                  {f.apodo} · {f.partidosJugados} {f.partidosJugados === 1 ? "partido" : "partidos"}
                  {!f.sigueEnGrupo && " · ya no está en el grupo"}
                </p>
                {conIconos ? (
                  <span aria-hidden className={`mt-1 flex gap-0.5 ${color.icono}`}>
                    {Array.from({ length: f.valor }, (_, k) => (
                      <Icono
                        key={k}
                        className="icono-aparece h-3.5 w-3.5"
                        style={{ "--i": k + i } as React.CSSProperties}
                      />
                    ))}
                  </span>
                ) : (
                  <span aria-hidden className="mt-1.5 block h-1 rounded-full bg-white/[0.07]">
                    <span
                      className={`barra-crece block h-full rounded-full ${f.valor === maximo ? color.lider : color.linea}`}
                      style={{ width: `${(f.valor / maximo) * 100}%`, "--i": i } as React.CSSProperties}
                    />
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {/* El promedio, debajo y pegado a la derecha del total (con su etiqueta, si se ve). */}
                <span className="flex flex-col items-end">
                  <span className="flex items-baseline gap-1">
                    <span className="font-mono text-lg font-bold tabular-nums text-white">
                      <ContadorAnimado valor={f.valor} />
                    </span>
                    <span className="hidden text-xs text-zinc-600 sm:inline">{etiquetaValor}</span>
                  </span>
                  {tipo === "goles" && f.partidosJugados > 0 && (
                    <span
                      className="-mt-0.5 text-[10px] leading-none whitespace-nowrap tabular-nums"
                      title="Goles por partido"
                    >
                      <span className="text-zinc-600">prom. </span>
                      <span className="font-semibold text-zinc-400">{promedioGoles(f.valor, f.partidosJugados)}</span>
                    </span>
                  )}
                </span>
                <IconChevronRight className="h-4 w-4 text-zinc-600" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
