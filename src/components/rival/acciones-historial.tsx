import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";
import { urlConGrupo } from "@/lib/grupo-cookie";
import type { HistorialRival, PartidoContraRival } from "@/lib/historial-rivales";
import { partidosEnEspera, viejosParaElGrupo } from "@/lib/partidos-viejos";
import SumarViejos from "./SumarViejos";

/**
 * Lo que puede hacer el admin en "Contra cada rival": a uno escrito a mano,
 * mandarle el link del último partido; con un grupo de la app, armar otro partido
 * o sumarle los viejos que quedaron con el nombre a mano.
 */
export async function accionesConRivales(
  supabase: SupabaseClient,
  grupoId: string,
  historial: HistorialRival[],
  contraRivales: PartidoContraRival[]
): Promise<Map<string, ReactNode>> {
  const [espera, { data: nombres }] = await Promise.all([
    partidosEnEspera(supabase, grupoId),
    // Cómo tenían escrito a cada grupo antes de vincularlo.
    supabase
      .from("invitaciones_rival")
      .select("rival_original, aceptada_por_grupo_id")
      .eq("grupo_id", grupoId)
      .not("rival_original", "is", null),
  ]);

  const acciones = new Map<string, ReactNode>();
  for (const f of historial) {
    if (!f.esGrupo) {
      const ultimo = f.partidos.find((p) => p.partidoId)?.partidoId;
      if (!ultimo) continue;
      acciones.set(
        f.clave,
        <Link href={`/partidos/${ultimo}?mandar=1`} className={buttonClass("secondary", "sm")}>
          Mandarles el link para confirmarlos
        </Link>
      );
      continue;
    }
    const rivalId = f.clave.replace(/^grupo:/, "");
    const revancha = (
      <Link href={urlConGrupo(`/partidos/nuevo?rival=${rivalId}`, grupoId)} className={buttonClass("secondary", "sm")}>
        Armar otro partido
      </Link>
    );
    const opciones = viejosParaElGrupo(contraRivales, espera, {
      id: rivalId,
      nombres: [
        f.nombre,
        ...(nombres ?? []).filter((n) => n.aceptada_por_grupo_id === rivalId).map((n) => n.rival_original as string),
      ],
    });
    acciones.set(
      f.clave,
      <div className="flex flex-wrap items-center gap-2">
        {revancha}
        {opciones.length > 0 && (
          <SumarViejos grupoId={grupoId} rival={{ id: rivalId, nombre: f.nombre }} opciones={opciones} />
        )}
      </div>
    );
  }
  return acciones;
}
