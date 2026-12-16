import { IconThumbsDown, IconTrophy } from "@/components/icons";
import Marcador from "@/components/Marcador";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import Volver from "@/components/Volver";
import { formatearDiaPartido } from "@/lib/confirmacion";
import type { GrupoVisto, JugadorVisto, PartidoVisto, ResultadoCategoria } from "@/lib/ver-grupos";
import { formatearCierreVotacion } from "@/lib/votacion";
import { textoGanadores, textoSinMarcador, tituloPartido } from "../../../comun";

const RESPUESTA = {
  juega: { texto: "Juega", variant: "primary" },
  pendiente: { texto: "Sin responder", variant: "neutral" },
  no_juega: { texto: "No juega", variant: "danger" },
} as const;

/** Un partido visto desde afuera: marcador, quiénes jugaron y cómo salió la votación. */
export default function PartidoVista({ grupo, partido: p }: { grupo: GrupoVisto; partido: PartidoVisto }) {
  const jugadores = new Map(grupo.jugadores.map((j) => [j.id, j]));
  const { votacion } = p;
  const equipos = ([1, 2] as const)
    .map((equipo) => ({
      equipo,
      nombre: equipo === 1 ? (p.interno ? p.nosotros : grupo.nombre) : p.rival,
      filas: p.jugadores.filter((j) => j.equipo === equipo).sort((a, b) => b.goles - a.goles),
    }))
    .filter((e) => e.filas.length > 0);

  return (
    <div>
      <Volver href={`/metricas/grupos/${grupo.id}`}>{grupo.nombre}</Volver>
      <Card className="mt-2 mb-4 px-4 py-5 text-center">
        {p.marcador ? (
          <Marcador golesNosotros={p.marcador.nosotros} golesRival={p.marcador.rival} nosotros={p.nosotros} rival={p.rival} />
        ) : (
          <h1 className="text-xl font-extrabold text-white">{tituloPartido(p)}</h1>
        )}
        <p className="mt-3 text-sm text-zinc-500">
          {formatearDiaPartido(p.fecha)}/{p.fecha.slice(0, 4)}
          {p.hora && ` · ${p.hora.slice(0, 5)}hs`} · {p.lugar}
        </p>
        {(p.esDesafio || p.estado !== "jugado") && (
          <div className="mt-2 flex justify-center gap-2">
            {p.esDesafio && <Badge variant="gold">Desafío</Badge>}
            {p.estado !== "jugado" && (
              <Badge variant={p.estado === "cancelado" ? "danger" : "neutral"}>{textoSinMarcador(p)}</Badge>
            )}
          </div>
        )}
      </Card>

      {votacion && !votacion.cerrada && (
        <Card className="mb-4 p-4 text-sm text-gold-400">
          Votación abierta: votaron {votacion.votaron} de {votacion.participantes}
          {p.votacionCierraEn && `. Cierra el ${formatearCierreVotacion(p.votacionCierraEn)}`}.
        </Card>
      )}
      {votacion?.cerrada && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          {p.conMvp && votacion.mvp && <Categoria resultado={votacion.mvp} jugadores={jugadores} />}
          {p.conPeor && votacion.peor && <Categoria peor resultado={votacion.peor} jugadores={jugadores} />}
        </div>
      )}

      {equipos.length === 0 && <Card className="p-4 text-sm text-zinc-500">No hay jugadores cargados.</Card>}
      {equipos.map((e) => (
        <section key={e.equipo} className="mb-4">
          <h2 className="mb-2 flex items-baseline justify-between gap-3 text-base font-bold text-white">
            <span className="truncate">{e.nombre}</span>
            <span className="shrink-0 text-xs font-normal text-zinc-500">
              {e.filas.length} {e.filas.length === 1 ? "jugador" : "jugadores"}
            </span>
          </h2>
          <Card className="divide-y divide-border/60">
            {e.filas.map((f) => {
              const j = jugadores.get(f.jugadorId);
              return (
                <div key={f.jugadorId} className="flex items-center gap-3 px-4 py-2.5">
                  <Avatar src={j?.fotoUrl} alt={j?.apodo ?? ""} size={30} />
                  <span className="min-w-0 flex-1 truncate text-sm text-white">
                    {j?.nombre} <span className="text-zinc-500">{j?.apodo}</span>
                  </span>
                  {p.estado === "jugado" ? (
                    f.goles > 0 && (
                      <span className="shrink-0 text-sm font-semibold text-primary-400 tabular-nums">
                        {f.goles} {f.goles === 1 ? "gol" : "goles"}
                      </span>
                    )
                  ) : (
                    <Badge variant={RESPUESTA[f.respuesta].variant}>{RESPUESTA[f.respuesta].texto}</Badge>
                  )}
                </div>
              );
            })}
          </Card>
        </section>
      ))}
    </div>
  );
}

/** Quién ganó y cuántos votos recibió cada uno (nunca quién votó a quién). */
function Categoria({
  resultado,
  jugadores,
  peor = false,
}: {
  resultado: ResultadoCategoria;
  jugadores: Map<string, JugadorVisto>;
  peor?: boolean;
}) {
  const Icono = peor ? IconThumbsDown : IconTrophy;
  return (
    <Card className="p-4">
      <p className="flex items-center gap-1.5 text-xs text-zinc-500">
        <Icono className={`h-4 w-4 ${peor ? "text-danger-400" : "text-gold-400"}`} />
        {peor ? "Peor Jugador" : "Mejor Jugador"}
      </p>
      <p className="mt-1 text-lg font-bold text-white first-letter:uppercase">{textoGanadores(resultado, jugadores)}</p>
      <ul className="mt-2 flex flex-col gap-1 text-xs text-zinc-400">
        {resultado.votos.map((v) => (
          <li key={v.jugadorId} className="flex justify-between gap-3">
            <span className="truncate">{jugadores.get(v.jugadorId)?.apodo ?? "Un jugador"}</span>
            <span className="shrink-0 tabular-nums">
              {v.votos} {v.votos === 1 ? "voto" : "votos"}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
