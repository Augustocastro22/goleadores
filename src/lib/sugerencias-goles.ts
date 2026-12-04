/**
 * Sugerencias de corrección de goles (ver 0045_sugerencias_goles.sql): un
 * jugador propone cómo deberían haber quedado los goles y el resultado de un
 * partido, y un admin la acepta o la rechaza.
 */

/** Cómo están cargados los goles de un partido. */
export interface EstadoGoles {
  jugadores: { jugadorId: string; equipo: number; goles: number }[];
  /** El resultado de cada equipo (en un desafío, el marcador del desafío). */
  golesEquipo1: number;
  golesEquipo2: number;
}

/** Lo que propone una sugerencia (como queda guardado en la base). */
export interface PropuestaGoles {
  goles: { jugador_id: string; goles: number }[];
  /** Null en un desafío: ahí el resultado no se sugiere. */
  goles_equipo1: number | null;
  goles_equipo2: number | null;
}

export type CambioGoles =
  | { tipo: "resultado"; antes: [number, number]; despues: [number, number] }
  | { tipo: "jugador"; jugadorId: string; antes: number; despues: number };

/** Qué cambiaría si se aplica la propuesta, contra cómo está el partido ahora. */
export function cambiosDeSugerencia(actual: EstadoGoles, propuesta: PropuestaGoles): CambioGoles[] {
  const cambios: CambioGoles[] = [];
  const despues1 = propuesta.goles_equipo1 ?? actual.golesEquipo1;
  const despues2 = propuesta.goles_equipo2 ?? actual.golesEquipo2;
  if (despues1 !== actual.golesEquipo1 || despues2 !== actual.golesEquipo2) {
    cambios.push({
      tipo: "resultado",
      antes: [actual.golesEquipo1, actual.golesEquipo2],
      despues: [despues1, despues2],
    });
  }
  const propuestos = new Map(propuesta.goles.map((g) => [g.jugador_id, g.goles]));
  for (const j of actual.jugadores) {
    const despues = propuestos.get(j.jugadorId);
    if (despues !== undefined && despues !== j.goles) {
      cambios.push({ tipo: "jugador", jugadorId: j.jugadorId, antes: j.goles, despues });
    }
  }
  return cambios;
}

/**
 * Los goles como quedan al aplicar la propuesta, listos para
 * guardarGolesPartido. Quien jugó y no está en la propuesta (lo sumaron
 * después) conserva sus goles; quien está en la propuesta y ya no jugó, se
 * ignora. Lo que no suman los jugadores va a "otros" de cada equipo. Si los
 * jugadores suman más que el resultado, no se puede aplicar.
 */
export function aplicarSugerencia(
  actual: EstadoGoles,
  propuesta: PropuestaGoles
): { goles: { jugadorId: string; goles: number }[]; golesOtros: number; golesRival: number } | { error: string } {
  const propuestos = new Map(propuesta.goles.map((g) => [g.jugador_id, g.goles]));
  const goles = actual.jugadores.map((j) => ({
    jugadorId: j.jugadorId,
    equipo: j.equipo,
    goles: propuestos.get(j.jugadorId) ?? j.goles,
  }));
  const resultado1 = propuesta.goles_equipo1 ?? actual.golesEquipo1;
  const resultado2 = propuesta.goles_equipo2 ?? actual.golesEquipo2;
  const suma = (equipo: number) => goles.filter((g) => g.equipo === equipo).reduce((t, g) => t + g.goles, 0);
  const golesOtros = resultado1 - suma(1);
  const golesRival = resultado2 - suma(2);
  if (golesOtros < 0 || golesRival < 0) {
    return { error: "Con esos goles los jugadores suman más que el resultado: corregilo a mano con Editar goles." };
  }
  return { goles: goles.map(({ jugadorId, goles }) => ({ jugadorId, goles })), golesOtros, golesRival };
}

/** "3 – 2 → 4 – 2" / "Lucho: 1 → 2". */
export function textoCambio(cambio: CambioGoles, apodo: (jugadorId: string) => string): string {
  if (cambio.tipo === "resultado") {
    return `Resultado: ${cambio.antes[0]} – ${cambio.antes[1]} → ${cambio.despues[0]} – ${cambio.despues[1]}`;
  }
  return `${apodo(cambio.jugadorId)}: ${cambio.antes} → ${cambio.despues} ${cambio.despues === 1 ? "gol" : "goles"}`;
}
