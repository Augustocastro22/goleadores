import type { PersonaResumen } from "@/lib/resumen";
import s from "./resumen.module.css";

/** Las medidas van en cqw/cqh (del marco 9:16): se ve igual en el celu y en el marco de la compu. */
export const ANTON: React.CSSProperties = { fontFamily: "var(--font-anton)", letterSpacing: "0.005em" };
export const SERIF: React.CSSProperties = { fontFamily: "var(--font-serif-resumen)", fontStyle: "italic" };

/** Retardo de animación para una pieza (ver resumen.module.css). */
export function d(ms: number, extra?: React.CSSProperties): React.CSSProperties {
  return { "--d": `${ms}ms`, ...extra } as React.CSSProperties;
}

/** Título chico de arriba de cada tarjeta: "GOLES", "TU SOCIO". */
export function Kicker({ children, color, delay = 0 }: { children: React.ReactNode; color: string; delay?: number }) {
  return (
    <p
      className={`${s.entra} flex items-center gap-[2cqw] font-mono font-semibold uppercase`}
      style={d(delay, { color, fontSize: "3.1cqw", letterSpacing: "0.22em" })}
    >
      <span className="inline-block rounded-full" style={{ width: "2cqw", height: "2cqw", background: color }} />
      {children}
    </p>
  );
}

/** La cara de alguien: su foto o, sin foto, la inicial grande. */
export function Cara({
  persona,
  className = "",
  style,
  fondoInicial = "#1f2937",
  colorInicial = "#fff",
}: {
  persona: PersonaResumen;
  className?: string;
  style?: React.CSSProperties;
  fondoInicial?: string;
  colorInicial?: string;
}) {
  if (persona.fotoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={persona.fotoUrl} alt={persona.apodo} draggable={false} className={`object-cover ${className}`} style={style} />
    );
  }
  return (
    <span
      className={`flex items-center justify-center ${className}`}
      style={{ ...style, background: fondoInicial, color: colorInicial, ...ANTON }}
    >
      <span style={{ fontSize: "160%" }}>{persona.apodo[0]?.toUpperCase() ?? "?"}</span>
    </span>
  );
}

/**
 * Una figurita: marco blanco, foto, el apodo abajo en una banda de color y
 * una cinta pegada arriba. `ancho` en cqw.
 */
export function Figurita({
  persona,
  ancho,
  rotacion = -5,
  banda,
  tintaBanda = "#fff",
  detalle,
  className = "",
  style,
}: {
  persona: PersonaResumen;
  ancho: number;
  rotacion?: number;
  banda: string;
  tintaBanda?: string;
  detalle?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={className} style={{ width: `${ancho}cqw`, ...style }}>
      <div
        className="relative bg-[#fbf8f1] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)]"
        style={{ transform: `rotate(${rotacion}deg)`, padding: `${ancho * 0.045}cqw`, borderRadius: `${ancho * 0.05}cqw` }}
      >
        <span
          className="absolute left-1/2 top-0 bg-white/70 shadow-sm"
          style={{
            width: `${ancho * 0.38}cqw`,
            height: `${ancho * 0.11}cqw`,
            transform: "translate(-50%, -45%) rotate(-3deg)",
            backdropFilter: "blur(1px)",
          }}
        />
        <Cara
          persona={persona}
          className="block aspect-[4/5] w-full"
          style={{ borderRadius: `${ancho * 0.03}cqw` }}
          fondoInicial={banda}
          colorInicial={tintaBanda}
        />
        <div
          className="mt-[1.5%] flex items-baseline justify-between gap-2 px-[4%] py-[2.5%]"
          style={{ background: banda, color: tintaBanda, borderRadius: `${ancho * 0.025}cqw` }}
        >
          <span className="truncate uppercase" style={{ ...ANTON, fontSize: `${ancho * 0.13}cqw`, lineHeight: 1.05 }}>
            {persona.apodo}
          </span>
          {detalle && (
            <span className="shrink-0 font-mono font-bold" style={{ fontSize: `${ancho * 0.065}cqw` }}>
              {detalle}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/** Pelota (la misma del ícono de goles, rellena). `tam` en cqw. */
export function Pelota({ tam, color, fondo, className = "", style }: { tam: number; color: string; fondo: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={{ width: `${tam}cqw`, height: `${tam}cqw`, ...style }} aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill={fondo} stroke={color} strokeWidth="1.4" />
      <path d="M12 7.5 15.5 10l-1.2 4.2H9.7L8.5 10Z" fill={color} stroke={color} strokeWidth="1.2" strokeLinejoin="round" />
      <path
        d="M12 1.8v5.7M2.6 8.6 8.5 10M21.4 8.6 15.5 10M6.2 20.4l3.5-6.2M17.8 20.4l-3.5-6.2"
        stroke={color}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Rayos de sol que giran detrás de algo (MVP, escudo del grupo). */
export function Rayos({ color, className = "", style }: { color: string; className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={`${s.gira} pointer-events-none absolute rounded-full ${className}`}
      style={{
        background: `repeating-conic-gradient(${color} 0deg 7deg, transparent 7deg 18deg)`,
        maskImage: "radial-gradient(circle, black 18%, transparent 68%)",
        WebkitMaskImage: "radial-gradient(circle, black 18%, transparent 68%)",
        ...style,
      }}
    />
  );
}
