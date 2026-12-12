"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import HojaAvisos from "@/components/avisos/HojaAvisos";
import { IconBell, IconClose } from "@/components/icons";
import {
  sePuedenPedir,
  usePushSubscription,
} from "@/lib/push/use-push-subscription";
import { avisosSilenciados, silenciarAvisos } from "@/lib/push/no-mostrar";

const DISMISSED_KEY = "push-banner-dismissed-at";
/** Si lo dejan para más tarde, vuelve a aparecer pasado este tiempo. */
const REAPARECE_MS = 3 * 24 * 60 * 60 * 1000;
/**
 * La hoja de los avisos se abre sola una vez por celular. En iPhone, la app del
 * ícono no comparte lo guardado con Safari: al abrirla por primera vez desde el
 * inicio se abre de nuevo, para dar el último paso.
 */
const HOJA_VISTA_KEY = "avisos-hoja-vista";

/**
 * Para activar los avisos desde el inicio: la primera vez, una hoja que explica
 * para qué sirven (o cómo agregarla al inicio del iPhone); después, un cartel.
 */
export default function PushBanner() {
  const push = usePushSubscription();
  const { estado, working, error, activar } = push;
  const [dismissed, setDismissed] = useState(true);
  const [hoja, setHoja] = useState<"no" | "sola" | "pedida">("no");

  useEffect(() => {
    async function cargar() {
      // Eligió "No mostrar más": el cartel no vuelve.
      if (avisosSilenciados()) return;
      try {
        const desde = Number(localStorage.getItem(DISMISSED_KEY));
        setDismissed(desde > 0 && Date.now() - desde < REAPARECE_MS);
      } catch {
        setDismissed(false);
      }
    }
    cargar();
  }, []);

  // La primera vez, la hoja se abre sola, un ratito después de que se ve la pantalla.
  useEffect(() => {
    if (!sePuedenPedir(estado) || avisosSilenciados()) return;
    try {
      if (localStorage.getItem(HOJA_VISTA_KEY)) return;
    } catch {
      return;
    }
    const t = setTimeout(() => {
      try {
        localStorage.setItem(HOJA_VISTA_KEY, String(Date.now()));
      } catch {
        // Sin storage se volvería a abrir en cada visita: mejor no abrirla.
        return;
      }
      setHoja("sola");
    }, 900);
    return () => clearTimeout(t);
  }, [estado]);

  function masTarde() {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {
      // Sin storage se oculta igual hasta recargar.
    }
    setDismissed(true);
  }

  function cerrarHoja() {
    // Si se abrió sola y la cerró sin activarlos, el cartel espera unos días para no insistir.
    if (hoja === "sola" && push.estado !== "activo") masTarde();
    setHoja("no");
  }

  function noMostrarMas() {
    silenciarAvisos();
    setDismissed(true);
    setHoja("no");
  }

  // La hoja va siempre en el mismo lugar: al activarlos desde ella, el cartel se va pero la hoja sigue abierta con el "Listo".
  return (
    <>
      {sePuedenPedir(estado) && !dismissed && (
        <div className="mb-4 rounded-2xl border border-primary-500/30 bg-primary-500/10 px-3 py-2.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-500/20 text-primary-400">
              <IconBell className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white">Activá los avisos</p>
              <p className="text-xs text-zinc-400">
                Enterate cuando te convocan, salen los equipos o se abre la
                votación.
              </p>
            </div>
            {estado === "inactivo" ? (
              <Button
                type="button"
                onClick={activar}
                disabled={working}
                size="sm"
                className="shrink-0"
              >
                {working ? "Activando..." : "Activar"}
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => setHoja("pedida")}
                size="sm"
                className="shrink-0"
              >
                Ver cómo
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
          {error && <p className="mt-2 text-xs text-danger-400">{error}</p>}
        </div>
      )}
      <HojaAvisos
        abierta={hoja !== "no"}
        onCerrar={cerrarHoja}
        onNoMostrarMas={noMostrarMas}
        push={push}
      />
    </>
  );
}
