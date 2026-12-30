"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import CanchaInput from "@/components/CanchaInput";
import HoraSelect from "@/components/HoraSelect";
import SubmitButton from "@/components/SubmitButton";
import RivalInput, { type RivalElegido } from "@/components/rival/RivalInput";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Input";
import { proponerPartido } from "@/lib/actions/propuestas-desafio";
import type { SugerenciaRival } from "@/lib/rivales-conocidos";

/** Un jugador que no es admin propone un partido: les llega a los admins de su grupo (ver PropuestasDesafio). */
export default function ProponerPartidoForm({
  hoy,
  canchas,
  sugerencias,
  grupoId,
}: {
  hoy: string;
  canchas: { nombre: string }[];
  sugerencias: SugerenciaRival[];
  grupoId: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [rival, setRival] = useState<RivalElegido>({ nombre: "", grupoId: null });

  if (!abierto) {
    return (
      <Button type="button" onClick={() => setAbierto(true)} className="w-full" variant="secondary">
        Proponer un partido
      </Button>
    );
  }
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-bold text-white">Proponer un partido</h2>
        <button
          type="button"
          onClick={() => setAbierto(false)}
          className="text-xs font-semibold text-zinc-400 hover:text-white"
        >
          Cancelar
        </button>
      </div>
      <ActionForm action={proponerPartido} grupoId={grupoId} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="rival-propuesto" className="text-sm font-medium text-zinc-300">
            Rival
          </label>
          <RivalInput
            id="rival-propuesto"
            valor={rival}
            onChange={setRival}
            sugerencias={sugerencias}
            placeholder="Contra quién jugarían"
            notaGrupo="Ya están en la app."
          />
        </div>
        <div className="flex gap-3">
          <Label className="min-w-0 flex-1">
            Fecha
            <Input type="date" name="fecha" required min={hoy} />
          </Label>
          <Label className="w-28 shrink-0">
            Hora
            <HoraSelect />
          </Label>
        </div>
        <Label>
          Lugar
          <CanchaInput canchas={canchas} required />
        </Label>
        <p className="text-xs text-zinc-500">
          Les llega a los admins de tu grupo. Si lo aprueban, arman la convocatoria y le avisan al rival.
        </p>
        <SubmitButton pendingText="Enviando…" className="self-start">
          Proponer a los admins
        </SubmitButton>
      </ActionForm>
    </Card>
  );
}
