import Link from "next/link";
import { IconChevronRight } from "@/components/icons";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import Volver from "@/components/Volver";
import { calcularResultado, RESULTADO_CLASS } from "@/lib/resultado";
import type { GrupoVisto, JugadorVisto, PartidoVisto } from "@/lib/ver-grupos";
import { diaArgentina } from "@/lib/visitas";
import { fechaCorta, GanadoresPartido, textoSinMarcador, tituloPartido } from "../comun";
import TablaJugadores from "./TablaJugadores";

/** Un grupo visto desde afuera: sus partidos o la tabla de sus jugadores. */
export default function GrupoVista({ grupo, ver }: { grupo: GrupoVisto; ver: "partidos" | "jugadores" }) {
  const jugados = grupo.partidos.filter((p) => p.estado === "jugado").length;
  const goles = grupo.jugadores.reduce((t, j) => t + j.goles, 0);
  const porId = new Map(grupo.jugadores.map((j) => [j.id, j]));
  return (
    <div>
      <Volver href="/metricas/grupos">Grupos</Volver>
      <div className="mt-2 mb-4 flex items-center gap-3">
        <GrupoLogo src={grupo.logoUrl} nombre={grupo.nombre} size={48} />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold tracking-tight text-white">{grupo.nombre}</h1>
          <p className="text-xs text-zinc-500">Creado el {fechaCorta(diaArgentina(new Date(grupo.creado)))} · solo lectura</p>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        {[
          { label: "Miembros", valor: grupo.miembros },
          { label: "Partidos jugados", valor: jugados },
          { label: "Goles", valor: goles },
        ].map((t) => (
          <Card key={t.label} className="px-2 py-3">
            <div className="text-xl font-extrabold text-white tabular-nums">{t.valor}</div>
            <div className="text-[11px] text-zinc-500">{t.label}</div>
          </Card>
        ))}
      </div>

      <nav className="mb-4 flex rounded-lg border border-border bg-white/5 p-0.5">
        {(["partidos", "jugadores"] as const).map((v) => (
          <Link
            key={v}
            href={`/metricas/grupos/${grupo.id}${v === "jugadores" ? "?ver=jugadores" : ""}`}
            replace
            scroll={false}
            aria-current={ver === v ? "page" : undefined}
            className={`flex-1 rounded-md py-1.5 text-center text-sm font-semibold capitalize transition ${
              ver === v ? "bg-primary-500/15 text-primary-400" : "text-zinc-400 hover:text-white"
            }`}
          >
            {v}
          </Link>
        ))}
      </nav>

      {ver === "jugadores" ? (
        <TablaJugadores
          // Los que se fueron aparecen solo si llegaron a jugar, como en Estadísticas.
          jugadores={grupo.jugadores.filter((j) => j.rol || j.partidos > 0)}
          conMvp={grupo.config.vota_mvp}
          conPeor={grupo.config.vota_peor}
        />
      ) : grupo.partidos.length === 0 ? (
        <Card className="px-5 py-8 text-center text-sm text-zinc-500">Todavía no cargaron ningún partido.</Card>
      ) : (
        <div className="flex flex-col gap-3">
          {grupo.partidos.map((p) => (
            <FilaPartido key={p.id} grupoId={grupo.id} partido={p} jugadores={porId} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilaPartido({
  grupoId,
  partido: p,
  jugadores,
}: {
  grupoId: string;
  partido: PartidoVisto;
  jugadores: Map<string, JugadorVisto>;
}) {
  // Entre ellos siempre gana uno del grupo: el color es solo contra otros.
  const color =
    p.marcador && !p.interno ? RESULTADO_CLASS[calcularResultado(p.marcador.nosotros, p.marcador.rival)] : "bg-white/10 text-zinc-300";
  return (
    <Link href={`/metricas/grupos/${grupoId}/partidos/${p.id}`} transitionTypes={["adelante"]} className="presionable block">
      <Card className="flex items-center gap-3 px-4 py-3 transition hover:border-border-strong hover:bg-surface-2/80">
        <div className="min-w-0 flex-1">
          <p className={`truncate font-semibold ${p.estado === "cancelado" ? "text-zinc-500 line-through" : "text-white"}`}>
            {tituloPartido(p)}
          </p>
          <p className="mb-1 truncate text-xs text-zinc-500">
            {fechaCorta(p.fecha)}
            {p.hora && ` · ${p.hora.slice(0, 5)}hs`} · {p.esDesafio && <span className="text-gold-400">Desafío · </span>}
            {p.lugar}
          </p>
          <GanadoresPartido partido={p} jugadores={jugadores} />
        </div>
        {p.marcador ? (
          <span className={`shrink-0 rounded-lg px-2.5 py-1 font-mono text-base font-bold tabular-nums ${color}`}>
            {p.marcador.nosotros} - {p.marcador.rival}
          </span>
        ) : (
          <span className="shrink-0 text-xs text-zinc-500">{textoSinMarcador(p)}</span>
        )}
        <IconChevronRight className="h-4 w-4 shrink-0 text-zinc-600" />
      </Card>
    </Link>
  );
}
