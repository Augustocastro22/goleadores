"use client";

import { useEffect, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Hoja from "@/components/ui/Hoja";
import { IconShare } from "@/components/icons";
import { elegirPartidosViejos, noMandarAlRival, registrarEnvioRival } from "@/lib/actions/rival";
import {
  linkWhatsApp,
  mensajeParaRival,
  pedidoAlAdmin,
  pedidoPorLosOtros,
  urlParaRival,
  type OrigenEnvio,
  type PartidoParaRival,
} from "@/lib/mensajes-rival";
import type { OpcionVieja } from "@/lib/partidos-viejos";
import ElegirViejos from "./ElegirViejos";
import { EVENTO_RESULTADO, type ResultadoGuardado } from "./resultado-guardado";

/** Cuánto se espera para abrir la hoja al guardar el resultado: que se vea el festejo. */
const ESPERA_MS = 1200;

/**
 * Para el admin, en un partido contra un equipo de afuera: mandárselo al rival
 * por WhatsApp. Es una tarjeta en la página, y además una hoja que se abre sola
 * al terminar de cargar el resultado, que es cuando más ganas hay de mandarlo.
 */
export default function MandarAlRival({
  partidoId,
  partido,
  url,
  estado,
  oculta = false,
  abrirAlEntrar = false,
  desdeHistorial = false,
  sinHoja = false,
  viejos,
}: {
  partidoId: string;
  partido: PartidoParaRival;
  /** El link del partido, sin el resultado (ver urlParaRival). */
  url: string;
  /** "discreto": dijo que no, o es de hace tiempo. Queda solo un renglón para mandarlo igual. */
  estado: "sin_mandar" | "mandado" | "discreto";
  /** Está cargando el resultado: la tarjeta no va, pero la hoja se abre al guardar. */
  oculta?: boolean;
  /** Recién creado con el resultado ya cargado. */
  abrirAlEntrar?: boolean;
  /** Llegó desde el historial contra ese rival (para /metricas). */
  desdeHistorial?: boolean;
  /** El rival es un grupo de la app al que se le avisa directo (ver AvisarRival): la hoja no se abre sola. */
  sinHoja?: boolean;
  /** Los partidos ya jugados que pueden ir con el link, para que el rival los confirme. */
  viejos: OpcionVieja[];
}) {
  const [hoja, setHoja] = useState(abrirAlEntrar && !sinHoja);
  // El resultado recién guardado: llega antes que los datos nuevos de la página.
  const [recien, setRecien] = useState<ResultadoGuardado | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [elegidos, setElegidos] = useState(() => new Set(viejos.filter((v) => v.elegido).map((v) => v.id)));
  const [, guardarEleccion] = useTransition();
  const idsElegidos = viejos.filter((v) => elegidos.has(v.id)).map((v) => v.id);
  const datos = { ...partido, resultado: partido.resultado ?? recien };

  useEffect(() => {
    // Que al volver o recargar no se abra de nuevo.
    if (abrirAlEntrar) window.history.replaceState(null, "", window.location.pathname);
  }, [abrirAlEntrar]);

  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const alGuardar = (e: Event) => {
      setRecien((e as CustomEvent<ResultadoGuardado>).detail);
      if (!sinHoja) espera = setTimeout(() => setHoja(true), ESPERA_MS);
    };
    window.addEventListener(EVENTO_RESULTADO, alGuardar);
    return () => {
      window.removeEventListener(EVENTO_RESULTADO, alGuardar);
      clearTimeout(espera);
    };
  }, [sinHoja]);

  const pedido = pedidoAlAdmin(datos, estado === "mandado");
  // En la hoja el resultado es nuevo, aunque el partido ya se lo hayan mandado antes de jugar.
  const pedidoHoja = pedidoAlAdmin(datos, false);
  const otros = pedidoPorLosOtros(idsElegidos.length);
  const lineaViejos = viejos.length > 0 && (
    <div className="rounded-xl border border-border bg-white/[0.03] p-3">
      <p className="text-sm font-semibold text-white">Otros partidos contra ellos</p>
      <p className="mt-0.5 text-sm text-zinc-400">{otros.detalle}</p>
      <button
        type="button"
        onClick={() => setEligiendo(true)}
        className="mt-1.5 text-sm font-semibold text-primary-400 hover:text-primary-300"
      >
        {otros.boton}
      </button>
    </div>
  );
  const botones = (reenvio: boolean, alTerminar?: () => void) => (
    <Botones
      partidoId={partidoId}
      mensaje={mensajeParaRival(datos, urlParaRival(url, datos.resultado))}
      origen={desdeHistorial ? "historial" : datos.resultado ? "resultado" : "programar"}
      viejos={idsElegidos}
      reenvio={reenvio}
      alTerminar={alTerminar}
    />
  );

  return (
    <>
      {!oculta &&
        (estado === "discreto" ? (
          <details className="group">
            <summary className="cursor-pointer list-none text-sm font-semibold text-zinc-400 hover:text-white [&::-webkit-details-marker]:hidden">
              Mandarle este partido a {partido.rival}
            </summary>
            <Card className="mt-3 flex flex-col gap-3 p-4">
              <p className="text-sm text-zinc-400">{pedido.detalle}</p>
              {lineaViejos}
              {botones(true)}
            </Card>
          </details>
        ) : (
          <Card className="flex flex-col gap-3 p-4">
            <div>
              <h2 className="font-bold break-words text-white">{pedido.titulo}</h2>
              <p className="mt-1 text-sm text-zinc-400">{pedido.detalle}</p>
            </div>
            {lineaViejos}
            {botones(estado === "mandado")}
          </Card>
        ))}
      <Hoja abierta={hoja} onCerrar={() => setHoja(false)} titulo={pedidoHoja.titulo}>
        <p className="text-sm text-zinc-400">{pedidoHoja.detalle}</p>
        {lineaViejos}
        {botones(false, () => setHoja(false))}
      </Hoja>
      <ElegirViejos
        abierta={eligiendo}
        // También con la cruz: lo que quedó marcado es lo que dice la tarjeta.
        onCerrar={() => {
          setEligiendo(false);
          const guardados = viejos.filter((v) => v.elegido).map((v) => v.id);
          if (guardados.join() !== idsElegidos.join()) {
            guardarEleccion(() => elegirPartidosViejos(partidoId, idsElegidos));
          }
        }}
        rival={partido.rival}
        opciones={viejos}
        elegidos={elegidos}
        onCambiar={setElegidos}
        boton="Listo"
        onListo={() => setEligiendo(false)}
      />
    </>
  );
}

