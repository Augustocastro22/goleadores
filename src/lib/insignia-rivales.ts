/** Las insignias de un grupo por los rivales que sumó a la app (get_rivales_sumados, 0054). */
export const NIVELES_RIVALES = [1, 3, 5, 10] as const;

/** La última que ganaron (null si ninguna) y cuántos rivales les faltan para la que sigue (null si ya no hay más). */
export function insigniaDeRivales(sumados: number): { ganada: number | null; siguiente: number | null; faltan: number } {
  const ganada = NIVELES_RIVALES.filter((n) => sumados >= n).at(-1) ?? null;
  const siguiente = NIVELES_RIVALES.find((n) => sumados < n) ?? null;
  return { ganada, siguiente, faltan: siguiente === null ? 0 : siguiente - sumados };
}
