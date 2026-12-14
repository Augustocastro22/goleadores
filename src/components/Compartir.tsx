"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import { IconChevronRight, IconClose, IconDownload, IconShare } from "@/components/icons";
import { COLOR_BASE } from "@/lib/compartir/temas";

export type Formato = "historia" | "publicacion" | "cuadrado";

const NOMBRE_FORMATO: Record<Formato, string> = { historia: "Historia", publicacion: "Publicación", cuadrado: "Cuadrado" };
const PROPORCION: Record<Formato, string> = { historia: "aspect-[9/16]", publicacion: "aspect-[4/5]", cuadrado: "aspect-square" };

/**
 * Colores de camiseta para elegir de un toque (la paleta queda para los demás).
 * El fondo sale oscuro de cualquier color y el texto se aclara si hace falta
 * (ver crearTema): el blanco da un fondo negro con detalles blancos.
 */
const COLORES_EQUIPO: { hex: string; nombre: string }[] = [
  { hex: COLOR_BASE, nombre: "Verde" },
  { hex: "ef4444", nombre: "Rojo" },
  { hex: "2563eb", nombre: "Azul" },
  { hex: "38bdf8", nombre: "Celeste" },
  { hex: "facc15", nombre: "Amarillo" },
  { hex: "9f1239", nombre: "Bordó" },
  { hex: "ffffff", nombre: "Blanco y negro" },
];

export interface Imagen {
  /** /api/compartir?que=... sin el formato (lo agrega la hoja). */
  ruta: string;
  /** Para el menú de compartir del celular. */
  titulo: string;
  /** Nombre del archivo, sin ".png". */
  archivo: string;
  /** Otras maneras de ver lo mismo (podio o lista, apodos o nombres, el fondo...): se eligen en la hoja. */
  opciones?: OpcionImagen[];
  /** Los tamaños que se ofrecen; el primero viene elegido. Por defecto, historia y cuadrado. */
  formatos?: Formato[];
}

export interface OpcionImagen {
  /** El parámetro que se agrega a la ruta. */
  param: string;
  /** La primera es la que viene elegida (o la última que eligió en este celular, si `recordar`). */
  items: { id: string; label: string; aviso?: AvisoOpcion }[];
  /** Acordarse de lo elegido para la próxima vez (el color y el diseño: cada grupo suele querer siempre el mismo). */
  recordar?: boolean;
  /**
   * Dónde se muestra. Por defecto, una fila de botones a la vista. "paleta": el selector de color
   * del celular (en vez de `items`). "chips": los diseños, chicos y en la misma fila que la paleta.
   * "ajuste": plegada en "Ajustes", para lo que se elige una vez y no se toca más (apodos o nombres).
   */
  modo?: "paleta" | "chips" | "ajuste";
  /** El rótulo de la opción cuando está en Ajustes. */
  titulo?: string;
  /** Con "paleta": el color con el que arranca (6 dígitos hex, sin "#"). */
  paletaInicial?: string;
}

/** Algo para saber cuando se elige esa opción (por ejemplo, que la cancha sale armada sola), con un link para arreglarlo. */
export interface AvisoOpcion {
  texto: string;
  enlace?: { href: string; texto: string };
}

const esHex6 = (valor: string) => /^[0-9a-f]{6}$/i.test(valor);

