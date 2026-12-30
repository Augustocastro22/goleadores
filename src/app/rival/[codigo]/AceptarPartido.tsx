"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import CanchaInput from "@/components/CanchaInput";
import HoraSelect from "@/components/HoraSelect";
import MarcadorEditable from "@/components/MarcadorEditable";
import SubmitButton from "@/components/SubmitButton";
import { Input, Label } from "@/components/ui/Input";
import { aceptarInvitacionRival } from "@/lib/actions/rival";
import type { PartidoPropio } from "@/lib/partidos-viejos";

export interface GrupoQueAcepta {
  id: string;
  nombre: string;
  canchas: { nombre: string }[];
  mismoDia: PartidoPropio[];
}

const selectClass =
  "w-full rounded-xl border border-border bg-zinc-900 px-3.5 py-2.5 text-base text-white outline-none focus:border-primary-400/60";

/** Lo que completa el admin del rival para aceptar (acción aceptarInvitacionRival). */
export default function AceptarPartido({
  codigo,
  rival,
  fecha,
  hora,
  lugar,
  resultado,
  grupos,
  preseleccionadoId,
  hoy,
}: {
  codigo: string;
  /** El grupo que mandó el link. */
  rival: string;
  fecha: string;
  hora: string | null;
  lugar: string;
  /** El marcador visto desde quien acepta (null = no se cargó todavía). */
  resultado: { mios: number; suyos: number } | null;
  grupos: GrupoQueAcepta[];
  preseleccionadoId?: string;
  hoy: string;
}) {
  const [grupoId, setGrupoId] = useState(preseleccionadoId ?? grupos[0]?.id ?? "");
  const grupo = grupos.find((g) => g.id === grupoId) ?? grupos[0];
  const [miPartidoId, setMiPartidoId] = useState("");
  const yaCargado = grupo.mismoDia.some((p) => p.id === miPartidoId) ? miPartidoId : "";
  // "distinto": con resultado, fue otro; sin resultado, no pueden ese día.
  const [distinto, setDistinto] = useState(false);
  const [mios, setMios] = useState(resultado?.mios ?? 0);
  const [suyos, setSuyos] = useState(resultado?.suyos ?? 0);

  return (
    <ActionForm action={aceptarInvitacionRival} className="flex flex-col gap-4">
      <input type="hidden" name="codigo" value={codigo} />
      <input type="hidden" name="grupo_id" value={grupo.id} />
      {/* Los que está viendo: si cambiaron mientras tanto, la base no lo acepta. */}
      <input type="hidden" name="fecha" value={fecha} />
      <input type="hidden" name="hora" value={hora ?? ""} />
      <input type="hidden" name="lugar" value={lugar} />
      <input type="hidden" name="mi_partido_id" value={yaCargado} />

      {grupos.length > 1 ? (
        <Label>
          ¿Con qué grupo?
          <select value={grupo.id} onChange={(e) => setGrupoId(e.target.value)} className={selectClass}>
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </select>
        </Label>
      ) : (
        <p className="text-center text-sm text-zinc-400">
          Aceptan como <span className="font-semibold text-white">{grupo.nombre}</span>
        </p>
      )}

      {grupo.mismoDia.length > 0 && (
        <Label>
          Ese día ya tienen un partido cargado. ¿Es este?
          <select value={yaCargado} onChange={(e) => setMiPartidoId(e.target.value)} className={selectClass}>
            <option value="">No, es otro</option>
            {grupo.mismoDia.map((p) => (
              <option key={p.id} value={p.id}>
                Sí: {p.texto}
              </option>
            ))}
          </select>
        </Label>
      )}

      {resultado ? (
        <>
          {/* Con uno ya cargado, su resultado es el que vale para ellos. */}
          {!yaCargado && distinto && (
            <MarcadorEditable
              nosotros={grupo.nombre}
              rival={rival}
              golesNosotros={mios}
              golesRival={suyos}
              onChangeNosotros={setMios}
              onChangeRival={setSuyos}
              conAyuda={false}
            />
          )}
          <input type="hidden" name="goles_mios" value={distinto ? mios : resultado.mios} />
          <input type="hidden" name="goles_rival" value={distinto ? suyos : resultado.suyos} />
          <SubmitButton pendingText="Guardando…" className="w-full">
            {yaCargado ? "Unir los dos partidos" : distinto ? "Guardar nuestro resultado" : "Sí, fue así"}
          </SubmitButton>
          {!yaCargado && (
            <BotonTexto onClick={() => setDistinto(!distinto)}>
              {distinto ? "Volver" : "No, fue otro resultado"}
            </BotonTexto>
          )}
          <p className="text-center text-xs text-zinc-500">
            {distinto && !yaCargado
              ? `Si no coincide con el de ${rival}, queda sin verificar y cada uno ve el suyo.`
              : "Si coinciden, queda verificado en el historial de los dos."}
          </p>
        </>
      ) : (
        <>
          {distinto && (
            <div className="flex flex-col gap-3">
              <div className="flex gap-3">
                <Label className="min-w-0 flex-1">
                  Fecha
                  <Input type="date" name="otra_fecha" required min={hoy} />
                </Label>
                <Label className="w-28 shrink-0">
                  Hora
                  <HoraSelect name="otra_hora" defaultValue={hora?.slice(0, 5) ?? ""} />
                </Label>
              </div>
              <Label>
                Lugar
                <CanchaInput name="otro_lugar" canchas={grupo.canchas} defaultValue={lugar} required />
              </Label>
            </div>
          )}
          <SubmitButton pendingText="Aceptando…" className="w-full">
            {distinto ? "Aceptar y proponer esa fecha" : "Aceptar el partido"}
          </SubmitButton>
          <BotonTexto onClick={() => setDistinto(!distinto)}>
            {distinto ? "Volver" : "Jugamos, pero otro día"}
          </BotonTexto>
          <p className="text-center text-xs text-zinc-500">
            {distinto
              ? `Hasta que ${rival} la acepte, vale la fecha original.`
              : "Queda en Partidos, y cada equipo convoca a los suyos."}
          </p>
        </>
      )}
    </ActionForm>
  );
}

function BotonTexto({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-my-1 py-1 text-center text-sm font-semibold text-primary-400 hover:text-primary-300"
    >
      {children}
    </button>
  );
}
