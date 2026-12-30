import Link from "next/link";
import { IconChevronRight } from "@/components/icons";
import Card from "@/components/ui/Card";
import type { Metricas } from "@/lib/metricas";
import type { Conteo, MetricasLinks } from "@/lib/metricas-rival";
import { ETIQUETA_PLATAFORMA, type PlataformaAviso } from "@/lib/push/avisos-metricas";
import { ListaEntraron, ListaNuevos, TablaGrupos } from "./Listas";

const formatoCorto = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "numeric", timeZone: "UTC" });
const formatoDiaSemana = new Intl.DateTimeFormat("es-AR", { weekday: "narrow", timeZone: "UTC" });
const formatoFechaHora = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

// Columnas de la tabla por semana: clave del indicador y título corto.
const COLUMNAS = [
  ["nuevos", "Nuevos"],
  ["activos", "Entraron"],
  ["partidos", "Partidos"],
  ["resultados", "Result."],
  ["votos", "Votos"],
  ["grupos", "Grupos"],
] as const;

const corto = (dia: string) => formatoCorto.format(new Date(dia + "T00:00:00Z"));

function Delta({ actual, anterior }: { actual: number; anterior: number }) {
  const diferencia = actual - anterior;
  if (diferencia === 0) return <span className="text-zinc-500">= sem. pasada</span>;
  return (
    <span className={diferencia > 0 ? "text-primary-400" : "text-danger-400"}>
      {diferencia > 0 ? "▲" : "▼"} {Math.abs(diferencia)} <span className="text-zinc-500">vs {anterior}</span>
    </span>
  );
}

function Titulo({ children, detalle }: { children: React.ReactNode; detalle?: string }) {
  return (
    <div className="mb-2 mt-7 flex items-baseline justify-between gap-3">
      <h2 className="text-base font-bold text-white">{children}</h2>
      {detalle && <span className="text-xs text-zinc-500">{detalle}</span>}
    </div>
  );
}

