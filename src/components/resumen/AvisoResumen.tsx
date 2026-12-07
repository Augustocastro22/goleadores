"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconChevronRight, IconClose } from "@/components/icons";
import { anton } from "./fuentes";
import { C, foco } from "./paleta";
import { ANTON } from "./piezas";

/**
 * En Partidos, desde que sale hasta el 31 de enero: la entrada al resumen de
 * temporada. Se puede cerrar (no vuelve ese año, en ese celular).
 */
export default function AvisoResumen({ anio, vistaPrevia }: { anio: number; vistaPrevia: boolean }) {
  const clave = `resumen-cartel-cerrado:${anio}`;
  // Arranca oculto: hasta leer el storage no se sabe si lo cerró.
  const [oculto, setOculto] = useState(true);

  useEffect(() => {
    async function cargar() {
      try {
        setOculto(Boolean(localStorage.getItem(clave)));
      } catch {
        setOculto(false);
      }
    }
    cargar();
  }, [clave]);

  if (oculto) return null;

  function cerrar() {
    setOculto(true);
    try {
      localStorage.setItem(clave, String(Date.now()));
    } catch {
      // Sin storage se oculta hasta recargar.
    }
  }

  return (
    <div
      className={`${anton.variable} entrada relative mb-4 overflow-hidden rounded-2xl border border-primary-500/25`}
      style={{ background: `${foco(C.verde, 0.24)}, ${C.noche}` }}
    >
      <Link href="/resumen" className="flex items-center gap-4 py-3.5 pr-11 pl-4">
        <span className="shrink-0" style={{ ...ANTON, fontSize: 36, lineHeight: 0.9, color: C.verde }}>
          {anio}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-white">Tu temporada en Goleadores</span>
          <span className="block text-xs text-zinc-400">
            {vistaPrevia
              ? "Vista previa: todavía no salió para el resto."
              : "Tus números, tu socio y los premios del grupo."}
          </span>
        </span>
        <IconChevronRight className="h-5 w-5 shrink-0 text-primary-400" />
      </Link>
      <button
        type="button"
        onClick={cerrar}
        aria-label="Cerrar"
        className="absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/5 hover:text-white"
      >
        <IconClose className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
