"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import MarcadorEditable from "@/components/MarcadorEditable";
import SubmitButton from "@/components/SubmitButton";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { responderPartidoViejo } from "@/lib/actions/rival";
import { formatearDiaPartido } from "@/lib/confirmacion";
import type { PartidoPropio, PorConfirmar } from "@/lib/partidos-viejos";

/**
 * Los partidos ya jugados que otro grupo tiene anotados contra este: el admin
 * los confirma uno por uno (ver responder_partido_viejo, 0051).
 */
export default function PartidosPorConfirmar({
  partidos,
  grupo,
  propios,
}: {
  /** Todos del mismo rival. */
  partidos: PorConfirmar[];
  grupo: { id: string; nombre: string };
  /** Los que el grupo ya cargó esos días, por fecha: alguno puede ser el mismo. */
  propios: Record<string, PartidoPropio[]>;
}) {
  const { rival_nombre: rival, rival_logo_url: logo } = partidos[0];
  const nombres = [...new Set(partidos.map((p) => p.nos_dicen.trim()))].filter(
    (n) => n.toLowerCase() !== grupo.nombre.trim().toLowerCase()
  );
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 p-4">
        <GrupoLogo src={logo} nombre={rival} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold break-words text-white">
            {rival} tiene {partidos.length === 1 ? "un partido anotado" : `${partidos.length} partidos anotados`} contra
            ustedes. ¿Fueron ustedes?
          </p>
          {nombres.length > 0 && <p className="mt-0.5 text-xs text-zinc-500">Los tenían como {nombres.join(", ")}.</p>}
        </div>
      </div>
      <ul className="divide-y divide-border border-t border-border">
        {partidos.map((p) => (
          <li key={p.partido_id} className="p-4">
            <Partido partido={p} grupo={grupo} propios={propios[p.fecha] ?? []} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Partido({
  partido: p,
  grupo,
  propios,
}: {
  partido: PorConfirmar;
  grupo: { id: string; nombre: string };
  propios: PartidoPropio[];
}) {
  const [distinto, setDistinto] = useState(false);
  const [mios, setMios] = useState(p.mios);
  const [suyos, setSuyos] = useState(p.suyos);
  const [propioId, setPropioId] = useState("");
  const otroResultado = distinto && !propioId;
  const ocultos = (
    <>
      <input type="hidden" name="partido_id" value={p.partido_id} />
      <input type="hidden" name="grupo_id" value={grupo.id} />
      <input type="hidden" name="rival_id" value={p.rival_id} />
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">
            {formatearDiaPartido(p.fecha)}
            <span className="font-normal text-zinc-500"> de {p.fecha.slice(0, 4)}</span>
          </p>
          <p className="truncate text-xs text-zinc-500">{p.lugar}</p>
        </div>
        {!otroResultado && (
          <p className="shrink-0 text-right">
            <span className="block text-xs text-zinc-500">Ustedes – {p.rival_nombre}</span>
            <span className="text-lg font-extrabold text-white tabular-nums">
              {p.mios} – {p.suyos}
            </span>
          </p>
        )}
      </div>

      <ActionForm action={responderPartidoViejo} className="flex flex-col gap-3">
        {ocultos}
        <input type="hidden" name="fuimos" value="true" />
        <input type="hidden" name="visto_mios" value={p.mios} />
        <input type="hidden" name="visto_suyos" value={p.suyos} />
        <input type="hidden" name="goles_mios" value={otroResultado ? mios : p.mios} />
        <input type="hidden" name="goles_rival" value={otroResultado ? suyos : p.suyos} />
        {propios.length > 0 && (
          <label className="flex flex-col gap-1.5 text-sm text-zinc-300">
            Ese día ya tienen un partido cargado. ¿Es este?
            <select
              name="mi_partido_id"
              value={propioId}
              onChange={(e) => setPropioId(e.target.value)}
              className="w-full rounded-xl border border-border bg-zinc-900 px-3.5 py-2.5 text-base text-white outline-none focus:border-primary-400/60"
            >
              <option value="">No, es otro</option>
              {propios.map((o) => (
                <option key={o.id} value={o.id}>
                  Sí: {o.texto}
                </option>
              ))}
            </select>
          </label>
        )}
        {otroResultado && (
          <>
            <MarcadorEditable
              nosotros={grupo.nombre}
              rival={p.rival_nombre}
              golesNosotros={mios}
              golesRival={suyos}
              onChangeNosotros={setMios}
              onChangeRival={setSuyos}
              conAyuda={false}
            />
            <p className="text-xs text-zinc-500">
              Si no coincide, queda sin verificar y cada uno ve el suyo, hasta que uno le dé la razón al otro.
            </p>
          </>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <SubmitButton size="sm" pendingText="Guardando…">
            {propioId ? "Unir los dos partidos" : otroResultado ? "Guardar nuestro resultado" : "Sí, fue así"}
          </SubmitButton>
          {!propioId && (
            <button
              type="button"
              onClick={() => setDistinto(!distinto)}
              className="px-2 py-1.5 text-sm font-semibold text-primary-400 hover:text-primary-300"
            >
              {distinto ? "Volver" : "Fue otro resultado"}
            </button>
          )}
        </div>
      </ActionForm>
      {!distinto && !propioId && (
        <ActionForm action={responderPartidoViejo} className="-mt-1 flex flex-col gap-1">
          {ocultos}
          <input type="hidden" name="fuimos" value="false" />
          <SubmitButton size="sm" variant="ghost" pendingText="Guardando…" className="self-start !px-0">
            No fuimos nosotros
          </SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
