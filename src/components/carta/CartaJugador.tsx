import { anton } from "@/components/resumen/fuentes";
import type { Carta } from "@/lib/carta";
import { COLORES } from "./colores";
import s from "./carta.module.css";

const ANTON: React.CSSProperties = { fontFamily: "var(--font-anton)", letterSpacing: "0.01em" };

/**
 * La carta de jugador, al estilo de los juegos de fútbol: la media, la foto,
 * el apodo y (en la grande) los seis atributos. Las medidas van en cqw del
 * ancho de la carta, así se ve igual chica en el plantel y grande en el perfil.
 */
export default function CartaJugador({
  carta,
  apodo,
  fotoUrl,
  pie,
  mini = false,
  className = "",
}: {
  carta: Carta | null;
  apodo: string;
  fotoUrl: string | null;
  /** Debajo de la media, en renglones: el grupo y el año ("Martes FC
2026"). */
  pie?: string;
  /** La del plantel: sin atributos. */
  mini?: boolean;
  className?: string;
}) {
  const c = COLORES[carta?.nivel ?? "sin"];
  const nombre = apodo.toUpperCase();
  return (
    <div className={`${anton.variable} ${className}`} style={{ containerType: "inline-size" }}>
      <div className={`${s.forma} relative`} style={{ background: c.borde, padding: "1.8cqw", aspectRatio: mini ? "0.95" : "0.7" }}>
        <div
          className={`${s.forma} relative flex h-full flex-col overflow-hidden`}
          style={{ background: c.fondo, color: c.tinta, padding: mini ? "7cqw 7cqw 0" : "8cqw 8cqw 0" }}
        >
          <div className="flex" style={{ gap: "4cqw" }}>
            <div className="shrink-0" style={{ width: mini ? "28cqw" : "26cqw" }}>
              <p style={{ ...ANTON, fontSize: mini ? "21cqw" : "24cqw", lineHeight: 0.85 }}>{carta?.media ?? "–"}</p>
              {pie && !mini && (
                <p className="whitespace-pre-line font-mono font-semibold uppercase" style={{ fontSize: "4.2cqw", letterSpacing: "0.08em", marginTop: "2cqw", lineHeight: 1.3 }}>
                  {pie}
                </p>
              )}
              {mini && carta && (
                <p className="font-mono font-semibold uppercase" style={{ fontSize: "6cqw", letterSpacing: "0.05em", marginTop: "1.5cqw" }}>
                  {carta.partidos} PJ
                </p>
              )}
            </div>
            <div
              className="flex min-w-0 flex-1 items-center justify-center overflow-hidden"
              style={{ background: c.foto, borderRadius: "3cqw", height: mini ? "50cqw" : "50cqw" }}
            >
              {fotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fotoUrl} alt={apodo} draggable={false} className="h-full w-full object-cover" />
              ) : (
                <span style={{ ...ANTON, fontSize: "20cqw", opacity: 0.6 }}>{nombre.charAt(0)}</span>
              )}
            </div>
          </div>

          <p
            className="truncate text-center"
            style={{ ...ANTON, fontSize: nombre.length > 9 ? (mini ? "11cqw" : "11cqw") : mini ? "14cqw" : "13.5cqw", lineHeight: 1, marginTop: "4cqw" }}
          >
            {nombre}
          </p>

          {!mini && (
            <div
              className="grid grid-cols-2"
              style={{ columnGap: "6cqw", rowGap: "1.5cqw", marginTop: "3cqw", paddingTop: "3cqw", borderTop: `0.6cqw solid ${c.tinta}33` }}
            >
              {(carta?.atributos ?? []).map((a) => (
                <p key={a.clave} className="flex items-baseline" style={{ gap: "2.5cqw" }}>
                  <span style={{ ...ANTON, fontSize: "9cqw", lineHeight: 1.1, minWidth: "11cqw" }}>{carta?.media === null || a.valor === null ? "–" : a.valor}</span>
                  <span className="font-mono font-semibold" style={{ fontSize: "5cqw", letterSpacing: "0.06em" }}>
                    {a.clave}
                  </span>
                </p>
              ))}
            </div>
          )}
          {carta?.nivel === "oro" && <span className={s.brillo} />}
        </div>
      </div>
    </div>
  );
}