function Botones({
  partidoId,
  mensaje,
  origen,
  viejos,
  reenvio,
  alTerminar,
}: {
  partidoId: string;
  mensaje: string;
  origen: OrigenEnvio;
  viejos: string[];
  /** Ya se mandó (o había dicho que no): no se vuelve a ofrecer "No mandar". */
  reenvio: boolean;
  alTerminar?: () => void;
}) {
  const [guardando, startTransition] = useTransition();
  const [copiado, setCopiado] = useState(false);

  function mandado() {
    startTransition(() => registrarEnvioRival(partidoId, origen, viejos));
    alTerminar?.();
  }

  async function deOtraForma() {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text: mensaje });
      } else {
        await navigator.clipboard.writeText(mensaje);
        setCopiado(true);
      }
    } catch {
      // Cerró el menú sin elegir nada: no se mandó.
      return;
    }
    mandado();
  }

  return (
    <div className="flex flex-col gap-2">
      <a
        href={linkWhatsApp(mensaje)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={mandado}
        className={buttonClass(reenvio ? "secondary" : "primary", "md", "w-full")}
      >
        <IconShare className="h-4 w-4" />
        {reenvio ? "Mandar de nuevo por WhatsApp" : "Mandar por WhatsApp"}
      </a>
      <div className="flex justify-center gap-2">
        <button type="button" onClick={deOtraForma} className={buttonClass("ghost", "sm")}>
          {copiado ? "Mensaje copiado" : "De otra forma"}
        </button>
        {!reenvio && (
          <button
            type="button"
            disabled={guardando}
            onClick={() => {
              startTransition(() => noMandarAlRival(partidoId));
              alTerminar?.();
            }}
            className={buttonClass("ghost", "sm")}
          >
            No mandar
          </button>
        )}
      </div>
    </div>
  );
}
