/**
 * Colores del resumen de temporada ("noche de estadio"): fondos oscuros como
 * la app, verde césped de acento, blanco, dorado solo para la gloria (MVP,
 * premios, la carta del final) y rojo solo para lo que duele.
 * Cambiar la paleta es cambiar esto.
 */
export const C = {
  /** Fondos, todos casi negros con un matiz distinto para que se note el paso. */
  noche: "#0d1117",
  pasto: "#0c1f15",
  carbon: "#121418",
  negro: "#08090c",

  verde: "#3ddc84",
  /** Tinta sobre verde. */
  verdeTinta: "#04170c",
  blanco: "#f4f6f2",
  oro: "#f5c542",
  rojo: "#ff5a67",
  /** El rojo para letra chica sobre fondo claro (se lee mejor). */
  rojoTinta: "#d93a47",
} as const;

/** Un color con transparencia: alfa("#3ddc84", 0.4). */
export function alfa(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Un foco de luz desde arriba, como los de una cancha de noche. */
export function foco(color: string, a = 0.18) {
  return `radial-gradient(ellipse 90% 55% at 50% -8%, ${alfa(color, a)}, transparent 70%)`;
}
