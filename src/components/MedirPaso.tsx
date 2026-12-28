"use client";

import { useEffect, useRef } from "react";

// De dónde vino solo vale para la primera pantalla que se abre: al navegar
// adentro de la app, document.referrer sigue siendo el de la llegada.
let llegadaEnviada = false;

/** Avisa que se abrió esta pantalla, para el embudo de /metricas. No dibuja nada. */
export default function MedirPaso({ paso, next }: { paso: "visita" | "registro"; next?: string }) {
  const enviado = useRef(false);
  useEffect(() => {
    if (enviado.current) return;
    enviado.current = true;
    const llegada = llegadaEnviada ? {} : { busqueda: window.location.search, referencia: document.referrer };
    llegadaEnviada = true;
    fetch("/api/medir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paso, next, ...llegada }),
      keepalive: true,
    }).catch(() => {});
  }, [paso, next]);
  return null;
}
