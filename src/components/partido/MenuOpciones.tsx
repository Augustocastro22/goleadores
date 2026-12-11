"use client";

import { useState, type ReactNode } from "react";
import { IconDots } from "@/components/icons";
import Hoja from "@/components/ui/Hoja";

/**
 * El botón "⋯" de arriba del partido: abre, desde abajo, lo que el admin hace
 * de vez en cuando (editar fecha, hora o lugar, cancelarlo, eliminarlo), para
 * que no ocupe lugar al pie de la pantalla.
 */
export default function MenuOpciones({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label={titulo}
        title={titulo}
        className="flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-border-strong bg-white/5 text-white transition hover:bg-white/10"
      >
        <IconDots className="h-4 w-4" />
      </button>
      <Hoja abierta={abierto} onCerrar={() => setAbierto(false)} titulo={titulo}>
        {children}
      </Hoja>
    </>
  );
}
