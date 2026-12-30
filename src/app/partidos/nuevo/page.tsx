import { redirect } from "next/navigation";
import { getMiembros, requireGrupo } from "@/lib/grupo";
import { getConfig } from "@/lib/config";
import { hoyArgentina } from "@/lib/confirmacion";
import { golesPorCorregir } from "@/lib/goles-por-corregir";
import AvisoGolesPorCorregir from "@/components/AvisoGolesPorCorregir";
import { getCanchas } from "@/lib/canchas";
import type { Bloqueo } from "@/lib/types";
import Card from "@/components/ui/Card";
import NuevoPartidoForm from "./NuevoPartidoForm";
import PreguntaModoJuego from "@/components/PreguntaModoJuego";
import { sugerirModoJuego } from "@/lib/modo-juego";
import {
  conocidoPorNombre,
  getRivalesConocidos,
  nombresDeRivales,
  sugerenciasDeRival,
} from "@/lib/rivales-conocidos";

const UUID = /^[0-9a-f-]{36}$/;

export default async function NuevoPartidoPage({
  searchParams,
}: {
  searchParams: Promise<{
    fecha?: string;
    hora?: string;
    /** El partido del que piden la revancha: mismo rival, hora y lugar. */
    revancha?: string;
    /** Un grupo de la app con el que ya jugaron. */
    rival?: string;
    /** La propuesta de un jugador que el admin está aprobando. */
    propuesta?: string;
    /** "1": contra otro equipo, aunque el grupo juegue entre ellos. */
    contra?: string;
  }>;
}) {
  const { supabase, grupo } = await requireGrupo();
  if (grupo.rol !== "admin") redirect("/partidos");

  // Desde la Agenda ("Armar partido a las 21 hs"): la fecha y la hora ya puestas, si sirven.
  const hoy = hoyArgentina();
  const pedido = await searchParams;
  let fechaInicial =
    pedido.fecha && /^\d{4}-\d{2}-\d{2}$/.test(pedido.fecha) && pedido.fecha >= hoy ? pedido.fecha : undefined;
  let horaInicial = fechaInicial && pedido.hora && /^\d{2}:\d{2}$/.test(pedido.hora) ? pedido.hora : undefined;

  const [jugadores, config, pendientes, canchas, sugerido, conocidos, nombres, revancha, propuesta] = await Promise.all([
    getMiembros(supabase, grupo.id),
    getConfig(supabase, grupo.id),
    golesPorCorregir(supabase, grupo.id),
    getCanchas(supabase, grupo.id),
    sugerirModoJuego(supabase, grupo.id),
    getRivalesConocidos(supabase, grupo.id),
    nombresDeRivales(supabase, grupo.id),
    pedido.revancha && UUID.test(pedido.revancha)
      ? supabase
          .from("partidos")
          .select("rival, hora, lugar")
          .eq("id", pedido.revancha)
          .eq("grupo_id", grupo.id)
          .is("nombre_equipo", null)
          .maybeSingle<{ rival: string; hora: string | null; lugar: string }>()
          .then((r) => r.data)
      : null,
    pedido.propuesta && UUID.test(pedido.propuesta)
      ? supabase
          .from("propuestas_desafio")
          .select("id, rival_nombre, rival_grupo_id, fecha, hora, lugar, autor:profiles!propuestas_desafio_autor_id_fkey(apodo)")
          .eq("id", pedido.propuesta)
          .eq("grupo_id", grupo.id)
          .eq("estado", "pendiente")
          .not("rival_nombre", "is", null)
          .maybeSingle()
          .then((r) => r.data)
      : null,
  ]);

  // Contra quién, si vino elegido. Un grupo de la app va con su id solo si se le puede avisar.
  const nombreRival = propuesta?.rival_nombre ?? revancha?.rival ?? "";
  const grupoRival =
    conocidos.find((c) => c.id === (propuesta?.rival_grupo_id ?? pedido.rival)) ??
    (nombreRival ? conocidoPorNombre(conocidos, nombreRival) : null);
  const rivalInicial = { nombre: grupoRival?.nombre ?? nombreRival, grupoId: grupoRival?.id ?? null };
  if (propuesta) {
    fechaInicial = propuesta.fecha >= hoy ? propuesta.fecha : undefined;
    horaInicial = propuesta.hora?.slice(0, 5);
  } else if (revancha) {
    horaInicial = revancha.hora?.slice(0, 5);
  }

  // Lo que dijeron que no pueden, para avisar al convocar (los generales y los de este grupo).
  const { data: bloqueos } = await supabase
    .from("bloqueos_disponibilidad")
    .select("*")
    .in(
      "jugador_id",
      jugadores.map((j) => j.id)
    )
    .or(`grupo_id.is.null,grupo_id.eq.${grupo.id}`)
    .returns<Bloqueo[]>();

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight text-white">
        {revancha ? "Revancha" : "Nuevo partido"}
      </h1>
      {propuesta && (
        <p className="-mt-4 mb-6 text-sm text-zinc-400">
          Lo propuso {(propuesta.autor as unknown as { apodo: string } | null)?.apodo ?? "un jugador"}. Podés cambiar lo
          que quieras: al crearlo, le avisamos que lo aprobaste.
        </p>
      )}
      {config.modo_juego === null && <PreguntaModoJuego grupoId={grupo.id} sugerido={sugerido} />}
      {pendientes.length > 0 && <AvisoGolesPorCorregir pendientes={pendientes} />}
      <Card className="p-6">
        <NuevoPartidoForm
          jugadores={jugadores}
          hoy={hoy}
          fechaInicial={fechaInicial}
          horaInicial={horaInicial}
          pideConfirmacion={config.pedir_confirmacion}
          canchas={canchas}
          config={config}
          bloqueos={bloqueos ?? []}
          rivales={sugerenciasDeRival(conocidos, nombres)}
          rivalInicial={rivalInicial}
          lugarInicial={propuesta?.lugar ?? revancha?.lugar}
          propuestaId={propuesta?.id}
          contraOtro={!!rivalInicial.nombre || pedido.contra === "1"}
        />
      </Card>
    </div>
  );
}
