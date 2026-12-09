"use client";

import { useState } from "react";
import type { Miembro, RankingRow } from "@/lib/types";
import type { Carta } from "@/lib/carta";
import PlantelGrid from "./PlantelGrid";
import CartasGrid from "./CartasGrid";
import ArmadorCancha from "@/components/cancha/ArmadorCancha";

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
  anio,
  tabInicial,
}: {
  jugadores: Miembro[];
  goleadores: RankingRow[];
  mvpRows: RankingRow[];
  peorRows: RankingRow[];
  votaMvp: boolean;
  votaPeor: boolean;
  cartas: Record<string, Carta>;
  anio: number;
  tabInicial: Tab;
}) {
  const [tab, setTab] = useState<Tab>(tabInicial);

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-white">
          {tab === "formacion" ? "Armar formación" : "Jugadores"}
        </h1>
      </div>
      <p className="mb-4 text-sm text-zinc-500">
        {tab === "plantel"
          ? "El plantel completo del grupo."
          : tab === "cartas"
            ? `La carta de cada uno, con lo jugado en el ${anio}. Tocá una para ver el perfil y cómo se calcula.`
            : "Elegí cuántos juegan y la formación, ubicá al plantel y compartí la imagen. Para un partido, entrá al partido y tocá La cancha."}
      </p>

      <div className="mb-5 inline-flex rounded-xl border border-border bg-white/5 p-1">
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

      {tab === "plantel" ? (
        <PlantelGrid
          jugadores={jugadores}
          goleadores={goleadores}
          mvpRows={mvpRows}
          peorRows={peorRows}
          votaMvp={votaMvp}
          votaPeor={votaPeor}
        />
      ) : tab === "cartas" ? (
        <CartasGrid jugadores={jugadores} cartas={cartas} />
      ) : (
        <ArmadorCancha equipos={[{ nombre: "Plantel", jugadores }]} archivo="formacion" />
      )}
    </div>
  );
}
