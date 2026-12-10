"use client";

import { useState } from "react";
import { eliminarGrupo } from "@/lib/actions/grupos";
import Card from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Input";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";

/**
 * Al final de Admin → Grupo: eliminar el grupo escribiendo su nombre. No se
 * borra en el momento: queda 30 días para restaurarlo desde /grupos.
 */
export default function EliminarGrupo({ grupoId, nombre }: { grupoId: string; nombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const [escrito, setEscrito] = useState("");
  const coincide = escrito.trim().toLocaleLowerCase("es") === nombre.trim().toLocaleLowerCase("es");

  return (
    <Card className="border-danger-500/30 p-5">
      <h2 className="mb-1 font-bold text-white">Eliminar grupo</h2>
      <p className="text-xs text-zinc-500">
        Desaparece para todos los miembros, con sus partidos, estadísticas y encuestas. Durante 30 días
        cualquier admin lo puede restaurar desde Tus grupos; después se borra para siempre.
      </p>
      {!abierto ? (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="mt-3 text-sm font-semibold text-danger-400 hover:text-danger-300"
        >
          Eliminar {nombre}…
        </button>
      ) : (
        <ActionForm action={eliminarGrupo} grupoId={grupoId} className="mt-4 flex flex-col gap-3">
          <Label>
            <span>
              Escribí <span className="font-semibold text-white">{nombre}</span> para confirmar
            </span>
            <Input
              type="text"
              name="confirmacion"
              value={escrito}
              onChange={(e) => setEscrito(e.target.value)}
              autoComplete="off"
              required
            />
          </Label>
          <div className="flex items-center gap-3">
            <SubmitButton
              pendingText="Eliminando…"
              size="sm"
              variant="danger"
              disabled={!coincide}
            >
              Eliminar grupo
            </SubmitButton>
            <button
              type="button"
              onClick={() => {
                setAbierto(false);
                setEscrito("");
              }}
              className="text-xs font-semibold text-zinc-400 hover:text-white"
            >
              Cancelar
            </button>
          </div>
        </ActionForm>
      )}
    </Card>
  );
}
