"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { votarEncuesta, eliminarEncuesta } from "@/lib/actions/encuestas";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import { IconTrash } from "@/components/icons";

interface OpcionConVotos {
  id: string;
  texto: string;
  votos: number;
}

export default function EncuestaCard({
  encuestaId,
  pregunta,
  creadorApodo,
  cierraEn,
  cerrada,
  opciones,
  multiple,
  votantes,
  misVotos,
  puedoBorrar,
}: {
  encuestaId: string;
  pregunta: string;
  creadorApodo: string;
  cierraEn: string;
  cerrada: boolean;
  opciones: OpcionConVotos[];
  /** Se pueden marcar varias opciones y se confirman con "Votar". */
  multiple: boolean;
  /** Cuánta gente votó (en las de varias opciones no es la suma de votos). */
  votantes: number;
  misVotos: string[];
  puedoBorrar: boolean;
}) {
  const router = useRouter();
  const [votando, setVotando] = useState(false);
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const yaVote = misVotos.length > 0;
  const soloLectura = cerrada || yaVote;

  async function votar(opcionIds: string[]) {
    setVotando(true);
    setError(null);
    const formData = new FormData();
    formData.set("encuesta_id", encuestaId);
    for (const id of opcionIds) formData.append("opcion_id", id);
    const result = await votarEncuesta(formData);
    setVotando(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setElegidas([]);
    router.refresh();
  }

  function handleTocarOpcion(opcionId: string) {
    // Una sola opción: tocar es votar, como siempre. Varias: se van marcando
    // y se confirman todas juntas con el botón (el voto no se cambia después).
    if (!multiple) {
      votar([opcionId]);
      return;
    }
    setElegidas((prev) =>
      prev.includes(opcionId) ? prev.filter((id) => id !== opcionId) : [...prev, opcionId]
    );
  }

  async function handleEliminar() {
    const formData = new FormData();
    formData.set("encuesta_id", encuestaId);
    const result = await eliminarEncuesta(formData);
    if (result.error) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  const fechaCierre = new Date(cierraEn).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    // "20:00", no "08:00 p. m.".
    hourCycle: "h23",
    // En el servidor (UTC) y en el celu tiene que dar la misma hora.
    timeZone: "America/Argentina/Buenos_Aires",
  });

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-white">{pregunta}</p>
          <p className="mt-0.5 text-xs text-zinc-500">
            Creada por {creadorApodo} · {cerrada ? "Cerró" : "Cierra"} {fechaCierre}
            {multiple && " · Varias respuestas"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant={cerrada ? "neutral" : "primary"}>{cerrada ? "Cerrada" : "Abierta"}</Badge>
          {puedoBorrar && (
            <form action={handleEliminar}>
              <ConfirmSubmitButton
                confirmMessage="¿Borrar esta encuesta?"
                confirmLabel="Borrar"
                className="text-zinc-500 hover:text-danger-400"
              >
                <IconTrash className="h-4 w-4" />
              </ConfirmSubmitButton>
            </form>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {opciones.map((op) => {
          // Sobre la gente que votó: en las de varias opciones los
          // porcentajes pueden sumar más de 100 (como en WhatsApp).
          const pct = votantes > 0 ? Math.round((op.votos / votantes) * 100) : 0;
          const esMiVoto = misVotos.includes(op.id);
          const marcada = esMiVoto || elegidas.includes(op.id);
          const verResultados = soloLectura || (votando && !multiple);
          return (
            <button
              key={op.id}
              type="button"
              disabled={soloLectura || votando}
              onClick={() => handleTocarOpcion(op.id)}
              aria-pressed={multiple && !soloLectura ? marcada : undefined}
              className={`relative overflow-hidden rounded-lg border px-3 py-2 text-left text-sm transition disabled:cursor-default ${
                marcada
                  ? "border-primary-500/50"
                  : "border-border hover:border-border-strong"
              }`}
            >
              {verResultados && (
                <div
                  className={`absolute inset-y-0 left-0 ${esMiVoto ? "bg-primary-500/20" : "bg-white/10"}`}
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2.5">
                  {multiple && (
                    <span
                      aria-hidden
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${
                        marcada
                          ? "border-primary-400 bg-primary-500 text-black"
                          : "border-zinc-500"
                      }`}
                    >
                      {marcada && "✓"}
                    </span>
                  )}
                  <span className={marcada ? "font-semibold text-white" : "text-zinc-200"}>
                    {op.texto}
                  </span>
                </span>
                {verResultados && (
                  <span className="shrink-0 tabular-nums text-zinc-400">
                    {pct}% · {op.votos}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {!soloLectura && multiple && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-zinc-500">Marcá una o más opciones.</p>
          <Button
            type="button"
            size="sm"
            disabled={elegidas.length === 0 || votando}
            onClick={() => votar(elegidas)}
          >
            {votando ? "Votando..." : "Votar"}
          </Button>
        </div>
      )}
      {!soloLectura && !multiple && (
        <p className="text-xs text-zinc-500">Tocá una opción para votar.</p>
      )}
      {soloLectura && (
        <p className="text-xs text-zinc-500">
          {votantes === 1 ? "Votó 1 persona" : `Votaron ${votantes} personas`}
        </p>
      )}
      {error && <p className="text-xs text-danger-400">{error}</p>}
    </Card>
  );
}
