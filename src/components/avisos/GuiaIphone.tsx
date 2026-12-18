import type { ReactNode } from "react";
import { IconChevronRight, IconShare } from "@/components/icons";
import type { NavegadorIOS } from "@/lib/push/use-push-subscription";

/**
 * Cómo agregar Goleadores al inicio del iPhone, paso a paso y con dibujitos de
 * los botones que hay que buscar: Apple solo manda notificaciones a las apps
 * web que están en la pantalla de inicio.
 */
export default function GuiaIphone({ navegador }: { navegador: NavegadorIOS }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-zinc-400">
        Apple solo manda avisos a las apps que están en tu pantalla de inicio. Se agrega una vez y listo.
      </p>

      {navegador === "otro" && (
        <p className="rounded-xl border border-gold-500/30 bg-gold-500/10 px-3 py-2 text-sm text-gold-400">
          Desde este navegador no se puede. Abrí esta página en <span className="font-semibold">Safari</span> y seguí
          estos pasos.
        </p>
      )}

      <ol className="flex flex-col gap-2.5">
        <Paso
          numero={1}
          titulo={navegador === "chrome" ? "Tocá Compartir, al lado de la dirección" : "Tocá Compartir"}
          ayuda={
            navegador === "chrome"
              ? "Es el cuadradito con la flecha para arriba, en la barra donde está la dirección."
              : "El cuadradito con la flecha para arriba. Con iOS 26 está adentro del botón ⋯: tocalo y después Compartir."
          }
          dibujo={navegador === "chrome" ? <BarraChrome /> : <BarraSafari />}
        />
        <Paso
          numero={2}
          titulo="Elegí Agregar a inicio"
          ayuda="Si no aparece, deslizá la lista para abajo. Si ves «Abrir como app web», dejalo prendido. Después tocá Agregar."
          dibujo={<FilaAgregar />}
        />
        <Paso
          numero={3}
          titulo="Abrí Goleadores desde el ícono nuevo"
          ayuda="Si te pide entrar de nuevo, es normal: entrá con tu misma cuenta. Ahí tocá Activar avisos."
          dibujo={<IconoApp />}
        />
      </ol>
    </div>
  );
}

export function Paso({ numero, titulo, ayuda, dibujo }: { numero: number; titulo: string; ayuda: string; dibujo: ReactNode }) {
  return (
    <li
      className="entrada flex gap-3 rounded-2xl border border-border bg-white/[0.03] p-3"
      style={{ "--i": numero } as React.CSSProperties}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-500 text-xs font-bold text-zinc-950">
        {numero}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <p className="text-sm font-semibold text-white">{titulo}</p>
          <p className="text-xs text-zinc-500">{ayuda}</p>
        </div>
        {dibujo}
      </div>
    </li>
  );
}

/** El botón a buscar, marcado con un aro que late (quieto si el celular pide menos movimiento). */
export function Marcado({ children }: { children: ReactNode }) {
  return (
    <span className="relative flex items-center justify-center text-sky-400">
      <span className="absolute -inset-1.5 rounded-full ring-2 ring-gold-400 motion-safe:animate-pulse" aria-hidden="true" />
      {children}
    </span>
  );
}

/** La barra de abajo de Safari, con Compartir marcado. */
function BarraSafari() {
  return (
    <div
      className="flex h-10 items-center justify-around rounded-xl bg-zinc-800/80 px-2 text-sky-400"
      aria-hidden="true"
    >
      <IconChevronRight className="h-4 w-4 rotate-180" />
      <IconChevronRight className="h-4 w-4 text-zinc-600" />
      <Marcado>
        <IconShare className="h-5 w-5" />
      </Marcado>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-4 w-4">
        <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5ZM13 4h5.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H13Z" strokeLinejoin="round" />
      </svg>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-4 w-4">
        <rect x="4" y="7" width="12" height="13" rx="2" />
        <path d="M8 4h10a2 2 0 0 1 2 2v10" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/** La barra de la dirección de Chrome en iPhone, con Compartir a la derecha. */
function BarraChrome() {
  return (
    <div className="flex h-10 items-center gap-2 rounded-xl bg-zinc-800/80 px-3" aria-hidden="true">
      <span className="min-w-0 flex-1 truncate rounded-full bg-zinc-700/70 px-3 py-1 text-xs text-zinc-400">
        goleadores…
      </span>
      <Marcado>
        <IconShare className="h-5 w-5" />
      </Marcado>
    </div>
  );
}

/** La fila "Agregar a inicio" de la lista de Compartir. */
function FilaAgregar() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl bg-zinc-800/80 text-sm" aria-hidden="true">
      <span className="flex items-center justify-between px-3 py-2 text-zinc-500">
        Copiar
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-4 w-4">
          <rect x="8" y="8" width="12" height="12" rx="2" />
          <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
        </svg>
      </span>
      <span className="flex items-center justify-between border-t border-white/5 bg-white/[0.06] px-3 py-2 font-semibold text-white ring-2 ring-inset ring-gold-400/70">
        Agregar a inicio
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-4 w-4">
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M12 8.5v7M8.5 12h7" strokeLinecap="round" />
        </svg>
      </span>
    </div>
  );
}

/** El ícono de Goleadores en la pantalla de inicio. */
function IconoApp() {
  return (
    <div className="flex items-center gap-3" aria-hidden="true">
      <span className="flex flex-col items-center gap-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-12 w-12 rounded-[14px] ring-2 ring-gold-400/70" />
        <span className="text-[10px] text-zinc-300">Goleadores</span>
      </span>
    </div>
  );
}
