"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Bloqueo, ModoDisponibilidad } from "@/lib/types";
import { AGENDA_DESDE, AGENDA_HASTA, puedeEnHora } from "@/lib/disponibilidad";
import Card from "@/components/ui/Card";
import Hoja from "@/components/ui/Hoja";
import { buttonClass } from "@/components/ui/Button";
import { IconChevronRight, IconPlus } from "@/components/icons";

const HORAS = Array.from({ length: AGENDA_HASTA - AGENDA_DESDE }, (_, i) => AGENDA_DESDE + i);
const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function sumarDias(fecha: string, dias: number) {
  const d = new Date(fecha + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
function lunesDe(fecha: string) {
  const dia = new Date(fecha + "T00:00:00Z").getUTCDay();
  return sumarDias(fecha, -((dia + 6) % 7));
}
function etiquetaDia(fecha: string) {
  return `${DIAS_CORTOS[new Date(fecha + "T00:00:00Z").getUTCDay()]} ${Number(fecha.slice(8, 10))} ${
    MESES_CORTOS[Number(fecha.slice(5, 7)) - 1]
  }`;
}

interface Jugador {
  id: string;
  apodo: string;
  /** Cómo carga su disponibilidad (null: todavía no eligió). */
  modo: ModoDisponibilidad | null;
}
interface Franja {
  fecha: string;
  desde: number;
  hasta: number;
  /** Los que pueden en la hora con menos gente de la franja, y en la que más. */
  minimo: number;
  maximo: number;
}

/**
 * Disponibilidad de todo el grupo: cruza los bloqueos de cada jugador en una
 * grilla día × hora y marca cuántos pueden. Quien no cargó nada cuenta como
 * disponible pero se lista aparte ("sin cargar"), para pedirle que lo haga.
 */
export default function EquipoDisponibilidad({
  jugadores,
  bloqueos,
  hoy,
  horaActual,
  yoId,
  esAdmin,
}: {
  jugadores: Jugador[];
  bloqueos: Bloqueo[];
  hoy: string;
  /** La hora de ahora en Argentina (0 a 23): de hoy solo cuentan las horas que vienen. */
  horaActual: number;
  yoId: string;
  /** El admin puede armar un partido desde un horario. */
  esAdmin: boolean;
}) {
  const [lunes, setLunes] = useState(lunesDe(hoy));
  /** La hora de h a h+1 de esa fecha ya pasó (o ya empezó): no se propone ni se puede elegir. */
  const yaPaso = (fecha: string, h: number) => fecha < hoy || (fecha === hoy && h <= horaActual);
  const porJugador = useMemo(
    () => new Map(jugadores.map((j) => [j.id, bloqueos.filter((b) => b.jugador_id === j.id)])),
    [jugadores, bloqueos]
  );
  // Arranca en lo más que se junta en lo que queda de esta semana: así siempre muestra los mejores
  // horarios (pedir que puedan todos casi nunca da). Se sube o se baja con − y +.
  const [necesarios, setNecesarios] = useState(() => {
    let maximo = 0;
    for (let i = 0; i < 7; i++) {
      const fecha = sumarDias(lunesDe(hoy), i);
      for (const h of HORAS) {
        if (yaPaso(fecha, h)) continue;
        const pueden = jugadores.filter((j) => puedeEnHora(j.modo, porJugador.get(j.id) ?? [], fecha, h)).length;
        maximo = Math.max(maximo, pueden);
      }
    }
    return maximo > 0 ? Math.max(Math.min(2, jugadores.length), maximo) : jugadores.length;
  });
  // Lo que se está mirando: una casilla (una hora) o una de las mejores franjas (varias horas).
  const [sel, setSel] = useState<{ fecha: string; desde: number; hasta: number } | null>(null);

  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)), [lunes]);
  const sinCargar = useMemo(
    () => jugadores.filter((j) => !bloqueos.some((b) => b.jugador_id === j.id)),
    [jugadores, bloqueos]
  );

  /** Quiénes no pueden en alguna de las horas de desde a hasta, en esa fecha. */
  function noPueden(fecha: string, desde: number, hasta: number) {
    return jugadores.filter((j) => {
      for (let h = desde; h < hasta; h++) {
        if (!puedeEnHora(j.modo, porJugador.get(j.id) ?? [], fecha, h)) return true;
      }
      return false;
    });
  }

  const grilla = useMemo(() => {
    const m = new Map<string, number>();
    for (const fecha of dias) {
      for (const h of HORAS) {
        const pueden = jugadores.filter((j) => puedeEnHora(j.modo, porJugador.get(j.id) ?? [], fecha, h));
        m.set(`${fecha}|${h}`, pueden.length);
      }
    }
    return m;
  }, [dias, jugadores, porJugador]);

  // Mejores franjas: horas seguidas que llegan a `necesarios` jugadores (las mismas casillas verdes
  // de la grilla). Se prefieren las de 2 horas o más; si no hay, se muestran las de 1 hora.
  const { mejores, soloUnaHora } = useMemo(() => {
    const todas: Franja[] = [];
    for (const fecha of dias) {
      if (fecha < hoy) continue;
      for (let i = 0; i < HORAS.length; i++) {
        const cuenta = (k: number) => grilla.get(`${fecha}|${HORAS[k]}`) ?? 0;
        // De hoy, solo las horas que vienen (como yaPaso).
        if ((fecha === hoy && HORAS[i] <= horaActual) || cuenta(i) < necesarios) continue;
        const desde = HORAS[i];
        let minimo = cuenta(i);
        let maximo = cuenta(i);
        while (i + 1 < HORAS.length && cuenta(i + 1) >= necesarios) {
          i++;
          minimo = Math.min(minimo, cuenta(i));
          maximo = Math.max(maximo, cuenta(i));
        }
        todas.push({ fecha, desde, hasta: HORAS[i] + 1, minimo, maximo });
      }
    }
    const largas = todas.filter((f) => f.hasta - f.desde >= 2);
    const elegidas = largas.length > 0 ? largas : todas;
    elegidas.sort((a, b) => b.minimo - a.minimo || b.hasta - b.desde - (a.hasta - a.desde));
    return { mejores: elegidas.slice(0, 4), soloUnaHora: largas.length === 0 && todas.length > 0 };
  }, [grilla, dias, necesarios, hoy, horaActual]);

  const total = jugadores.length;
  // El máximo de la semana (sin las horas que ya pasaron): esas casillas llevan la estrella.
  const valoresSemana = dias.flatMap((f) =>
    HORAS.filter((h) => !yaPaso(f, h)).map((h) => grilla.get(`${f}|${h}`) ?? 0)
  );
  const maximoSemana = Math.max(0, ...valoresSemana);
  const hayDiferencias = valoresSemana.some((v) => v !== maximoSemana);
  const detalleNo = sel ? noPueden(sel.fecha, sel.desde, sel.hasta) : [];
  const detalleSi = sel ? jugadores.filter((j) => !detalleNo.includes(j)) : [];

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="font-semibold text-white">Mejores horarios</p>
          <label className="flex items-center gap-2 text-xs whitespace-nowrap text-zinc-400">
            Mínimo de jugadores
            <span className="flex items-center rounded-lg border border-border bg-white/5">
              <button
                type="button"
                onClick={() => setNecesarios((n) => Math.max(2, n - 1))}
                className="px-2 py-1 text-white"
                aria-label="Menos jugadores"
              >
                −
              </button>
              <span className="w-6 text-center font-bold tabular-nums text-white">{necesarios}</span>
              <button
                type="button"
                onClick={() => setNecesarios((n) => Math.min(total, n + 1))}
                className="px-2 py-1 text-white"
                aria-label="Más jugadores"
              >
                +
              </button>
            </span>
          </label>
        </div>
        {mejores.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Esta semana no hay ningún horario con {necesarios} jugadores. Probá con otra semana o bajá el mínimo.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {soloUnaHora && (
              <li className="text-xs text-zinc-500">
                No hay franjas de 2 horas seguidas con {necesarios} jugadores; estas son de 1 hora.
              </li>
            )}
            {mejores.map((f) => (
              <li key={f.fecha + f.desde}>
                <button
                  type="button"
                  onClick={() => setSel({ fecha: f.fecha, desde: f.desde, hasta: f.hasta })}
                  className="flex w-full items-center justify-between rounded-xl border border-primary-500/20 bg-primary-500/5 px-3.5 py-2.5 text-left transition hover:bg-primary-500/10"
                >
                  <span>
                    <span className="block text-sm font-semibold text-white">{etiquetaDia(f.fecha)}</span>
                    <span className="text-xs text-zinc-400">
                      de {f.desde} a {f.hasta} hs
                    </span>
                  </span>
                  <span className="text-sm font-bold tabular-nums text-primary-400">
                    {f.minimo === f.maximo ? f.minimo : `${f.minimo}–${f.maximo}`} de {total}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setLunes((l) => sumarDias(l, -7))}
            disabled={lunes <= lunesDe(hoy)}
            aria-label="Semana anterior"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white disabled:opacity-30"
          >
            <IconChevronRight className="h-4 w-4 rotate-180" />
          </button>
          <p className="text-sm font-semibold text-white">
            {etiquetaDia(dias[0])} – {etiquetaDia(dias[6])}
          </p>
          <button
            type="button"
            onClick={() => setLunes((l) => sumarDias(l, 7))}
            aria-label="Semana siguiente"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <IconChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-[2rem_repeat(7,1fr)] gap-0.5 text-center">
          <span />
          {dias.map((f) => (
            <span key={f} className={`pb-1 text-[11px] font-bold ${f < hoy ? "text-zinc-700" : "text-zinc-400"}`}>
              {DIAS_CORTOS[new Date(f + "T00:00:00Z").getUTCDay()]}
              <span className="block text-[10px] font-medium text-zinc-600">{Number(f.slice(8, 10))}</span>
            </span>
          ))}
          {HORAS.map((h) => (
            <div key={h} className="contents">
              <span className="pr-1 text-right text-[10px] leading-6 tabular-nums text-zinc-500">{h}</span>
              {dias.map((f, d) => {
                const pueden = grilla.get(`${f}|${h}`) ?? 0;
                const pasado = yaPaso(f, h);
                // La casilla elegida, o todas las de la franja elegida.
                const activo = sel?.fecha === f && h >= sel.desde && h < sel.hasta;
                const franja = !!sel && sel.hasta - sel.desde > 1;
                const ok = pueden >= necesarios;
                // Mapa de calor: más verde cuantos más pueden; los que llegan al mínimo, fuertes.
                const proporcion = total > 0 ? pueden / total : 0;
                const alfa = ok ? 0.55 + proporcion * 0.45 : 0.04 + proporcion * 0.3;
                // La estrella: el mejor horario de la semana (si no son todos iguales).
                const mejor = !pasado && maximoSemana > 0 && pueden === maximoSemana && hayDiferencias;
                return (
                  <button
                    key={f}
                    type="button"
                    disabled={pasado}
                    onClick={() => setSel({ fecha: f, desde: h, hasta: h + 1 })}
                    aria-label={`${etiquetaDia(f)} ${h} hs: pueden ${pueden} de ${total}${mejor ? " (de los mejores horarios)" : ""}`}
                    className={`celda-aparece relative flex h-6 items-center justify-center rounded text-[10px] font-bold tabular-nums transition ${
                      activo ? `z-10 ring-2 ring-white ${franja ? "" : "scale-110"}` : ""
                    } ${pasado ? "text-transparent" : ok ? "text-[#04342C]" : "text-zinc-500"}`}
                    style={{
                      background: pasado ? "transparent" : `rgba(16, 185, 129, ${alfa.toFixed(2)})`,
                      "--i": d + HORAS.indexOf(h),
                    } as React.CSSProperties}
                  >
                    {!pasado && (mejor ? <span className="text-[11px] text-[#412402]">★</span> : pueden > 0 ? pueden : "")}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-500">
          <span className="flex items-center gap-1.5">
            {/* Escala del mapa de calor: de pocos a todos. */}
            <span className="flex overflow-hidden rounded-sm">
              {[0.06, 0.2, 0.34, 0.6, 0.8, 1].map((a) => (
                <span key={a} className="h-2.5 w-2.5" style={{ background: `rgba(16, 185, 129, ${a})` }} />
              ))}
            </span>
            De pocos a todos · fuerte = llegan a {necesarios}
          </span>
          <span className="flex items-center gap-1">
            <span className="text-gold-400">★</span> El mejor horario
          </span>
          <span>Tocá una casilla para ver quiénes pueden.</span>
        </div>
      </Card>

      {/* Quiénes pueden: en una hoja desde abajo, para no tener que bajar hasta el final de la grilla. */}
      <Hoja
        abierta={!!sel}
        onCerrar={() => setSel(null)}
        titulo={sel ? `${etiquetaDia(sel.fecha)} · de ${sel.desde} a ${sel.hasta} hs` : ""}
      >
        {sel && (
          <>
            <div>
              <p className="mb-1.5 text-xs font-semibold text-primary-400">
                {sel.hasta - sel.desde > 1 ? "Pueden todo ese rato" : "Pueden"} ({detalleSi.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {detalleSi.map((j) => (
                  <span key={j.id} className="rounded-full bg-primary-500/15 px-2.5 py-1 text-xs text-primary-400">
                    {j.apodo}
                    {sinCargar.includes(j) ? " ?" : ""}
                  </span>
                ))}
                {detalleSi.length === 0 && <span className="text-xs text-zinc-500">Nadie.</span>}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold text-danger-400">No pueden ({detalleNo.length})</p>
              <div className="flex flex-wrap gap-1.5">
                {detalleNo.map((j) => (
                  <span key={j.id} className="rounded-full bg-danger-500/15 px-2.5 py-1 text-xs text-danger-400">
                    {j.apodo}
                  </span>
                ))}
                {detalleNo.length === 0 && <span className="text-xs text-zinc-500">Nadie, todos pueden.</span>}
              </div>
            </div>
            {detalleSi.some((j) => sinCargar.includes(j)) && (
              <p className="text-[11px] text-zinc-500">
                Los marcados con “?” no cargaron su disponibilidad, así que no se sabe si pueden.
              </p>
            )}
            {esAdmin && (
              // El partido arranca en la primera hora: el formulario viene con la fecha y la hora puestas.
              <Link
                href={`/partidos/nuevo?fecha=${sel.fecha}&hora=${String(sel.desde).padStart(2, "0")}:00`}
                transitionTypes={["adelante"]}
                className={buttonClass("primary", "md", "w-full")}
              >
                <IconPlus className="h-4 w-4" />
                Armar partido a las {sel.desde} hs
              </Link>
            )}
          </>
        )}
      </Hoja>

      {sinCargar.length > 0 && (
        <Card className="flex flex-col gap-2 p-5">
          <p className="text-sm font-semibold text-white">
            Faltan cargar su disponibilidad ({sinCargar.length} de {total})
          </p>
          <p className="text-xs text-zinc-500">
            Si no eligieron marcar cuándo pueden, cuentan como que pueden en todo momento hasta que
            marquen cuándo no. Cuanta más gente lo cargue, más confiable es esta grilla.
          </p>
          {sinCargar.some((j) => j.id === yoId) && (
            <Link href="/perfil" className="text-sm font-semibold text-primary-400 hover:text-primary-300">
              Cargar la mía →
            </Link>
          )}
          <div className="flex flex-wrap gap-1.5">
            {sinCargar.map((j) => (
              <span key={j.id} className="rounded-full bg-white/5 px-2.5 py-1 text-xs text-zinc-300">
                {j.apodo}
              </span>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
