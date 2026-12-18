"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { IconClose, IconDots } from "@/components/icons";
import type { Plataforma } from "@/lib/push/use-push-subscription";
import { Marcado, Paso } from "./GuiaIphone";

const fuerte = "font-medium text-zinc-300";

/** Esta misma página, sin el fbclid que le agrega Instagram. */
function direccionLimpia(): URL | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  url.searchParams.delete("fbclid");
  url.hash = "";
  return url;
}

/** Un intent de Android que abre la página en Chrome (si no está, la vuelve a cargar acá). */
function enlaceChrome(url: URL): string {
  const esquema = url.protocol.replace(":", "");
  return (
    `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${esquema};` +
    `package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.href)};end`
  );
}

/**
 * Para salir del navegador de Instagram, Facebook o TikTok, que no deja
 * recibir notificaciones. En Android, un botón que abre la página en Chrome. En
 * iPhone no hay forma de que la página abra Safari sola (Instagram lo bloquea):
 * los pasos del menú de Instagram con dibujos y, si no aparece esa opción,
 * copiar el link para pegarlo en Safari.
 */
export default function AbrirEnNavegador({ plataforma, className = "" }: { plataforma: Plataforma; className?: string }) {
  const url = direccionLimpia();
  const intro = "Estás en el navegador de otra app (Instagram, Facebook o TikTok), que no deja recibir notificaciones.";

  if (url && plataforma === "android") {
    return (
      <div className="flex flex-col gap-3">
        <p className={className}>{intro} Abrí esta página en Chrome:</p>
        <a href={enlaceChrome(url)} className={buttonClass("primary", "md", "w-full")}>
          Abrir en Chrome
        </a>
        <p className="text-center text-xs text-zinc-500">
          ¿No se abrió? Tocá <span className={fuerte}>⋮</span> arriba a la derecha →{" "}
          <span className={fuerte}>Abrir en el navegador</span>.
        </p>
      </div>
    );
  }

  if (url && plataforma === "ios") {
    return (
      <div className="flex flex-col gap-3">
        <p className={className}>{intro} Abrí esta página en Safari:</p>
        <ol className="flex flex-col gap-2.5">
          <Paso
            numero={1}
            titulo="Tocá los tres puntitos"
            ayuda="Están arriba a la derecha, en la barra de Instagram."
            dibujo={<BarraInstagram />}
          />
          <Paso
            numero={2}
            titulo="Elegí Abrir en el navegador externo"
            ayuda="Según la versión puede decir «Abrir en Safari». Se abre esta misma página."
            dibujo={<MenuInstagram />}
          />
        </ol>
        <CopiarLink url={url.href} />
      </div>
    );
  }

  return (
    <p className={className}>
      {intro} Tocá <span className={fuerte}>⋯</span> arriba a la derecha →{" "}
      <span className={fuerte}>Abrir en el navegador</span> y activalas desde ahí.
    </p>
  );
}

/** Por si en el menú no aparece la opción: copiar el link y pegarlo en Safari. */
function CopiarLink({ url }: { url: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
    } catch {
      // Sin permiso para el portapapeles: queda el link a la vista para copiarlo a mano.
      setCopiado(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <p className="text-xs text-zinc-500">¿No aparece esa opción? Copiá el link y pegalo en Safari.</p>
      <button type="button" onClick={copiar} className={buttonClass("secondary", "sm", "w-full")}>
        {copiado ? "¡Link copiado! Pegalo en Safari" : "Copiar el link"}
      </button>
      <p className="select-all text-xs text-zinc-600">{url.replace(/^https?:\/\//, "")}</p>
    </div>
  );
}

/** La barra de arriba del navegador de Instagram, con los tres puntitos marcados. */
function BarraInstagram() {
  return (
    <div className="flex h-10 items-center gap-2 rounded-xl bg-zinc-800/80 px-3 text-zinc-300" aria-hidden="true">
      <IconClose className="h-4 w-4" />
      <span className="min-w-0 flex-1 truncate text-center text-xs text-zinc-400">goleadores.ar</span>
      <Marcado>
        <IconDots className="h-5 w-5 text-zinc-200" />
      </Marcado>
    </div>
  );
}

/** El menú de los tres puntitos, con la opción para abrirla afuera marcada. */
function MenuInstagram() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl bg-zinc-800/80 text-sm" aria-hidden="true">
      <span className="px-3 py-2 text-zinc-500">Copiar enlace</span>
      <span className="border-t border-white/5 bg-white/[0.06] px-3 py-2 font-semibold text-white ring-2 ring-inset ring-gold-400/70">
        Abrir en el navegador externo
      </span>
    </div>
  );
}
