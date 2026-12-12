"use client";

import type { ReactNode } from "react";
import Hoja from "@/components/ui/Hoja";
import type { PushSubscripcion } from "@/lib/push/use-push-subscription";
import PanelAvisos, { tituloAvisos } from "./PanelAvisos";

const botonSecundario = "px-3 py-1 text-sm font-semibold text-zinc-500 transition hover:text-zinc-300";

/** La hoja de abajo para activar los avisos. `intro` va arriba (por ejemplo, "Listo, estás anotado"). */
export default function HojaAvisos({
  abierta,
  onCerrar,
  onNoMostrarMas,
  push,
  intro,
}: {
  abierta: boolean;
  onCerrar: () => void;
  /** Si está, se ofrece "No mostrar más" al lado de "Ahora no". */
  onNoMostrarMas?: () => void;
  push: PushSubscripcion;
  intro?: ReactNode;
}) {
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo={tituloAvisos(push)}>
      {push.estado !== "activo" && intro}
      <PanelAvisos push={push} onListo={onCerrar} />
      {push.estado !== "activo" && (
        <div className="-mt-1 flex items-center justify-center gap-1">
          <button type="button" onClick={onCerrar} className={botonSecundario}>
            Ahora no
          </button>
          {onNoMostrarMas && (
            <>
              <span className="text-zinc-700" aria-hidden="true">
                ·
              </span>
              <button type="button" onClick={onNoMostrarMas} className={botonSecundario}>
                No mostrar más
              </button>
            </>
          )}
        </div>
      )}
    </Hoja>
  );
}
