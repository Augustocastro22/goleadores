/**
 * "No mostrar más": quien lo elige no vuelve a ver ningún pedido de avisos que
 * aparezca solo (ni la hoja, ni el cartel, ni la pregunta al confirmar). Los
 * puede activar igual desde Perfil o /avisos. Queda guardado en el celular.
 */
const NO_MOSTRAR_KEY = "avisos-no-mostrar";

export function avisosSilenciados(): boolean {
  try {
    return localStorage.getItem(NO_MOSTRAR_KEY) !== null;
  } catch {
    return false;
  }
}

export function silenciarAvisos() {
  try {
    localStorage.setItem(NO_MOSTRAR_KEY, String(Date.now()));
  } catch {
    // Sin storage no se puede recordar: se oculta igual hasta recargar.
  }
}
