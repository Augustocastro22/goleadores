import { buttonClass } from "@/components/ui/Button";
import type { Plataforma } from "@/lib/push/use-push-subscription";

const fuerte = "font-medium text-zinc-300";

/**
 * Esta misma página para el navegador del celular: en Android, un intent que
 * la abre en Chrome; en iPhone, el esquema x-safari-https que la abre en
 * Safari (iOS 17 o más nuevo). Sin el fbclid que le agrega Instagram.
 */
function enlaceAlNavegador(plataforma: Plataforma): string | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  url.searchParams.delete("fbclid");
  url.hash = "";
  if (plataforma === "android") {
    const esquema = url.protocol.replace(":", "");
    return (
      `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${esquema};` +
      `package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.href)};end`
    );
  }
  if (plataforma === "ios") return `x-safari-${url.href}`;
  return null;
}

/**
 * Para salir del navegador de Instagram, Facebook o TikTok, que no deja
 * recibir notificaciones: un botón que abre la página en Chrome o Safari y,
 * por si la app no lo deja, cómo hacerlo desde su menú.
 */
export default function AbrirEnNavegador({ plataforma, className = "" }: { plataforma: Plataforma; className?: string }) {
  const enlace = enlaceAlNavegador(plataforma);
  const navegador = plataforma === "ios" ? "Safari" : "Chrome";
  const menu = (
    <>
      Tocá <span className={fuerte}>{plataforma === "android" ? "⋮" : "⋯"}</span> arriba a la derecha →{" "}
      <span className={fuerte}>Abrir en el navegador</span>
    </>
  );

  if (!enlace) {
    return (
      <p className={className}>
        Estás en el navegador de otra app (Instagram, Facebook o TikTok), que no deja recibir notificaciones. {menu} y
        activalas desde ahí.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className={className}>
        Estás en el navegador de otra app (Instagram, Facebook o TikTok), que no deja recibir notificaciones. Abrí esta
        página en {navegador}:
      </p>
      <a href={enlace} className={buttonClass("primary", "md", "w-full")}>
        Abrir en {navegador}
      </a>
      <p className="text-center text-xs text-zinc-500">¿No se abrió? {menu}.</p>
    </div>
  );
}
