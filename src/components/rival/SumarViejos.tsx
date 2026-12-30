"use client";

import { useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/Button";
import { sumarPartidosViejos } from "@/lib/actions/rival";
import type { OpcionVieja } from "@/lib/partidos-viejos";
import ElegirViejos from "./ElegirViejos";

/** En el historial contra un grupo ya vinculado: mandarle más partidos viejos para confirmar. */
export default function SumarViejos({
  grupoId,
  rival,
  opciones,
}: {
  grupoId: string;
  rival: { id: string; nombre: string };
  opciones: OpcionVieja[];
}) {
  const [abierta, setAbierta] = useState(false);
  const [elegidos, setElegidos] = useState(() => new Set(opciones.filter((o) => o.elegido).map((o) => o.id)));
  const [pendiente, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mandados, setMandados] = useState(false);
  // Los que se acaban de mandar ya no están en la lista.
  const ids = opciones.filter((o) => elegidos.has(o.id)).map((o) => o.id);

  if (mandados) return <p className="text-sm text-primary-400">Listo. Te avisamos cuando respondan.</p>;
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)} className={buttonClass("secondary", "sm")}>
        Sumar partidos viejos
      </button>
      <ElegirViejos
        abierta={abierta}
        onCerrar={() => setAbierta(false)}
        rival={rival.nombre}
        opciones={opciones}
        elegidos={elegidos}
        onCambiar={setElegidos}
        error={error}
        pendiente={pendiente || ids.length === 0}
        boton={
          pendiente ? "Mandando…" : ids.length === 0 ? "Elegí alguno" : ids.length === 1 ? "Mandar 1 partido" : `Mandar ${ids.length} partidos`
        }
        onListo={() =>
          startTransition(async () => {
            const res = await sumarPartidosViejos(grupoId, rival.id, ids);
            if (res.error) return setError(res.error);
            setAbierta(false);
            setMandados(true);
          })
        }
      />
    </>
  );
}
