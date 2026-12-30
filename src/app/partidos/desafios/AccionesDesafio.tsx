import { cancelarDesafio, responderDesafio } from "@/lib/actions/desafios";
import { desvincularRival, tomarVersionRival } from "@/lib/actions/rival";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import { buttonClass } from "@/components/ui/Button";
import type { EstadoDesafio } from "@/lib/desafios";

/** Aceptar o rechazar un desafío recibido. */
export function ResponderDesafio({ desafioId, rival }: { desafioId: string; rival: string }) {
  return (
    <>
      <ActionForm action={responderDesafio} className="flex flex-col gap-1">
        <input type="hidden" name="desafio_id" value={desafioId} />
        <input type="hidden" name="acepta" value="true" />
        <SubmitButton size="sm" pendingText="Aceptando…">
          Aceptar
        </SubmitButton>
      </ActionForm>
      <ActionForm action={responderDesafio} className="flex flex-col gap-1">
        <input type="hidden" name="desafio_id" value={desafioId} />
        <input type="hidden" name="acepta" value="false" />
        <ConfirmSubmitButton
          confirmMessage={`¿Rechazar el desafío de ${rival}? Se les avisa a sus admins.`}
          confirmLabel="Rechazar"
          className={buttonClass("ghost", "sm")}
        >
          Rechazar
        </ConfirmSubmitButton>
      </ActionForm>
    </>
  );
}

/** "Tenían razón": en uno viejo sin verificar, tomar el resultado que cargó el rival. */
export function TenianRazon({
  desafioId,
  grupoId,
  rival,
  version,
}: {
  desafioId: string;
  grupoId: string;
  rival: string;
  /** El resultado del rival, visto desde este grupo. */
  version: { mios: number; suyos: number };
}) {
  return (
    <ActionForm action={tomarVersionRival} className="flex flex-col gap-1">
      <input type="hidden" name="desafio_id" value={desafioId} />
      <input type="hidden" name="grupo_id" value={grupoId} />
      <ConfirmSubmitButton
        confirmMessage={`${rival} dice que ustedes hicieron ${version.mios} y ellos ${version.suyos}. Si lo tomás, queda verificado con ese resultado para los dos.`}
        confirmLabel="Tomar ese resultado"
        confirmClassName="border border-border-strong bg-white/5 text-white hover:bg-white/10"
        className={buttonClass("secondary", "sm")}
      >
        Tenían razón: {version.mios} – {version.suyos}
      </ConfirmSubmitButton>
    </ActionForm>
  );
}

/** Separar un partido que se unió por el link para el rival (ver desvincular_rival, 0050). */
export function SepararRival({
  desafioId,
  grupoId,
  rival,
  vinculado,
}: {
  desafioId: string;
  grupoId: string;
  rival: string;
  /** Ya se había jugado cuando se unieron. */
  vinculado: boolean;
}) {
  return (
    <ActionForm action={desvincularRival} className="flex flex-col gap-1">
      <input type="hidden" name="desafio_id" value={desafioId} />
      <input type="hidden" name="grupo_id" value={grupoId} />
      <ConfirmSubmitButton
        confirmMessage={
          vinculado
            ? `¿Este partido no fue contra ${rival}? Se separa del historial de los dos y se les avisa.`
            : `¿El partido no es contra ${rival}? Tu partido sigue igual, con el nombre que le habías puesto, y a ellos se les saca.`
        }
        confirmLabel="Separar"
        className={buttonClass("ghost", "sm")}
      >
        No son ellos
      </ConfirmSubmitButton>
    </ActionForm>
  );
}

/** Retirar un desafío pendiente o cancelar uno aceptado (ver puedeCancelar). */
export function CancelarDesafio({
  desafioId,
  grupoId,
  rival,
  estado,
  botonClassName,
}: {
  desafioId: string;
  /** El grupo desde el que se cancela (el de la pantalla). */
  grupoId: string;
  rival: string;
  /** El estado que se ve en pantalla (si cambió mientras tanto, la base no cancela). */
  estado: EstadoDesafio;
  /** Para reemplazar el estilo del botón (en la página del partido va ancho, como Eliminar). */
  botonClassName?: string;
}) {
  // Pendiente: todavía no hay partido, se retira el desafío.
  const partidoArmado = estado !== "pendiente";
  return (
    <ActionForm action={cancelarDesafio} className="flex flex-col gap-1">
      <input type="hidden" name="desafio_id" value={desafioId} />
      <input type="hidden" name="grupo_id" value={grupoId} />
      <input type="hidden" name="estado" value={estado} />
      <ConfirmSubmitButton
        confirmMessage={
          partidoArmado
            ? `¿Cancelar el partido contra ${rival}? No se juega, y se les avisa a los convocados de los dos grupos.`
            : `¿Retirar el desafío a ${rival}?`
        }
        confirmLabel={partidoArmado ? "Cancelar partido" : "Retirar"}
        className={botonClassName ?? buttonClass("ghost", "sm", "!text-danger-400 hover:!text-danger-300")}
      >
        {partidoArmado ? "Cancelar partido" : "Retirar desafío"}
      </ConfirmSubmitButton>
    </ActionForm>
  );
}
