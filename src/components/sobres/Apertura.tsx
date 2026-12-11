"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { lanzarConfetti } from "@/lib/confetti";
import { exito, tap } from "@/lib/haptics";
import { IconClose } from "@/components/icons";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { Cartas, SobreFiguritas, marcarAbierto, temaDe, type DatosSobre, type PortadaSobre } from "./comun";

type Fase = "cerrado" | "rompiendo" | "girando" | "abierto";

/** Qué parte del ancho del sobre hay que arrastrar para que se rompa al soltar. */
const UMBRAL = 0.55;
/** Lo que tarda en volar la tira y caer el sobre antes de que salgan las cartas. */
const MS_ROMPER = 650;
/** Lo que se queda la carta clavada antes de dar el sobre por abierto. */
const MS_FESTEJO = 900;
/** "Listo" aparece donde estaba "Saltar": un segundo toque apurado no tiene que cerrar todo. */
const MS_SIN_TOQUES = 400;

/**
 * Abrir los sobres a pantalla completa, de a uno: se rompe la tira de arriba
 * deslizando el dedo por la línea punteada (o tocándolo), el sobre cae, y la
 * carta pasa por las caras de los votados hasta clavarse en el ganador. Recién
 * ahí queda marcado como abierto en este dispositivo; si se cierra antes,
 * sigue sin abrir.
 */
export default function AperturaSobres({
  sobres,
  portada,
  onCerrar,
}: {
  sobres: DatosSobre[];
  portada: PortadaSobre;
  onCerrar: () => void;
}) {
  const [indice, setIndice] = useState(0);
  const cerrarRef = useRef(onCerrar);
  useEffect(() => {
    cerrarRef.current = onCerrar;
  });

  // Mientras está abierto, la página de atrás no se mueve, y Escape cierra.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const conEscape = (e: KeyboardEvent) => e.key === "Escape" && cerrarRef.current();
    window.addEventListener("keydown", conEscape);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener("keydown", conEscape);
    };
  }, []);

  const sobre = sobres[indice];
  if (!sobre) return null;
  const ultimo = indice === sobres.length - 1;

  return createPortal(
    <div
      className="fondo-aparece fixed inset-0 z-[60] flex flex-col bg-[#050607]/95 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={sobres.length > 1 ? "Sobres del último partido" : `Sobre: ${sobre.titulo}`}
    >
      <div className="flex items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <GrupoLogo src={portada.logoUrl} nombre={portada.grupo} size={32} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{portada.grupo}</p>
          <p className="text-xs text-zinc-400">Partido del {portada.fecha}</p>
        </div>
        {sobres.length > 1 && (
          <span className="text-xs font-semibold text-zinc-500 tabular-nums">
            {indice + 1} de {sobres.length}
          </span>
        )}
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/5 hover:text-white"
        >
          <IconClose className="h-5 w-5" />
        </button>
      </div>

      {/* Uno por vez: al pasar al siguiente arranca de cero, cerrado. */}
      <AbrirSobre
        key={sobre.id}
        sobre={sobre}
        portada={portada}
        ultimo={ultimo}
        onSiguiente={() => (ultimo ? onCerrar() : setIndice((i) => i + 1))}
      />
    </div>,
    document.body
  );
}

