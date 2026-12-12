"use client";

import { useState } from "react";
import type { Miembro, RankingRow } from "@/lib/types";
import type { Carta } from "@/lib/carta";
import PlantelGrid from "./PlantelGrid";
import CartasGrid from "./CartasGrid";
import ArmadorCancha from "@/components/cancha/ArmadorCancha";
import AvisosPlantel from "./AvisosPlantel";

type Tab = "plantel" | "cartas" | "formacion";

const TABS: { id: Tab; label: string }[] = [
  { id: "plantel", label: "Plantel" },
  { id: "cartas", label: "Cartas" },
  { id: "formacion", label: "Formación" },
];

export default function JugadoresTabs({
  jugadores,
  goleadores,
  mvpRows,
  peorRows,
  votaMvp,
  votaPeor,
  cartas,
  tabInicial,
  avisos,
}: {
  jugadores: Miembro[];
  goleadores: RankingRow[];
  mvpRows: RankingRow[];
  peorRows: RankingRow[];
  votaMvp: boolean;
  votaPeor: boolean;
  cartas: Record<string, Carta>;
  tabInicial: Tab;
  /** Solo para el admin: quiénes reciben los avisos en algún celular, y el link con los pasos. */
  avisos: { conAvisos: string[]; url: string } | null;
}) {
  const conAvisos = avisos ? new Set(avisos.conAvisos) : null;
  const [tab, setTab] = useState<Tab>(tabInicial);

  return (
    <div>
      {/* El título y las solapas no cambian de lugar al pasar de una solapa a otra; la explicación va abajo. */}
      <h1 className="mb-4 text-2xl font-extrabold tracking-tight text-white">Jugadores</h1>

      <div className="mb-3 inline-flex rounded-xl border border-border bg-white/5 p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              tab === t.id ? "bg-primary-500/15 text-primary-400" : "text-zinc-400 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="mb-5 text-sm text-zinc-500">
        {tab === "plantel"
          ? "El plantel completo del grupo."
          : tab === "cartas"
            ? "La carta de cada uno. Tocá una para ver el perfil y cómo se calcula."
            : "Elegí cuántos juegan y la formación, ubicá al plantel y compartí la imagen. Para un partido, entrá al partido y tocá La cancha."}
      </p>

      {tab === "plantel" ? (
        <>
          {avisos && (
            <AvisosPlantel
              sinAvisos={jugadores.filter((j) => !conAvisos!.has(j.id)).map((j) => j.apodo)}
              total={jugadores.length}
              url={avisos.url}
            />
          )}
          <PlantelGrid
            jugadores={jugadores}
            goleadores={goleadores}
            mvpRows={mvpRows}
            peorRows={peorRows}
            votaMvp={votaMvp}
            votaPeor={votaPeor}
            conAvisos={conAvisos}
          />
        </>
      ) : tab === "cartas" ? (
        <CartasGrid jugadores={jugadores} cartas={cartas} />
      ) : (
        <ArmadorCancha equipos={[{ nombre: "Plantel", jugadores }]} archivo="formacion" />
      )}
    </div>
  );
}
