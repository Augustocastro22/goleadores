"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Card from "@/components/ui/Card";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import { IconGoal } from "@/components/icons";
import Marcador from "@/components/Marcador";
import GolesInput from "@/components/GolesInput";
import MarcadorEditable from "@/components/MarcadorEditable";
import RepartoGoles from "@/components/RepartoGoles";
import { guardarGolesPartido } from "@/lib/actions/partidos";
import { sugerirCorreccionGoles } from "@/lib/actions/sugerencias";
import VotacionPartidoFields, { type VotarEnPartido } from "@/components/VotacionPartidoFields";
import type { AppConfig } from "@/lib/config";
import { error, exito } from "@/lib/haptics";
import { lanzarConfetti } from "@/lib/confetti";
import { avisarResultadoGuardado } from "@/components/rival/resultado-guardado";

interface Jugador {
  jugadorId: string;
  nombre: string;
  apellido: string;
  apodo: string;
  fotoUrl: string | null;
  goles: number;
}

export default function GolesEditor({
  partidoId,
  rival,
  fecha,
  lugar,
  equipo1,
  equipo2,
  golesOtrosInit,
  golesRivalInit,
  isAdmin,
  jugado,
  marcadorDesafio,
  votacion,
  nosotros = "Nosotros",
  interno = false,
  sugerir,
  pasoJugaron,
  bloqueo,
}: {
  /**
   * La primera vez que el admin carga el resultado va en tres pasos: quiénes
   * jugaron (esto, armado en la página), el resultado y quién hizo los goles.
   */
  pasoJugaron?: ReactNode;
  /** Algo que falta antes de poder guardar (definir a los que no respondieron, armar los equipos). */
  bloqueo?: string | null;
  /**
   * Para un jugador que jugó (no admin), con el resultado cargado: puede
   * sugerir cómo deberían haber quedado los goles y el resultado. No cambia
   * nada: le llega al admin (ver actions/sugerencias.ts). `pendiente`: ya
   * mandó una que falta revisar.
   */
  sugerir?: { pendiente: boolean };
  /** El nombre del primer equipo: "Nosotros", o el del grupo cuando juegan entre ellos. */
  nosotros?: string;
  /** Entre ellos: los dos equipos son del grupo (si no, el segundo es un rival de afuera). */
  interno?: boolean;
  partidoId: string;
  rival: string;
  fecha: string;
  lugar: string;
  equipo1: Jugador[];
  equipo2: Jugador[];
  golesOtrosInit: number;
  golesRivalInit: number;
  isAdmin: boolean;
  /** Ya tiene goles cargados: se muestra para leer y el admin lo abre con "Editar goles". */
  jugado: boolean;
  /**
   * En un desafío el marcador sale del resultado del desafío (el acordado, o
   * la versión de este grupo): no se cargan los goles del rival ni "otros",
   * se calculan. null = todavía no hay resultado del desafío. Si después el
   * resultado cambia, la base recalcula "otros" y el rival
   * (aplicar_marcador_desafio); si los goles quedan de más se avisa acá.
   */
  marcadorDesafio?: {
    mios: number | null;
    rival: number | null;
    /** El otro grupo todavía no confirmó: mios/rival son la última propuesta de este grupo. */
    aConfirmar: boolean;
  };
  /** Solo la primera vez que se carga el resultado: el admin elige qué se vota (ver VotacionPartidoFields). */
  votacion?: {
    config: Pick<AppConfig, "vota_mvp" | "vota_peor" | "min_jugadores_votacion">;
    reglasHref: string;
  };
}) {
  const esDesafio = marcadorDesafio !== undefined;
  const router = useRouter();
  const [goles, setGoles] = useState<Record<string, number>>(() => {
    const inicial: Record<string, number> = {};
    for (const j of [...equipo1, ...equipo2]) inicial[j.jugadorId] = j.goles;
    return inicial;
  });
  // El resultado de cada equipo se carga primero; los goles de los jugadores se reparten adentro de él
  // y lo que no se reparte queda en "Otros" (invitados, que no cuentan para la tabla).
  const sumaEquipo = (lista: Jugador[]) => lista.reduce((total, j) => total + j.goles, 0);
  const [resultado1, setResultado1] = useState(() => golesOtrosInit + sumaEquipo(equipo1));
  const [resultado2, setResultado2] = useState(() => golesRivalInit + sumaEquipo(equipo2));
  // Lo último guardado: para saber si hay algo que guardar al editar un partido ya cargado.
  const [guardado, setGuardado] = useState(() => ({
    goles: JSON.stringify([...equipo1, ...equipo2].map((j) => [j.jugadorId, j.goles])),
    resultado1: golesOtrosInit + sumaEquipo(equipo1),
    resultado2: golesRivalInit + sumaEquipo(equipo2),
  }));
  const [votar, setVotar] = useState<VotarEnPartido>({ mvp: true, peor: true });
  const [editando, setEditando] = useState(isAdmin && !jugado);
  // Un jugador sugiriendo una corrección: los mismos controles que al editar, pero no se guarda.
  const [sugiriendo, setSugiriendo] = useState(false);
  const [comentario, setComentario] = useState("");
  const editable = editando || sugiriendo;
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const golesDeJugadores = useMemo(
    () => equipo1.reduce((total, j) => total + (goles[j.jugadorId] ?? 0), 0),
    [equipo1, goles]
  );
  const golesDeJugadores2 = useMemo(
    () => equipo2.reduce((total, j) => total + (goles[j.jugadorId] ?? 0), 0),
    [equipo2, goles]
  );
  // Lo que queda sin repartir va a "Otros"; si los jugadores suman de más, el resultado no cierra.
  const golesOtros = Math.max(0, resultado1 - golesDeJugadores);
  const golesRival = Math.max(0, resultado2 - golesDeJugadores2);
  const deMas1 = golesDeJugadores - resultado1;
  const deMas2 = golesDeJugadores2 - resultado2;
  const noCierra = !esDesafio && (deMas1 > 0 || deMas2 > 0);
  const golesEquipo1 = resultado1;
  const golesEquipo2 = resultado2;

  // En un desafío: lo que no suman los jugadores son "otros".
  const otrosDesafio =
    marcadorDesafio?.mios != null ? Math.max(0, marcadorDesafio.mios - golesDeJugadores) : 0;
  const golesDeMas = marcadorDesafio?.mios != null && golesDeJugadores > marcadorDesafio.mios;
  const esperandoResultado = esDesafio && marcadorDesafio.mios == null;

  // Leyendo, primero los que hicieron goles; editando, el orden de siempre.
  const ordenar = (lista: Jugador[]) =>
    editable ? lista : [...lista].sort((a, b) => (goles[b.jugadorId] ?? 0) - (goles[a.jugadorId] ?? 0));

  const golesActuales = JSON.stringify([...equipo1, ...equipo2].map((j) => [j.jugadorId, goles[j.jugadorId] ?? 0]));
  const sinCambios =
    jugado &&
    golesActuales === guardado.goles &&
    resultado1 === guardado.resultado1 &&
    resultado2 === guardado.resultado2;

  async function handleGuardar() {
    setSaving(true);
    setMessage(null);
    const result = await guardarGolesPartido({
      partidoId,
      goles: Object.entries(goles).map(([jugadorId, cantidad]) => ({ jugadorId, goles: cantidad })),
      golesOtros,
      golesRival,
      votar: votacion ? votar : undefined,
    });
    setSaving(false);
    if (result.error) {
      error();
      setMessage({ type: "error", text: result.error });
    } else {
      // La primera vez que se carga el resultado, si ganaron (o entre ellos, si no fue empate): festejo.
      const [mios, suyos] = esDesafio
        ? [marcadorDesafio?.mios ?? 0, marcadorDesafio?.rival ?? 0]
        : [resultado1, resultado2];
      if (!jugado && (interno ? mios !== suyos : mios > suyos)) lanzarConfetti();
      // Contra un equipo de afuera, se le ofrece mandárselo (MandarAlRival).
      if (!jugado && !interno && !esDesafio) avisarResultadoGuardado({ mios, suyos });
      exito();
      setMessage({ type: "ok", text: "Goles guardados." });
      setGuardado({ goles: golesActuales, resultado1, resultado2 });
      if (jugado) setEditando(false);
      router.refresh();
    }
  }

  /** Deja los goles como están cargados (sugerir no cambia nada del partido). */
  function volverAlGuardado() {
    const inicial: Record<string, number> = {};
    for (const [jugadorId, cantidad] of JSON.parse(guardado.goles) as [string, number][]) inicial[jugadorId] = cantidad;
    setGoles(inicial);
    setResultado1(guardado.resultado1);
    setResultado2(guardado.resultado2);
    setComentario("");
    setSugiriendo(false);
  }

  async function handleSugerir() {
    setSaving(true);
    setMessage(null);
    const result = await sugerirCorreccionGoles({
      partidoId,
      goles: Object.entries(goles).map(([jugadorId, cantidad]) => ({ jugadorId, goles: cantidad })),
      golesEquipo1: resultado1,
      golesEquipo2: resultado2,
      comentario,
    });
    setSaving(false);
    if (result.error) {
      error();
      setMessage({ type: "error", text: result.error });
    } else {
      exito();
      volverAlGuardado();
      setMessage({ type: "ok", text: "Listo: le llegó a los admins. Te avisamos cuando la revisen." });
      router.refresh();
    }
  }

  const filaEditable = (j: Jugador) => (
    <JugadorRow
      key={j.jugadorId}
      jugador={j}
      editable
      value={goles[j.jugadorId] ?? 0}
      onChange={(v) => setGoles((prev) => ({ ...prev, [j.jugadorId]: v }))}
    />
  );

  /**
   * Los jugadores de un equipo y la fila de "Otros". Leyendo: primero los que
   * hicieron goles, y los que no, todos juntos en una línea al final.
   */
  const filasEquipo = (lista: Jugador[], otros: ReactNode) => {
    if (editable) {
      return (
        <>
          {lista.map(filaEditable)}
          {otros}
        </>
      );
    }
    const conGoles = ordenar(lista).filter((j) => (goles[j.jugadorId] ?? 0) > 0);
    const sinGoles = lista.filter((j) => (goles[j.jugadorId] ?? 0) === 0);
    return (
      <>
        {conGoles.map((j) => (
          <JugadorRow key={j.jugadorId} jugador={j} editable={false} value={goles[j.jugadorId] ?? 0} onChange={() => {}} />
        ))}
        {otros}
        {sinGoles.length > 0 && (
          <p className="px-4 py-3 text-sm text-zinc-500">
            <span className="text-zinc-400">Sin goles:</span> {sinGoles.map((j) => j.apodo).join(", ")}
          </p>
        )}
      </>
    );
  };

  const avisoDesafio = (
    <>
      {esDesafio && marcadorDesafio.mios != null && !golesDeMas && otrosDesafio > 0 && isAdmin && (
        <p className="mt-2 text-sm text-gold-400">
          {otrosDesafio === 1 ? "Queda 1 gol" : `Quedan ${otrosDesafio} goles`} en Otros: si {otrosDesafio === 1 ? "lo hizo" : "los hizo"} alguien
          del grupo, cargáselo{otrosDesafio === 1 ? "" : "s"}.
        </p>
      )}
      {golesDeMas && (
        <p className="mt-2 text-sm text-danger-400">
          Suman {golesDeJugadores} goles, pero en el resultado del desafío hicieron {marcadorDesafio?.mios}.
          Corregilos para que cierren con el resultado.
        </p>
      )}
    </>
  );

  // La primera vez: en pasos, en una sola tarjeta (la fecha y el lugar ya están arriba, en la del partido).
  if (pasoJugaron !== undefined && isAdmin && !jugado) {
    const conLista1 = (esDesafio ? (marcadorDesafio.mios ?? 0) > 0 : resultado1 > 0) || golesDeJugadores > 0;
    const conLista2 =
      !esDesafio && (interno || equipo2.length > 0) && (resultado2 > 0 || golesDeJugadores2 > 0);
    return (
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-white">Cargar resultado</h2>
        <Card className="flex flex-col divide-y divide-border">
          <Paso n={1} titulo="¿Quiénes jugaron?">
            {pasoJugaron}
          </Paso>
          <Paso n={2} titulo="Resultado">
            {!esDesafio ? (
              <MarcadorEditable
                nosotros={nosotros}
                rival={rival}
                golesNosotros={resultado1}
                golesRival={resultado2}
                onChangeNosotros={setResultado1}
                onChangeRival={setResultado2}
                conAyuda={false}
              />
            ) : marcadorDesafio.mios != null && marcadorDesafio.rival != null ? (
              <Marcador golesNosotros={marcadorDesafio.mios} golesRival={marcadorDesafio.rival} rival={rival} />
            ) : (
              <p className="text-sm text-zinc-500">Todavía no hay resultado del desafío: cargalo arriba, en el desafío.</p>
            )}
          </Paso>
          <Paso n={3} titulo="¿Quién hizo los goles?">
            {conLista1 && (
              <div>
                {interno && <TituloEquipo>{nosotros}</TituloEquipo>}
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {equipo1.map(filaEditable)}
                  {esDesafio ? <OtrosDesafioRow value={otrosDesafio} /> : <OtrosRow mostrarSiempre value={golesOtros} />}
                </div>
                {!esDesafio && <RepartoGoles repartidos={golesDeJugadores} total={resultado1} />}
                {avisoDesafio}
              </div>
            )}
            {conLista2 && (
              <div>
                <TituloEquipo>{interno ? rival : `Goles de ${rival}`}</TituloEquipo>
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {equipo2.length === 0 && (
                    <p className="px-4 py-3 text-sm text-zinc-500">Ningún jugador del grupo jugó acá.</p>
                  )}
                  {equipo2.map(filaEditable)}
                  <OtrosRow mostrarSiempre value={golesRival} />
                </div>
                {equipo2.length > 0 && <RepartoGoles repartidos={golesDeJugadores2} total={resultado2} />}
              </div>
            )}
            {!conLista1 && !conLista2 && (
              <p className="text-sm text-zinc-500">
                {esperandoResultado
                  ? "Con el resultado del desafío, acá repartís los goles entre los que jugaron."
                  : "Cuando cargues el resultado, acá repartís los goles entre los que jugaron. Si terminó 0 a 0, guardalo así."}
              </p>
            )}
          </Paso>
          {votacion && !esperandoResultado && (
            <div className="p-4">
              <VotacionPartidoFields
                config={votacion.config}
                cantidadJugadores={equipo1.length + equipo2.length}
                value={votar}
                onChange={setVotar}
                reglasHref={votacion.reglasHref}
              />
            </div>
          )}
          <div className="flex flex-col gap-2 p-4">
            <Button
              type="button"
              onClick={handleGuardar}
              disabled={saving || esperandoResultado || golesDeMas || noCierra || !!bloqueo}
              className="w-full"
            >
              {saving ? "Guardando..." : "Guardar resultado"}
            </Button>
            {bloqueo && <p className="text-center text-sm text-gold-400">{bloqueo}</p>}
            {marcadorDesafio?.aConfirmar && marcadorDesafio.mios != null && (
              <p className="text-sm text-zinc-500">
                El otro grupo todavía no confirmó el resultado. Si cambia, revisá los goles.
              </p>
            )}
            {message && <Mensaje {...message} />}
          </div>
        </Card>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-6">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-zinc-500">
          <span className="truncate">{fecha}</span>
          <span className="truncate">{lugar}</span>
        </div>
        {!esDesafio ? (
          editable ? (
            <MarcadorEditable
              nosotros={nosotros}
              rival={rival}
              golesNosotros={resultado1}
              golesRival={resultado2}
              onChangeNosotros={setResultado1}
              onChangeRival={setResultado2}
              className="mt-4"
            />
          ) : (
            <Marcador golesNosotros={golesEquipo1} golesRival={golesEquipo2} nosotros={nosotros} rival={rival} className="mt-4" />
          )
        ) : marcadorDesafio.mios != null && marcadorDesafio.rival != null ? (
          <Marcador golesNosotros={marcadorDesafio.mios} golesRival={marcadorDesafio.rival} rival={rival} className="mt-4" />
        ) : (
          <p className="mt-4 text-center text-sm text-zinc-500">
            Todavía no hay resultado del desafío. Cuando se juegue, cargalo arriba y después los goles de cada uno.
          </p>
        )}
      </Card>

      <div>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-white">
          <IconGoal className="h-5 w-5 text-primary-400" /> Goles · {nosotros}
        </h2>
        <Card className="divide-y divide-border overflow-hidden py-1">
          {filasEquipo(
            equipo1,
            esDesafio ? (
              (editable || otrosDesafio > 0) && <OtrosDesafioRow value={otrosDesafio} />
            ) : (
              <OtrosRow mostrarSiempre={editable} value={golesOtros} />
            )
          )}
        </Card>
        {!esDesafio && editable && <RepartoGoles repartidos={golesDeJugadores} total={resultado1} />}
        {avisoDesafio}
      </div>

      {/* Contra un equipo de afuera (nadie del grupo en el Equipo 2) sus goles ya están en el
          marcador: la lista vacía solo se muestra para cargarlos. */}
      {!esDesafio && (interno || equipo2.length > 0) && (
        <div>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-white">
            <IconGoal className="h-5 w-5 text-gold-400" /> {interno ? `Goles · ${rival}` : `Goles de ${rival}`}
          </h2>
          <Card className="divide-y divide-border overflow-hidden py-1">
            {equipo2.length === 0 && interno && (
              <p className="px-4 py-3 text-sm text-zinc-500">Ningún jugador del grupo jugó acá.</p>
            )}
            {filasEquipo(equipo2, <OtrosRow mostrarSiempre={editable} value={golesRival} />)}
          </Card>
          {editable && equipo2.length > 0 && <RepartoGoles repartidos={golesDeJugadores2} total={resultado2} />}
        </div>
      )}

      {isAdmin && votacion && !esperandoResultado && (
        <VotacionPartidoFields
          config={votacion.config}
          cantidadJugadores={equipo1.length + equipo2.length}
          value={votar}
          onChange={setVotar}
          reglasHref={votacion.reglasHref}
        />
      )}

      {isAdmin && !editando && (
        <Button type="button" variant="secondary" onClick={() => setEditando(true)} className="w-full">
          Editar goles
        </Button>
      )}

      {isAdmin && editando && (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            onClick={handleGuardar}
            disabled={saving || esperandoResultado || golesDeMas || noCierra || sinCambios}
            className="w-full"
          >
            {saving ? "Guardando..." : "Guardar goles"}
          </Button>
          {marcadorDesafio?.aConfirmar && marcadorDesafio.mios != null && (
            <p className="text-sm text-zinc-500">
              El otro grupo todavía no confirmó el resultado. Si cambia, revisá los goles.
            </p>
          )}
          {message && <Mensaje {...message} />}
        </div>
      )}

      {!isAdmin && sugerir && !sugiriendo && (
        <div className="flex flex-col gap-2">
          {message?.type === "ok" ? (
            <Mensaje {...message} />
          ) : (
            sugerir.pendiente && (
              <p className="text-sm text-zinc-500">Mandaste una corrección: falta que la revise un admin.</p>
            )
          )}
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setMessage(null);
              setSugiriendo(true);
            }}
            className="w-full"
          >
            {sugerir.pendiente ? "Cambiar mi corrección" : "¿Algo mal cargado? Sugerí una corrección"}
          </Button>
        </div>
      )}

      {!isAdmin && sugerir && sugiriendo && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-zinc-400">
            Dejá los goles{esDesafio ? "" : " y el resultado"} como deberían haber quedado. No se cambia nada hasta que
            lo acepte un admin.
          </p>
          <textarea
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            maxLength={300}
            rows={2}
            placeholder="Si querés, contá qué pasó (opcional)"
            aria-label="Comentario para el admin"
            // Sin text-sm: con menos de 16px el iPhone hace zoom al escribir.
            className="w-full rounded-xl border border-border bg-white/5 px-3 py-2 text-white outline-none transition placeholder:text-zinc-500 focus:border-primary-400/60 focus:ring-2 focus:ring-primary-400/20"
          />
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={volverAlGuardado} disabled={saving} className="flex-1">
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleSugerir}
              disabled={saving || golesDeMas || noCierra || (sinCambios && !comentario.trim())}
              className="flex-1"
            >
              {saving ? "Enviando..." : "Enviar"}
            </Button>
          </div>
          {message && <Mensaje {...message} />}
        </div>
      )}
    </div>
  );
}