export default function MetricasVista({ m, links }: { m: Metricas; links: MetricasLinks | null }) {
  const estaSemana = m.semanas[m.semanas.length - 1];
  const pasada = m.semanas[m.semanas.length - 2];
  const maxDia = Math.max(1, ...m.activosPorDia.map((d) => d.cantidad));
  const tabla = COLUMNAS.map(([clave, label]) => ({ ...m.indicadores.find((i) => i.clave === clave)!, label }));
  const maxActivos = Math.max(1, ...m.semanas.map((s) => m.indicadores.find((i) => i.clave === "activos")!.porSemana.get(s) ?? 0));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-extrabold tracking-tight text-white">Métricas</h1>
      <p className="mb-4 text-sm text-zinc-500">
        Uso de toda la app. Esta semana: desde el lunes {corto(estaSemana)} (hora de Argentina).
      </p>

      {m.faltaMigracion && (
        <Card className="mb-4 border-gold-500/30 p-4 text-sm text-gold-400">
          Falta correr la migración <code>0043_metricas_uso.sql</code>: sin ella no se registra quién entra ni cuándo
          se carga cada resultado.
        </Card>
      )}
      {m.errores.length > 0 && (
        <Card className="mb-4 border-danger-500/30 p-4 text-sm text-danger-400">
          No se pudo leer todo: {m.errores.join(" · ")}
        </Card>
      )}

      <div className="mb-2 grid grid-cols-3 gap-2 text-center">
        {[
          { label: "Usuarios", valor: m.totales.usuarios },
          { label: "Grupos", valor: m.totales.grupos },
          { label: "Partidos jugados", valor: m.totales.partidosJugados },
        ].map((t) => (
          <Card key={t.label} className="px-2 py-3">
            <div className="text-xl font-extrabold text-white tabular-nums">{t.valor}</div>
            <div className="text-[11px] text-zinc-500">{t.label}</div>
          </Card>
        ))}
      </div>

      <Link
        href="/metricas/grupos"
        transitionTypes={["adelante"]}
        className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface/80 px-5 py-4 transition hover:border-border-strong hover:bg-surface-2/80"
      >
        <span>
          <span className="block text-sm font-semibold text-white">Ver los grupos por dentro</span>
          <span className="text-xs text-zinc-500">Partidos, goleadores, MVP y Peor de cada uno, sin ser miembro</span>
        </span>
        <IconChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
      </Link>

      <Titulo detalle="vs semana pasada completa">Esta semana</Titulo>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {m.indicadores.map((i) => {
          const actual = i.porSemana.get(estaSemana) ?? 0;
          const anterior = i.porSemana.get(pasada) ?? 0;
          return (
            <Card key={i.clave} className="p-3" title={i.nota}>
              <div className="text-[12px] leading-tight text-zinc-400">{i.label}</div>
              <div className="mt-1 text-2xl font-extrabold text-white tabular-nums">{actual}</div>
              <div className="text-[11px] tabular-nums">
                <Delta actual={actual} anterior={anterior} />
              </div>
            </Card>
          );
        })}
      </div>

      <Titulo detalle="últimos 14 días">Entraron por día</Titulo>
      <Card className="p-4">
        <div className="flex h-28 items-end gap-1">
          {m.activosPorDia.map((d) => (
            <div key={d.dia} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] text-zinc-400 tabular-nums">{d.cantidad || ""}</span>
              <div
                className={`w-full rounded-t ${d.dia >= estaSemana ? "bg-primary-500" : "bg-primary-500/40"}`}
                style={{ height: `${(d.cantidad / maxDia) * 100}%`, minHeight: d.cantidad ? 3 : 1 }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-1">
          {m.activosPorDia.map((d) => (
            <span key={d.dia} className="flex-1 text-center text-[10px] text-zinc-500 uppercase">
              {formatoDiaSemana.format(new Date(d.dia + "T00:00:00Z"))}
            </span>
          ))}
        </div>
      </Card>

      <Titulo detalle="últimos 14 días">De la visita a la cuenta</Titulo>
      <Embudo embudo={m.embudo} />

      <Titulo detalle={links?.desde ? `desde ${corto(links.desde)}` : undefined}>Link para el rival</Titulo>
      <LinksAlRival links={links} />

      <Titulo detalle="últimos 14 días">Avisos activados</Titulo>
      <AvisosActivados avisos={m.avisos} />

      <Titulo detalle={`últimas ${m.semanas.length}`}>Por semana</Titulo>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border text-[11px] text-zinc-500">
              <th className="px-3 py-2 text-left font-medium">Semana</th>
              {tabla.map((i) => (
                <th key={i.clave} className="px-2 py-2 text-right font-medium whitespace-nowrap">
                  {i.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...m.semanas].reverse().map((s) => (
              <tr key={s} className={`border-b border-border/50 last:border-0 ${s === estaSemana ? "text-white" : "text-zinc-300"}`}>
                <td className="px-3 py-1.5 whitespace-nowrap">{corto(s)}</td>
                {tabla.map((i) => {
                  const valor = i.porSemana.get(s) ?? 0;
                  return (
                    <td key={i.clave} className="relative px-2 py-1.5 text-right">
                      {i.clave === "activos" && valor > 0 && (
                        <span
                          className="absolute inset-y-1 right-0 rounded-l bg-primary-500/15"
                          style={{ width: `${(valor / maxActivos) * 100}%` }}
                        />
                      )}
                      <span className={`relative ${valor === 0 ? "text-zinc-600" : ""}`}>{valor}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Titulo detalle={`${m.entraron.length} personas`}>Quiénes entraron esta semana</Titulo>
      <ListaEntraron personas={m.entraron.map((u) => ({ ...u, ultimoTexto: corto(u.ultimo) }))} />

      <Titulo detalle="últimos 14 días">Usuarios nuevos</Titulo>
      <ListaNuevos personas={m.nuevos.map((u) => ({ ...u, creadoTexto: formatoFechaHora.format(new Date(u.creado)) }))} />

      <Titulo detalle="esta semana">Grupos con movimiento</Titulo>
      <TablaGrupos grupos={m.gruposActivos} />

      <Titulo detalle={`desde ${corto(m.semanas[0])}`}>Últimas sugerencias y fallas</Titulo>
      <Card className="mb-6 divide-y divide-border/60">
        {m.ultimosMensajes.length === 0 && <p className="p-4 text-sm text-zinc-500">No llegó ninguna.</p>}
        {m.ultimosMensajes.map((msg, i) => (
          <div key={i} className="px-4 py-2.5">
            <div className="flex justify-between gap-3 text-xs text-zinc-500">
              <span>
                {msg.motivo === "idea" ? "Idea" : msg.motivo === "falla" ? "Falla" : "Otro"} · {msg.nombre}
              </span>
              <span className="tabular-nums">{formatoFechaHora.format(new Date(msg.created_at))}</span>
            </div>
            <p className="mt-0.5 line-clamp-3 text-sm text-zinc-300">{msg.mensaje}</p>
          </div>
        ))}
      </Card>
    </div>
  );
}

/** De dónde llega la gente sin cuenta y cuántos terminan creándola. */
function Embudo({ embudo }: { embudo: Metricas["embudo"] }) {
  if (!embudo) {
    return (
      <Card className="border-gold-500/30 p-4 text-sm text-gold-400">
        Falta correr la migración <code>0052_embudo_registro.sql</code>: sin ella no se cuentan las visitas ni de dónde
        vienen.
      </Card>
    );
  }
  const { total, origenes } = embudo;
  if (origenes.length === 0) {
    return <Card className="p-4 text-sm text-zinc-500">Todavía no se registró ninguna visita.</Card>;
  }
  const numero = (n: number) => <span className={n === 0 ? "text-zinc-600" : ""}>{n}</span>;
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border text-[11px] text-zinc-500">
              <th className="px-3 py-2 text-left font-medium">De dónde</th>
              <th className="px-2 py-2 text-right font-medium">Visitas</th>
              <th className="px-2 py-2 text-right font-medium">Registro</th>
              <th className="px-3 py-2 text-right font-medium">Cuentas</th>
            </tr>
          </thead>
          <tbody>
            {origenes.map((o) => (
              <tr key={o.origen} className="border-b border-border/50 text-zinc-300">
                <td className="px-3 py-1.5">{o.label}</td>
                <td className="px-2 py-1.5 text-right">{numero(o.visita)}</td>
                <td className="px-2 py-1.5 text-right">{numero(o.registro)}</td>
                <td className="px-3 py-1.5 text-right">{numero(o.cuenta)}</td>
              </tr>
            ))}
            <tr className="font-semibold text-white">
              <td className="px-3 py-2">Total</td>
              <td className="px-2 py-2 text-right">{total.visita}</td>
              <td className="px-2 py-2 text-right">{total.registro}</td>
              <td className="px-3 py-2 text-right">{total.cuenta}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="border-t border-border/60 px-3 py-2.5 text-[11px] leading-relaxed text-zinc-500">
        Visitas: gente sin cuenta que abrió la portada o el link de un rival. Registro: abrieron «Crear cuenta». Cada
        navegador cuenta una vez por día. Los invitados a un grupo entran por su link, así que no suman visita.
      </p>
    </Card>
  );
}

/** Los partidos que se le mandan al rival, y cuántos grupos nuevos traen. */
function LinksAlRival({ links: l }: { links: MetricasLinks | null }) {
  if (!l) {
    return (
      <Card className="border-gold-500/30 p-4 text-sm text-gold-400">
        Falta correr las migraciones del link para el rival (la última es <code>0054_rivales_sumados.sql</code>).
      </Card>
    );
  }
  if (l.desde === null) {
    return <Card className="p-4 text-sm text-zinc-500">Todavía nadie le mandó un partido a su rival.</Card>;
  }
  const filas: { label: string; conteo: Conteo; clase?: string }[] = [
    { label: "Partidos contra otro equipo", conteo: l.partidos },
    { label: "Links mandados", conteo: l.mandados },
    { label: "Al crear el partido", conteo: l.porOrigen.programar, clase: "parte" },
    { label: "Al cargar el resultado", conteo: l.porOrigen.resultado, clase: "parte" },
    { label: "Desde el historial", conteo: l.porOrigen.historial, clase: "parte" },
    { label: "Links abiertos", conteo: l.abiertos },
    { label: "Aceptados", conteo: l.aceptados },
    { label: "Grupos nuevos", conteo: l.gruposNuevos },
    { label: "Grupos nuevos que ya jugaron", conteo: l.nuevosQueJugaron, clase: "clave" },
  ];
  const otras: [string, Conteo][] = [
    ["Avisos directos a grupos conocidos", l.avisosDirectos],
    ["Avisos directos aceptados", l.avisosAceptados],
    ["Partidos viejos confirmados", l.viejosConfirmados],
    ["Recordatorios mandados", l.recordatorios],
    ["Lo mandaron después del recordatorio", l.recordatoriosQueSirvieron],
  ];
  const numero = (n: number) => <span className={n === 0 ? "text-zinc-600" : ""}>{n}</span>;
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="border-b border-border text-[11px] text-zinc-500">
            <th className="px-3 py-2 text-left font-medium">Paso</th>
            <th className="px-2 py-2 text-right font-medium whitespace-nowrap">14 días</th>
            <th className="px-3 py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {filas.map(({ label, conteo, clase }) => (
            <tr
              key={label}
              className={`border-b border-border/50 ${
                clase === "clave" ? "font-semibold text-primary-400" : clase === "parte" ? "text-xs text-zinc-500" : "text-zinc-300"
              }`}
            >
              <td className={`py-1.5 pr-2 ${clase === "parte" ? "pl-7" : "pl-3"}`}>{label}</td>
              <td className="px-2 py-1.5 text-right">{numero(conteo.reciente)}</td>
              <td className="px-3 py-1.5 text-right">{numero(conteo.total)}</td>
            </tr>
          ))}
          {otras.map(([label, conteo]) => (
            <tr key={label} className="text-xs text-zinc-400">
              <td className="py-1.5 pr-2 pl-3">{label}</td>
              <td className="px-2 py-1.5 text-right">{numero(conteo.reciente)}</td>
              <td className="px-3 py-1.5 text-right">{numero(conteo.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border/60 px-3 py-2.5 text-[11px] leading-relaxed text-zinc-500">
        Un grupo nuevo es uno que se creó después de que existiera el partido que aceptó. El número que importa es el
        verde: cuántos de esos ya tienen un partido jugado.
      </p>
    </Card>
  );
}

/**
 * De los que abrieron la app en los últimos 14 días, cuántos tienen los
 * avisos prendidos en algún celular o compu, y en cuáles.
 */
function AvisosActivados({ avisos }: { avisos: Metricas["avisos"] }) {
  const { activos, conAvisos, porPlataforma, enVarias } = avisos;
  const porcentaje = activos > 0 ? Math.round((conAvisos / activos) * 100) : 0;
  const plataformas = (Object.keys(ETIQUETA_PLATAFORMA) as PlataformaAviso[]).filter(
    (p) => p !== "otro" || porPlataforma.otro > 0
  );
  const sumaPlataformas = plataformas.reduce((t, p) => t + porPlataforma[p], 0);
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-zinc-300">
          <span className="text-2xl font-extrabold text-white tabular-nums">{conAvisos}</span> de {activos} personas
        </p>
        <span className="text-lg font-bold text-primary-400 tabular-nums">{porcentaje}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-primary-500" style={{ width: `${porcentaje}%` }} />
      </div>
      <p className="text-xs leading-relaxed text-zinc-400">
        De las {activos} personas que abrieron la app en los últimos 14 días, {conAvisos}{" "}
        {conAvisos === 1 ? "tiene" : "tienen"} los avisos activados en algún celular o compu. Los otros{" "}
        {activos - conAvisos} no reciben convocatorias, recordatorios ni votaciones si no entran a la app.
      </p>
      <div className="border-t border-border/60 pt-3">
        <p className="mb-1 text-[11px] text-zinc-500">Dónde los tienen</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
          {plataformas.map((p) => (
            <span key={p}>
              {ETIQUETA_PLATAFORMA[p]}: <span className="font-semibold text-zinc-200 tabular-nums">{porPlataforma[p]}</span>
            </span>
          ))}
        </div>
        {sumaPlataformas > conAvisos && (
          <p className="mt-1 text-[11px] text-zinc-500">
            Suman {sumaPlataformas} y no {conAvisos} porque {enVarias}{" "}
            {enVarias === 1
              ? "persona los tiene en más de un lado (por ejemplo, en el iPhone y en Chrome de la compu) y cuenta"
              : "personas los tienen en más de un lado (por ejemplo, en el iPhone y en Chrome de la compu) y cuentan"}{" "}
            en cada uno.
          </p>
        )}
      </div>
      <p className="text-[11px] text-zinc-500">
        En «Quiénes entraron esta semana» podés filtrar quién los tiene y quién no.
      </p>
    </Card>
  );
}