/** La paleta: un círculo con el color actual y un borde de arcoíris; abre el selector de color del celular. */
function PuntoPaleta({ color, elegida, onElegir }: { color: string; elegida: boolean; onElegir: (hex: string) => void }) {
  const [pendiente, setPendiente] = useState<string | null>(null);

  // El selector avisa mientras se arrastra: se espera a que se quede quieto para no pedir una imagen por cada tono.
  useEffect(() => {
    if (!pendiente) return;
    const t = setTimeout(() => {
      onElegir(pendiente);
      setPendiente(null);
    }, 450);
    return () => clearTimeout(t);
  }, [pendiente, onElegir]);

  const mostrado = pendiente ?? color;
  return (
    <label
      title="Otro color"
      className={`relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full p-[3px] transition active:scale-95 ${
        elegida ? "ring-2 ring-white ring-offset-2 ring-offset-surface" : ""
      }`}
      style={{ background: "conic-gradient(#f87171, #fbbf24, #34d399, #38bdf8, #a78bfa, #f472b6, #f87171)" }}
    >
      <span
        className="h-full w-full rounded-full border-2 border-surface"
        style={{ backgroundColor: elegida || pendiente ? `#${mostrado}` : "#27272a" }}
      />
      <span className="sr-only">Elegir otro color</span>
      <input
        type="color"
        value={`#${mostrado}`}
        onChange={(e) => setPendiente(e.target.value.slice(1))}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

const claveGuardada = (param: string) => `compartir-${param}`;

/** Lo elegido al abrir la hoja: lo recordado si sigue siendo una opción, y si no, la primera. */
function elegidasIniciales(opciones: OpcionImagen[] = []): Record<string, string> {
  const elegidas: Record<string, string> = {};
  for (const o of opciones) {
    let id = o.items[0]?.id ?? o.paletaInicial ?? "";
    if (o.recordar) {
      try {
        const guardada = localStorage.getItem(claveGuardada(o.param));
        const valida = o.modo === "paleta" ? esHex6(guardada ?? "") : o.items.some((i) => i.id === guardada);
        if (guardada && valida) id = guardada;
      } catch {
        // Sin storage, la primera.
      }
    }
    elegidas[o.param] = id;
  }
  return elegidas;
}

/**
 * La hoja de abajo para compartir una imagen: vista previa, los colores y
 * el fondo, el formato (historia, publicación o cuadrado) y "Compartir" (el menú del celular: WhatsApp,
 * historias...) o "Descargar". La imagen se pide apenas se abre, así al
 * tocar "Compartir" ya está lista: iOS solo deja abrir el menú si es justo
 * después del toque, sin esperar una descarga en el medio.
 */
export function HojaCompartir({
  ruta,
  titulo,
  archivo,
  opciones,
  formatos = ["historia", "cuadrado"],
  onCerrar,
}: Imagen & { onCerrar: () => void }) {
  const [formato, setFormato] = useState<Formato>(formatos[0]);
  const [elegidas, setElegidas] = useState(() => elegidasIniciales(opciones));
  // Qué imagen es (formato y opciones): la que está lista tiene que ser justo la que se pidió.
  const extra = (opciones ?? []).map((o) => `&${o.param}=${encodeURIComponent(elegidas[o.param])}`).join("");
  const clave = `${formato}${extra}`;
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false);
  // Una opción con una sola alternativa no se muestra: no hay nada que elegir.
  const conAlternativas = (opciones ?? []).filter((o) => o.items.length > 1);
  const paleta = (opciones ?? []).find((o) => o.modo === "paleta");
  const chips = conAlternativas.find((o) => o.modo === "chips");
  const enAjustes = conAlternativas.filter((o) => o.modo === "ajuste");
  const visibles = conAlternativas.filter((o) => !o.modo);

  function elegir(o: OpcionImagen, id: string) {
    setElegidas((actuales) => ({ ...actuales, [o.param]: id }));
    if (o.recordar) {
      try {
        localStorage.setItem(claveGuardada(o.param), id);
      } catch {
        // Sin storage no se recuerda, y listo.
      }
    }
  }
  const [imagen, setImagen] = useState<{ clave: string; archivo: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [puedeCompartir, setPuedeCompartir] = useState(false);

  useEffect(() => {
    const control = new AbortController();
    let url: string | null = null;
    async function cargar() {
      setError(null);
      try {
        const res = await fetch(`${ruta}&formato=${formato}${extra}`, { signal: control.signal });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        const nombre = [archivo, ...(opciones ?? []).map((o) => elegidas[o.param]), formato].filter(Boolean).join("-");
        const file = new File([blob], `${nombre}.png`, { type: "image/png" });
        url = URL.createObjectURL(blob);
        setImagen({ clave, archivo: file, url });
        setPuedeCompartir(typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }));
      } catch {
        if (!control.signal.aborted) setError("No se pudo armar la imagen. Probá de nuevo.");
      }
    }
    cargar();
    return () => {
      control.abort();
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `clave`, `extra` y `elegidas` cambian juntas con `clave`
  }, [ruta, archivo, clave]);

  // Escape cierra, como cualquier hoja.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCerrar]);

  const lista = imagen?.clave === clave ? imagen : null;

  async function compartir() {
    if (!lista) return;
    try {
      await navigator.share({ files: [lista.archivo], title: titulo });
    } catch (e) {
      // Cerrar el menú sin elegir nada no es un error.
      if ((e as Error).name !== "AbortError") setError("No se pudo compartir. Probá con Descargar.");
    }
  }

  function descargar() {
    if (!lista) return;
    const a = document.createElement("a");
    a.href = lista.url;
    a.download = lista.archivo.name;
    a.click();
  }

  return (
    <div
      className="fondo-aparece fixed inset-0 z-50 flex items-end justify-center bg-black/60"
      onClick={onCerrar}
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
    >
      <div
        className="hoja-sube max-h-[96dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-border bg-surface px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-white">{titulo}</p>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/5 hover:text-white"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        <div className="relative flex h-[34vh] items-center justify-center">
          {imagen && !error ? (
            <>
              {/* Mientras se arma la nueva se sigue viendo la anterior, apagada y con el aviso encima. */}
              {/* eslint-disable-next-line @next/next/no-img-element -- es un blob recién generado, no una imagen del sitio */}
              <img
                key={imagen.url}
                src={imagen.url}
                alt="Vista previa"
                className={`entrada max-h-full max-w-full rounded-xl border border-border transition duration-300 ${
                  lista ? "" : "scale-[0.97] opacity-30 blur-[1px]"
                }`}
              />
              {!lista && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <AvisoCargando texto="Actualizando la imagen…" />
                </div>
              )}
            </>
          ) : error ? (
            <p className="text-center text-sm text-danger-400">{error}</p>
          ) : (
            <CargandoImagen formato={formato} />
          )}
        </div>

        {/* Lo que se toca seguido, a la vista: qué mostrar (botones). */}
        {visibles.length > 0 && (
          <div className="mt-2 flex flex-col gap-2">
            {visibles.map((o) => (
              <Selector key={o.param} items={o.items} actual={elegidas[o.param]} onChange={(id) => elegir(o, id)} />
            ))}
          </div>
        )}

        {/* Lo que conviene saber de lo elegido (por ejemplo, que falta guardar la formación). */}
        {visibles.map((o) => {
          const aviso = o.items.find((i) => i.id === elegidas[o.param])?.aviso;
          return aviso ? (
            <div key={o.param} className="entrada mt-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-100">
              {aviso.texto}
              {aviso.enlace && (
                <Link href={aviso.enlace.href} className="ml-1 font-semibold whitespace-nowrap text-amber-300 underline underline-offset-2">
                  {aviso.enlace.texto}
                </Link>
              )}
            </div>
          ) : null;
        })}

        {/* El color y el fondo, a la vista: cada grupo lo pone con los colores de su camiseta. */}
        {paleta && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-semibold text-zinc-400">Los colores de tu equipo</p>
            <div className="flex items-center justify-between gap-1">
              {COLORES_EQUIPO.map((c) => {
                const elegido = elegidas[paleta.param].toLowerCase() === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => elegir(paleta, c.hex)}
                    title={c.nombre}
                    aria-label={c.nombre}
                    aria-pressed={elegido}
                    className={`h-9 w-9 shrink-0 rounded-full border-2 border-white/15 transition active:scale-95 ${
                      elegido ? "ring-2 ring-white ring-offset-2 ring-offset-surface" : ""
                    }`}
                    style={{
                      background: c.hex === "ffffff" ? "linear-gradient(135deg, #ffffff 50%, #18181b 50%)" : `#${c.hex}`,
                    }}
                  />
                );
              })}
              <PuntoPaleta
                color={elegidas[paleta.param]}
                elegida={!COLORES_EQUIPO.some((c) => c.hex === elegidas[paleta.param].toLowerCase())}
                onElegir={(hex) => elegir(paleta, hex)}
              />
            </div>
          </div>
        )}
        {chips && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-semibold text-zinc-400">Fondo</p>
            <Selector
              items={chips.items}
              actual={elegidas[chips.param]}
              onChange={(id) => elegir(chips, id)}
              columnas={chips.items.length > 4 ? 3 : undefined}
            />
          </div>
        )}

        {/* Lo que casi nunca cambia: los ajustes (plegados) y el formato. */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {enAjustes.length > 0 && (
              <button
                type="button"
                onClick={() => setAjustesAbiertos((v) => !v)}
                aria-expanded={ajustesAbiertos}
                className="flex items-center gap-1 text-xs font-semibold text-zinc-400 transition hover:text-white"
              >
                Ajustes
                <IconChevronRight className={`h-3.5 w-3.5 transition ${ajustesAbiertos ? "rotate-90" : ""}`} />
              </button>
            )}
          </div>
          <div className="flex rounded-lg border border-border bg-white/5 p-0.5">
            {formatos.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormato(f)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  formato === f ? "bg-primary-500/15 text-primary-400" : "text-zinc-400 hover:text-white"
                }`}
              >
                {NOMBRE_FORMATO[f]}
              </button>
            ))}
          </div>
        </div>
        {ajustesAbiertos && (
          <div className="mt-2 flex flex-col gap-2">
            {enAjustes.map((o) => (
              <div key={o.param} className="flex flex-col gap-1">
                <p className="text-xs text-zinc-500">{o.titulo}</p>
                <Selector items={o.items} actual={elegidas[o.param]} onChange={(id) => elegir(o, id)} />
              </div>
            ))}
          </div>
        )}
        <div className="h-3" />

        {lista && error && <p className="mb-2 text-center text-sm text-danger-400">{error}</p>}
        <div className="flex flex-col gap-2">
          {!lista && !error ? (
            // Mientras se arma, el botón dice qué pasa (no queda apagado sin explicación).
            <Button type="button" disabled>
              <Pelotita /> Armando la imagen…
            </Button>
          ) : (
            <>
              {puedeCompartir && (
                <Button type="button" onClick={compartir} disabled={!lista}>
                  <IconShare className="h-4 w-4" /> Compartir
                </Button>
              )}
              <Button type="button" variant={puedeCompartir ? "secondary" : "primary"} onClick={descargar} disabled={!lista}>
                <IconDownload className="h-4 w-4" /> Descargar imagen
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Una pelota que gira: lo que se muestra mientras se arma una imagen. */
export function Pelotita({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`animate-spin [animation-duration:1.1s] ${className}`}>
      <circle cx="12" cy="12" r="10.5" fill="white" stroke="currentColor" strokeWidth="1.5" opacity="0.95" />
      <polygon points="12,7 16.6,10.3 14.8,15.7 9.2,15.7 7.4,10.3" fill="#18181b" />
      <path
        d="M12 7V2.5M16.6 10.3l4.4-1.4M14.8 15.7l2.7 3.8M9.2 15.7l-2.7 3.8M7.4 10.3L3 8.9"
        stroke="#18181b"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

function AvisoCargando({ texto }: { texto: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-border bg-surface/90 px-3.5 py-2 text-sm font-medium text-zinc-200 shadow-lg shadow-black/40 backdrop-blur">
      <Pelotita />
      {texto}
    </div>
  );
}

/** Lo que va mientras se arma la primera imagen (tarda unos segundos: baja las fotos). */
const PASOS = ["Bajando las fotos…", "Pintando la cancha…", "Acomodando a los jugadores…", "Dándole los últimos toques…"];

function CargandoImagen({ formato }: { formato: Formato }) {
  const [paso, setPaso] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setPaso((p) => Math.min(p + 1, PASOS.length - 1)), 1400);
    return () => clearInterval(t);
  }, []);
  return (
    <div
      role="status"
      className={`esqueleto relative flex h-full flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border border-border ${PROPORCION[formato]}`}
    >
      <Pelotita className="h-9 w-9 text-zinc-700" />
      <p key={paso} className="entrada px-3 text-center text-xs font-medium text-zinc-300">
        {PASOS[paso]}
      </p>
      {/* Barra que avanza sola: no sabemos cuánto falta, pero se nota que avanza. */}
      <div className="absolute inset-x-4 bottom-4 h-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-primary-400 transition-[width] duration-[1400ms] ease-out" style={{ width: `${((paso + 1) / (PASOS.length + 1)) * 100}%` }} />
      </div>
    </div>
  );
}

/** Dos o tres opciones en una fila (o en una grilla de `columnas`, si son muchas), una elegida. */
function Selector<T extends string>({
  items,
  actual,
  onChange,
  columnas,
}: {
  items: { id: T; label: string; color?: string }[];
  actual: string;
  onChange: (id: T) => void;
  columnas?: 3;
}) {
  return (
    <div className={`rounded-xl border border-border bg-white/5 p-1 ${columnas ? "grid grid-cols-3 gap-0.5" : "flex"}`}>
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          onClick={() => onChange(i.id)}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold transition ${
            actual === i.id ? "bg-primary-500/15 text-primary-400" : "text-zinc-400 hover:text-white"
          }`}
        >
          {i.color && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: i.color }} />}
          {i.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Lo que abre la hoja: el ícono chico de compartir (al lado de un título) o,
 * con `etiqueta`, un botón con texto, para cuando el ícono solo no se nota.
 */
export function BotonCompartir({
  className = "",
  etiqueta,
  ...imagen
}: Imagen & { className?: string; etiqueta?: string }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        aria-label={`Compartir: ${imagen.titulo}`}
        title="Compartir"
        className={
          etiqueta
            ? `inline-flex items-center gap-2 rounded-xl border border-border-strong bg-white/5 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-white/10 ${className}`
            : `flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/5 hover:text-white ${className}`
        }
      >
        <IconShare className="h-[18px] w-[18px]" />
        {etiqueta}
      </button>
      {abierta && <HojaCompartir {...imagen} onCerrar={() => setAbierta(false)} />}
    </>
  );
}

