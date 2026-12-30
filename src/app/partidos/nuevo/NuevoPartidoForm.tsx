"use client";

import { useEffect, useMemo, useState } from "react";
import type { Bloqueo, Profile } from "@/lib/types";
import { bloqueaFecha } from "@/lib/disponibilidad";
import { createPartido, ocupadosEnFecha } from "@/lib/actions/partidos";
import AvisosConvocado, { type Ocupado } from "@/components/AvisosConvocado";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import HoraSelect from "@/components/HoraSelect";
import CanchaInput from "@/components/CanchaInput";
import Avatar from "@/components/ui/Avatar";
import { Input, Label } from "@/components/ui/Input";
import { IconGoal } from "@/components/icons";
import MarcadorEditable from "@/components/MarcadorEditable";
import RepartoGoles from "@/components/RepartoGoles";
import GolesInput from "@/components/GolesInput";
import VotacionPartidoFields, { type VotarEnPartido } from "@/components/VotacionPartidoFields";
import type { AppConfig } from "@/lib/config";
import EquipoPicker, { type EquipoElegido } from "./EquipoPicker";
import NombresEquipos from "@/components/NombresEquipos";
import { sortearEquipos } from "@/lib/sorteo";
import RivalInput, { type RivalElegido } from "@/components/rival/RivalInput";
import type { SugerenciaRival } from "@/lib/rivales-conocidos";

type Modo = "programar" | "jugado";

/**
 * Alta de un partido. Dos modos: programar uno que se va a jugar (se convoca
 * y se avisa) o cargar uno que ya se jugó (quiénes jugaron y los goles, todo
 * junto, sin convocatoria). El modo va en el campo "modo" (ver createPartido).
 */
