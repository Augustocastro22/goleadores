import { NOMBRE_ATRIBUTO, type Carta } from "@/lib/carta";
import { COLORES } from "./colores";

/** El centro del radar: los atributos arrancan en 40, así que 30 no queda pegado al centro. */
const BASE = 30;
const TOPE = 99;
const ANILLOS = [50, 70, 90];

/**
 * Los atributos de la carta como un polígono: de un vistazo se ve si es
 * goleador, si no falta nunca o si lo votan MVP. Sin media (menos de 3
 * partidos) no se dibuja. Los que no aplican en el grupo (MVP o CON si no se
 * vota) no llevan eje: un grupo que solo vota al MVP ve un pentágono, no un
 * hexágono con un hueco en el centro.
 */
export default function RadarAtributos({ carta }: { carta: Carta }) {
  if (carta.media === null) return null;
  const atributos = carta.atributos.flatMap((a) => (a.valor === null ? [] : [{ ...a, valor: a.valor }]));
  if (atributos.length < 3) return null;
  const color = COLORES[carta.nivel ?? "sin"].fondo;
  const r = 100; // radio del 99
  const centro = 150;
  const n = atributos.length;
  const punto = (i: number, valor: number) => {
    const angulo = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const largo = (r * (Math.max(BASE, valor) - BASE)) / (TOPE - BASE);
    return [centro + largo * Math.cos(angulo), centro + largo * Math.sin(angulo)] as const;
  };
  const poligono = (valor: (i: number) => number) =>
    atributos.map((_, i) => punto(i, valor(i)).map((v) => v.toFixed(1)).join(",")).join(" ");

  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="0 0 300 300" className="w-full max-w-[300px]" role="img" aria-label="Radar de atributos">
        {ANILLOS.map((a) => (
          <polygon key={a} points={poligono(() => a)} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
        ))}
        <polygon points={poligono(() => TOPE)} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={1} />
        {atributos.map((_, i) => {
          const [x, y] = punto(i, TOPE);
          return <line key={i} x1={centro} y1={centro} x2={x} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />;
        })}
        <polygon
          points={poligono((i) => atributos[i].valor)}
          fill={color}
          fillOpacity={0.28}
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {atributos.map((a, i) => {
          const [x, y] = punto(i, TOPE + 22);
          return (
            <g key={a.clave}>
              <title>{NOMBRE_ATRIBUTO[a.clave]}</title>
              <text x={x} y={y - 4} textAnchor="middle" className="fill-zinc-500 font-mono text-[10px] font-semibold">
                {a.clave}
              </text>
              <text x={x} y={y + 11} textAnchor="middle" className="fill-white text-[14px] font-bold">
                {a.valor}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
