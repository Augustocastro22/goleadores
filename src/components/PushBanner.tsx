"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import PushInstrucciones from "@/components/PushInstrucciones";
import { IconBell, IconClose } from "@/components/icons";
import { usePushSubscription, type PushEstado } from "@/lib/push/use-push-subscription";

const DISMISSED_KEY = "push-banner-dismissed-at";
/** Si lo dejan para más tarde, vuelve a aparecer pasado este tiempo. */
const REAPARECE_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Los casos en que se puede hacer algo para recibirlas, incluido quien las
 * bloqueó (se le explica cómo desbloquearlas). "No soportado" queda en Perfil.
 */
const ESTADOS_VISIBLES: PushEstado[] = ["inactivo", "requiere-instalar", "navegador-app", "denegado"];

/** Cartel para activar notificaciones desde el inicio, para quien nunca entra a Perfil. */
export default function PushBanner() {
  const { estado, plataforma, working, error, activar } = usePushSubscription();
  const [dismissed, setDismissed] = useState(true);
  const [verComo, setVerComo] = useState(false);

  useEffect(() => {
    async function cargar() {
      try {
        const desde = Number(localStorage.getItem(DISMISSED_KEY));
        setDismissed(desde > 0 && Date.now() - desde < REAPARECE_MS);
      } catch {
        setDismissed(false);
      }
    }
    cargar();
  }, []);

  if (!ESTADOS_VISIBLES.includes(estado) || dismissed) return null;

  function masTarde() {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {
      // Sin storage se oculta igual hasta recargar.
    }
    setDismissed(true);
  }

  return (
    <div className="mb-4 rounded-2xl border border-primary-500/30 bg-primary-500/10 px-3 py-2.5">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-500/20 text-primary-400">
          <IconBell className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white">Activá las notificaciones</p>
          <p className="text-xs text-zinc-400">
            Para enterarte cuando te convocan.{" "}
            {estado !== "inactivo" && (
              <button
                type="button"
                onClick={() => setVerComo((v) => !v)}
                className="font-semibold text-primary-400 hover:text-primary-300"
              >
                ¿Cómo?
              </button>
            )}
          </p>
        </div>
        {estado === "inactivo" && (
          <Button type="button" onClick={activar} disabled={working} size="sm" className="shrink-0">
            {working ? "Activando..." : "Activar"}
          </Button>
        )}
        <button
          type="button"
          onClick={masTarde}
          aria-label="Más tarde"
          className="shrink-0 rounded-full p-1 text-zinc-500 transition hover:text-zinc-300"
        >
          <IconClose className="h-4 w-4" />
        </button>
      </div>

      {estado !== "inactivo" && verComo && (
        <PushInstrucciones estado={estado} plataforma={plataforma} className="mt-2 text-xs text-zinc-300" />
      )}
      {error && <p className="mt-2 text-xs text-danger-400">{error}</p>}
    </div>
  );
}
