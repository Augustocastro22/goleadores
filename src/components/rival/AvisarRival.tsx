import ActionForm from "@/components/ActionForm";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import SubmitButton from "@/components/SubmitButton";
import { buttonClass } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { avisarAlRival, retirarInvitacionRival } from "@/lib/actions/rival";
import type { EstadoConocido } from "@/lib/links-rival";

/**
 * Para el admin, en un partido contra un grupo de la app con el que ya jugaron:
 * avisarles directo (sin link), ver que falta que respondan, o que no pueden.
 */
export default function AvisarRival({
  partidoId,
  grupoId,
  jugado,
  conocido,
}: {
  partidoId: string;
  /** El grupo del partido. */
  grupoId: string;
  jugado: boolean;
  conocido: EstadoConocido;
}) {
  const { rival, estado, sePuedeRetirar } = conocido;
  const textos = {
    sin_avisar: {
      titulo: jugado ? `¿Fue contra ${rival.nombre}?` : `¿Es contra ${rival.nombre}?`,
      detalle: jugado
        ? "Ya están en la app: les avisamos para que confirmen el resultado, sin mandar ningún link."
        : "Ya están en la app: les avisamos para que lo confirmen, sin mandar ningún link.",
    },
    avisado: {
      titulo: jugado ? `${rival.nombre} todavía no confirmó el resultado` : `${rival.nombre} todavía no confirmó`,
      detalle: "Ya les avisamos a sus admins. Cuando respondan te llega una notificación.",
    },
    no_puede: {
      titulo: jugado ? `${rival.nombre} dice que no fueron ellos` : `${rival.nombre} no puede jugarlo`,
      detalle: jugado
        ? "El partido sigue en tu historial, sin confirmar."
        : "El partido sigue cargado. Cambiale la fecha y avisales de nuevo, o busquen otro rival.",
    },
  }[estado];

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <GrupoLogo src={rival.logoUrl} nombre={rival.nombre} size={40} />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold break-words text-white">{textos.titulo}</h2>
          <p className="mt-1 text-sm text-zinc-400">{textos.detalle}</p>
        </div>
      </div>
      {(estado === "sin_avisar" || (estado === "no_puede" && !jugado)) && (
        <ActionForm action={avisarAlRival} grupoId={grupoId} className="flex flex-col gap-1">
          <input type="hidden" name="partido_id" value={partidoId} />
          <input type="hidden" name="rival_grupo_id" value={rival.id} />
          <input type="hidden" name="jugado" value={String(jugado)} />
          <SubmitButton
            variant={estado === "sin_avisar" ? "primary" : "secondary"}
            pendingText="Avisando…"
            className="w-full"
          >
            {estado === "sin_avisar" ? "Sí, avisarles" : "Avisarles de nuevo"}
          </SubmitButton>
        </ActionForm>
      )}
      {estado === "avisado" && sePuedeRetirar && (
        <ActionForm action={retirarInvitacionRival} className="flex flex-col gap-1">
          <input type="hidden" name="partido_id" value={partidoId} />
          <ConfirmSubmitButton
            confirmMessage={`¿El partido no es contra ${rival.nombre}? Tu partido sigue igual, y a ellos se les saca la invitación.`}
            confirmLabel="No son ellos"
            className={buttonClass("ghost", "sm", "self-start !px-0")}
          >
            No son ellos
          </ConfirmSubmitButton>
        </ActionForm>
      )}
    </Card>
  );
}
