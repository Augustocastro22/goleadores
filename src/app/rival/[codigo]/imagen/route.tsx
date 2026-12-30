import { cuandoSeJuega } from "@/lib/mensajes-rival";
import { getInvitacionRival } from "@/lib/invitacion-rival";
import { imagenGrupo } from "@/lib/og/imagen-grupo";

/**
 * La vista previa del link para el rival (la declara generateMetadata en
 * page.tsx). No es un opengraph-image.tsx porque esos no reciben los
 * parámetros de la URL, y con el resultado la dirección tiene que cambiar para
 * que WhatsApp no muestre la de antes de jugar.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const inv = await getInvitacionRival((await params).codigo);
  if (!inv || inv.cancelado) return imagenGrupo(null, "");
  const { grupo, resultado } = inv;
  return resultado
    ? imagenGrupo(grupo, "¿Fue así?", {
        titulo: `${grupo.nombre} ${resultado.mios} - ${resultado.suyos} ${inv.rivalEscrito}`,
        pie: `${cuandoSeJuega(inv.fecha, null)} · ${inv.lugar}`,
      })
    : imagenGrupo(grupo, "Partido contra", { pie: `${cuandoSeJuega(inv.fecha, inv.hora)} · ${inv.lugar}` });
}
