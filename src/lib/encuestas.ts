/**
 * Cierra cuando vence el plazo, o antes si ya votó todo el plantel (cuenta personas, no votos: en las de varias opciones cada uno puede sumar más de un voto) — mismo
 * criterio que votacionCerrada (ver src/lib/votacion.ts), pero sin el
 * margen de 7 días: acá el plazo lo elige quien crea la encuesta.
 */
export function encuestaCerrada({
  cierraEn,
  totalParticipantes,
  totalVotantes,
}: {
  cierraEn: string;
  totalParticipantes: number;
  totalVotantes: number;
}): boolean {
  if (totalParticipantes > 0 && totalVotantes >= totalParticipantes) return true;
  return new Date() > new Date(cierraEn);
}
