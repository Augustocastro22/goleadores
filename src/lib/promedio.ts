const UN_DECIMAL = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Goles por partido con un decimal y coma ("1,1"), para mostrar al lado del
 * total. Sin partidos jugados no hay promedio.
 */
export function promedioGoles(goles: number, partidos: number): string | null {
  if (partidos <= 0) return null;
  return UN_DECIMAL.format(goles / partidos);
}
