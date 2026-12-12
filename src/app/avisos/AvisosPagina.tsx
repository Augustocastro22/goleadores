"use client";

import Card from "@/components/ui/Card";
import PanelAvisos, { tituloAvisos } from "@/components/avisos/PanelAvisos";
import GuiaIphone from "@/components/avisos/GuiaIphone";
import { usePushSubscription } from "@/lib/push/use-push-subscription";

export default function AvisosPagina({ conSesion }: { conSesion: boolean }) {
  const push = usePushSubscription();
  const { estado, plataforma } = push;

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4 p-5">
        <p className="font-semibold text-white">{tituloAvisos(push)}</p>
        <PanelAvisos push={push} conSesion={conSesion} />
      </Card>

      {/* Los pasos del otro celular, por si se abre el link en la compu o para ayudar a otro. */}
      {estado !== "cargando" && (
        <div className="flex flex-col gap-2">
          {plataforma !== "ios" && (
            <details className="group rounded-2xl border border-border bg-surface">
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-zinc-300 [&::-webkit-details-marker]:hidden">
                ¿Tenés iPhone? Mirá cómo es
              </summary>
              <div className="px-4 pb-4">
                <GuiaIphone navegador="safari" />
              </div>
            </details>
          )}
          {plataforma !== "android" && (
            <details className="group rounded-2xl border border-border bg-surface">
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-zinc-300 [&::-webkit-details-marker]:hidden">
                ¿Tenés Android? Mirá cómo es
              </summary>
              <ol className="flex list-decimal flex-col gap-1.5 px-4 pb-4 pl-9 text-sm text-zinc-400">
                <li>Abrí este link en Chrome (si estás en Instagram o en otra app, tocá ⋮ y Abrir en el navegador).</li>
                <li>
                  Entrá con tu cuenta y tocá <span className="font-semibold text-zinc-200">Activar avisos</span>.
                </li>
                <li>
                  En el cartel que aparece, tocá <span className="font-semibold text-zinc-200">Permitir</span>.
                </li>
              </ol>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
