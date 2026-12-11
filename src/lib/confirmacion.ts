/** Fecha ("YYYY-MM-DD") y hora ("HH:MM") de ahora en Argentina. */
function ahoraEnArgentina(ahora: Date) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(ahora)
      .map((p) => [p.type, p.value])
  );
  return { fecha: `${partes.year}-${partes.month}-${partes.day}`, hora: `${partes.hour}:${partes.minute}` };
}

/** La hora de ahora en Argentina (0 a 23), aunque el servidor esté en UTC. */
export function horaArgentina(ahora: Date = new Date()): number {
  return Number(ahoraEnArgentina(ahora).hora.slice(0, 2));
}

/** Fecha de hoy en Argentina ("YYYY-MM-DD"), aunque el servidor esté en UTC. */
export function hoyArgentina(ahora: Date = new Date()): string {
  return ahoraEnArgentina(ahora).fecha;
}

/**
 * Si un partido ya pasó, según la hora de Argentina: un día anterior a hoy,
 * o hoy con la hora ya pasada. Uno de hoy sin hora cuenta como que todavía
 * no pasó (puede ser a la noche).
 *
 * Se usa al convocar: sumar gente a un partido que ya se jugó no es una
 * convocatoria, así que no se pide confirmación ni se avisa a nadie.
 */
export function partidoYaPaso(fecha: string, hora: string | null, ahora: Date = new Date()): boolean {
  const hoy = ahoraEnArgentina(ahora);
  if (fecha !== hoy.fecha) return fecha < hoy.fecha;
  if (!hora) return false;
  return hora.slice(0, 5) <= hoy.hora;
}

/**
 * Desde cuándo el admin puede cargar el resultado de un partido: una hora
 * después de la hora del partido (un partido a las 15 se carga desde las 16);
 * si no tiene hora, desde ese día. Argentina no tiene horario de verano, así
 * que alcanza con -03:00.
 */
export function resultadoHabilitadoDesde(fecha: string, hora: string | null): Date {
  const inicio = new Date(`${fecha}T${hora ? hora.slice(0, 5) : "00:00"}:00-03:00`);
  return hora ? new Date(inicio.getTime() + 60 * 60 * 1000) : inicio;
}

export function puedeCargarResultado(fecha: string, hora: string | null, ahora: Date = new Date()): boolean {
  return ahora >= resultadoHabilitadoDesde(fecha, hora);
}

/** "mar 14/10 a las 16:00", en hora de Argentina. */
export function formatearMomento(momento: Date): string {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Buenos_Aires",
      weekday: "short",
      day: "numeric",
      month: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(momento)
      .map((p) => [p.type, p.value])
  );
  const dia = partes.weekday.replace(".", "");
  return `${dia} ${partes.day}/${partes.month} a las ${partes.hour}:${partes.minute}`;
}

/** "jue 16/10" (corto) o "jueves 16/10" (largo): el día de un momento, en Argentina. */
export function formatearDia(momento: Date, largo = false): string {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Buenos_Aires",
      weekday: largo ? "long" : "short",
      day: "numeric",
      month: "numeric",
    })
      .formatToParts(momento)
      .map((p) => [p.type, p.value])
  );
  return `${partes.weekday.replace(".", "")} ${partes.day}/${partes.month}`;
}

/** "martes 6/10": el día de un partido (su fecha, "2026-10-06"). */
export function formatearDiaPartido(fecha: string): string {
  // Al mediodía de Argentina, para que ninguna zona horaria lo corra de día.
  return formatearDia(new Date(`${fecha}T12:00:00-03:00`), true);
}

/**
 * Un "2026-10-15T20:00" de un `<input type="datetime-local">` como hora de
 * Argentina. new Date() lo tomaría en la zona del servidor, que en Vercel es
 * UTC: una encuesta "hasta las 20" cerraba a las 17.
 */
export function instanteArgentina(fechaHora: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(fechaHora)) return null;
  const instante = new Date(`${fechaHora}:00-03:00`);
  return Number.isNaN(instante.getTime()) ? null : instante;
}
