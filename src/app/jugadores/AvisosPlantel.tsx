"use client";

import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import { IconBell, IconShare } from "@/components/icons";

/**
 * Para el admin: cuántos del plantel reciben los avisos y un botón para
 * mandarles (por WhatsApp o donde sea) el link con los pasos para activarlos.
 */
export default function AvisosPlantel({
  sinAvisos,
  total,
  url,
}: {
  /** Apodos de los que no los tienen en ningún celular. */
  sinAvisos: string[];
  total: number;
  /** La página con los pasos (/avisos). */
  url: string;
}) {
  const con = total - sinAvisos.length;
  if (sinAvisos.length === 0) return null;

  const MOSTRAR = 3;
  const lista =
    sinAvisos.length <= MOSTRAR + 1
      ? unir(sinAvisos)
      : `${sinAvisos.slice(0, MOSTRAR).join(", ")} y ${sinAvisos.length - MOSTRAR} más`;

  async function mandar() {
    const texto =
      "Activen los avisos de Goleadores así se enteran cuando hay partido, cuando salen los equipos y cuando se abre la votación. Acá está cómo:";
    if (navigator.share) {
      try {
        await navigator.share({ text: `${texto} ${url}` });
      } catch {
        // Canceló: no pasa nada.
      }
      return;
    }
    // En la compu (sin el menú de compartir del celular), WhatsApp Web.
    window.open(`https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}`, "_blank", "noopener");
  }

  return (
    <Card className="entrada mb-5 flex flex-col gap-3 border-gold-500/30 bg-gold-500/5 p-4">
      <div className="flex items-center gap-2">
        <IconBell className="h-5 w-5 shrink-0 text-gold-400" />
        <p className="font-semibold text-white">
          {con} de {total} reciben avisos
        </p>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuenow={con}
        aria-valuemax={total}
        aria-label="Cuántos reciben avisos"
      >
        <div className="h-full rounded-full bg-gold-400" style={{ width: `${(con / total) * 100}%` }} />
      </div>
      <p className="text-sm text-zinc-400">
        Sin avisos: <span className="text-zinc-200">{lista}</span>. No les llega nada cuando los convocás.
      </p>
      <Button type="button" size="sm" onClick={mandar} className="self-start">
        <IconShare className="h-4 w-4" /> Mandar cómo activarlos
      </Button>
      <p className="text-[11px] text-zinc-600">Esto lo ves solo vos, porque sos admin.</p>
    </Card>
  );
}

function unir(nombres: string[]) {
  return nombres.length <= 1 ? nombres.join("") : `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`;
}
