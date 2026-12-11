"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconClose } from "@/components/icons";

/**
 * Una hoja que sube desde abajo (en la compu, un cuadro en el centro), con
 * título y cruz. Se cierra con la cruz, tocando el fondo oscuro o con Escape.
 *
 * Es un <dialog>, como el de ConfirmSubmitButton: el cuadro de confirmar que
 * abre un botón de adentro se apila arriba de esta.
 */
export default function Hoja({
  abierta,
  onCerrar,
  titulo,
  children,
}: {
  abierta: boolean;
  onCerrar: () => void;
  titulo: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierta && !dialogo.open) dialogo.showModal();
    if (!abierta && dialogo.open) dialogo.close();
  }, [abierta]);

  return (
    <dialog
      ref={ref}
      aria-label={typeof titulo === "string" ? titulo : undefined}
      // Escape, la cruz y el fondo terminan acá: el que la abrió se entera y la da por cerrada.
      onClose={onCerrar}
      // Tocar el fondo oscuro (fuera de la hoja) la cierra.
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="hoja-sube mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-b-0 border-border bg-surface p-0 text-left text-zinc-100 shadow-2xl shadow-black/60 backdrop:bg-black/60 backdrop:backdrop-blur-sm sm:mb-auto sm:rounded-3xl sm:border-b"
    >
      <div className="flex flex-col gap-4 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 text-sm font-semibold text-white">{titulo}</div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Cerrar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/5 hover:text-white"
          >
            <IconClose className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
