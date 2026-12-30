import { notFound, redirect } from "next/navigation";
import { getContexto, getMiembros, rolEn } from "@/lib/grupo";
import { equiposSinArmar, esPartidoInterno, getConfig, grupoVota as votaAlgo, nombresDelPartido } from "@/lib/config";
import Link from "next/link";
import { cancelarPartido, deletePartido, reprogramarPartido } from "@/lib/actions/partidos";
import EditarPartidoForm from "@/components/EditarPartidoForm";
import Volver from "@/components/Volver";
import AccesoCancha from "@/components/cancha/AccesoCancha";
import CuentaRegresiva from "@/components/partido/CuentaRegresiva";
import MenuOpciones from "@/components/partido/MenuOpciones";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { cerrarVotacion, votarDesempate } from "@/lib/actions/votos";
import {
  formatearCierreVotacion,
  puedeCerrarVotacionAMano,
  VOTACION_CIERRE_MANUAL_HORAS,
  votacionCerrada,
  votacionVencida,
} from "@/lib/votacion";
import { cerrarDesempatesVencidos, cerrarVotacionSiCorresponde } from "@/lib/votaciones";
import { getNiveles } from "@/lib/nivel-db";
import {
  formatearDiaPartido,
  formatearMomento,
  partidoYaPaso,
  puedeCargarResultado,
  resultadoHabilitadoDesde,
} from "@/lib/confirmacion";
import type { Bloqueo, DesempatePartido, EstadoVotacion, Profile, RankingRow, Respuesta } from "@/lib/types";
import Card from "@/components/ui/Card";
import { buttonClass } from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import { BotonCompartir, type Formato } from "@/components/Compartir";
import { OPCION_COLOR, OPCION_DISENO, OPCION_NOMBRES } from "@/lib/compartir/opciones";
import { IconChevronRight } from "@/components/icons";
import type { DesafioVista } from "@/lib/desafios";
import { claveDeDesafio, claveDeNombre, historialRivales, partidosContraRivales, sinPartido } from "@/lib/historial-rivales";
import { HistorialContraRival } from "@/components/HistorialRivales";
import { ganadoresDeEmpate, MAX_CO_GANADORES, textoEmpateSinDefinir } from "@/lib/desempate";
import { getCanchas, parecidas } from "@/lib/canchas";
import { unificarCanchas } from "@/lib/actions/admin";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import GolesEditor from "./GolesEditor";
import SugerenciasGoles, { type SugerenciaVista } from "./SugerenciasGoles";
import type { EstadoGoles } from "@/lib/sugerencias-goles";
import MandarAlRival from "@/components/rival/MandarAlRival";
import { partidosEnEspera, viejosParaElLink } from "@/lib/partidos-viejos";
import { estadoConConocido, estadoDelEnvio, linksDeDesafios } from "@/lib/links-rival";
import { getRivalesConocidos } from "@/lib/rivales-conocidos";
import AvisarRival from "@/components/rival/AvisarRival";
import { getSiteUrl } from "@/lib/site-url";
import DesafioPanel, { type PropuestaResultado } from "./DesafioPanel";
import type { Ocupado } from "./ConvocadosEditor";
import ConvocadosEditor from "./ConvocadosEditor";
import SobreResultado from "@/components/sobres/SobreResultado";
import type { GanadorSobre, PortadaSobre } from "@/components/sobres/comun";
import VotacionForm from "./VotoSelects";
import { DefinirPendientes, RespuestaBadge, RespuestaCard, ResumenRespuestas } from "./Confirmacion";

interface ParticipanteRow {
  jugador_id: string;
  goles: number;
  equipo: 1 | 2;
  respuesta: Respuesta;
  profiles: Profile;
}

/** Pasados estos días de jugado, mandárselo al rival queda en un renglón. */
const DIAS_PARA_MANDAR = 14;

