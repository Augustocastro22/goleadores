"use client";

import Link from "next/link";
import Button, { buttonClass } from "@/components/ui/Button";
import PushInstrucciones from "@/components/PushInstrucciones";
import { IconBell } from "@/components/icons";
import type { PushSubscripcion } from "@/lib/push/use-push-subscription";
import AbrirEnNavegador from "./AbrirEnNavegador";
import EjemplosAvisos from "./EjemplosAvisos";
import GuiaIphone from "./GuiaIphone";

/** El título que va arriba del panel, según en qué está ese celular. */
export function tituloAvisos({ estado, plataforma, instalada }: PushSubscripcion): string {
  if (estado === "activo") return "Avisos activados";
  if (estado === "requiere-instalar") return "En iPhone son 3 pasos";
  if (estado === "navegador-app") {
    return plataforma === "ios" ? "Abrilo en Safari" : plataforma === "android" ? "Abrilo en Chrome" : "Abrilo en el navegador";
  }
  if (estado === "denegado") return "Los avisos están bloqueados";
  if (estado === "inactivo" && plataforma === "ios" && instalada) return "Último paso";
  if (estado === "inactivo") return "Que no se arme el partido sin vos";
  return "Avisos";
}

/**
 * Lo necesario para activar los avisos en este celular, según el caso: el botón
 * (con ejemplos de lo que llega), la guía para agregarla al inicio del iPhone,
 * cómo salir del navegador de Instagram o cómo desbloquearlos.
 */
export default function PanelAvisos({
  push,
  conSesion = true,
  onListo,
}: {
  push: PushSubscripcion;
  /** Sin sesión no se puede guardar la suscripción: se ofrece entrar primero. */
  conSesion?: boolean;
  /** Con los avisos ya activados, el botón Listo (por ejemplo, para cerrar la hoja). */
  onListo?: () => void;
}) {
  const { estado, plataforma, navegador, instalada, working, error, activar } = push;

  if (estado === "cargando") return <div className="esqueleto h-48 rounded-2xl" />;

  if (estado === "activo") {
    return (
      <div className="flex flex-col items-center gap-2 py-2 text-center">
        <span className="salta flex h-14 w-14 items-center justify-center rounded-full bg-primary-500/15 text-primary-400">
          <IconBell className="h-7 w-7" />
        </span>
        <p className="font-semibold text-white">Listo, ya te llegan los avisos</p>
        <p className="text-sm text-zinc-400">
          Te avisamos cuando te convocan, cuando salen los equipos y cuando se abre la votación.
        </p>
        {onListo && (
          <Button type="button" onClick={onListo} className="mt-2 w-full">
            Listo
          </Button>
        )}
      </div>
    );
  }

  if (estado === "requiere-instalar") return <GuiaIphone navegador={navegador} />;

  // Desde el link de una historia o un posteo: primero salir de Instagram y,
  // en iPhone, ya ver los pasos que siguen en Safari.
  if (estado === "navegador-app") {
    return (
      <div className="flex flex-col gap-4">
        <AbrirEnNavegador plataforma={plataforma} className="text-sm text-zinc-300" />
        {plataforma === "ios" && (
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <p className="text-sm font-semibold text-white">Después, en Safari</p>
            <GuiaIphone navegador="safari" />
          </div>
        )}
        {plataforma === "android" && (
          <p className="border-t border-border pt-4 text-sm text-zinc-400">
            En Chrome {conSesion ? "" : "entrás con tu cuenta, "}tocás{" "}
            <span className="font-semibold text-zinc-200">Activar avisos</span> y después{" "}
            <span className="font-semibold text-zinc-200">Permitir</span>.
          </p>
        )}
      </div>
    );
  }

  if (estado === "inactivo") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-zinc-400">
          {plataforma === "ios" && instalada
            ? "Ya tenés Goleadores en tu inicio. Falta un toque y te llegan avisos como estos:"
            : "Te avisamos en el momento, aunque no tengas la app abierta:"}
        </p>
        <EjemplosAvisos />
        {conSesion ? (
          <Button type="button" onClick={activar} disabled={working} className="mt-1 w-full">
            <IconBell className="h-4 w-4" /> {working ? "Activando..." : "Activar avisos"}
          </Button>
        ) : (
          <Link href="/login" className={buttonClass("primary", "md", "mt-1 w-full")}>
            Entrá con tu cuenta para activarlos
          </Link>
        )}
        <p className="text-center text-xs text-zinc-500">
          Después tocá <span className="font-semibold text-zinc-300">Permitir</span> en el cartel que aparece.
        </p>
        {error && <p className="text-center text-sm text-danger-400">{error}</p>}
      </div>
    );
  }

  return <PushInstrucciones estado={estado} plataforma={plataforma} className="text-sm text-zinc-300" />;
}
