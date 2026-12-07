"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconClose } from "@/components/icons";
import { anton, serif } from "./fuentes";
import s from "./resumen.module.css";

export interface Tarjeta {
  id: string;
  /** Color de fondo (también el del marco mientras carga). */
  fondo: string;
  /** Color de las barras de progreso y la cruz: claro sobre fondos oscuros. */
  tinta: "clara" | "oscura";
  /** Cuánto dura antes de pasar sola (ms). La última no pasa sola, salvo que haya onFin. */
  duracion?: number;
  /** No pasa sola: espera un toque (la de cierre, con botones para compartir). */
  espera?: boolean;
  contenido: React.ReactNode;
}

const DURACION = 7000;
/** Más que esto apretado es pausa, no un toque. */
const TOQUE_MS = 350;

/**
 * Visor de historias a pantalla completa (en la compu, un marco 9:16 en el
 * centro): barras de progreso arriba, tocar a la derecha para avanzar y a la
 * izquierda para volver, mantener apretado para pausar, flechas del teclado.
 * Lo que tenga data-interactivo (botones de la tarjeta) no navega.
 */
export default function Historias({
  tarjetas,
  onCerrar,
  onFin,
  accion,
  inicial = 0,
  inactivo = false,
}: {
  tarjetas: Tarjeta[];
  onCerrar: () => void;
  /** Al pasar de la última: sigue con otras historias (el resumen del grupo). */
  onFin?: () => void;
  /** Un botón más arriba, al lado de la cruz (el de la música). */
  accion?: (tinta: Tarjeta["tinta"]) => React.ReactNode;
  /** En qué tarjeta arranca. */
  inicial?: number;
  /** Con algo abierto encima (la hoja de compartir): queda en pausa y no escucha el teclado. */
  inactivo?: boolean;
}) {
  const [actual, setActual] = useState(() => Math.min(Math.max(0, inicial), tarjetas.length - 1));
  const [pausado, setPausado] = useState(false);
  const apretado = useRef<{ desde: number; x: number } | null>(null);
  const tarjeta = tarjetas[actual];
  const ultima = actual === tarjetas.length - 1;

  const ir = useCallback(
    (paso: 1 | -1) => {
      if (paso === 1 && ultima && onFin) return onFin();
      setActual((i) => Math.min(tarjetas.length - 1, Math.max(0, i + paso)));
    },
    [tarjetas.length, ultima, onFin]
  );

  useEffect(() => {
    if (inactivo) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") ir(1);
      else if (e.key === "ArrowLeft") ir(-1);
      else if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [ir, onCerrar, inactivo]);

  // Mientras está abierto no se mueve la página de atrás.
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  function alApretar(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("[data-interactivo]")) return;
    apretado.current = { desde: Date.now(), x: e.clientX };
    setPausado(true);
  }

  function alSoltar(e: React.PointerEvent) {
    const toque = apretado.current;
    apretado.current = null;
    setPausado(false);
    if (!toque || Date.now() - toque.desde > TOQUE_MS) return;
    const marco = e.currentTarget.getBoundingClientRect();
    ir(toque.x - marco.left < marco.width * 0.3 ? -1 : 1);
  }

  const claro = tarjeta.tinta === "clara";
  return (
    <div
      className={`${anton.variable} ${serif.variable} fixed inset-0 z-[70] flex items-center justify-center bg-black`}
      role="dialog"
      aria-modal="true"
      aria-label="Resumen de temporada"
    >
      <div
        className={`${s.marco} ${pausado || inactivo ? s.pausado : ""} relative h-dvh w-full touch-none overflow-hidden select-none sm:h-[min(92dvh,880px)] sm:w-auto sm:aspect-[9/16] sm:rounded-[28px]`}
        style={{ background: tarjeta.fondo, transition: "background 400ms" }}
        onPointerDown={alApretar}
        onPointerUp={alSoltar}
        onPointerCancel={() => {
          apretado.current = null;
          setPausado(false);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* La tarjeta se monta de nuevo en cada paso, así sus animaciones arrancan otra vez. */}
        <div key={tarjeta.id} className={`${s.grano} absolute inset-0`}>
          {tarjeta.contenido}
        </div>

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex gap-1 px-3 pt-[max(env(safe-area-inset-top),12px)]">
          {tarjetas.map((t, i) => (
            <span key={t.id} className={`h-[3px] flex-1 overflow-hidden rounded-full ${claro ? "bg-white/30" : "bg-black/20"}`}>
              {i < actual && <span className={`block h-full w-full ${claro ? "bg-white" : "bg-black/80"}`} />}
              {i === actual && (
                <span
                  key={tarjeta.id}
                  className={`${s.progreso} block h-full w-full ${claro ? "bg-white" : "bg-black/80"}`}
                  style={{ "--dur": `${tarjeta.duracion ?? DURACION}ms` } as React.CSSProperties}
                  onAnimationEnd={() => {
                    if (!tarjeta.espera && (!ultima || onFin)) ir(1);
                  }}
                />
              )}
            </span>
          ))}
        </div>

        <div className="absolute right-2 top-[max(calc(env(safe-area-inset-top)+12px),24px)] z-10 flex items-center">
          {accion?.(tarjeta.tinta)}
          <button
            type="button"
            data-interactivo
            onClick={onCerrar}
            aria-label="Cerrar"
            className={`rounded-full p-2 ${claro ? "text-white/90 hover:bg-white/10" : "text-black/80 hover:bg-black/10"}`}
          >
            <IconClose className="h-6 w-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