/** Un paso de la carga del resultado: el número, qué se hace, y abajo los controles. */
function Paso({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 p-4">
      <p className="flex items-center gap-2.5 text-sm font-semibold text-white">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-500/15 text-xs font-bold text-primary-400">
          {n}
        </span>
        {titulo}
      </p>
      {children}
    </div>
  );
}

function TituloEquipo({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-xs font-semibold tracking-wide text-zinc-500 uppercase">{children}</p>;
}

/** En un desafío, lo que los jugadores no suman del resultado acordado. */
function OtrosDesafioRow({ value }: { value: number }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="text-sm text-zinc-500">
        Otros <span className="text-zinc-600">(invitados, goles en contra: lo que falta para el resultado)</span>
      </span>
      <span className="text-lg font-bold tabular-nums text-white">{value}</span>
    </div>
  );
}

function Mensaje({ type, text }: { type: "ok" | "error"; text: string }) {
  return (
    <p
      className={`rounded-xl border px-3.5 py-2.5 text-sm ${
        type === "ok"
          ? "border-primary-500/20 bg-primary-500/10 text-primary-400"
          : "border-danger-500/20 bg-danger-500/10 text-danger-400"
      }`}
    >
      {text}
    </p>
  );
}

function JugadorRow({
  jugador,
  editable,
  value,
  onChange,
}: {
  jugador: Jugador;
  editable: boolean;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar src={jugador.fotoUrl} alt={jugador.apodo} size={32} />
        <span className="truncate text-sm text-zinc-200">
          {jugador.nombre} {jugador.apellido} <span className="text-zinc-500">({jugador.apodo})</span>
        </span>
      </div>
      {editable ? (
        <GolesInput value={value} onChange={onChange} etiqueta={`goles de ${jugador.apodo}`} />
      ) : (
        <GolesLectura goles={value} />
      )}
    </div>
  );
}

/** Los goles de alguien, para leer: una pelotita por gol (hasta 3) y el número; sin goles, apagado. */
function GolesLectura({ goles }: { goles: number }) {
  if (goles === 0) return <span className="text-lg font-bold tabular-nums text-zinc-700">0</span>;
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <span className="flex -space-x-1">
        {Array.from({ length: Math.min(goles, 3) }, (_, i) => (
          <IconGoal key={i} className="h-4 w-4 rounded-full bg-surface text-primary-400" />
        ))}
      </span>
      <span className="text-lg font-bold tabular-nums text-white">{goles}</span>
    </span>
  );
}

/** Los goles que no se repartieron entre jugadores: invitados o de alguien que no está cargado. Se calculan solos. */
function OtrosRow({ mostrarSiempre, value }: { mostrarSiempre: boolean; value: number }) {
  // Leyendo, sin goles de otros no hace falta la fila.
  if (!mostrarSiempre && value === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="text-sm text-zinc-500">
        Otros <span className="text-zinc-600">(invitados no registrados; no cuentan para la tabla)</span>
      </span>
      <GolesLectura goles={value} />
    </div>
  );
}
