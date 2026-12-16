import Avatar from "@/components/ui/Avatar";
import LineasCancha from "@/components/cancha/LineasCancha";
import { armarSlots } from "@/lib/cancha";
import { EN_LA_CANCHA, EQUIPOS } from "./datos";

/** La tipografía de las cartas y de las imágenes para compartir (la variable la define la página). */
export const TITULO = "font-[family-name:var(--font-anton)] font-normal uppercase tracking-[0.005em]";

/** El pasto cortado en franjas, como en La cancha. */
export const PASTO = "repeating-linear-gradient(90deg, #1d7a3e 0 7rem, #18703a 7rem 14rem)";

/**
 * Un componente de la app puesto de muestra: se ve igual, pero no se toca ni
 * lo leen los lectores de pantalla (el texto de al lado ya dice qué es).
 */
export function Muestra({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div inert className={`select-none ${className}`}>
      {children}
    </div>
  );
}

/** Media cancha: en el celular con el arco abajo, en la computadora con el arco a la derecha. */
function LineasMediaCancha({ vertical }: { vertical: boolean }) {
  return (
    <svg
      viewBox={vertical ? "0 0 92 100" : "0 0 100 92"}
      className={`absolute inset-0 h-full w-full ${vertical ? "lg:hidden" : "hidden lg:block"}`}
      fill="none"
      stroke="rgba(255,255,255,0.6)"
      strokeWidth={0.5}
      aria-hidden
    >
      {/* Dibujada acostada; parada es la misma, con x e y cambiadas. */}
      <g transform={vertical ? "matrix(0 1 1 0 0 0)" : undefined}>
        <rect x="0.5" y="0.5" width="99" height="91" />
        <path d="M 0.5 33 A 13 13 0 0 1 0.5 59" />
        <rect x="76" y="20" width="23.5" height="52" />
        <rect x="91" y="32" width="8.5" height="28" />
        <path d="M 76 37 A 10 10 0 0 0 76 55" />
      </g>
    </svg>
  );
}

/** El equipo de la portada parado en la cancha: van apareciendo a medida que confirman. */
export function MediaCancha() {
  const confirmados = EN_LA_CANCHA.filter((p) => p.confirmo).length;
  return (
    <div
      role="img"
      aria-label={`Un equipo armado en la cancha: ${confirmados} de ${EN_LA_CANCHA.length} ya confirmaron que juegan`}
      className="relative mx-auto aspect-[92/100] w-full max-w-lg lg:max-w-none lg:aspect-[100/92]"
    >
      <LineasMediaCancha vertical />
      <LineasMediaCancha vertical={false} />
      {EN_LA_CANCHA.map(({ jugador, largo, ancho, confirmo }, i) => (
        <div
          key={jugador.id}
          className="absolute top-(--largo) left-(--ancho) w-max -translate-x-1/2 -translate-y-1/2 lg:top-(--ancho) lg:left-(--largo)"
          style={{ "--largo": `${largo}%`, "--ancho": `${ancho}%` } as React.CSSProperties}
        >
          <div className="icono-aparece flex flex-col items-center gap-1" style={{ "--i": i * 2 } as React.CSSProperties}>
            <span className={`relative rounded-full p-[3px] shadow-lg shadow-black/30 ${confirmo ? "bg-white" : "bg-white/35"}`}>
              <Avatar
                src={jugador.fotoUrl}
                alt={jugador.apodo}
                size={64}
                className={`ring-0 max-sm:!h-[54px] max-sm:!w-[54px] ${jugador.fotoUrl ? "" : "!bg-[#0f3d22] !bg-none text-white"}`}
              />
              <span
                className={`absolute -right-1 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-black ring-2 ring-[#18703a] ${
                  confirmo ? "bg-white text-[#14602f]" : "bg-gold-400 text-black"
                }`}
              >
                {confirmo ? "✓" : "?"}
              </span>
            </span>
            <span className="rounded-md bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">{jugador.apodo}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** La cancha con los dos equipos, como queda cuando juegan entre ellos. */
export function CanchaDosEquipos() {
  const lineas = [2, 2];
  const fichas = ([1, 2] as const).flatMap((equipo) =>
    armarSlots(lineas, equipo, equipo === 1 ? "abajo" : "arriba").map((slot, i) => ({
      slot,
      equipo,
      jugador: EQUIPOS[equipo - 1][i],
    }))
  );
  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl border border-white/10"
      style={{
        aspectRatio: "5 / 6.2",
        background: "repeating-linear-gradient(180deg, #1d7a3e 0 7.142857%, #18703a 7.142857% 14.285714%)",
      }}
    >
      <LineasCancha />
      {fichas.map(({ slot, equipo, jugador }) => (
        <div
          key={slot.id}
          className="absolute flex w-max -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
          style={{ left: `${slot.xPct}%`, top: `${slot.yPct}%` }}
        >
          <span className={`rounded-full p-[2.5px] shadow-lg shadow-black/40 ${equipo === 1 ? "bg-primary-400" : "bg-gold-400"}`}>
            <Avatar src={jugador.fotoUrl} alt={jugador.apodo} size={42} className={`ring-0 ${jugador.fotoUrl ? "" : "!bg-[#0f3d22] !bg-none text-white"}`} />
          </span>
          <span className="rounded-md bg-black/70 px-1.5 py-px text-[10px] font-semibold text-white">{jugador.apodo}</span>
        </div>
      ))}
    </div>
  );
}
