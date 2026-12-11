"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import AperturaSobres from "./Apertura";
import {
  SobreFiguritas,
  suscribir,
  temaDe,
  useSobreAbierto,
  yaAbierto,
  type DatosSobre,
  type PortadaSobre,
} from "./comun";

/**
 * Los sobres del último partido que todavía no se abrieron en este
 * dispositivo (los del partido y los de acá se acuerdan juntos), en una tira
 * chica arriba de Estadísticas: "Abrir" los abre a pantalla completa, de a
 * uno. Abiertos todos, la tira desaparece. La página la muestra solo unos días
 * después de la votación (sobreEnEstadisticasHasta); en el partido quedan
 * siempre.
 */
export default function PilaSobres({
  sobres,
  portada,
  hasta,
}: {
  sobres: DatosSobre[];
  portada: PortadaSobre;
  /** "jue 15/10": hasta cuándo se ofrece acá. */
  hasta: string;
}) {
  const estado = useSyncExternalStore(
    suscribir,
    () => sobres.map((s) => (yaAbierto(s.id) ? "1" : "0")).join(""),
    () => null
  );
  // Los que faltaban al tocar "Abrir": abrir uno no los saca de la pantalla completa.
  const [abriendo, setAbriendo] = useState<DatosSobre[] | null>(null);

  const pendientes = estado === null ? [] : sobres.filter((_, i) => estado[i] === "0");
  const dos = pendientes.length > 1;
  const tema = temaDe(!dos && pendientes[0]?.peor);
  const categorias = dos ? "Mejor y peor" : pendientes[0]?.peor ? "Peor jugador" : "Mejor jugador";

  return (
    <>
      {pendientes.length > 0 && (
        <button
          type="button"
          onClick={() => setAbriendo(pendientes)}
          className={`entrada presionable flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left ${tema.tira}`}
        >
          {/* Con los dos, el del peor asoma por detrás del dorado. */}
          <span className={`relative shrink-0 ${dos ? "mr-1.5" : ""}`}>
            {dos && (
              <span className="absolute top-0 left-1.5 block rotate-[9deg]">
                <SobreFiguritas tema={temaDe(true)} portada={portada} tamano="mini" />
              </span>
            )}
            <span className={`relative block ${dos ? "-rotate-[5deg]" : ""}`}>
              <SobreFiguritas tema={tema} portada={portada} tamano="mini" />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-white">
              {pendientes.length > 1 ? "Sobres" : "Sobre"} del {portada.fecha}
            </span>
            <span className="block truncate text-xs text-zinc-400">
              {categorias} · hasta el {hasta}
            </span>
          </span>
          <span className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-bold ${tema.boton}`}>Abrir</span>
        </button>
      )}
      {abriendo && <AperturaSobres sobres={abriendo} portada={portada} onCerrar={() => setAbriendo(null)} />}
    </>
  );
}

/** Muestra lo de adentro solo una vez abierto ese sobre (para no adelantar el resultado en otro lado). */
export function SoloSiAbierto({ id, children }: { id: string; children: ReactNode }) {
  return useSobreAbierto(id) ? <>{children}</> : null;
}
