import Card from "@/components/ui/Card";
import Avatar from "@/components/ui/Avatar";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { resolverSugerenciaGoles } from "@/lib/actions/sugerencias";
import { cambiosDeSugerencia, textoCambio, type EstadoGoles, type PropuestaGoles } from "@/lib/sugerencias-goles";

export interface SugerenciaVista extends PropuestaGoles {
  id: string;
  autorApodo: string;
  autorFoto: string | null;
  comentario: string | null;
}

/**
 * Para el admin: las correcciones de goles que mandaron los jugadores (ver
 * actions/sugerencias.ts), con lo que cambiaría contra cómo está el partido
 * ahora. Aceptar la aplica a los goles; rechazar no cambia nada. En los dos
 * casos, al jugador le llega un aviso.
 */
export default function SugerenciasGoles({
  sugerencias,
  actual,
  apodos,
  grupoId,
}: {
  sugerencias: SugerenciaVista[];
  actual: EstadoGoles;
  apodos: Map<string, string>;
  grupoId: string;
}) {
  return (
    <section className="flex flex-col gap-3">
      {sugerencias.map((s) => {
        const cambios = cambiosDeSugerencia(actual, s);
        return (
          <Card key={s.id} className="flex flex-col gap-3 border-gold-500/20 p-4">
            <div className="flex items-center gap-3">
              <Avatar src={s.autorFoto} alt={s.autorApodo} size={32} />
              <p className="text-sm text-zinc-300">
                <span className="font-semibold text-white">{s.autorApodo}</span> sugiere corregir los goles
              </p>
            </div>
            {cambios.length > 0 ? (
              <ul className="flex flex-col gap-1 text-sm text-zinc-200">
                {cambios.map((c) => (
                  <li key={c.tipo === "resultado" ? "resultado" : c.jugadorId} className="tabular-nums">
                    {textoCambio(c, (id) => apodos.get(id) ?? "Un jugador")}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-zinc-500">
                {s.comentario ? "No cambió goles: dejó un comentario." : "Ya está cargado así: no hay nada que cambiar."}
              </p>
            )}
            {s.comentario && <p className="text-sm italic text-zinc-400">“{s.comentario}”</p>}
            <div className="flex gap-2">
              <ActionForm action={resolverSugerenciaGoles} grupoId={grupoId} className="flex flex-1 flex-col gap-1">
                <input type="hidden" name="sugerencia_id" value={s.id} />
                <input type="hidden" name="decision" value="rechazar" />
                <SubmitButton variant="secondary" size="sm" pendingText="Rechazando…" className="w-full">
                  Rechazar
                </SubmitButton>
              </ActionForm>
              <ActionForm action={resolverSugerenciaGoles} grupoId={grupoId} className="flex flex-1 flex-col gap-1">
                <input type="hidden" name="sugerencia_id" value={s.id} />
                <input type="hidden" name="decision" value="aceptar" />
                <SubmitButton size="sm" pendingText="Aplicando…" className="w-full">
                  {cambios.length > 0 ? "Aceptar" : "Listo"}
                </SubmitButton>
              </ActionForm>
            </div>
          </Card>
        );
      })}
    </section>
  );
}
