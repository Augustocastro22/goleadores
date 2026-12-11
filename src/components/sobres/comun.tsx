"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import GrupoLogo from "@/components/ui/GrupoLogo";

/*
 * Lo que comparten los sobres de la votación: quién está en cada carta, los
 * colores, el recuerdo de cuáles ya se abrieron en este dispositivo, el sobre
 * de figuritas cerrado y la carta que gira hasta clavarse en el ganador.
 */

export interface GanadorSobre {
  id: string;
  apodo: string;
  nombre: string;
  apellido: string;
  fotoUrl: string | null;
  votos?: number;
}

/** Un sobre: el resultado de una categoría (mejor o peor jugador) de un partido. */
export interface DatosSobre {
  /** Identifica el sobre para acordarse de que ya se abrió (p. ej. `${partidoId}-mvp`). */
  id: string;
  titulo: string;
  peor?: boolean;
  ganadores: GanadorSobre[];
  /** Las caras que pasan por la ruleta: todos los que recibieron votos. */
  candidatos: GanadorSobre[];
}

/** Lo que va impreso en el sobre: el grupo y el día del partido. */
export interface PortadaSobre {
  grupo: string;
  logoUrl: string | null;
  /** "martes 6/10" */
  fecha: string;
}

/** Colores de cada sobre: dorado para el mejor, rojo para el peor (clases completas para Tailwind). */
export const TEMAS = {
  mvp: {
    etiqueta: "MVP",
    leyenda: "MEJOR JUGADOR",
    papel: "linear-gradient(160deg, #fef3c7 0%, #fbbf24 26%, #f59e0b 58%, #b45309 100%)",
    tinta: "text-amber-950",
    luz: "bg-gold-400",
    carta: "from-gold-400/35 via-gold-500/10 to-surface border-gold-400/50",
    anillo: "ring-2 ring-gold-400/70",
    texto: "text-gold-400",
    boton: "bg-gold-400 text-black",
    tira: "border-gold-400/35 bg-gold-400/[0.06]",
  },
  peor: {
    etiqueta: "PEOR",
    leyenda: "PEOR JUGADOR",
    papel: "linear-gradient(160deg, #ffe4e6 0%, #fb7185 26%, #e11d48 60%, #881337 100%)",
    tinta: "text-white",
    luz: "bg-danger-500",
    carta: "from-danger-500/35 via-danger-500/10 to-surface border-danger-400/50",
    anillo: "ring-2 ring-danger-400/70",
    texto: "text-danger-400",
    boton: "bg-danger-500 text-white",
    tira: "border-danger-400/35 bg-danger-500/[0.06]",
  },
} as const;
export type Tema = (typeof TEMAS)[keyof typeof TEMAS];
export const temaDe = (peor?: boolean): Tema => (peor ? TEMAS.peor : TEMAS.mvp);

/* ── Cuáles ya se abrieron en este dispositivo ─────────────────────────── */

const EVENTO = "sobre-abierto";
const clave = (id: string) => `sobre:${id}`;

export function yaAbierto(id: string): boolean {
  try {
    return localStorage.getItem(clave(id)) === "1";
  } catch {
    return false;
  }
}

