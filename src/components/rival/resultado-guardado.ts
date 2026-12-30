/*
 * GolesEditor avisa que se guardó el resultado por primera vez y MandarAlRival
 * abre la hoja para mandárselo al rival. Va por un evento porque son hermanos
 * en una página del servidor, y el editor se puede desmontar al refrescarse.
 */
export const EVENTO_RESULTADO = "goleadores:resultado-guardado";

export interface ResultadoGuardado {
  mios: number;
  suyos: number;
}

export function avisarResultadoGuardado(resultado: ResultadoGuardado) {
  window.dispatchEvent(new CustomEvent(EVENTO_RESULTADO, { detail: resultado }));
}
