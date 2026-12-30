import Link from "next/link";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { Input, Label } from "@/components/ui/Input";
import HoraSelect from "@/components/HoraSelect";
import CanchaInput from "@/components/CanchaInput";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import { buttonClass } from "@/components/ui/Button";
import { fechaDesafio } from "@/lib/desafios";
import { urlConGrupo } from "@/lib/grupo-cookie";
import {
  aprobarPropuestaDesafio,
  rechazarPropuestaDesafio,
  retirarPropuestaDesafio,
} from "@/lib/actions/propuestas-desafio";

export interface PropuestaVista {
  id: string;
  autorId: string;
  autor: string;
  fecha: string;
  hora: string | null;
  lugar: string;
  /** Viene de un link de desafío: al aprobarla se manda el desafío. Si no, se arma el partido. */
  porLink: boolean;
  /** Null si el otro grupo renovó el link: ya no se puede mandar. */
  rival: { nombre: string; logoUrl: string | null } | null;
}

function Rival({ rival }: { rival: PropuestaVista["rival"] }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <GrupoLogo src={rival?.logoUrl ?? null} nombre={rival?.nombre ?? "?"} size={36} />
      <p className="truncate font-semibold text-white">{rival?.nombre ?? "Grupo que renovó su link"}</p>
    </div>
  );
}

/**
 * Las propuestas de partido pendientes: el admin las aprueba (armando el
 * partido, donde puede cambiar lo que quiera) o las rechaza; el jugador ve las suyas y
 * puede retirarlas.
 */
export default function PropuestasDesafio({
  propuestas,
  esAdmin,
  yoId,
  grupoId,
  hoy,
  canchas,
}: {
  propuestas: PropuestaVista[];
  esAdmin: boolean;
  yoId: string;
  grupoId: string;
  hoy: string;
  canchas: { nombre: string }[];
}) {
  if (propuestas.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold text-white">{esAdmin ? "Propuestas de jugadores" : "Tus propuestas"}</h2>
      <div className="flex flex-col gap-3">
        {propuestas.map((p) =>
          esAdmin ? (
            <Card key={p.id} className="p-4">
              <Rival rival={p.rival} />
              <p className="mt-2 text-xs text-zinc-500">
                {p.autorId === yoId ? "Lo propusiste vos" : `Lo propone ${p.autor}`}
                {p.porLink ? ". Podés cambiar la fecha, la hora o el lugar antes de mandarlo." : "."}
              </p>
              {!p.porLink ? (
                <>
                  <p className="mt-2 text-sm text-zinc-400">
                    {fechaDesafio(p.fecha, p.hora)} en {p.lugar}
                  </p>
                  <Link
                    href={urlConGrupo(`/partidos/nuevo?propuesta=${p.id}`, grupoId)}
                    transitionTypes={["adelante"]}
                    className={buttonClass("primary", "sm", "mt-3")}
                  >
                    Armar el partido
                  </Link>
                </>
              ) : p.rival ? (
                <ActionForm action={aprobarPropuestaDesafio} grupoId={grupoId} className="mt-3 flex flex-col gap-3">
                  <input type="hidden" name="propuesta_id" value={p.id} />
                  <div className="flex gap-3">
                    <Label className="flex-1">
                      Fecha
                      <Input type="date" name="fecha" required min={hoy} defaultValue={p.fecha} />
                    </Label>
                    <Label className="w-28 shrink-0">
                      Hora
                      <HoraSelect defaultValue={p.hora?.slice(0, 5) ?? ""} />
                    </Label>
                  </div>
                  <Label>
                    Lugar
                    <CanchaInput canchas={canchas} required defaultValue={p.lugar} />
                  </Label>
                  <SubmitButton pendingText="Mandando…" className="self-start">
                    Aprobar y mandar desafío
                  </SubmitButton>
                </ActionForm>
              ) : (
                <p className="mt-3 text-sm text-zinc-400">
                  El otro grupo renovó su link de desafío: esta propuesta ya no se puede mandar.
                </p>
              )}
              <ActionForm action={rechazarPropuestaDesafio} grupoId={grupoId} className="mt-2">
                <input type="hidden" name="propuesta_id" value={p.id} />
                <ConfirmSubmitButton
                  confirmMessage={`¿Rechazar la propuesta${p.autorId === yoId ? "" : ` de ${p.autor}`}? Le avisamos.`}
                  confirmLabel="Rechazar"
                  className={buttonClass("ghost", "sm", "!px-2 text-xs text-danger-400")}
                >
                  Rechazar
                </ConfirmSubmitButton>
              </ActionForm>
            </Card>
          ) : (
            <Card key={p.id} className="p-4">
              <Rival rival={p.rival} />
              <p className="mt-2 text-sm text-zinc-400">
                {fechaDesafio(p.fecha, p.hora)} en {p.lugar}
              </p>
              <p className="mt-1 text-xs text-zinc-500">Esperando que la apruebe un admin.</p>
              <ActionForm action={retirarPropuestaDesafio} grupoId={grupoId} className="mt-2">
                <input type="hidden" name="propuesta_id" value={p.id} />
                <ConfirmSubmitButton
                  confirmMessage="¿Retirar la propuesta?"
                  confirmLabel="Retirar"
                  className={buttonClass("ghost", "sm", "!px-2 text-xs")}
                >
                  Retirar
                </ConfirmSubmitButton>
              </ActionForm>
            </Card>
          )
        )}
      </div>
    </section>
  );
}
