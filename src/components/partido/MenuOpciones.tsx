"use client";

import { useRef, type ReactNode } from "react";
import { IconClose, IconDots } from "@/components/icons";

/**
 * El botón "⋯" de arriba del partido: abre, desde abajo, lo que el admin hace
 * de vez en cuando (editar fecha, hora o lugar, cancelarlo, eliminarlo), para
 * que no ocupe lugar al pie de la pantalla.
 *
 * Es un <dialog>, como el de ConfirmSubmitButton: el cuadro de confirmar que
 * abre un botón de adentro se apila arriba de este.
 */
export default function MenuOpciones({ titulo, children }: { titulo: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const cerrar = () => ref.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        aria-label={titulo}
        title={titulo}
        className="flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-border-strong bg-white/5 text-white transition hover:bg-white/10"
      >
        <IconDots className="h-4 w-4" />
      </button>
      <dialog
        ref={ref}
        aria-label={titulo}
        // Tocar el fondo oscuro (fuera de la hoja) la cierra.
        onClick={(e) => e.target === ref.current && cerrar()}
        className="mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-b-0 border-border bg-surface p-0 text-left text-zinc-100 shadow-2xl shadow-black/60 backdrop:bg-black/60 backdrop:backdrop-blur-sm sm:mb-auto sm:rounded-3xl sm:border-b"
      >
        <div className="flex flex-col gap-4 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-white">{titulo}</p>
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/5 hover:text-white"
            >
              <IconClose className="h-5 w-5" />
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
