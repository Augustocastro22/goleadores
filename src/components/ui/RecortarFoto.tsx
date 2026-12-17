"use client";

import { useEffect, useRef, useState } from "react";
import Hoja from "./Hoja";
import Button from "./Button";

/**
 * Encuadre de una foto antes de subirla, como en cualquier app: se arrastra
 * para moverla y se acerca o aleja con los dedos, la ruedita o la barra. Sale
 * un cuadrado del tamaño pedido.
 *
 * - "circulo" (foto de perfil): la foto siempre llena el círculo.
 * - "escudo" (logo del grupo): también se puede alejar hasta que entre entera,
 *   para los escudos con fondo transparente; lo que sobra queda transparente.
 */
export default function RecortarFoto({
  archivo,
  forma,
  tamaño,
  formato,
  calidad = 0.9,
  onListo,
  onCancelar,
}: {
  archivo: File | null;
  forma: "circulo" | "escudo";
  tamaño: number;
  formato: "jpeg" | "png";
  calidad?: number;
  onListo: (foto: File) => void;
  onCancelar: () => void;
}) {
  return (
    <Hoja abierta={!!archivo} onCerrar={onCancelar} titulo="Encuadrá la foto">
      {archivo && (
        <Encuadre
          // Otra foto arranca de cero.
          key={`${archivo.name}-${archivo.size}-${archivo.lastModified}`}
          archivo={archivo}
          forma={forma}
          tamaño={tamaño}
          formato={formato}
          calidad={calidad}
          onListo={onListo}
          onCancelar={onCancelar}
        />
      )}
    </Hoja>
  );
}

const ZOOM_MAX = 5;

type Vista = { zoom: number; x: number; y: number };
type Natural = { w: number; h: number };

/** Deja la vista dentro de lo permitido: sin huecos (o, si la foto es más chica que el marco, sin salirse). */
function acotar(v: Vista, natural: Natural, zoomMin: number): Vista {
  const zoom = Math.min(ZOOM_MAX, Math.max(zoomMin, v.zoom));
  const cubrir = 1 / Math.min(natural.w, natural.h); // escala que llena un marco de lado 1
  const mx = Math.abs(natural.w * cubrir * zoom - 1) / 2;
  const my = Math.abs(natural.h * cubrir * zoom - 1) / 2;
  return { zoom, x: Math.min(mx, Math.max(-mx, v.x)), y: Math.min(my, Math.max(-my, v.y)) };
}

/** Cambia el zoom dejando quieto lo que está en el centro del marco. */
function conZoom(v: Vista, nuevo: number, natural: Natural, zoomMin: number): Vista {
  const zoom = Math.min(ZOOM_MAX, Math.max(zoomMin, nuevo));
  const f = zoom / v.zoom;
  return acotar({ zoom, x: v.x * f, y: v.y * f }, natural, zoomMin);
}

