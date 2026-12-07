"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconSilencio, IconSonido } from "@/components/icons";
import type { Tarjeta } from "./Historias";

/*
 * La música del resumen: "Football Promo" de SigmaMusicArt (Pixabay, licencia
 * de contenido de Pixabay: se puede usar sin citar). En loop, entra de a poco,
 * se pausa si salís de la app y recuerda si la silenciaste.
 */
const PISTA = "/resumen/musica.mp3";
const VOLUMEN = 0.55;
const CLAVE_SILENCIO = "resumen-musica-silenciada";

export function useMusica({ pausada }: { pausada: boolean }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [silenciada, setSilenciada] = useState(false);

  // Sube el volumen de a poco.
  const sonar = useCallback(() => {
    const a = audio.current;
    if (!a || a.muted || !a.paused) return;
    a.volume = 0;
    a.play()
      .then(() => {
        const desde = performance.now();
        const paso = () => {
          const t = Math.min(1, (performance.now() - desde) / 1500);
          a.volume = VOLUMEN * t;
          if (t < 1) requestAnimationFrame(paso);
        };
        requestAnimationFrame(paso);
      })
      // Sin un toque antes, el navegador no deja sonar: arranca con el primer toque.
      .catch(() => {});
  }, []);

  useEffect(() => {
    const a = new Audio(PISTA);
    a.loop = true;
    a.preload = "auto";
    let callada = false;
    try {
      callada = localStorage.getItem(CLAVE_SILENCIO) === "1";
    } catch {
      // Sin storage, suena.
    }
    a.muted = callada;
    audio.current = a;
    async function arrancar() {
      setSilenciada(callada);
      sonar();
    }
    arrancar();

    const primerToque = () => sonar();
    const alOcultar = () => (document.hidden ? a.pause() : sonar());
    window.addEventListener("pointerdown", primerToque);
    document.addEventListener("visibilitychange", alOcultar);
    return () => {
      window.removeEventListener("pointerdown", primerToque);
      document.removeEventListener("visibilitychange", alOcultar);
      a.pause();
      audio.current = null;
    };
  }, [sonar]);

  // Con la hoja de compartir abierta, se escucha más bajo.
  useEffect(() => {
    const a = audio.current;
    if (a && !a.paused) a.volume = pausada ? VOLUMEN / 3 : VOLUMEN;
  }, [pausada]);

  const alternar = useCallback(() => {
    const a = audio.current;
    if (!a) return;
    const callar = !a.muted;
    a.muted = callar;
    setSilenciada(callar);
    try {
      localStorage.setItem(CLAVE_SILENCIO, callar ? "1" : "0");
    } catch {
      // Sin storage se olvida al cerrar.
    }
    if (!callar) sonar();
  }, [sonar]);

  const boton = useCallback(
    (tinta: Tarjeta["tinta"]) => (
      <button
        type="button"
        data-interactivo
        onClick={alternar}
        aria-label={silenciada ? "Activar música" : "Silenciar música"}
        className={`rounded-full p-2 ${tinta === "clara" ? "text-white/90 hover:bg-white/10" : "text-black/80 hover:bg-black/10"}`}
      >
        {silenciada ? <IconSilencio className="h-6 w-6" /> : <IconSonido className="h-6 w-6" />}
      </button>
    ),
    [alternar, silenciada]
  );

  return boton;
}
