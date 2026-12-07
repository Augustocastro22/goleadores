"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import Historias from "@/components/resumen/Historias";
import { tarjetasPersonales } from "@/components/resumen/personales";
import { tarjetasGrupo } from "@/components/resumen/grupo";
import { HojaCompartir, type Imagen } from "@/components/Compartir";
import type { ResumenGrupo, ResumenPersonal } from "@/lib/resumen";

/** Las historias del resumen: la personal y la de cada grupo, una detrás de otra. */
export default function VistaResumen({
  personal,
  grupos,
  grupoInicial,
  empezarPorGrupo,
}: {
  personal: ResumenPersonal | null;
  grupos: ResumenGrupo[];
  grupoInicial: string | null;
  empezarPorGrupo: boolean;
}) {
  const router = useRouter();
  // "yo" o el id del grupo que se está viendo.
  const [cual, setCual] = useState<string>(() => (personal && !empezarPorGrupo ? "yo" : (grupoInicial ?? "yo")));
  const [compartiendo, setCompartiendo] = useState<Imagen | null>(null);
  const cerrar = useCallback(() => router.push("/partidos"), [router]);

  const principal = grupos.find((g) => g.grupo.id === grupoInicial) ?? null;
  // Después del grupo principal, los demás grupos con resumen, en orden.
  const orden = principal ? [principal, ...grupos.filter((g) => g !== principal)] : grupos;

  let tarjetas;
  if (cual === "yo" && personal) {
    tarjetas = tarjetasPersonales(personal, {
      grupoParaVer: principal?.grupo.nombre,
      onVerGrupo: principal ? () => setCual(principal.grupo.id) : undefined,
      onCompartir: () =>
        setCompartiendo({
          ruta: `/api/compartir?que=resumen&anio=${personal.anio}`,
          titulo: `Mi ${personal.anio} en Goleadores`,
          archivo: `mi-${personal.anio}`,
        }),
    });
  } else {
    const i = Math.max(
      0,
      orden.findIndex((g) => g.grupo.id === cual)
    );
    const r = orden[i];
    const siguiente = orden[i + 1];
    tarjetas = tarjetasGrupo(r, {
      onCompartir: () =>
        setCompartiendo({
          ruta: `/api/compartir?que=resumen-grupo&grupo=${r.grupo.id}&anio=${r.anio}`,
          titulo: `Premios ${r.anio} de ${r.grupo.nombre}`,
          archivo: `premios-${r.anio}`,
        }),
      siguiente: siguiente && { nombre: siguiente.grupo.nombre, onVer: () => setCual(siguiente.grupo.id) },
    });
  }

  return (
    <>
      <Historias key={cual} tarjetas={tarjetas} onCerrar={cerrar} inactivo={!!compartiendo} />
      {compartiendo && (
        // Por encima de las historias (z-70): la hoja trae su propio z-50 adentro de este.
        <div className="relative z-[80]">
          <HojaCompartir {...compartiendo} onCerrar={() => setCompartiendo(null)} />
        </div>
      )}
    </>
  );
}
