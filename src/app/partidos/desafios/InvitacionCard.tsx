import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { formatearDiaPartido, partidoYaPaso } from "@/lib/confirmacion";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { cuandoSeJuega } from "@/lib/mensajes-rival";
import type { InvitacionRecibida } from "@/lib/rivales-conocidos";

/** Un partido al que otro grupo los invitó directo. Se responde en la página del partido (/rival/<codigo>). */
export default function InvitacionCard({ invitacion: i, grupoId }: { invitacion: InvitacionRecibida; grupoId: string }) {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        <GrupoLogo src={i.rival_logo_url} nombre={i.rival_nombre} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold break-words text-white">
            {i.jugado
              ? `${i.rival_nombre} cargó el resultado`
              : partidoYaPaso(i.fecha, i.hora)
                ? `¿Jugaron contra ${i.rival_nombre}?`
                : `${i.rival_nombre} quiere jugar contra ustedes`}
          </p>
          <p className="text-xs text-zinc-500">
            {i.jugado ? formatearDiaPartido(i.fecha) : cuandoSeJuega(i.fecha, i.hora)} · {i.lugar}
          </p>
        </div>
        {i.jugado && (
          <p className="shrink-0 text-right">
            <span className="block text-xs text-zinc-500">Ustedes – ellos</span>
            <span className="text-lg font-extrabold text-white tabular-nums">
              {i.mios} – {i.suyos}
            </span>
          </p>
        )}
      </div>
      <Link
        href={urlConGrupo(`/rival/${i.codigo}`, grupoId)}
        transitionTypes={["adelante"]}
        className={buttonClass("primary", "sm", "self-start")}
      >
        Responder
      </Link>
    </Card>
  );
}
