"use client";

import { useState, useTransition } from "react";
import GolesInput from "@/components/GolesInput";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { cargarQuienesJugaron } from "@/lib/actions/rival";
import { error as vibrarError, tap } from "@/lib/haptics";

interface Jugador {
  id: string;
  nombre: string;
  apodo: string;
  fotoUrl: string | null;
}

export default function JugaronForm({
  desafioId,
  grupoId,
  golesDelEquipo,
  jugadores,
}: {
  desafioId: string;
  grupoId: string;
  /** El resultado ya está cerrado: los goles de los jugadores no pueden sumar más. */
  golesDelEquipo: number;
  jugadores: Jugador[];
}) {
  // Los que jugaron, con sus goles.
  const [jugaron, setJugaron] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, guardar] = useTransition();

  const cantidad = Object.keys(jugaron).length;
  const goles = Object.values(jugaron).reduce((total, g) => total + g, 0);
  const deMas = goles - golesDelEquipo;
  const faltan = -deMas;

  function marcar(id: string) {
    tap();
    setJugaron((antes) => {
      const { [id]: estaba, ...resto } = antes;
      return estaba === undefined ? { ...antes, [id]: 0 } : resto;
    });
  }

  function enviar() {
    setError(null);
    guardar(async () => {
      const res = await cargarQuienesJugaron(
        desafioId,
        grupoId,
        Object.entries(jugaron).map(([id, g]) => ({ id, goles: g }))
      );
      if (res?.error) {
        vibrarError();
        setError(res.error);
      }
    });
  }

  let resumen = cantidad === 1 ? "1 jugador" : `${cantidad} jugadores`;
  if (deMas > 0) {
    resumen = `Cargaste ${goles} goles, pero el equipo hizo ${golesDelEquipo}. Sacale ${deMas === 1 ? "1 gol" : `${deMas} goles`} a alguien.`;
  } else if (golesDelEquipo > 0 && faltan > 0) {
    resumen += ` · ${goles} de ${golesDelEquipo} goles. ${faltan === 1 ? "El que falta va" : `Los ${faltan} que faltan van`} a Otros.`;
  } else if (golesDelEquipo > 0) {
    resumen += ` · ${golesDelEquipo === 1 ? "el gol ya está repartido" : `los ${golesDelEquipo} goles ya están repartidos`}`;
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="overflow-hidden">
        <ul className="divide-y divide-border">
          {jugadores.map((j) => {
            const jugo = jugaron[j.id] !== undefined;
            return (
              <li key={j.id} className="flex items-center gap-3 px-4 py-2.5">
                <label className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={jugo}
                    onChange={() => marcar(j.id)}
                    className="h-5 w-5 shrink-0 accent-primary-500"
                  />
                  <Avatar src={j.fotoUrl} alt={j.apodo} size={32} />
                  <span className="min-w-0">
                    <span className={`block truncate text-sm font-semibold ${jugo ? "text-white" : "text-zinc-400"}`}>
                      {j.apodo || j.nombre}
                    </span>
                    {j.apodo && <span className="block truncate text-xs text-zinc-500">{j.nombre}</span>}
                  </span>
                </label>
                {jugo && golesDelEquipo > 0 && (
                  <GolesInput
                    value={jugaron[j.id]}
                    onChange={(v) => setJugaron((antes) => ({ ...antes, [j.id]: v }))}
                    etiqueta={`goles de ${j.apodo || j.nombre}`}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      {cantidad > 0 && (
        <p role="status" className={`text-sm ${deMas > 0 ? "text-danger-400" : "text-zinc-400"}`}>
          {resumen}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger-400">
          {error}
        </p>
      )}
      <Button type="button" onClick={enviar} disabled={guardando || cantidad === 0 || deMas > 0}>
        {guardando ? "Guardando…" : "Guardar"}
      </Button>
    </div>
  );
}