function AbrirSobre({
  sobre,
  portada,
  ultimo,
  onSiguiente,
}: {
  sobre: DatosSobre;
  portada: PortadaSobre;
  ultimo: boolean;
  onSiguiente: () => void;
}) {
  const tema = temaDe(sobre.peor);
  const [fase, setFase] = useState<Fase>("cerrado");
  const [progreso, setProgreso] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const arrastre = useRef<{ x0: number; ancho: number; movio: boolean; paso: boolean } | null>(null);
  /** El click que llega después de soltar un arrastre no tiene que volver a romperlo. */
  const ignorarClick = useRef(false);
  const abiertoEn = useRef(0);
  const sobreRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    sobreRef.current?.focus({ preventScroll: true });
    const pendientes = timers.current;
    return () => pendientes.forEach(clearTimeout);
  }, []);

  function despues(ms: number, hacer: () => void) {
    timers.current.push(setTimeout(hacer, ms));
  }

  function romper() {
    if (fase !== "cerrado") return;
    arrastre.current = null;
    setProgreso(1);
    setFase("rompiendo");
    tap();
    despues(MS_ROMPER, () => setFase("girando"));
  }

  function terminar() {
    if (fase === "abierto") return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    abiertoEn.current = Date.now();
    setFase("abierto");
    marcarAbierto(sobre.id);
  }

  function alFrenar() {
    // Si ya lo saltó, las cartas igual terminan de girar por detrás: sin festejo.
    if (fase !== "girando") return;
    // Festejo para el mejor (el peor, solo la vibración).
    if (!sobre.peor) lanzarConfetti({ paleta: "oro" });
    exito();
    despues(MS_FESTEJO, terminar);
  }

  function alApretar(e: PointerEvent<HTMLButtonElement>) {
    if (fase !== "cerrado") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arrastre.current = { x0: e.clientX, ancho: e.currentTarget.getBoundingClientRect().width, movio: false, paso: false };
  }

  function avance(a: { x0: number; ancho: number }, x: number) {
    return Math.min(1, Math.abs(x - a.x0) / (a.ancho * 0.85));
  }

  function alMover(e: PointerEvent<HTMLButtonElement>) {
    const a = arrastre.current;
    if (!a || fase !== "cerrado") return;
    if (Math.abs(e.clientX - a.x0) > 6) a.movio = true;
    const p = avance(a, e.clientX);
    // Una vibración cortita al pasar el punto en que ya se rompe.
    if (p >= UMBRAL && !a.paso) {
      a.paso = true;
      tap();
    }
    if (p >= 1) {
      ignorarClick.current = true;
      romper();
      return;
    }
    setProgreso(p);
  }

  /** Al soltar (o si el navegador se queda con el dedo): se rompe si pasó el umbral, si no vuelve. */
  function alSoltar(e: PointerEvent<HTMLButtonElement>) {
    const a = arrastre.current;
    arrastre.current = null;
    if (!a || !a.movio || fase !== "cerrado") return;
    ignorarClick.current = true;
    // Con la posición de este evento: el estado del último movimiento puede no haber llegado.
    if (avance(a, e.clientX) >= UMBRAL) romper();
    else setProgreso(0);
  }

  const cerrado = fase === "cerrado" || fase === "rompiendo";
  const empate = sobre.ganadores.length > 1;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {/* Cerrado ya lo dice el sobre; queda el lugar para que nada salte al abrirse. */}
      <p
        className={`text-xs font-extrabold tracking-[0.25em] uppercase ${tema.texto} ${cerrado ? "invisible" : "entrada"}`}
      >
        {fase === "abierto" && empate ? `Empate entre ${sobre.ganadores.length}` : sobre.titulo}
      </p>

      <div className="relative flex h-[21rem] w-full items-center justify-center">
        {/* Un resplandor del color del sobre, detrás. */}
        <span className={`pointer-events-none absolute h-60 w-60 rounded-full opacity-20 blur-3xl ${tema.luz}`} />
        {fase === "rompiendo" && (
          <span
            className={`sobre-luz pointer-events-none absolute top-1/4 h-40 w-40 rounded-full opacity-0 blur-2xl ${tema.luz}`}
            style={{ animationDelay: "60ms" }}
          />
        )}

        {cerrado ? (
          <button
            ref={sobreRef}
            type="button"
            onClick={() => {
              if (ignorarClick.current) {
                ignorarClick.current = false;
                return;
              }
              romper();
            }}
            onPointerDown={alApretar}
            onPointerMove={alMover}
            onPointerUp={alSoltar}
            onLostPointerCapture={alSoltar}
            onPointerCancel={() => {
              arrastre.current = null;
              setProgreso(0);
            }}
            disabled={fase !== "cerrado"}
            aria-label={`Abrir el sobre: ${sobre.titulo}`}
            className={`relative cursor-grab touch-none rounded-2xl outline-none select-none focus-visible:ring-2 focus-visible:ring-white/40 active:cursor-grabbing disabled:cursor-default ${
              fase === "cerrado" && progreso === 0 ? "sobre-flota" : ""
            }`}
          >
            <SobreFiguritas tema={tema} portada={portada} progreso={progreso} roto={fase === "rompiendo"} />
          </button>
        ) : (
          <Cartas sobre={sobre} grande girar={fase === "girando"} revelado={fase === "abierto"} onFin={alFrenar} />
        )}
      </div>

      <div className="flex h-24 flex-col items-center justify-start gap-2">
        {fase === "cerrado" ? (
          <>
            <p className={`flex items-center gap-2 text-sm font-semibold ${tema.texto}`}>
              <span className="sobre-indica inline-block" aria-hidden>
                →
              </span>
              Deslizá por la línea para romperlo
            </p>
            <p className="text-xs text-zinc-500">o tocalo</p>
          </>
        ) : fase === "abierto" ? (
          <button
            key="siguiente"
            type="button"
            onClick={() => Date.now() - abiertoEn.current > MS_SIN_TOQUES && onSiguiente()}
            className={`entrada rounded-xl px-6 py-2.5 text-sm font-bold transition active:scale-[0.98] ${tema.boton}`}
          >
            {ultimo ? "Listo" : "Siguiente sobre"}
          </button>
        ) : (
          <button
            key="saltar"
            type="button"
            onClick={terminar}
            className="text-sm text-zinc-500 transition hover:text-white"
          >
            Saltar
          </button>
        )}
      </div>
    </div>
  );
}