export function marcarAbierto(id: string) {
  try {
    localStorage.setItem(clave(id), "1");
  } catch {
    // sin almacenamiento (ventana privada): se abre igual, solo no se acuerda
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function suscribir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

/** Si ya abrió ese sobre en este dispositivo (null en el servidor, donde no se sabe). */
export function useSobreAbierto(id: string): boolean | null {
  return useSyncExternalStore(
    suscribir,
    () => yaAbierto(id),
    () => null
  );
}

/* ── El sobre de figuritas cerrado ──────────────────────────────────────── */

/** Medidas del sobre grande (px); los otros tamaños son el mismo achicado. */
const ANCHO = 208;
const ALTO = 292;
/** Alto de la tira de arriba, la que se arranca. */
export const ALTO_TAPA = 46;
const ESCALA = { grande: 1, chico: 0.58, mini: 0.15 } as const;

/**
 * El sobre cerrado, como uno de figuritas: bordes dentados arriba y abajo, la
 * línea punteada por donde se rompe, el escudo del grupo y el día del
 * partido. `progreso` (0 a 1) despega la tira de arriba mientras se arrastra
 * el dedo por la línea; `roto` la arranca y deja caer el resto.
 */
export function SobreFiguritas({
  tema,
  portada,
  tamano = "grande",
  progreso = 0,
  roto = false,
}: {
  tema: Tema;
  portada: PortadaSobre;
  tamano?: keyof typeof ESCALA;
  progreso?: number;
  roto?: boolean;
}) {
  const escala = ESCALA[tamano];
  // El mismo degradé en las dos piezas, alineado como si fueran una sola.
  const papel = (y: number) => ({
    backgroundImage: tema.papel,
    backgroundSize: `${ANCHO}px ${ALTO}px`,
    backgroundPosition: `0 ${-y}px`,
  });
  return (
    <span className="relative block shrink-0" style={{ width: ANCHO * escala, height: ALTO * escala }} aria-hidden>
      <span
        className={`absolute top-0 left-0 block ${tema.tinta}`}
        style={{ width: ANCHO, height: ALTO, transform: `scale(${escala})`, transformOrigin: "top left" }}
      >
        {/* La tira de arriba: se despega con el dedo y sale volando al romperse. */}
        <span
          className="sobre-dentado-arriba absolute inset-x-0 top-0 block"
          style={{
            ...papel(0),
            height: ALTO_TAPA,
            transformOrigin: "100% 100%",
            transform: roto
              ? "translate(-70px, -150px) rotate(-38deg)"
              : `translateY(${-progreso * 5}px) rotate(${-progreso * 9}deg)`,
            opacity: roto ? 0 : 1,
            transition: roto
              ? "transform 520ms cubic-bezier(0.3, 0, 0.6, 1), opacity 520ms ease-in"
              : progreso === 0
                ? "transform 250ms var(--ease-entrada)"
                : "none",
          }}
        >
          <span className="absolute inset-x-0 bottom-2 text-center text-[9px] font-extrabold tracking-[0.3em] opacity-60">
            GOLEADORES
          </span>
        </span>

        {/* El cuerpo del sobre, con lo impreso. */}
        <span
          className="sobre-dentado-abajo absolute inset-x-0 bottom-0 flex flex-col items-center overflow-hidden"
          style={{
            ...papel(ALTO_TAPA),
            top: ALTO_TAPA,
            transform: roto ? "translateY(90px)" : "none",
            opacity: roto ? 0 : 1,
            transition: roto ? "transform 600ms cubic-bezier(0.5, 0, 0.75, 0) 180ms, opacity 420ms ease-in 360ms" : "none",
          }}
        >
          {/* La línea punteada por donde se rompe, y lo que ya se rasgó. */}
          <span className="absolute inset-x-0 top-0 block border-t-2 border-dashed border-current opacity-35" />
          <span
            className="absolute top-0 left-0 block h-[2px] bg-white shadow-[0_0_8px_2px_rgba(255,255,255,0.7)]"
            style={{ width: `${progreso * 100}%` }}
          />
          <span className="sobre-brillo pointer-events-none absolute inset-0 block" />
          <span className="mt-5 text-[46px] leading-none font-black tracking-[0.1em]">{tema.etiqueta}</span>
          <span className="mt-4 block rounded-[22px] bg-black/15 p-2.5">
            <GrupoLogo src={portada.logoUrl} nombre={portada.grupo} size={64} className="ring-0" />
          </span>
          <span className="mt-4 text-[11px] font-extrabold tracking-[0.28em]">{tema.leyenda}</span>
          <span className="mt-auto mb-5 flex flex-col items-center text-[10px] leading-tight font-semibold opacity-75">
            <span className="max-w-[170px] truncate">{portada.grupo}</span>
            <span>{portada.fecha}</span>
          </span>
        </span>
      </span>
    </span>
  );
}

/* ── La carta que gira hasta el ganador ─────────────────────────────────── */

/** Cuántas veces se muestra a cada votado antes de clavarse en el ganador (con más votados gira más rápido). */
const VECES_POR_JUGADOR = 2;
/** Aunque haya muy pocos votados, no menos pasos que estos (si no, no parece una ruleta). */
const PASOS_MINIMOS = 6;

/**
 * Las caras que pasan por la ruleta y cuánto espera cada una. Cada votado
 * aparece más o menos las mismas veces, nunca dos seguidas la misma cara, y la
 * última es siempre el ganador. Tarda `duracion` ms en total sean pocos o
 * muchos: con pocos votados cada cara se queda más, con muchos pasan rápido.
 * Arranca veloz y frena de a poco.
 */
function armarRuleta(pool: GanadorSobre[], ganador: GanadorSobre, duracion: number) {
  const votados = pool.some((c) => c.id === ganador.id) ? pool : [...pool, ganador];
  const pasos = Math.max(PASOS_MINIMOS, votados.length * VECES_POR_JUGADOR);
  const caras: GanadorSobre[] = [];
  const veces = new Map<string, number>();
  let anterior: GanadorSobre | null = null;
  for (let k = 0; k < pasos - 1; k++) {
    // El anteúltimo no es el ganador: así el último cambio es el que lo clava.
    let opciones = votados.filter((c) => c.id !== anterior?.id && !(k === pasos - 2 && c.id === ganador.id));
    if (opciones.length === 0) opciones = votados.filter((c) => c.id !== anterior?.id);
    if (opciones.length === 0) opciones = votados;
    // Entre los posibles, el que menos veces salió: así salen todos parejo.
    const menos = Math.min(...opciones.map((c) => veces.get(c.id) ?? 0));
    const candidatos = opciones.filter((c) => (veces.get(c.id) ?? 0) === menos);
    const elegida = candidatos[Math.floor(Math.random() * candidatos.length)];
    veces.set(elegida.id, (veces.get(elegida.id) ?? 0) + 1);
    caras.push(elegida);
    anterior = elegida;
  }
  caras.push(ganador);
  const pesos = caras.map((_, k) => 1 + 9 * (k / (pasos - 1)) ** 2);
  const suma = pesos.reduce((a, b) => a + b, 0);
  return { caras, demoras: pesos.map((p) => (p / suma) * duracion) };
}

function FotoCarta({ g }: { g: GanadorSobre }) {
  if (g.fotoUrl) {
    return (
      <Image
        src={g.fotoUrl}
        alt={g.apodo}
        width={240}
        height={240}
        unoptimized
        draggable={false}
        className="aspect-square w-full rounded-xl object-cover ring-1 ring-white/10 select-none"
      />
    );
  }
  return (
    <span className="flex aspect-square w-full items-center justify-center rounded-xl bg-gradient-to-br from-primary-400/30 to-primary-600/30 text-5xl font-extrabold text-primary-300 ring-1 ring-white/10">
      {g.apodo[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

/**
 * Una carta del sobre. Si `girar`, pasa por las caras de los que recibieron
 * votos hasta clavarse en el ganador; si no (ya lo había visto) sale directo.
 */
function Carta({
  ganador,
  pool,
  tema,
  ancho,
  rotacion,
  retraso,
  duracion,
  girar,
  revelado,
  onFin,
}: {
  ganador: GanadorSobre;
  pool: GanadorSobre[];
  tema: Tema;
  ancho: string;
  rotacion: number;
  retraso: number;
  duracion: number;
  girar: boolean;
  /** El sobre ya se dio por abierto (por ejemplo, al saltar): se muestra el ganador ya. */
  revelado: boolean;
  onFin?: () => void;
}) {
  const [cara, setCara] = useState<GanadorSobre>(pool[0] ?? ganador);
  const [hecho, setHecho] = useState(!girar);
  const [pop, setPop] = useState(false);

  useEffect(() => {
    if (!girar) return;
    const { caras, demoras } = armarRuleta(pool.length > 0 ? pool : [ganador], ganador, duracion);
    const timers: ReturnType<typeof setTimeout>[] = [];
    let t = retraso;
    caras.forEach((c, k) => {
      t += demoras[k];
      timers.push(
        setTimeout(() => {
          setCara(c);
          if (k === caras.length - 1) {
            setHecho(true);
            setPop(true);
            onFin?.();
          }
        }, t)
      );
    });
    return () => timers.forEach(clearTimeout);
    // Corre una sola vez, al salir la carta: lo que cambie después no reinicia la ruleta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const final = revelado || hecho;
  const g = final ? ganador : cara;

  return (
    <div className="carta-sale" style={{ width: ancho, rotate: `${rotacion}deg` }}>
      <div
        className={`${pop ? "carta-pop" : ""} flex flex-col items-center rounded-2xl border bg-gradient-to-b p-2 text-center shadow-lg shadow-black/40 transition-shadow ${tema.carta} ${
          final ? tema.anillo : ""
        }`}
      >
        <span className={`mb-1 text-[10px] font-extrabold tracking-widest ${tema.texto}`}>{tema.etiqueta}</span>
        <FotoCarta g={g} />
        <p className="mt-2 w-full truncate text-sm font-extrabold text-white">{g.apodo}</p>
        <p className="w-full truncate text-[11px] text-zinc-400">{final ? `${g.nombre} ${g.apellido}` : " "}</p>
        <p className={`mt-1 text-xs font-bold tabular-nums ${tema.texto}`}>
          {final && ganador.votos != null ? `${ganador.votos} ${ganador.votos === 1 ? "voto" : "votos"}` : " "}
        </p>
      </div>
    </div>
  );
}

/** Ancho de cada carta según cuántas hay (si empataron) y dónde se muestran. */
const ANCHOS = {
  grande: ["13rem", "9.5rem", "6.6rem"],
  normal: ["11rem", "8.5rem", "6rem"],
} as const;
const GIROS = [[0], [-3, 3], [-4, 0, 4]];

/**
 * Las cartas de un sobre, una por ganador (si empataron, hasta tres). Con
 * `girar`, cada una pasa por la ruleta y frenan de a una, de izquierda a
 * derecha; `onFin` avisa cuando frenó la última.
 */
export function Cartas({
  sobre,
  girar,
  revelado,
  grande = false,
  onFin,
}: {
  sobre: DatosSobre;
  girar: boolean;
  revelado: boolean;
  grande?: boolean;
  onFin?: () => void;
}) {
  const tema = temaDe(sobre.peor);
  const n = sobre.ganadores.length;
  const ancho = ANCHOS[grande ? "grande" : "normal"][Math.min(n, 3) - 1];
  const giros = GIROS[Math.min(n, 3) - 1];
  const [terminadas, setTerminadas] = useState(0);
  useEffect(() => {
    if (n > 0 && terminadas === n) onFin?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avisa una sola vez, al frenar la última
  }, [terminadas]);
  return (
    <div className="flex justify-center gap-2" style={{ perspective: 800 }}>
      {sobre.ganadores.map((g, i) => (
        <Carta
          key={g.id}
          ganador={g}
          pool={sobre.candidatos}
          tema={tema}
          ancho={ancho}
          rotacion={giros[i] ?? 0}
          retraso={i * 700}
          duracion={2300}
          girar={girar}
          revelado={revelado}
          onFin={() => setTerminadas((t) => t + 1)}
        />
      ))}
    </div>
  );
}