export default function NuevoPartidoForm({
  jugadores,
  hoy,
  pideConfirmacion,
  canchas,
  config,
  bloqueos,
  fechaInicial,
  horaInicial,
  rivales,
  rivalInicial,
  lugarInicial,
  propuestaId,
  contraOtro,
}: {
  /** Contra quiénes ya jugaron, para elegirlos al escribir el rival. */
  rivales: SugerenciaRival[];
  /** Una revancha o la propuesta de un jugador: el rival ya puesto (nombre vacío si no). */
  rivalInicial: RivalElegido;
  lugarInicial?: string;
  /** La propuesta que se aprueba al crear el partido. */
  propuestaId?: string;
  /** Arranca contra otro equipo aunque el grupo juegue entre ellos. */
  contraOtro: boolean;
  /** El horario elegido en la Agenda, ya puesto al programar ("AAAA-MM-DD" y "HH:MM"). */
  fechaInicial?: string;
  horaInicial?: string;
  /** Lo que los jugadores dijeron que no pueden, para avisar al convocar. */
  bloqueos: Bloqueo[];
  jugadores: Profile[];
  /** Fecha de hoy en Argentina, para limitar el calendario según el modo. */
  hoy: string;
  pideConfirmacion: boolean;
  /** Las canchas del grupo, para elegir el lugar. */
  canchas: { nombre: string }[];
  /** Reglas del grupo: cómo juegan (y nombres de los equipos) y qué se vota si ya se jugó. */
  config: Pick<
    AppConfig,
    "vota_mvp" | "vota_peor" | "min_jugadores_votacion" | "modo_juego" | "nombre_equipo_1" | "nombre_equipo_2"
  >;
}) {
  const [modo, setModo] = useState<Modo>("programar");
  // Entre ellos (dos equipos del grupo) o contra otro equipo: lo que juega el
  // grupo normalmente, y cada partido puede ser la excepción.
  const [interno, setInterno] = useState(config.modo_juego === "entre_nosotros" && !contraOtro);
  const [equipos, setEquipos] = useState<Record<string, EquipoElegido>>({});
  const [rival, setRival] = useState(rivalInicial);
  // Entre ellos: los últimos nombres que usó el grupo, editables para este partido.
  const [nombresEquipos, setNombresEquipos] = useState<[string, string]>([
    config.nombre_equipo_1,
    config.nombre_equipo_2,
  ]);
  const [votar, setVotar] = useState<VotarEnPartido>({ mvp: true, peor: true });
  const jugado = modo === "jugado";
  // Entre ellos, al programar: convocar ahora y armar los equipos después (con los que confirmen).
  const [equiposDespues, setEquiposDespues] = useState(true);
  const sinEquipos = interno && !jugado && equiposDespues;
  // Fecha y hora del partido, para avisar a quién convocás que dijo que no puede (solo al programar).
  const [fecha, setFecha] = useState(fechaInicial ?? "");
  const [hora, setHora] = useState(horaInicial ?? "");
  // Los ocupados de otro grupo se piden por fecha; se usan solo si son de la fecha que está puesta.
  const [ocupadosCargados, setOcupadosCargados] = useState<{ fecha: string; lista: Ocupado[] }>({
    fecha: "",
    lista: [],
  });
  useEffect(() => {
    if (jugado || !fecha) return;
    let vigente = true;
    ocupadosEnFecha(fecha).then((lista) => vigente && setOcupadosCargados({ fecha, lista }));
    return () => {
      vigente = false;
    };
  }, [fecha, jugado]);
  const ocupados = useMemo(
    () => (!jugado && ocupadosCargados.fecha === fecha ? ocupadosCargados.lista : []),
    [jugado, fecha, ocupadosCargados]
  );
  const bloqueoPorJugador = useMemo(() => {
    const map = new Map<string, Bloqueo>();
    if (jugado || !fecha) return map;
    for (const b of bloqueos) {
      if (!map.has(b.jugador_id) && bloqueaFecha(b, fecha, hora || null)) map.set(b.jugador_id, b);
    }
    return map;
  }, [bloqueos, fecha, hora, jugado]);
  const ocupadoPorJugador = useMemo(() => new Map(ocupados.map((o) => [o.jugador_id, o])), [ocupados]);
  // Los goles de los jugadores suman más que el resultado (lo informa GolesFields).
  const [golesNoCierran, setGolesNoCierran] = useState(false);
  const nombres: [string, string] = interno
    ? [nombresEquipos[0].trim() || "Equipo 1", nombresEquipos[1].trim() || "Equipo 2"]
    : ["Nosotros", rival.nombre.trim() || "Rival"];

  function cambiarInterno(valor: boolean) {
    setInterno(valor);
    // Contra otro equipo nadie del grupo va al segundo: los que estaban ahí quedan sin marcar.
    if (!valor) setEquipos((prev) => Object.fromEntries(Object.entries(prev).map(([id, e]) => [id, e === "2" ? "" : e])));
  }

  return (
    <ActionForm action={createPartido} className="flex flex-col gap-4">
      <input type="hidden" name="modo" value={modo} />
      {propuestaId && <input type="hidden" name="propuesta_id" value={propuestaId} />}
      <input type="hidden" name="interno" value={interno ? "1" : "0"} />
      <input type="hidden" name="equipos_despues" value={sinEquipos ? "1" : "0"} />
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-white/5 p-1">
        {(
          [
            ["programar", "Programar"],
            ["jugado", "Ya se jugó"],
          ] as const
        ).map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            onClick={() => {
              setModo(valor);
              // El input de fecha se vacía al cambiar de modo (al programar vuelve la de la Agenda, si vino una).
              setFecha(valor === "programar" ? (fechaInicial ?? "") : "");
            }}
            aria-pressed={modo === valor}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
              modo === valor
                ? "bg-white/10 text-white shadow"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            {texto}
          </button>
        ))}
      </div>
      <p className="-mt-1 text-xs text-zinc-500">
        {jugado
          ? "Para cargar un partido que se olvidaron de cargar antes: marcá quiénes jugaron y los goles. No se manda convocatoria; al guardar les llega el resultado."
          : pideConfirmacion
            ? "A los convocados les llega un aviso para que confirmen si juegan."
            : "A los convocados les llega un aviso de que están convocados."}
      </p>

      <div className="flex gap-3">
        <Label className="min-w-0 flex-1">
          Fecha
          {/* El key la vacía al cambiar de modo: una fecha válida en uno no lo es en el otro. */}
          <Input
            key={modo}
            type="date"
            name="fecha"
            required
            defaultValue={jugado ? undefined : fechaInicial}
            onChange={(e) => setFecha(e.target.value)}
            {...(jugado ? { max: hoy } : { min: hoy })}
          />
        </Label>
        <Label className="w-28 shrink-0">
          Hora
          <HoraSelect defaultValue={horaInicial} onChange={setHora} />
        </Label>
      </div>
      <Label>
        Lugar
        <CanchaInput canchas={canchas} defaultValue={lugarInicial} required />
      </Label>
      {interno ? null : (
        <div className="flex flex-col gap-1.5">
          {/* El cambio de modo, discreto y en la misma línea: se ve antes de armar nada. */}
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="rival" className="text-sm font-medium text-zinc-300">
              Rival
            </label>
            <CambiarModo interno={interno} onCambiar={cambiarInterno} />
          </div>
          <RivalInput
            id="rival"
            valor={rival}
            onChange={setRival}
            sugerencias={rivales}
            placeholder={jugado ? "Contra quién jugaron" : "Contra quién juegan"}
            notaGrupo={
              jugado ? "Les avisamos para que confirmen el resultado." : "Les avisamos para que confirmen si juegan."
            }
          />
        </div>
      )}

      <div>
        {interno ? (
          // Entre ellos el "rival" es el segundo equipo (campo rival) y el primero va en nombre_equipo.
          <div className="mb-1">
            <NombresEquipos
              nombres={nombresEquipos}
              onChange={setNombresEquipos}
              accion={<CambiarModo interno={interno} onCambiar={cambiarInterno} />}
            />
          </div>
        ) : (
          <p className="mb-1 text-sm font-medium text-zinc-300">{jugado ? "Quiénes jugaron" : "Convocados"}</p>
        )}
        {interno && !jugado && (
          <div className="mb-2 grid grid-cols-2 gap-1 rounded-xl border border-border bg-white/5 p-1">
            {(
              [
                [true, "Equipos después"],
                [false, "Armar equipos ya"],
              ] as const
            ).map(([valor, texto]) => (
              <button
                key={texto}
                type="button"
                onClick={() => setEquiposDespues(valor)}
                aria-pressed={equiposDespues === valor}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  equiposDespues === valor ? "bg-white/10 text-white shadow" : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {texto}
              </button>
            ))}
          </div>
        )}
        <div className="mb-2 flex items-start justify-between gap-3">
          <p className="text-xs text-zinc-500">
            {interno
              ? jugado
                ? "Marcá en qué equipo jugó cada uno; los que no jugaron, dejalos sin marcar."
                : sinEquipos
                  ? "Marcá a quién convocás. Los equipos los armás (o sorteás) desde el partido, cuando sepas quiénes van."
                  : "Marcá a quién convocás y en qué equipo, o marcalos y sorteá."
              : jugado
                ? "Marcá quiénes jugaron."
                : "Marcá a quién convocás."}
          </p>
          {interno && !sinEquipos && (
            <button
              type="button"
              disabled={Object.values(equipos).filter(Boolean).length < 2}
              onClick={() =>
                setEquipos((prev) => ({
                  ...prev,
                  ...Object.fromEntries(
                    Object.entries(sortearEquipos(Object.keys(prev).filter((id) => prev[id]))).map(([id, e]) => [
                      id,
                      String(e) as EquipoElegido,
                    ])
                  ),
                }))
              }
              className="shrink-0 text-xs font-semibold text-gold-400 hover:text-gold-300 disabled:opacity-40"
            >
              Sortear
            </button>
          )}
        </div>
        <div className="flex flex-col gap-2">
          {jugadores.map((jugador) => (
            <div
              key={jugador.id}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-border bg-white/5 px-3.5 py-2.5"
            >
              {/* Al menos este ancho para el nombre: si los botones no entran al lado, bajan a otra línea. */}
              <div className="flex min-w-[7.5rem] flex-1 items-center gap-3">
                <Avatar src={jugador.foto_url} alt={jugador.apodo} size={28} />
                <div className="min-w-0">
                  <span className="block truncate text-sm text-zinc-200">
                    {jugador.nombre} {jugador.apellido}{" "}
                    <span className="text-zinc-500">({jugador.apodo})</span>
                  </span>
                  <AvisosConvocado
                    bloqueo={bloqueoPorJugador.get(jugador.id)}
                    ocupado={ocupadoPorJugador.get(jugador.id)}
                  />
                </div>
              </div>
              <EquipoPicker
                jugadorId={jugador.id}
                apodo={jugador.apodo}
                equipo={sinEquipos && equipos[jugador.id] ? "1" : (equipos[jugador.id] ?? "")}
                soloUno={!interno || sinEquipos}
                etiquetaSolo={jugado ? "Jugó" : pideConfirmacion ? "Convocado" : "Juega"}
                nombres={nombres}
                onChange={(equipo) =>
                  setEquipos((prev) => ({ ...prev, [jugador.id]: equipo }))
                }
              />
            </div>
          ))}
        </div>
      </div>

      {jugado && (
        <>
          <GolesFields
            jugadores={jugadores}
            equipos={equipos}
            nombres={nombres}
            interno={interno}
            onNoCierra={setGolesNoCierran}
          />
          <VotacionPartidoFields
            config={config}
            cantidadJugadores={Object.values(equipos).filter((e) => e === "1" || e === "2").length}
            value={votar}
            onChange={setVotar}
            reglasHref="/admin?tab=config"
          />
        </>
      )}

      <SubmitButton
        pendingText={jugado ? "Guardando..." : "Creando..."}
        className="mt-2"
        disabled={jugado && golesNoCierran}
      >
        {jugado ? "Guardar partido jugado" : "Crear partido"}
      </SubmitButton>
    </ActionForm>
  );
}

