import { IconThumbsDown, IconTrophy } from "@/components/icons";
import type { JugadorVisto, PartidoVisto, ResultadoCategoria } from "@/lib/ver-grupos";
import { diaArgentina } from "@/lib/visitas";

const formatoFecha = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });

/** "15 oct 26", de una fecha AAAA-MM-DD. */
export function fechaCorta(dia: string): string {
  return formatoFecha.format(new Date(dia + "T00:00:00Z")).replace(/ de /g, " ").replace(".", "");
}

export function tituloPartido(p: Pick<PartidoVisto, "interno" | "nosotros" | "rival">): string {
  return p.interno ? `${p.nosotros} vs ${p.rival}` : `vs ${p.rival}`;
}

/** Un partido sin marcador: cancelado, por jugarse o que ya pasó y nadie cargó. */
export function textoSinMarcador(p: Pick<PartidoVisto, "estado" | "fecha">): string {
  if (p.estado === "cancelado") return "Cancelado";
  return p.fecha >= diaArgentina() ? "Programado" : "Sin resultado";
}

/** "Juancho y Pepe", "empate por definir" o "sin ganador". */
export function textoGanadores(r: ResultadoCategoria, jugadores: Map<string, JugadorVisto>): string {
  if (r.porDefinir.length > 0) return "empate por definir";
  if (r.ganadores.length === 0) return r.votos.length > 0 ? "sin ganador (empate)" : "nadie votó";
  return new Intl.ListFormat("es").format(r.ganadores.map((id) => jugadores.get(id)?.apodo ?? "Un jugador"));
}

/** El MVP y el Peor de un partido, en un renglón cada uno. */
export function GanadoresPartido({ partido: p, jugadores }: { partido: PartidoVisto; jugadores: Map<string, JugadorVisto> }) {
  if (!p.votacion) return null;
  if (!p.votacion.cerrada) {
    return (
      <p className="text-xs text-gold-400">
        Votación abierta: votaron {p.votacion.votaron} de {p.votacion.participantes}
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-300">
      {p.conMvp && p.votacion.mvp && (
        <span className="flex items-center gap-1.5" title="Mejor Jugador">
          <IconTrophy className="h-3.5 w-3.5 shrink-0 text-gold-400" aria-label="MVP" />
          {textoGanadores(p.votacion.mvp, jugadores)}
        </span>
      )}
      {p.conPeor && p.votacion.peor && (
        <span className="flex items-center gap-1.5" title="Peor Jugador">
          <IconThumbsDown className="h-3.5 w-3.5 shrink-0 text-danger-400" aria-label="Peor" />
          {textoGanadores(p.votacion.peor, jugadores)}
        </span>
      )}
    </div>
  );
}
