"use client";

import { useState, type ReactNode } from "react";
import Card from "@/components/ui/Card";
import AperturaSobres from "./Apertura";
import { Cartas, SobreFiguritas, temaDe, useSobreAbierto, type DatosSobre, type PortadaSobre } from "./comun";

/**
 * El resultado de una votación (mejor o peor jugador) en la pantalla del
 * partido, escondido en un sobre de figuritas: al tocarlo se abre a pantalla
 * completa (ver Apertura). Se acuerda en este dispositivo si ya se abrió y
 * entonces muestra las cartas directo, con `children` (la tabla de votos)
 * abajo; "Ver de nuevo" repite la apertura.
 */
export default function SobreResultado({
  portada,
  children,
  ...sobre
}: DatosSobre & {
  portada: PortadaSobre;
  children?: ReactNode;
}) {
  const tema = temaDe(sobre.peor);
  // null en el servidor: todavía no se sabe si ya lo abrió en este dispositivo.
  const visto = useSobreAbierto(sobre.id);
  const [abriendo, setAbriendo] = useState(false);

  if (visto === null) {
    return <Card className="min-h-56 p-4" aria-hidden />;
  }

  return (
    <Card className="flex flex-col items-center gap-4 p-4">
      <p className="self-start text-sm font-semibold text-white">{sobre.titulo}</p>

      {!visto ? (
        <button
          type="button"
          onClick={() => setAbriendo(true)}
          aria-label={`Abrir el sobre: ${sobre.titulo}`}
          className="flex flex-col items-center gap-3 pb-1 outline-none"
        >
          <span className="sobre-flota block">
            <SobreFiguritas tema={tema} portada={portada} tamano="chico" />
          </span>
          <span className={`text-xs font-semibold tracking-wide uppercase ${tema.texto}`}>Tocá para abrir</span>
        </button>
      ) : (
        <>
          {sobre.ganadores.length > 1 && (
            <p className={`text-xs font-semibold tracking-wide uppercase ${tema.texto}`}>
              Empate entre {sobre.ganadores.length}
            </p>
          )}
          <Cartas sobre={sobre} girar={false} revelado />
          <button
            type="button"
            onClick={() => setAbriendo(true)}
            className="text-xs text-zinc-500 transition hover:text-white"
          >
            Ver de nuevo
          </button>
          {children && <div className="w-full">{children}</div>}
        </>
      )}

      {abriendo && <AperturaSobres sobres={[sobre]} portada={portada} onCerrar={() => setAbriendo(false)} />}
    </Card>
  );
}