function Encuadre({
  archivo,
  forma,
  tamaño,
  formato,
  calidad,
  onListo,
  onCancelar,
}: {
  archivo: File;
  forma: "circulo" | "escudo";
  tamaño: number;
  formato: "jpeg" | "png";
  calidad: number;
  onListo: (foto: File) => void;
  onCancelar: () => void;
}) {
  const marcoRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  // La pantalla está armada por foto (key), así que el link local se crea una vez.
  const [url] = useState(() => URL.createObjectURL(archivo));
  const [natural, setNatural] = useState<Natural | null>(null);
  const [lado, setLado] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  // zoom 1 = la foto llena el cuadrado justo. x/y: cuánto se corrió el centro
  // de la foto respecto del centro del marco, en fracciones del lado del marco
  // (así no depende de cuánto mide el marco en pantalla).
  const [vista, setVista] = useState<Vista>({ zoom: 1, x: 0, y: 0 });
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ distancia: number; zoom: number } | null>(null);

  useEffect(() => {
    const marco = marcoRef.current;
    if (!marco) return;
    const medir = () => setLado(marco.clientWidth);
    const ro = new ResizeObserver(medir);
    ro.observe(marco);
    return () => ro.disconnect();
  }, []);

  // Cuánto se puede alejar: el perfil siempre lleno; el escudo, hasta verse entero.
  const zoomMin = natural && forma === "escudo" ? Math.min(natural.w, natural.h) / Math.max(natural.w, natural.h) : 1;

  function zoomear(nuevo: number) {
    if (natural) setVista((v) => conZoom(v, nuevo, natural, zoomMin));
  }

  function alApoyar(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      gesto.current = { distancia: Math.hypot(a.x - b.x, a.y - b.y), zoom: vista.zoom };
    }
  }

  function alMover(e: React.PointerEvent) {
    const antes = punteros.current.get(e.pointerId);
    if (!antes || !lado || !natural) return;
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Dos dedos: pellizco para acercar o alejar.
    if (punteros.current.size >= 2 && gesto.current) {
      const [a, b] = [...punteros.current.values()];
      const distancia = Math.hypot(a.x - b.x, a.y - b.y);
      zoomear(gesto.current.zoom * (distancia / gesto.current.distancia));
      return;
    }
    // Un dedo o el mouse: arrastrar.
    const dx = (e.clientX - antes.x) / lado;
    const dy = (e.clientY - antes.y) / lado;
    setVista((v) => acotar({ ...v, x: v.x + dx, y: v.y + dy }, natural, zoomMin));
  }

  function alSoltar(e: React.PointerEvent) {
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) gesto.current = null;
  }

  // La ruedita del mouse acerca y aleja. Va con addEventListener para poder
  // frenar el scroll de la página (onWheel de React es pasivo).
  useEffect(() => {
    const marco = marcoRef.current;
    if (!marco || !natural) return;
    const rueda = (e: WheelEvent) => {
      e.preventDefault();
      setVista((v) => conZoom(v, v.zoom * Math.exp(-e.deltaY * 0.0015), natural, zoomMin));
    };
    marco.addEventListener("wheel", rueda, { passive: false });
    return () => marco.removeEventListener("wheel", rueda);
  }, [natural, zoomMin]);

  async function usar() {
    const img = imgRef.current;
    if (!img || !natural) return;
    setProcesando(true);
    setError(null);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = tamaño;
      canvas.height = tamaño;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error();
      ctx.imageSmoothingQuality = "high";
      const escala = (tamaño / Math.min(natural.w, natural.h)) * vista.zoom;
      const ancho = natural.w * escala;
      const alto = natural.h * escala;
      ctx.drawImage(
        img,
        tamaño / 2 + vista.x * tamaño - ancho / 2,
        tamaño / 2 + vista.y * tamaño - alto / 2,
        ancho,
        alto
      );
      const blob: Blob = await new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error())), `image/${formato}`, calidad)
      );
      onListo(new File([blob], formato === "png" ? "imagen.png" : "avatar.jpg", { type: `image/${formato}` }));
    } catch {
      setError("No se pudo procesar la imagen.");
      setProcesando(false);
    }
  }

  const ancho = natural && lado ? (natural.w / Math.min(natural.w, natural.h)) * vista.zoom * lado : 0;
  const alto = natural && lado ? (natural.h / Math.min(natural.w, natural.h)) * vista.zoom * lado : 0;
  const redondeo = forma === "circulo" ? "50%" : "28%";

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={marcoRef}
        onPointerDown={alApoyar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        className="relative mx-auto aspect-square w-full max-w-[320px] cursor-grab touch-none overflow-hidden rounded-2xl bg-[repeating-conic-gradient(#ffffff0d_0%_25%,transparent_0%_50%)] bg-[length:20px_20px] select-none active:cursor-grabbing"
      >
        {url && (
          // eslint-disable-next-line @next/next/no-img-element -- es una foto local recién elegida, sin pasar por el servidor
          <img
            ref={imgRef}
            src={url}
            alt=""
            draggable={false}
            onLoad={(e) => {
              setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });
              // Ya cargada, la foto queda en la imagen: el link local no hace falta más.
              URL.revokeObjectURL(url);
            }}
            onError={() => {
              setError("No se pudo abrir esa imagen. Probá con otra.");
              URL.revokeObjectURL(url);
            }}
            className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
            style={{
              width: ancho,
              height: alto,
              visibility: ancho ? "visible" : "hidden",
              transform: `translate(calc(-50% + ${vista.x * lado}px), calc(-50% + ${vista.y * lado}px))`,
            }}
          />
        )}
        {/* Lo que queda afuera de la forma final se oscurece. */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ borderRadius: redondeo, boxShadow: "0 0 0 400px rgba(0,0,0,0.6), inset 0 0 0 2px rgba(255,255,255,0.75)" }}
        />
      </div>

      <div className="mx-auto flex w-full max-w-[320px] items-center gap-3">
        <span className="text-xs text-zinc-500">−</span>
        <input
          type="range"
          min={zoomMin}
          max={ZOOM_MAX}
          step={0.01}
          value={vista.zoom}
          onChange={(e) => zoomear(Number(e.target.value))}
          aria-label="Zoom"
          className="h-1 w-full cursor-pointer accent-primary-500"
          disabled={!natural}
        />
        <span className="text-xs text-zinc-500">+</span>
      </div>
      <p className="-mt-2 text-center text-xs text-zinc-500">Arrastrá para mover y pellizcá o usá la barra para acercar.</p>

      {error && <p className="text-center text-xs text-danger-400">{error}</p>}

      <div className="flex gap-2">
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancelar} disabled={procesando}>
          Cancelar
        </Button>
        <Button type="button" className="flex-1" onClick={usar} disabled={!natural || procesando}>
          {procesando ? "Preparando..." : "Usar foto"}
        </Button>
      </div>
    </div>
  );
}