/**
 * Primero el resultado de cada equipo y después los goles de cada uno de los
 * que jugaron (campos "goles-<id>"). Lo que no se reparte entre jugadores son
 * los invitados no registrados de cada equipo: se calcula solo y va en
 * "goles_otros" y "goles_rival".
 */
function GolesFields({
  jugadores,
  equipos,
  nombres,
  interno,
  onNoCierra,
}: {
  jugadores: Profile[];
  equipos: Record<string, EquipoElegido>;
  /** Los nombres de los dos lados ("Nosotros" y el rival, o los dos equipos del grupo). */
  nombres: [string, string];
  /** Entre ellos: el segundo equipo también tiene jugadores del grupo. */
  interno: boolean;
  /** Avisa si los jugadores de algún equipo suman más goles que su resultado. */
  onNoCierra: (noCierra: boolean) => void;
}) {
  const [goles, setGoles] = useState<Record<string, number>>({});
  const [resultado1, setResultado1] = useState(0);
  const [resultado2, setResultado2] = useState(0);

  const delEquipo = (e: "1" | "2") => jugadores.filter((j) => equipos[j.id] === e);
  const deJugadores = (e: "1" | "2") => delEquipo(e).reduce((suma, j) => suma + (goles[j.id] ?? 0), 0);
  const suma1 = deJugadores("1");
  const suma2 = deJugadores("2");
  const noCierra = suma1 > resultado1 || suma2 > resultado2;

  useEffect(() => {
    onNoCierra(noCierra);
  }, [noCierra, onNoCierra]);

  const equipo = (e: "1" | "2", titulo: string, suma: number, resultado: number) => (
    <div>
      <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-white/5">
        <p className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-zinc-400">
          <IconGoal className={`h-4 w-4 ${e === "1" ? "text-primary-400" : "text-gold-400"}`} /> {titulo}
        </p>
        {delEquipo(e).map((j) => (
          <GolesRow
            key={j.id}
            name={`goles-${j.id}`}
            label={j.apodo}
            value={goles[j.id] ?? 0}
            onChange={(v) => setGoles((prev) => ({ ...prev, [j.id]: v }))}
          />
        ))}
        <div className="flex items-center justify-between gap-3 px-3.5 py-2">
          <span className="min-w-0 text-sm text-zinc-500">
            Otros <span className="block text-xs text-zinc-600">Invitados no registrados; no cuentan para la tabla</span>
          </span>
          <span className="text-lg font-bold tabular-nums text-zinc-300">{Math.max(0, resultado - suma)}</span>
        </div>
      </div>
      <RepartoGoles repartidos={suma} total={resultado} />
    </div>
  );

  return (
    <div>
      <p className="mb-2 text-sm font-medium text-zinc-300">Resultado y goles</p>
      <MarcadorEditable
        nosotros={nombres[0]}
        rival={nombres[1]}
        golesNosotros={resultado1}
        golesRival={resultado2}
        onChangeNosotros={setResultado1}
        onChangeRival={setResultado2}
        className="mb-4 mt-1"
      />
      {/* Lo que no se reparte entre jugadores: lo calcula el form y lo manda el servidor igual que antes. */}
      <input type="hidden" name="goles_otros" value={Math.max(0, resultado1 - suma1)} />
      <input type="hidden" name="goles_rival" value={Math.max(0, resultado2 - suma2)} />
      <div className="flex flex-col gap-3">
        {equipo("1", nombres[0], suma1, resultado1)}
        {/* Contra otro equipo no hay lista del segundo: su resultado son todos sus goles. */}
        {interno && equipo("2", nombres[1], suma2, resultado2)}
      </div>
    </div>
  );
}

function GolesRow({
  name,
  label,
  detalle,
  value,
  onChange,
}: {
  name: string;
  label: string;
  detalle?: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 px-3.5 py-2">
      <span className="min-w-0 text-sm text-zinc-200">
        <span className="block truncate">{label}</span>
        {detalle && <span className="block text-xs text-zinc-500">{detalle}</span>}
      </span>
      <GolesInput name={name} value={value} onChange={onChange} />
    </label>
  );
}

/** El link para que este partido sea la excepción: entre ellos en un grupo que juega contra otros, o al revés. */
function CambiarModo({ interno, onCambiar }: { interno: boolean; onCambiar: (interno: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onCambiar(!interno)}
      className="shrink-0 text-xs font-semibold text-primary-400 hover:text-primary-300"
    >
      {interno ? "¿Contra otro equipo?" : "¿Juegan entre ustedes?"}
    </button>
  );
}