export default async function PartidoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ resultado?: string; mandar?: string }>;
}) {
  const { id } = await params;
  // Recién creado con el resultado ya cargado (lo pone createPartido).
  const { resultado: recien, mandar } = await searchParams;
  const recienCargado = recien === "nuevo";
  // Desde el historial contra un rival: "Mandarles el link".
  const desdeHistorial = mandar === "1";
  const ctx = await getContexto();
  const { supabase, user } = ctx;
  if (!user) redirect("/login");

  const { data: partido } = await supabase
    .from("partidos")
    .select("*")
    .eq("id", id)
    .single();
  if (!partido) notFound();

  // El rol que cuenta es el del grupo del partido (puede no ser el grupo activo).
  const isAdmin = rolEn(ctx, partido.grupo_id) === "admin";
  const conMvp = partido.con_votacion && partido.con_mvp;
  const conPeor = partido.con_votacion && partido.con_peor;
  const cancelado = !!partido.cancelado_en && !partido.jugado;
  // Con el resultado cargado, el admin puede corregir quiénes jugaron mientras la votación siga abierta.
  const puedeCorregirJugaron =
    isAdmin &&
    partido.jugado &&
    (!partido.con_votacion || !(partido.votacion_cerrada_notificada || votacionVencida(partido.votacion_cierra_en)));

  // Lo que no depende entre sí se pide todo junto.
  const [config, { data: participantesRaw }, { data: misVotos }, todosLosJugadores, { data: desafioRaw }, canchas] =
    await Promise.all([
      getConfig(supabase, partido.grupo_id),
      supabase
        .from("partido_jugadores")
        .select("jugador_id, goles, equipo, respuesta, profiles(*)")
        .eq("partido_id", id),
      supabase.from("votos").select("tipo, jugador_votado_id").eq("partido_id", id).eq("jugador_que_vota_id", user.id),
      isAdmin && (!partido.jugado || puedeCorregirJugaron)
        ? getMiembros(supabase, partido.grupo_id)
        : Promise.resolve([] as Profile[]),
      partido.desafio_id
        ? supabase.rpc("get_desafios", { p_grupo_id: partido.grupo_id, p_desafio_id: partido.desafio_id })
        : Promise.resolve({ data: [] }),
      // Para proponer otro lugar en un desafío, o para editar el lugar.
      isAdmin ? getCanchas(supabase, partido.grupo_id) : Promise.resolve([]),
    ]);
  const desafio = ((desafioRaw ?? []) as DesafioVista[])[0] ?? null;
  // En un desafío el lugar lo escribió el otro grupo: si quedó en una cancha
  // nueva parecida a una que el grupo ya tenía ("Gren Park"), se ofrece unificarlas.
  const canchaNueva = partido.desafio_id
    ? canchas.find((c) => c.id === partido.cancha_id && c.partidos === 1)
    : undefined;
  const canchaExistente = canchaNueva && canchas.find((c) => c.id !== canchaNueva.id && parecidas(c.nombre, canchaNueva.nombre));
  const canchaParecida = canchaNueva && canchaExistente ? { nueva: canchaNueva, existente: canchaExistente } : null;
  const grupoVota = votaAlgo(config);
  const participantes = (participantesRaw ?? []) as unknown as ParticipanteRow[];
  const equipo1 = participantes.filter((p) => p.equipo === 1);
  const equipo2 = participantes.filter((p) => p.equipo === 2);
  // Entre ellos (dos equipos del grupo) o contra otro equipo, y cómo se llama cada lado.
  const interno = esPartidoInterno(equipo2.length, partido.desafio_id, partido.nombre_equipo);
  const { nosotros } = nombresDelPartido(partido, interno, config);

  // Confirmación de los convocados (ver 0020_confirmacion.sql). Solo antes de
  // cargar el resultado: después quedan nada más los que jugaron. Si hay
  // respuestas cargadas se muestran siempre (aunque el grupo haya apagado la
  // opción); si no, solo si el grupo la pide y el partido todavía no pasó (uno
  // cargado después de jugarse no tuvo convocatoria).
  const conConfirmacion =
    !partido.jugado &&
    (participantes.some((p) => p.respuesta !== "juega") ||
      (config.pedir_confirmacion && !partidoYaPaso(partido.fecha, partido.hora)));
  const juegan = (lista: ParticipanteRow[]) =>
    conConfirmacion ? lista.filter((p) => p.respuesta === "juega") : lista;
  const miRespuesta = participantes.find((p) => p.jugador_id === user.id)?.respuesta;
  const pendientes = participantes.filter((p) => p.respuesta === "pendiente");
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(
    new Date()
  );

  const soyParticipante = participantes.some((p) => p.jugador_id === user.id);
  // Convocados que se fueron del grupo antes de que salir los sacara de los
  // partidos pendientes (0029_votacion_24h.sql): el admin los tiene que ver para sacarlos.
  const idsMiembros = new Set(todosLosJugadores.map((j) => j.id));
  const exMiembrosConvocados =
    isAdmin && (!partido.jugado || puedeCorregirJugaron)
      ? participantes.filter((p) => !idsMiembros.has(p.jugador_id)).map((p) => p.profiles)
      : [];
  const resultadoHabilitado = puedeCargarResultado(partido.fecha, partido.hora);
  // Todavía sin el editor de goles: arriba va la tarjeta del partido.
  const programado = !(partido.jugado || (isAdmin && resultadoHabilitado));
  // Ya pasó y el admin tiene que cargar el resultado: arriba la tarjeta del partido, después
  // la carga en pasos (quiénes jugaron, resultado, goles) y la convocatoria cerrada, abajo.
  const cargandoResultado = isAdmin && !partido.jugado && resultadoHabilitado;
  // Entre ellos y convocados todos juntos: hay que armar los equipos antes del resultado.
  const faltanEquipos = equiposSinArmar(
    interno,
    equipo2.filter((p) => p.respuesta !== "no_juega").length
  );
  const bloqueoResultado =
    conConfirmacion && pendientes.length > 0
      ? `Antes de guardar, definí si ${pendientes.length === 1 ? "jugó" : "jugaron"} ${pendientes
          .map((p) => p.profiles.apodo)
          .join(", ")
          .replace(/, ([^,]*)$/, " y $1")}.`
      : faltanEquipos && !partido.desafio_id
        ? "Antes de guardar, armá los dos equipos en la convocatoria."
        : null;

  let bloqueos: Bloqueo[] = [];
  let ocupados: Ocupado[] = [];
  let niveles: Awaited<ReturnType<typeof getNiveles>> | undefined;
  if (isAdmin && !partido.jugado) {
    const [{ data: bloqueosData }, { data: ocupadosData }, nivelesData] = await Promise.all([
      supabase
        .from("bloqueos_disponibilidad")
        .select("*")
        .in(
          "jugador_id",
          todosLosJugadores.map((j) => j.id)
        )
        // Los generales y los de este grupo; no los que el jugador marcó para otro grupo.
        .or(`grupo_id.is.null,grupo_id.eq.${partido.grupo_id}`)
        .returns<Bloqueo[]>(),
      // Los que ese día ya están convocados en un partido de otro grupo.
      supabase.rpc("get_ocupados_otro_grupo", { p_grupo_id: partido.grupo_id, p_fecha: partido.fecha }),
      // Para "Equipos parejos": el nivel de cada uno según su historial (lib/nivel.ts).
      getNiveles(
        supabase,
        partido.grupo_id,
        todosLosJugadores.map((j) => j.id)
      ),
    ]);
    bloqueos = bloqueosData ?? [];
    ocupados = (ocupadosData ?? []) as Ocupado[];
    niveles = nivelesData;
  }

  // Desafío: el ida y vuelta del resultado entre los dos grupos.
  let propuestas: PropuestaResultado[] = [];
  if (desafio && desafio.resultado_estado !== "sin_cargar") {
    const { data: propuestasData } = await supabase
      .from("desafio_resultados")
      .select("id, propuesto_por_grupo_id, goles_desafiante, goles_desafiado, estado, created_at")
      .eq("desafio_id", desafio.id)
      .order("created_at", { ascending: false });
    propuestas = (propuestasData ?? []).map((p) => ({
      id: p.id,
      mia: p.propuesto_por_grupo_id === partido.grupo_id,
      mios: desafio.soy_desafiante ? p.goles_desafiante : p.goles_desafiado,
      rival: desafio.soy_desafiante ? p.goles_desafiado : p.goles_desafiante,
      estado: p.estado,
      createdAt: p.created_at,
    }));
  }
  // Contra un equipo de afuera: cómo les fue las otras veces. Al cargar el resultado no va, para no distraer.
  let contraEsteRival: ReturnType<typeof sinPartido> = null;
  const contraRivales = interno || cancelado ? [] : await partidosContraRivales(supabase, partido.grupo_id);
  if (!interno && !cancelado && !cargandoResultado) {
    const { data: desafiosData } = await supabase.rpc("get_desafios", { p_grupo_id: partido.grupo_id });
    const clave = desafio ? claveDeDesafio(desafio) : claveDeNombre(partido.rival);
    const fila = historialRivales(contraRivales, (desafiosData ?? []) as DesafioVista[]).find((f) => f.clave === clave);
    contraEsteRival = fila ? sinPartido(fila, id) : null;
  }

  // Mandárselo al rival (0050_link_rival.sql): el admin, contra un equipo de afuera que no está vinculado.
  const [linkDelDesafio, envioRival] = await Promise.all([
    desafio ? linksDeDesafios([desafio.id]).then((links) => links.get(desafio.id)) : undefined,
    isAdmin && !interno && !partido.desafio_id && !cancelado && partido.codigo_rival
      ? estadoDelEnvio(supabase, partido)
      : null,
  ]);
  const hace = (Date.parse(hoy) - Date.parse(partido.fecha)) / 86_400_000;

  // Los que ya jugaron contra ellos y pueden ir con el link, para que los confirmen.
  const enEspera = envioRival ? await partidosEnEspera(supabase, partido.grupo_id) : [];
  // Contra un grupo de la app con el que ya jugaron: se le avisa directo y el link queda en un renglón.
  const conocido = envioRival
    ? await estadoConConocido(supabase, partido, await getRivalesConocidos(supabase, partido.grupo_id), enEspera)
    : null;
  const estadoEnvio =
    conocido || (envioRival === "sin_mandar" && partido.jugado && hace > DIAS_PARA_MANDAR) ? "discreto" : envioRival;
  const viejos = viejosParaElLink(
    contraRivales,
    enEspera,
    partido,
    envioRival === "mandado" || enEspera.some((e) => e.invitacionId === id)
  );

  const golesDeJugadores = participantes.filter((p) => p.equipo === 1).reduce((t, p) => t + p.goles, 0);

  // Correcciones de goles que mandaron los jugadores (0045_sugerencias_goles.sql): el admin
  // ve todas las pendientes; un jugador, solo si tiene una suya (la RLS deja ver solo esas).
  let sugerencias: SugerenciaVista[] = [];
  let miSugerenciaPendiente = false;
  let estadoGoles: EstadoGoles | null = null;
  if (partido.jugado && (isAdmin || soyParticipante)) {
    const { data: sugerenciasData } = await supabase
      .from("sugerencias_goles")
      .select("id, autor_id, goles, goles_equipo1, goles_equipo2, comentario")
      .eq("partido_id", id)
      .eq("estado", "pendiente")
      .order("created_at");
    const filas = sugerenciasData ?? [];
    miSugerenciaPendiente = filas.some((s) => s.autor_id === user.id);
    if (isAdmin && filas.length > 0) {
      const perfiles = new Map(participantes.map((p) => [p.jugador_id, p.profiles]));
      // Alguien que mandó una y después lo sacaron del partido (corregirJugaron).
      const faltan = filas.map((s) => s.autor_id).filter((autor) => !perfiles.has(autor));
      if (faltan.length > 0) {
        const { data: otros } = await supabase.from("profiles").select("*").in("id", faltan).returns<Profile[]>();
        for (const p of otros ?? []) perfiles.set(p.id, p);
      }
      sugerencias = filas.map((s) => ({
        id: s.id,
        goles: s.goles,
        goles_equipo1: s.goles_equipo1,
        goles_equipo2: s.goles_equipo2,
        comentario: s.comentario,
        autorApodo: perfiles.get(s.autor_id)?.apodo ?? "Un jugador",
        autorFoto: perfiles.get(s.autor_id)?.foto_url ?? null,
      }));
      const jugadoresGoles = participantes.map((p) => ({ jugadorId: p.jugador_id, equipo: p.equipo, goles: p.goles }));
      const suma = (equipo: number) => jugadoresGoles.filter((j) => j.equipo === equipo).reduce((t, j) => t + j.goles, 0);
      if (!desafio) {
        estadoGoles = {
          jugadores: jugadoresGoles,
          golesEquipo1: partido.goles_otros + suma(1),
          golesEquipo2: partido.goles_rival + suma(2),
        };
      } else if (desafio.marcador_mios !== null && desafio.marcador_rival !== null) {
        estadoGoles = { jugadores: jugadoresGoles, golesEquipo1: desafio.marcador_mios, golesEquipo2: desafio.marcador_rival };
      }
    }
  }

  const votoMvpId = (misVotos ?? []).find((v) => v.tipo === "MVP")?.jugador_votado_id ?? null;
  const votoPeorId = (misVotos ?? []).find((v) => v.tipo === "PEOR")?.jugador_votado_id ?? null;
  const candidatos = participantes.filter((p) => p.jugador_id !== user.id);

  let cerrada = false;
  // Cuántos de los que jugaron ya votaron todo lo que se vota (lo ve el admin mientras está abierta).
  let votaronVotacion = 0;
  let totalVotacion = 0;
  let desgloseMvp: RankingRow[] = [];
  let desglosePeor: RankingRow[] = [];
  let desempates: DesempatePartido[] = [];
  // Hasta cuándo se puede definir cada desempate abierto.
  let plazosDesempate = new Map<string, string>();
  if (partido.jugado && partido.con_votacion) {
    const { data: estadoVotacion } = await supabase
      .rpc("get_estado_votacion", { p_partido_id: id })
      .single<EstadoVotacion>();
    const totalParticipantes = estadoVotacion?.total_participantes ?? participantes.length;
    const votosMvp = estadoVotacion?.votos_mvp ?? 0;
    const votosPeor = estadoVotacion?.votos_peor ?? 0;
    cerrada = votacionCerrada({
      cierraEn: partido.votacion_cierra_en,
      totalParticipantes,
      votosMvp,
      votosPeor,
      conMvp,
      conPeor,
    });
    totalVotacion = totalParticipantes;
    votaronVotacion = conMvp && conPeor ? Math.min(votosMvp, votosPeor) : conMvp ? votosMvp : votosPeor;

    if (cerrada) {
      // Venció el plazo y todavía no se cerró (el cron corre una vez por
      // día): se cierra ahora, así el aviso y los desempates salen antes de
      // mostrar el resultado.
      if (!partido.votacion_cerrada_notificada) await cerrarVotacionSiCorresponde(id);
      // Lo mismo con un desempate cuyo plazo venció.
      plazosDesempate = await cerrarDesempatesVencidos(id);
      const [mvpRes, peorRes, desempatesRes] = await Promise.all([
        supabase.rpc("get_desglose_votos", { p_partido_id: id, p_tipo: "MVP" }),
        supabase.rpc("get_desglose_votos", { p_partido_id: id, p_tipo: "PEOR" }),
        // Todos ven si hay un empate por definir, no solo quienes lo definen.
        supabase.rpc("get_desempates_partido", { p_partido_id: id }),
      ]);
      desgloseMvp = (mvpRes.data ?? []) as RankingRow[];
      desglosePeor = (peorRes.data ?? []) as RankingRow[];
      desempates = (desempatesRes.data ?? []) as DesempatePartido[];
    }
  }

  const reglasHref = urlConGrupo("/admin?tab=config", partido.grupo_id);

  // "Martes, 22 de septiembre": solo la primera en mayúscula (capitalize de CSS haría "De Septiembre").
  const diaLargo = new Date(partido.fecha + "T00:00:00").toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const fecha =
    diaLargo.charAt(0).toUpperCase() + diaLargo.slice(1) + (partido.hora ? ` · ${partido.hora.slice(0, 5)}hs` : "");

  // Lo que va impreso en los sobres de la votación: el grupo del partido y su día.
  const grupoDelPartido = ctx.grupos.find((g) => g.id === partido.grupo_id);
  const portadaSobre: PortadaSobre = {
    grupo: grupoDelPartido?.nombre ?? "",
    logoUrl: grupoDelPartido?.logo_url ?? null,
    fecha: formatearDiaPartido(partido.fecha),
  };

  const toJugador = (p: ParticipanteRow) => ({
    jugadorId: p.jugador_id,
    nombre: p.profiles.nombre,
    apellido: p.profiles.apellido,
    apodo: p.profiles.apodo,
    fotoUrl: p.profiles.foto_url,
    goles: p.goles,
  });

  // Para compartir: el resultado con los goles (si ya se jugó), los convocados y,
  // si son al menos cinco, los convocados en la cancha.
  const enLaCancha = participantes.filter((p) => p.respuesta !== "no_juega").length >= 5;
  // Sin la formación guardada, la cancha sale armada sola (cada uno en cualquier puesto): se avisa cómo arreglarlo.
  const avisoCancha = partido.formacion
    ? undefined
    : isAdmin
      ? {
          texto: "Todavía no guardaste la formación, así que cada uno sale en cualquier puesto. Para que salgan bien, armala en La cancha.",
          enlace: { href: `/partidos/${id}/cancha`, texto: "Armar la formación" },
        }
      : {
          texto: "Todavía no hay formación guardada, así que cada uno sale en cualquier puesto. Para que salgan bien, el admin la tiene que armar en La cancha.",
          enlace: { href: `/partidos/${id}/cancha`, texto: "Ver La cancha" },
        };
  const compartir =
    participantes.length > 0
      ? {
          ruta: `/api/compartir?que=partido&partido=${id}`,
          titulo: partido.jugado ? "Resultado del partido" : "Convocados del partido",
          archivo: partido.jugado ? "partido" : "convocados",
          formatos: ["historia", "publicacion"] as Formato[],
          opciones: [
            {
              param: "vista",
              items: [
                ...(partido.jugado ? [{ id: "resultado", label: "Resultado" }] : []),
                { id: "convocados", label: "Convocados" },
                ...(enLaCancha ? [{ id: "cancha", label: "Cancha", aviso: avisoCancha }] : []),
              ],
            },
            OPCION_NOMBRES,
            OPCION_COLOR,
            OPCION_DISENO,
          ],
        }
      : null;

  // Opciones del admin al pie: editar fecha/hora/lugar, cancelar (si no se jugó) y eliminar.
  const opcionesAdmin =
    isAdmin && !partido.desafio_id ? (
      <OpcionesPartido
        partido={partido}
        grupoId={partido.grupo_id}
        canchas={canchas}
        interno={interno}
        pideConfirmacion={config.pedir_confirmacion}
        cancelado={cancelado}
      />
    ) : null;

  if (cancelado) {
    return (
      <div className="flex flex-col gap-8">
        <div className="-mb-4">
          <Volver href="/partidos">Partidos</Volver>
        </div>
        <PartidoProgramadoCard
          rival={partido.rival}
          nosotros={interno ? nosotros : undefined}
          fecha={fecha}
          lugar={partido.lugar}
          respuestas={null}
          cancelado
          aviso="Este partido se canceló: no se juega."
        />
        {participantes.length > 0 && (
          <ConvocadosProgramados
            nosotros={nosotros}
            rival={partido.rival}
            equipo1={equipo1}
            equipo2={equipo2}
            conConfirmacion={false}
          />
        )}
        {opcionesAdmin}
      </div>
    );
  }

  const convocatoriaAdmin =
    isAdmin && !partido.jugado ? (
      <ConvocadosEditor
        partidoId={id}
        jugadores={[...todosLosJugadores, ...exMiembrosConvocados]}
        exMiembroIds={exMiembrosConvocados.map((j) => j.id)}
        equipo1IdsInit={equipo1.map((p) => p.jugador_id)}
        equipo2IdsInit={equipo2.map((p) => p.jugador_id)}
        partidoFecha={partido.fecha}
        partidoHora={partido.hora}
        bloqueos={bloqueos}
        respuestas={
          conConfirmacion ? Object.fromEntries(participantes.map((p) => [p.jugador_id, p.respuesta])) : undefined
        }
        // Ya se puede cargar el resultado: a los que no respondieron se los define en el primer paso.
        pendientesSoloLectura={resultadoHabilitado}
        niveles={niveles}
        grupoId={partido.grupo_id}
        // Contra otro equipo se elige solo quién juega (en un grupo que todavía no eligió cómo
        // juega, como siempre: los dos equipos).
        unSoloEquipo={!!partido.desafio_id || (config.modo_juego !== null && !interno)}
        nombresEquipos={interno ? [nosotros, partido.rival] : undefined}
        cambioDeModo={
          !partido.desafio_id && config.modo_juego !== null
            ? {
                interno,
                rival: partido.rival,
                nombres: interno ? [nosotros, partido.rival] : [config.nombre_equipo_1, config.nombre_equipo_2],
              }
            : undefined
        }
        ocupados={ocupados}
        rival={partido.rival}
        // El resumen ya está arriba: en la tarjeta del partido, o en la fila que la despliega.
        mostrarResumen={false}
        // Al cargar el resultado va adentro de una fila que ya dice "Convocatoria".
        sinTitulo={cargandoResultado}
      />
    ) : null;

  return (
    <div className="flex flex-col gap-8">
      <div className="-mb-4 flex items-center justify-between gap-2">
        <Volver href="/partidos">Partidos</Volver>
        <div className="flex items-center gap-2">
          {compartir && <BotonCompartir {...compartir} etiqueta="Compartir" />}
          {/* Un partido de desafío no se edita ni se borra: se cancela el desafío, desde su panel. */}
          {opcionesAdmin && <MenuOpciones titulo="Opciones del partido">{opcionesAdmin}</MenuOpciones>}
        </div>
      </div>

      {desafio && (
        <DesafioPanel
          desafio={desafio}
          grupoId={partido.grupo_id}
          isAdmin={isAdmin}
          hoy={hoy}
          propuestas={propuestas}
          golesDeJugadores={golesDeJugadores}
          partidoJugado={partido.jugado}
          canchas={canchas}
          link={linkDelDesafio}
        />
      )}

      {canchaParecida && (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-sm text-zinc-300">
            Este partido quedó en <span className="font-semibold text-white">{canchaParecida.nueva.nombre}</span>,
            una cancha nueva para el grupo. ¿Es la misma que{" "}
            <span className="font-semibold text-white">{canchaParecida.existente.nombre}</span>?
          </p>
          <ActionForm action={unificarCanchas} grupoId={partido.grupo_id} className="flex flex-col gap-1">
            <input type="hidden" name="cancha_id" value={canchaParecida.nueva.id} />
            <input type="hidden" name="hacia_id" value={canchaParecida.existente.id} />
            <SubmitButton size="sm" pendingText="Unificando…" className="self-start">
              Sí, es la misma
            </SubmitButton>
          </ActionForm>
          <p className="text-xs text-zinc-500">Si es otra cancha, ignorá este aviso.</p>
        </Card>
      )}

      {programado && (
        <PartidoProgramadoCard
          rival={partido.rival}
          nosotros={interno ? nosotros : undefined}
          fecha={fecha}
          lugar={partido.lugar}
          respuestas={conConfirmacion ? participantes.map((p) => p.respuesta) : null}
          cuenta={{ fecha: partido.fecha, hora: partido.hora, esHoy: partido.fecha === hoy }}
          aviso={
            isAdmin
              ? `El resultado lo vas a poder cargar desde el ${formatearMomento(
                  resultadoHabilitadoDesde(partido.fecha, partido.hora)
                )}.`
              : undefined
          }
        />
      )}
      {cargandoResultado && (
        <PartidoProgramadoCard
          rival={partido.rival}
          nosotros={interno ? nosotros : undefined}
          fecha={fecha}
          lugar={partido.lugar}
          respuestas={null}
          faltaResultado
        />
      )}

      {/* Siempre en el mismo lugar, también mientras se carga el resultado: al guardarlo abre la hoja. */}
      {conocido && !cargandoResultado && (
        <AvisarRival partidoId={id} grupoId={partido.grupo_id} jugado={partido.jugado} conocido={conocido} />
      )}
      {estadoEnvio && (
        <MandarAlRival
          partidoId={id}
          partido={{
            nosotros: grupoDelPartido?.nombre ?? "Nosotros",
            rival: partido.rival,
            fecha: partido.fecha,
            hora: partido.hora,
            lugar: partido.lugar,
            resultado: partido.jugado
              ? { mios: partido.goles_otros + golesDeJugadores, suyos: partido.goles_rival }
              : null,
          }}
          url={`${await getSiteUrl()}/rival/${partido.codigo_rival}`}
          estado={estadoEnvio}
          oculta={cargandoResultado}
          abrirAlEntrar={(recienCargado || desdeHistorial) && partido.jugado}
          desdeHistorial={desdeHistorial}
          sinHoja={conocido !== null}
          viejos={viejos}
        />
      )}

      {/* El grupo recién creado desde el link de un rival: falta traer a los jugadores. */}
      {desafio && isAdmin && !partido.jugado && todosLosJugadores.length === 1 && (
        <Card className="flex flex-col gap-3 p-4">
          <div>
            <h2 className="font-bold text-white">Sumá a los tuyos</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Pasales el link del grupo por WhatsApp: entran y ya los podés convocar para este partido.
            </p>
          </div>
          <Link href={urlConGrupo("/admin?tab=grupo", partido.grupo_id)} className={buttonClass("primary", "sm", "self-start")}>
            Invitar jugadores
          </Link>
        </Card>
      )}

      {/* Una vez que empezó el partido ya no se cambia: lo corrige el admin. */}
      {conConfirmacion && miRespuesta && !partidoYaPaso(partido.fecha, partido.hora) && (
        <RespuestaCard partidoId={id} respuesta={miRespuesta} />
      )}

      {/* Antes del partido la convocatoria es lo principal; al cargar el resultado va cerrada, abajo. */}
      {!cargandoResultado && convocatoriaAdmin}

      {isAdmin && estadoGoles && sugerencias.length > 0 && (
        <SugerenciasGoles
          sugerencias={sugerencias}
          actual={estadoGoles}
          apodos={new Map(participantes.map((p) => [p.jugador_id, p.profiles.apodo]))}
          grupoId={partido.grupo_id}
        />
      )}

      {!programado ? (
        <GolesEditor
          // Si cambian quiénes jugaron (corregirJugaron), arranca de nuevo con la lista nueva.
          key={participantes.map((p) => `${p.jugador_id}:${p.equipo}`).join(",")}
          partidoId={id}
          rival={partido.rival}
          fecha={fecha}
          lugar={partido.lugar}
          equipo1={juegan(equipo1).map(toJugador)}
          equipo2={juegan(equipo2).map(toJugador)}
          golesOtrosInit={partido.goles_otros}
          golesRivalInit={partido.goles_rival}
          isAdmin={isAdmin}
          jugado={partido.jugado}
          marcadorDesafio={
            desafio
              ? {
                  mios: desafio.marcador_mios,
                  rival: desafio.marcador_rival,
                  aConfirmar: desafio.resultado_estado === "en_discusion",
                }
              : undefined
          }
          votacion={isAdmin && !partido.jugado ? { config, reglasHref } : undefined}
          nosotros={nosotros}
          interno={interno}
          sugerir={
            !isAdmin && soyParticipante && partido.jugado && (!desafio || desafio.marcador_mios !== null)
              ? { pendiente: miSugerenciaPendiente }
              : undefined
          }
          pasoJugaron={
            cargandoResultado ? (
              <QuienesJugaron
                equipos={
                  interno
                    ? [
                        { titulo: nosotros, jugadores: juegan(equipo1) },
                        { titulo: partido.rival, jugadores: juegan(equipo2) },
                      ]
                    : [{ jugadores: [...juegan(equipo1), ...juegan(equipo2)] }]
                }
                faltanEquipos={faltanEquipos && !partido.desafio_id}
              >
                {conConfirmacion && pendientes.length > 0 && (
                  <DefinirPendientes
                    partidoId={id}
                    pendientes={pendientes.map((p) => ({
                      jugadorId: p.jugador_id,
                      apodo: p.profiles.apodo,
                      fotoUrl: p.profiles.foto_url,
                    }))}
                  />
                )}
              </QuienesJugaron>
            ) : undefined
          }
          bloqueo={cargandoResultado ? bloqueoResultado : null}
        />
      ) : (
        !isAdmin && (
          <ConvocadosProgramados
            nosotros={nosotros}
            rival={partido.rival}
            equipo1={equipo1}
            equipo2={equipo2}
            conConfirmacion={conConfirmacion}
          />
        )
      )}

      {contraEsteRival && <HistorialContraRival fila={contraEsteRival} />}

      {isAdmin && !interno && partido.jugado && (
        <Link
          href={urlConGrupo(`/partidos/nuevo?revancha=${id}`, partido.grupo_id)}
          transitionTypes={["adelante"]}
          className={buttonClass("secondary", "md", "w-full")}
        >
          Armar la revancha
        </Link>
      )}

      {/* Cargando el resultado, la convocatoria queda en una fila que se despliega (abierta si
          hay algo para hacer ahí: armar los equipos o sacar a alguien que se fue del grupo). */}
      {cargandoResultado && convocatoriaAdmin && (
        <details className="group" open={(faltanEquipos && !partido.desafio_id) || exMiembrosConvocados.length > 0}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl border border-border bg-surface/80 px-4 py-3 transition hover:border-border-strong [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-white">Convocatoria</span>
              {conConfirmacion ? (
                <ResumenRespuestas respuestas={participantes.map((p) => p.respuesta)} />
              ) : (
                <span className="text-xs text-zinc-500">
                  {participantes.length} {participantes.length === 1 ? "convocado" : "convocados"}
                </span>
              )}
            </span>
            <IconChevronRight className="h-4 w-4 shrink-0 text-zinc-500 transition group-open:rotate-90" />
          </summary>
          <div className="mt-3">{convocatoriaAdmin}</div>
        </details>
      )}

      {participantes.length > 0 && (
        <AccesoCancha
          href={`/partidos/${id}/cancha`}
          detalle={
            partido.formacion
              ? `Formación lista: fútbol ${partido.formacion.futbol}, ${partido.formacion.formacion}`
              : interno && equipo2.length > 0
              ? `${nosotros} vs ${partido.rival}, cada uno en su mitad`
              : partido.jugado
                ? "Cómo formaron los que jugaron"
                : "Los convocados ubicados en la cancha"
          }
        />
      )}

      {puedeCorregirJugaron && (
        <ConvocadosEditor
          modo="jugaron"
          partidoId={id}
          jugadores={[...todosLosJugadores, ...exMiembrosConvocados]}
          exMiembroIds={exMiembrosConvocados.map((j) => j.id)}
          equipo1IdsInit={equipo1.map((p) => p.jugador_id)}
          equipo2IdsInit={equipo2.map((p) => p.jugador_id)}
          partidoFecha={partido.fecha}
          partidoHora={partido.hora}
          bloqueos={[]}
          unSoloEquipo={!interno}
          nombresEquipos={interno ? [nosotros, partido.rival] : undefined}
          rival={partido.rival}
          mostrarResumen={false}
        />
      )}

      {/* Un partido sin votación de un grupo que ya no vota no muestra nada de votación.
          El admin que no jugó ve cómo quedó, una vez cerrada (mientras está abierta no ve nada). */}
      {(soyParticipante || (isAdmin && partido.con_votacion && cerrada)) &&
        partido.jugado &&
        (partido.con_votacion || grupoVota) && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-white">Votación</h2>
          {partido.con_votacion && !cerrada && partido.votacion_cierra_en && (
            <p className="-mt-1 text-sm text-zinc-400">
              Se puede votar hasta el {formatearCierreVotacion(partido.votacion_cierra_en)}.
            </p>
          )}
          {/* Una votación abierta ya no se toca: al admin se le muestra dónde apagarla para los próximos. */}
          {isAdmin && partido.con_votacion && !cerrada && (
            <p className="-mt-1 text-xs text-zinc-500">
              Para no votar en los próximos partidos, apagalo en{" "}
              <Link href={reglasHref} className="text-primary-400 hover:underline">
                las reglas del grupo
              </Link>
              .
            </p>
          )}
          {!partido.con_votacion ? (
            <Card className="px-4 py-3 text-sm text-zinc-500">
              {participantes.length < config.min_jugadores_votacion
                ? `Jugaron ${participantes.length}, menos que el mínimo para votar, así que este partido no tiene votación.`
                : "Este partido no tiene votación."}
            </Card>
          ) : cerrada ? (
            <div className="flex flex-col gap-3">
              {conMvp && (
                <ResultadoVotacion
                  partidoId={id}
                  portada={portadaSobre}
                  label="Mejor Jugador"
                  filas={desgloseMvp}
                  desempate={desempates.find((d) => d.tipo === "MVP") ?? null}
                  plazos={plazosDesempate}
                />
              )}
              {conPeor && (
                <ResultadoVotacion
                  partidoId={id}
                  portada={portadaSobre}
                  label="Peor Jugador"
                  peor
                  filas={desglosePeor}
                  desempate={desempates.find((d) => d.tipo === "PEOR") ?? null}
                  plazos={plazosDesempate}
                />
              )}
            </div>
          ) : (
            <VotacionForm
              partidoId={id}
              candidatos={candidatos.map((c) => ({
                id: c.jugador_id,
                nombre: `${c.profiles.nombre} ${c.profiles.apellido}`.trim(),
                apodo: c.profiles.apodo,
                fotoUrl: c.profiles.foto_url,
                goles: c.goles,
              }))}
              conMvp={conMvp}
              conPeor={conPeor}
              votoMvpId={votoMvpId}
              votoPeorId={votoPeorId}
            />
          )}
        </section>
      )}

      {/* El admin ve cuántos faltan votar y, pasadas 24 h desde que se cargó el resultado, puede cerrarla
          él (por ejemplo, si ya sabe que alguien no va a votar). Si no, se cierra sola a las 48 h. */}
      {isAdmin && partido.jugado && partido.con_votacion && !cerrada && partido.votacion_cierra_en && (
        <section>
          <Card className="flex flex-col gap-2 px-4 py-3">
            <p className="text-sm font-semibold text-white">Cierre de la votación</p>
            <p className="text-sm text-zinc-400">
              {totalVotacion === 1 ? "Votó" : "Votaron"} {votaronVotacion} de {totalVotacion}. Se cierra sola el{" "}
              {formatearCierreVotacion(partido.votacion_cierra_en)}.
            </p>
            {puedeCerrarVotacionAMano(partido.votacion_cierra_en) ? (
              <ActionForm action={cerrarVotacion} className="flex flex-col gap-2">
                <input type="hidden" name="partido_id" value={id} />
                <ConfirmSubmitButton
                  confirmMessage={`Votaron ${votaronVotacion} de ${totalVotacion}. Si la cerrás ahora, el resultado se define con esos votos y ya nadie puede votar. ¿Cerrar la votación?`}
                  confirmLabel="Cerrar votación"
                  confirmClassName="border border-primary-500/30 bg-primary-500/15 text-primary-400 hover:bg-primary-500/25"
                  className="w-full rounded-xl border border-border-strong bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  Cerrar votación ahora
                </ConfirmSubmitButton>
              </ActionForm>
            ) : (
              <p className="text-xs text-zinc-500">
                Para que todos tengan tiempo de votar, se puede cerrar a mano recién {VOTACION_CIERRE_MANUAL_HORAS} horas
                después de cargar el resultado: desde el{" "}
                {formatearCierreVotacion(
                  new Date(
                    new Date(partido.votacion_cierra_en).getTime() - VOTACION_CIERRE_MANUAL_HORAS * 60 * 60 * 1000
                  ).toISOString()
                )}
                .
              </p>
            )}
          </Card>
        </section>
      )}

    </div>
  );
}

