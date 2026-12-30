import { formatearDiaPartido } from "@/lib/confirmacion";
import { calcularResultado } from "@/lib/resultado";

/**
 * Los textos para que el admin le mande el partido al rival (ver "Por qué se
 * lo mandaría" en docs/plan-link-rival.md): cada pedido dice qué gana él, y el
 * mensaje va escrito como si fuera suyo. Sirven en el servidor y en el cliente.
 */

/** Desde dónde se mandó, para /metricas (el check de invitaciones_rival). */
export type OrigenEnvio = "programar" | "resultado" | "historial";

export interface PartidoParaRival {
  nosotros: string;
  rival: string;
  fecha: string;
  hora: string | null;
  lugar: string;
  /** null = todavía no se cargó. */
  resultado: { mios: number; suyos: number } | null;
}

/** "jueves 31/12 a las 21:00" (o solo el día, si no tiene hora). */
export function cuandoSeJuega(fecha: string, hora: string | null): string {
  return formatearDiaPartido(fecha) + (hora ? ` a las ${hora.slice(0, 5)}` : "");
}

/**
 * El link que se manda. Con resultado lleva el marcador: WhatsApp guarda la
 * vista previa de cada dirección, y con la misma seguiría mostrando la de antes
 * de jugar. El marcador de verdad sale siempre de la base.
 */
export function urlParaRival(base: string, resultado: PartidoParaRival["resultado"]): string {
  return resultado ? `${base}?resultado=${resultado.mios}-${resultado.suyos}` : base;
}

export function mensajeParaRival(p: PartidoParaRival, url: string): string {
  if (!p.resultado) {
    return `¡Hola! Cargamos el partido contra ustedes: ${cuandoSeJuega(p.fecha, p.hora)} en ${p.lugar}. ¿Nos lo confirman acá? ${url}`;
  }
  const { mios, suyos } = p.resultado;
  const marcador = `${p.nosotros} ${mios} - ${suyos} ${p.rival}`;
  const resultado = calcularResultado(mios, suyos);
  if (resultado === "G") {
    return `${marcador}. Cargamos el partido del ${formatearDiaPartido(p.fecha)}, ¿nos confirman el resultado? ${url}`;
  }
  const pique = resultado === "E" ? "¡Hay que desempatar!" : "¡Queremos la revancha!";
  return `${marcador}. ${pique} ¿Nos confirman el resultado del ${formatearDiaPartido(p.fecha)}? ${url}`;
}

/** Abre WhatsApp con el mensaje escrito, para elegir a quién mandárselo. */
export function linkWhatsApp(mensaje: string): string {
  return `https://wa.me/?text=${encodeURIComponent(mensaje)}`;
}

/** Lo que se le dice al admin para que lo mande. */
export function pedidoAlAdmin(
  p: Pick<PartidoParaRival, "rival" | "resultado">,
  yaMandado: boolean
): { titulo: string; detalle: string } {
  if (!p.resultado) {
    return yaMandado
      ? {
          titulo: `${p.rival} todavía no confirmó`,
          detalle: "Te avisamos cuando acepten. Si no contestan, mandáselo de nuevo.",
        }
      : {
          titulo: `Mandáselo a ${p.rival}`,
          detalle: "Lo confirman desde el link y te avisamos, así sabés que el partido va.",
        };
  }
  if (yaMandado) {
    return {
      titulo: `${p.rival} todavía no confirmó el resultado`,
      detalle: "Cuando lo confirmen queda verificado para los dos.",
    };
  }
  const { mios, suyos } = p.resultado;
  switch (calcularResultado(mios, suyos)) {
    case "G":
      return {
        titulo: `Ganaron ${mios} a ${suyos}. Que les llegue`,
        detalle: `Mandáselo a ${p.rival}: cuando lo confirmen queda verificado, y empieza el historial entre los dos.`,
      };
    case "E":
      return {
        titulo: `Empataron ${mios} a ${suyos}. Hay que desempatar`,
        detalle: `Mandáselo a ${p.rival} para que confirmen el resultado y pediles la revancha.`,
      };
    default:
      return {
        titulo: "Pediles la revancha",
        detalle: `Mandale el resultado a ${p.rival}: lo confirman y queda abierto el historial entre los dos.`,
      };
  }
}

/** Para qué van también los otros partidos contra ese rival, según cuántos eligió. */
export function pedidoPorLosOtros(elegidos: number): { detalle: string; boton: string } {
  if (elegidos === 0) {
    return {
      detalle: "¿Ya habían jugado contra ellos? Sumá esos partidos al link: los que confirmen quedan en el historial de los dos.",
      boton: "Elegir partidos",
    };
  }
  return elegidos === 1
    ? {
        detalle:
          "El link también les pregunta por otro partido que tenés cargado contra ellos. Si lo confirman, queda en el historial de los dos.",
        boton: "Ver cuál es",
      }
    : {
        detalle: `El link también les pregunta por otros ${elegidos} partidos que tenés cargados contra ellos. Los que confirmen quedan en el historial de los dos.`,
        boton: "Ver cuáles son",
      };
}

/** La notificación del día siguiente, si no le mandó el resultado al rival. */
export function recordatorioAlAdmin(rival: string, { mios, suyos }: { mios: number; suyos: number }) {
  const mandaselo = "Mandales el resultado desde el partido: lo confirman y queda el historial entre los dos.";
  switch (calcularResultado(mios, suyos)) {
    case "G":
      return {
        title: `Que ${rival} confirme el ${mios} a ${suyos}`,
        body: "Todavía no le mandaste el resultado. Cuando lo confirman, queda verificado para los dos.",
      };
    case "E":
      return { title: `Hay que desempatar con ${rival}`, body: mandaselo };
    default:
      return { title: `Pediles la revancha a ${rival}`, body: mandaselo };
  }
}