/**
 * El primer paso de cargar el resultado: las caras de los que juegan (por
 * equipo, si es entre ellos) y, adentro, lo que falta definir.
 */
function QuienesJugaron({
  equipos,
  faltanEquipos,
  children,
}: {
  equipos: { titulo?: string; jugadores: ParticipanteRow[] }[];
  faltanEquipos: boolean;
  /** Los que no respondieron, para definir si jugaron. */
  children?: React.ReactNode;
}) {
  const nadie = equipos.every((e) => e.jugadores.length === 0);
  return (
    <div className="flex flex-col gap-3">
      {nadie ? (
        <p className="text-sm text-zinc-500">Todavía no hay nadie que juegue: sumalos en la convocatoria, acá abajo.</p>
      ) : (
        equipos.map(
          (e, i) =>
            (e.jugadores.length > 0 || e.titulo) && (
              <div key={e.titulo ?? i} className="flex flex-col gap-1.5">
                {e.titulo && (
                  <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">{e.titulo}</p>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <div className="flex -space-x-2">
                    {e.jugadores.map((p) => (
                      // El borde del color del fondo separa una cara de la otra.
                      <span key={p.jugador_id} className="rounded-full bg-surface p-0.5">
                        <Avatar src={p.profiles.foto_url} alt={p.profiles.apodo} size={28} />
                      </span>
                    ))}
                  </div>
                  <span className="text-xs text-zinc-400">
                    {e.jugadores.length === 0
                      ? "Nadie todavía"
                      : `${e.jugadores.length} ${e.jugadores.length === 1 ? "juega" : "juegan"}`}
                  </span>
                </div>
              </div>
            )
        )
      )}
      {children}
      {faltanEquipos ? (
        <p className="text-sm text-gold-400">Los equipos todavía no están armados: armalos en la convocatoria, acá abajo.</p>
      ) : (
        !children && (
          <p className="text-xs text-zinc-500">¿Faltó alguien, o jugó alguien más? Cambialo en la convocatoria, acá abajo.</p>
        )
      )}
    </div>
  );
}

/**
 * Al pie del partido, para el admin: editar fecha/hora/lugar, cancelarlo (si
 * todavía no se jugó: queda en el historial y se avisa) o volver a
 * programarlo, y eliminarlo (para un partido cargado por error).
 */
function OpcionesPartido({
  partido,
  grupoId,
  canchas,
  interno,
  pideConfirmacion,
  cancelado,
}: {
  partido: { id: string; fecha: string; hora: string | null; lugar: string; rival: string; jugado: boolean };
  grupoId: string;
  canchas: { nombre: string }[];
  interno: boolean;
  pideConfirmacion: boolean;
  cancelado: boolean;
}) {
  return (
    <section className="flex flex-col gap-3">
      <Card className="overflow-hidden">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-white [&::-webkit-details-marker]:hidden">
            Editar fecha, hora o lugar
            <IconChevronRight className="h-4 w-4 shrink-0 text-zinc-500 transition group-open:rotate-90" />
          </summary>
          <EditarPartidoForm
            partido={partido}
            grupoId={grupoId}
            canchas={canchas}
            interno={interno}
            pideConfirmacion={pideConfirmacion && !cancelado}
            className="border-t border-border px-4 py-4"
          />
        </details>
      </Card>

      {cancelado ? (
        <ActionForm action={reprogramarPartido} className="flex flex-col gap-2">
          <input type="hidden" name="partido_id" value={partido.id} />
          <SubmitButton pendingText="Guardando..." className="w-full">
            Volver a programarlo
          </SubmitButton>
          <p className="text-xs text-zinc-500">Vuelve con la misma convocatoria y se les avisa a los convocados.</p>
        </ActionForm>
      ) : (
        !partido.jugado && (
          <ActionForm action={cancelarPartido} className="flex flex-col gap-2">
            <input type="hidden" name="partido_id" value={partido.id} />
            <ConfirmSubmitButton
              confirmMessage="El partido queda cancelado (no se borra) y les llega un aviso a los convocados. Lo podés volver a programar después. ¿Cancelar el partido?"
              confirmLabel="Cancelar partido"
              className="w-full rounded-xl border border-gold-500/20 bg-gold-500/10 px-4 py-2.5 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/20"
            >
              Cancelar partido (no se juega)
            </ConfirmSubmitButton>
          </ActionForm>
        )
      )}

      <ActionForm action={deletePartido} className="flex flex-col gap-2">
        <input type="hidden" name="partido_id" value={partido.id} />
        <ConfirmSubmitButton
          confirmMessage={
            partido.jugado
              ? "¿Seguro que querés borrar este partido? Se pierden los goles y los votos cargados. No se puede deshacer."
              : "Eliminar es para un partido cargado por error: se borra sin avisar a nadie y no se puede deshacer. Si no se juega, mejor cancelalo. ¿Eliminar igual?"
          }
          confirmLabel="Eliminar"
          className="w-full rounded-xl border border-danger-500/20 bg-danger-500/10 px-4 py-2.5 text-sm font-semibold text-danger-400 transition hover:bg-danger-500/20"
        >
          Eliminar partido
        </ConfirmSubmitButton>
      </ActionForm>
    </section>
  );
}

/** Arriba de todo en un partido que todavía no se jugó: cuándo, dónde, contra quién y cuántos van. */
function PartidoProgramadoCard({
  rival,
  nosotros,
  fecha,
  lugar,
  respuestas,
  aviso,
  cancelado = false,
  faltaResultado = false,
  cuenta,
}: {
  cancelado?: boolean;
  /** Ya pasó y el admin todavía no cargó el resultado. */
  faltaResultado?: boolean;
  /** Para la cuenta regresiva y el modo "Match day" (el día del partido). */
  cuenta?: { fecha: string; hora: string | null; esHoy: boolean };
  rival: string;
  /** Entre ellos, el nombre del primer equipo ("Titulares vs Suplentes"); si no, "vs Rival". */
  nosotros?: string;
  fecha: string;
  lugar: string;
  /** Si el grupo pide confirmación, las respuestas de los convocados. */
  respuestas: Respuesta[] | null;
  /** Para el admin: desde cuándo puede cargar el resultado. */
  aviso?: string;
}) {
  const matchDay = !cancelado && cuenta?.esHoy;
  return (
    <div
      className={`relative overflow-hidden rounded-3xl border p-6 ${matchDay ? "match-day border-primary-400/50" : "border-border"}`}
      style={{
        background: cancelado
          ? "#131418"
          : "linear-gradient(170deg, rgba(16,185,129,0.14), rgba(19,20,24,0.94) 60%), repeating-linear-gradient(90deg, rgba(255,255,255,0.025) 0 28px, transparent 28px 56px), #131418",
      }}
    >
      {/* El círculo central, apenas marcado. */}
      {!cancelado && (
        <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/[0.05]" />
      )}
      <div className="relative flex items-center justify-between gap-2 text-xs font-medium text-zinc-400">
        <span className="truncate">{fecha}</span>
        <span className="truncate">{lugar}</span>
      </div>
      <div className="relative mt-4 flex flex-col items-center gap-2">
        {cancelado ? (
          <Badge variant="danger">Cancelado</Badge>
        ) : matchDay ? (
          <span className="flex items-center gap-2 rounded-full bg-primary-500/15 px-2.5 py-1 text-[11px] font-bold tracking-widest text-primary-400 uppercase">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-primary-400" />
            </span>
            Hoy · Match day
          </span>
        ) : faltaResultado ? (
          <Badge variant="gold">Falta el resultado</Badge>
        ) : (
          <Badge>Partido programado</Badge>
        )}
        <p className={`text-center text-2xl font-extrabold tracking-tight ${cancelado ? "text-zinc-500 line-through" : "text-white"}`}>
          {nosotros ? `${nosotros} vs ${rival}` : `vs ${rival}`}
        </p>
        {cuenta && !cancelado && (
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">Faltan</span>
            <CuentaRegresiva fecha={cuenta.fecha} hora={cuenta.hora} />
          </div>
        )}
        {respuestas && <ResumenRespuestas respuestas={respuestas} />}
        {aviso && <p className="mt-1 text-center text-xs text-zinc-500">{aviso}</p>}
      </div>
    </div>
  );
}

/** Los convocados de un partido que todavía no se jugó, para quien no es admin (el admin usa ConvocadosEditor). */
function ConvocadosProgramados({
  nosotros,
  rival,
  equipo1,
  equipo2,
  conConfirmacion,
}: {
  /** "Nosotros", o el nombre del primer equipo cuando juegan entre ellos. */
  nosotros: string;
  rival: string;
  equipo1: ParticipanteRow[];
  equipo2: ParticipanteRow[];
  conConfirmacion: boolean;
}) {
  // Con confirmación, los que dijeron que no van aparte.
  const enEquipo = (lista: ParticipanteRow[]) =>
    conConfirmacion ? lista.filter((p) => p.respuesta !== "no_juega") : lista;
  const noJuegan = conConfirmacion ? [...equipo1, ...equipo2].filter((p) => p.respuesta === "no_juega") : [];

  return (
    <div className="flex flex-col gap-6">
      <ConvocadosList
        titulo={enEquipo(equipo2).length > 0 ? `Convocados · ${nosotros}` : "Convocados"}
        jugadores={enEquipo(equipo1)}
        conRespuesta={conConfirmacion}
      />
      {enEquipo(equipo2).length > 0 && (
        <ConvocadosList
          titulo={`Convocados · ${rival}`}
          jugadores={enEquipo(equipo2)}
          conRespuesta={conConfirmacion}
        />
      )}
      {noJuegan.length > 0 && <ConvocadosList titulo="No juegan" jugadores={noJuegan} />}
    </div>
  );
}

function ConvocadosList({
  titulo,
  jugadores,
  conRespuesta = false,
}: {
  titulo: string;
  jugadores: ParticipanteRow[];
  conRespuesta?: boolean;
}) {
  return (
    <div>
      <h2 className="mb-3 text-lg font-bold text-white">{titulo}</h2>
      <Card className="divide-y divide-border overflow-hidden py-1">
        {jugadores.map((p) => (
          <div key={p.jugador_id} className="flex items-center gap-3 px-4 py-3">
            <Avatar src={p.profiles.foto_url} alt={p.profiles.apodo} size={32} />
            <span className="min-w-0 flex-1 truncate text-sm text-zinc-200">
              {p.profiles.nombre} {p.profiles.apellido}{" "}
              <span className="text-zinc-500">({p.profiles.apodo})</span>
            </span>
            {conRespuesta && <RespuestaBadge respuesta={p.respuesta} />}
          </div>
        ))}
      </Card>
    </div>
  );
}

/**
 * Cómo quedó una categoría. Si hubo empate por el primer puesto:
 * - mientras se define (desempate pendiente) no hay ganador, y se dice clarito;
 * - si se definió, gana solo el elegido;
 * - si no había cómo definirlo (o volvió a empatar), cuentan los empatados, si
 *   no son más de MAX_CO_GANADORES (si son más, no gana nadie).
 */
function ResultadoVotacion({
  partidoId,
  portada,
  label,
  peor = false,
  filas,
  desempate,
  plazos,
}: {
  partidoId: string;
  /** El grupo y el día del partido, impresos en el sobre. */
  portada: PortadaSobre;
  label: string;
  /** El ganador se marca en rojo en vez de verde. */
  peor?: boolean;
  filas: RankingRow[];
  desempate: DesempatePartido | null;
  /** Hasta cuándo se puede definir cada desempate abierto (cerrarDesempatesVencidos). */
  plazos: Map<string, string>;
}) {
  if (filas.length === 0) {
    return (
      <Card className="px-4 py-3 text-sm text-zinc-500">
        {label}: nadie votó a tiempo en este partido.
      </Card>
    );
  }

  const maxVotos = filas[0].votos ?? 0;
  const empatados = filas.filter((f) => (f.votos ?? 0) === maxVotos);
  const pendiente = desempate !== null && !desempate.resuelto;
  const ganadores = pendiente
    ? []
    : desempate?.ganador_id
      ? [desempate.ganador_id]
      : ganadoresDeEmpate(empatados.map((f) => f.jugador_id));
  const nombresEmpatados = (desempate?.candidatos_apodos ?? empatados.map((f) => f.apodo)).join(" y ");
  const apodoDe = (id: string) => filas.find((f) => f.jugador_id === id)?.apodo ?? "?";

  const detalle = (
    <>
      {/* Todas las filas iguales (misma foto y alto); el ganador se marca solo con el fondo. */}
      <div className="-mx-2 flex flex-col gap-1">
        {filas.map((f) => {
          const esGanador = ganadores.includes(f.jugador_id);
          const enDisputa = pendiente && desempate.candidatos.includes(f.jugador_id);
          return (
            <div
              key={f.jugador_id}
              className={`flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-sm ${
                esGanador ? (peor ? "bg-danger-500/10" : "bg-primary-500/10") : ""
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Avatar src={f.foto_url} alt={f.apodo} size={32} />
                <span className={`truncate ${esGanador || enDisputa ? "font-semibold text-white" : "text-zinc-400"}`}>
                  {f.nombre} {f.apellido} <span className="text-zinc-500">({f.apodo})</span>
                </span>
              </span>
              <span
                className={`shrink-0 font-bold tabular-nums ${
                  esGanador ? (peor ? "text-danger-400" : "text-primary-400") : enDisputa ? "text-gold-400" : "text-zinc-500"
                }`}
              >
                {f.votos}
              </span>
            </div>
          );
        })}
      </div>

      {pendiente ? (
        desempate.puedo_definir ? (
          <DefinirDesempate desempate={desempate} plazo={plazos.get(desempate.id)} />
        ) : (
          <p className="border-t border-border pt-3 text-sm text-zinc-400">
            Empataron {nombresEmpatados}. Todavía <span className="font-semibold text-white">no hay ganador</span>:
            lo definen con un voto extra los que no votaron a ninguno de los empatados
            {plazos.get(desempate.id) ? `, hasta el ${formatearCierreVotacion(plazos.get(desempate.id)!)}` : ""}.
            Ya se les envió una notificación para que voten. Si sigue parejo,{" "}
            {textoEmpateSinDefinir(desempate.candidatos.length)}.
          </p>
        )
      ) : desempate?.ganador_id ? (
        <p className="border-t border-border pt-3 text-sm text-zinc-400">
          Empataron {nombresEmpatados}: se definió por desempate y ganó{" "}
          <span className="font-semibold text-white">{apodoDe(desempate.ganador_id)}</span>.
        </p>
      ) : (
        empatados.length > 1 && (
          <p className="border-t border-border pt-3 text-sm text-zinc-400">
            {empatados.length > MAX_CO_GANADORES
              ? `Empataron ${empatados.length} jugadores con ${maxVotos} ${maxVotos === 1 ? "voto" : "votos"} y no se pudo definir: como son más de ${MAX_CO_GANADORES}, en este partido no gana nadie.`
              : `Empataron ${nombresEmpatados} y no se pudo definir, así que ${textoEmpateSinDefinir(empatados.length)}.`}
          </p>
        )
      )}
    </>
  );

  // Con ganador, el resultado va escondido en un sobre (y la tabla aparece al abrirlo).
  // Con el desempate pendiente todavía no hay a quién revelar: se muestra la tabla.
  if (pendiente || ganadores.length === 0) {
    return (
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-white">{label}</p>
          {pendiente && <Badge variant="gold">Empate · falta definir</Badge>}
        </div>
        {detalle}
      </Card>
    );
  }

  const aCarta = (f: RankingRow): GanadorSobre => ({
    id: f.jugador_id,
    apodo: f.apodo,
    nombre: f.nombre,
    apellido: f.apellido,
    fotoUrl: f.foto_url,
    votos: f.votos,
  });
  return (
    <SobreResultado
      id={`${partidoId}-${peor ? "peor" : "mvp"}`}
      portada={portada}
      titulo={label}
      peor={peor}
      ganadores={filas.filter((f) => ganadores.includes(f.jugador_id)).map(aCarta)}
      candidatos={filas.map(aCarta)}
    >
      <div className="flex flex-col gap-3">{detalle}</div>
    </SobreResultado>
  );
}

function DefinirDesempate({ desempate, plazo }: { desempate: DesempatePartido; plazo?: string }) {
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <p className="text-sm text-zinc-300">
        Empataron {desempate.candidatos_apodos.join(" y ")}. Como no votaste a ninguno, tu voto define quién gana
        {plazo ? ` (hasta el ${formatearCierreVotacion(plazo)})` : ""}.
      </p>
      <ActionForm action={votarDesempate} className="flex flex-col gap-2">
        <input type="hidden" name="desempate_id" value={desempate.id} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <select
              name="jugador_votado_id"
              required
              defaultValue=""
              className="w-full appearance-none rounded-xl border border-border bg-white/5 py-2.5 pr-9 pl-3.5 text-sm text-white outline-none focus:border-primary-400/60 focus:ring-2 focus:ring-primary-400/20"
            >
              <option value="" disabled className="bg-surface">
                Elegí un jugador...
              </option>
              {desempate.candidatos.map((cid, i) => (
                <option key={cid} value={cid} className="bg-surface">
                  {desempate.candidatos_apodos[i]}
                </option>
              ))}
            </select>
            <IconChevronRight className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 rotate-90 text-zinc-500" />
          </div>
          <SubmitButton pendingText="Enviando..." size="sm">
            Definir
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
