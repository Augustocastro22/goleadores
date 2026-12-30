import AvisoGolesPorCorregir from "@/components/AvisoGolesPorCorregir";
import AvisoCorreccionesGoles from "@/components/AvisoCorreccionesGoles";
import Link from "next/link";
import { requireGrupo } from "@/lib/grupo";
import type { Partido } from "@/lib/types";
import { calcularResultado, RESULTADO_CLASS, type Resultado } from "@/lib/resultado";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { IconChevronRight, IconPlus } from "@/components/icons";
import PushBanner from "@/components/PushBanner";
import SugerenciasCartel from "@/components/SugerenciasCartel";
import DisponibilidadBanner from "@/components/DisponibilidadBanner";
import DisponibilidadModoBanner from "@/components/DisponibilidadModoBanner";
import { hoyArgentina } from "@/lib/confirmacion";
import { partidosPorConfirmar } from "@/lib/partidos-viejos";
import { invitacionesRecibidas } from "@/lib/rivales-conocidos";
import { desafiosConGolesDeMas, esperaMiRespuesta, type DesafioVista } from "@/lib/desafios";
import { esPartidoInterno, getConfig, nombresDelPartido } from "@/lib/config";
import { sugerirModoJuego } from "@/lib/modo-juego";
import PreguntaModoJuego from "@/components/PreguntaModoJuego";
import ContadorAnimado from "@/components/ContadorAnimado";
import HeroProximoPartido, { type ConvocadoHero } from "@/components/partido/HeroProximoPartido";
import AvisoResumen from "@/components/resumen/AvisoResumen";
import { resumenVisible } from "@/lib/resumen-db";

export default async function PartidosPage() {
  const { supabase, grupo, user } = await requireGrupo();

  const [
    { data: partidos },
    { data: desafiosRaw },
    config,
    { count: misBloqueos },
    { data: miPerfil },
    { data: miNombre },
  ] = await Promise.all([
    supabase
      .from("partidos")
      .select("*")
      .eq("grupo_id", grupo.id)
      .order("fecha", { ascending: false })
      .returns<Partido[]>(),
    supabase.rpc("get_desafios", { p_grupo_id: grupo.id }),
    getConfig(supabase, grupo.id),
    supabase
      .from("bloqueos_disponibilidad")
      .select("id", { count: "exact", head: true })
      .eq("jugador_id", user.id),
    // Si todavía no existe la columna (0037), la consulta falla y no se pregunta nada.
    supabase.from("profiles").select("disponibilidad_modo").eq("id", user.id).maybeSingle(),
    // Para el cartel de sugerencias, que manda el mensaje sin pedir nombre ni email.
    supabase.from("profiles").select("nombre, apellido, created_at").eq("id", user.id).maybeSingle(),
  ]);
  const pedirSugerencia = miNombre !== null && cuentaConAntiguedad(miNombre.created_at);
  // Quien ya había cargado antes de que hubiera modos y todavía no respondió.
  const preguntarDisponibilidad = (misBloqueos ?? 0) > 0 && miPerfil !== null && miPerfil.disponibilidad_modo === null;
  // La pregunta única "¿Cómo juegan?" a los admins de un grupo que todavía no eligió.
  const preguntarModo = grupo.rol === "admin" && config.modo_juego === null;
  const sugerido = preguntarModo ? await sugerirModoJuego(supabase, grupo.id) : null;
  const hoy = hoyArgentina();
  const desafios = (desafiosRaw ?? []) as DesafioVista[];
  // También los partidos viejos que otro grupo tiene anotados contra este.
  const desafiosParaResponder =
    grupo.rol === "admin"
      ? desafios.filter((d) => esperaMiRespuesta(d, hoy)).length +
        (await partidosPorConfirmar(supabase, grupo.id)).length +
        (await invitacionesRecibidas(supabase, grupo.id)).length
      : 0;
  const desafioPorPartido = new Map(desafios.filter((d) => d.partido_id).map((d) => [d.partido_id, d]));

  const resumenPorPartido = new Map<
    string,
    { golesEquipo1: number; golesEquipo2: number; resultado: Resultado; interno: boolean }
  >();
  const golesPorEquipo = new Map<string, { e1: number; e2: number; jugadores2: number }>();
  if (partidos && partidos.length > 0) {
    const { data: pj } = await supabase
      .from("partido_jugadores")
      .select("partido_id, goles, equipo")
      .in(
        "partido_id",
        partidos.map((p) => p.id)
      );

    for (const row of pj ?? []) {
      const acc = golesPorEquipo.get(row.partido_id) ?? { e1: 0, e2: 0, jugadores2: 0 };
      if (row.equipo === 1) acc.e1 += row.goles;
      else {
        acc.e2 += row.goles;
        acc.jugadores2 += 1;
      }
      golesPorEquipo.set(row.partido_id, acc);
    }

    for (const partido of partidos) {
      if (!partido.jugado) continue;
      const acc = golesPorEquipo.get(partido.id) ?? { e1: 0, e2: 0, jugadores2: 0 };
      const golesEquipo1 = acc.e1 + partido.goles_otros;
      const golesEquipo2 = acc.e2 + partido.goles_rival;
      resumenPorPartido.set(partido.id, {
        golesEquipo1,
        golesEquipo2,
        resultado: calcularResultado(golesEquipo1, golesEquipo2),
        interno: esPartidoInterno(acc.jugadores2, partido.desafio_id, partido.nombre_equipo),
      });
    }
  }

  const conGolesDeMas = new Set(
    desafiosConGolesDeMas(
      desafios,
      new Map([...golesPorEquipo].map(([id, g]) => [id, g.e1]))
    ).map((d) => d.partido_id)
  );

  // Correcciones de goles que mandaron los jugadores y falta revisar (ver actions/sugerencias.ts).
  let correcciones: { partidoId: string; rival: string; apodo: string }[] = [];
  if (grupo.rol === "admin") {
    const { data: pendientes } = await supabase
      .from("sugerencias_goles")
      .select("partido_id, autor_id")
      .eq("grupo_id", grupo.id)
      .eq("estado", "pendiente")
      .order("created_at");
    if (pendientes && pendientes.length > 0) {
      const { data: autores } = await supabase
        .from("profiles")
        .select("id, apodo")
        .in("id", [...new Set(pendientes.map((s) => s.autor_id))]);
      const apodos = new Map((autores ?? []).map((a) => [a.id, a.apodo as string]));
      const rivales = new Map((partidos ?? []).map((p) => [p.id, p.rival]));
      correcciones = pendientes.map((s) => ({
        partidoId: s.partido_id,
        rival: rivales.get(s.partido_id) ?? "",
        apodo: apodos.get(s.autor_id) ?? "Un jugador",
      }));
    }
  }

  // El próximo partido (el más cercano que no se jugó ni se canceló), para destacarlo arriba.
  const proximo = (partidos ?? [])
    .filter((p) => !p.jugado && !p.cancelado_en && p.fecha >= hoy)
    .sort((a, b) => (a.fecha + (a.hora ?? "99")).localeCompare(b.fecha + (b.hora ?? "99")))[0];
  let hero: React.ReactNode = null;
  if (proximo) {
    const { data: convocadosRaw } = await supabase
      .from("partido_jugadores")
      .select("jugador_id, respuesta, profiles(apodo, foto_url)")
      .eq("partido_id", proximo.id);
    const convocados = ((convocadosRaw ?? []) as unknown as {
      jugador_id: string;
      respuesta: ConvocadoHero["respuesta"];
      profiles: ConvocadoHero["perfil"];
    }[]).map((c) => ({ jugadorId: c.jugador_id, respuesta: c.respuesta, perfil: c.profiles }));
    const internoProximo = esPartidoInterno(
      golesPorEquipo.get(proximo.id)?.jugadores2 ?? 0,
      proximo.desafio_id,
      proximo.nombre_equipo
    );
    hero = (
      <HeroProximoPartido
        href={`/partidos/${proximo.id}`}
        titulo={
          internoProximo ? `${nombresDelPartido(proximo, true, config).nosotros} vs ${proximo.rival}` : `vs ${proximo.rival}`
        }
        fecha={proximo.fecha}
        hora={proximo.hora}
        diaTexto={new Date(proximo.fecha + "T00:00:00").toLocaleDateString("es-AR", {
          weekday: "short",
          day: "numeric",
          month: "numeric",
        })}
        lugar={proximo.lugar}
        convocados={convocados}
        miId={user.id}
        conConfirmacion={config.pedir_confirmacion || convocados.some((c) => c.respuesta !== "juega")}
        esHoy={proximo.fecha === hoy}
      />
    );
  }

  // Ganados/empatados/perdidos solo contra otros equipos: entre ellos siempre gana uno del grupo.
  const contraOtros = [...resumenPorPartido.values()].filter((r) => !r.interno);
  const resultados = contraOtros.map((r) => r.resultado);
  const mostrarResumen = config.modo_juego !== "entre_nosotros" && contraOtros.length > 0;
  const ganados = resultados.filter((r) => r === "G").length;
  const empatados = resultados.filter((r) => r === "E").length;
  const perdidos = resultados.filter((r) => r === "P").length;

  // El resumen de temporada: de RESUMEN_SALIDA al 15/1 para todos; antes, solo el dueño (ver resumenVisible).
  const temporada = resumenVisible(user.email);

  return (
    <div>
      <PushBanner />
      {misBloqueos === 0 && <DisponibilidadBanner />}
      {preguntarDisponibilidad && <DisponibilidadModoBanner />}
      {preguntarModo && <PreguntaModoJuego grupoId={grupo.id} sugerido={sugerido} />}
      {pedirSugerencia && (
        <SugerenciasCartel
          userId={user.id}
          nombre={`${miNombre.nombre} ${miNombre.apellido}`.trim()}
          email={user.email ?? ""}
        />
      )}

      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Partidos</h1>
        <div className="flex items-center gap-2">
          <Link href="/partidos/desafios" transitionTypes={["adelante"]} className={buttonClass("secondary", "sm")}>
            Desafíos
            {desafiosParaResponder > 0 && (
              <span className="rounded-full bg-gold-500/20 px-1.5 py-0.5 text-[11px] text-gold-400">
                {desafiosParaResponder}
              </span>
            )}
          </Link>
          {grupo.rol === "admin" && (
            <Link href="/partidos/nuevo" transitionTypes={["adelante"]} className={buttonClass("primary", "sm")}>
              <IconPlus className="h-4 w-4" /> Nuevo
            </Link>
          )}
        </div>
      </div>

      {temporada && <AvisoResumen anio={temporada.anio} vistaPrevia={temporada.vistaPrevia} />}

      {correcciones.length > 0 && <AvisoCorreccionesGoles correcciones={correcciones} />}

      {grupo.rol === "admin" && conGolesDeMas.size > 0 && (
        <AvisoGolesPorCorregir
          pendientes={desafios
            .filter((d) => d.partido_id && conGolesDeMas.has(d.partido_id))
            .map((d) => ({ partidoId: d.partido_id!, rival: d.rival_nombre }))}
        />
      )}

      {!partidos || partidos.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 px-5 py-10 text-center">
          {grupo.rol === "admin" ? (
            <>
              <div>
                <p className="text-lg font-bold text-white">Cargá tu primer partido</p>
                <p className="mt-1 text-sm text-zinc-500">
                  Elegís quiénes juegan y les llega el aviso para confirmar.
                </p>
              </div>
              <Link href="/partidos/nuevo" className={buttonClass("primary", "md")}>
                <IconPlus className="h-4 w-4" /> Cargar primer partido
              </Link>
              <Link href="/admin?tab=grupo" className="text-sm text-zinc-500 hover:text-white">
                ¿Todavía falta gente? Invitá al grupo
              </Link>
            </>
          ) : (
            <p className="text-sm text-zinc-500">
              Todavía no hay partidos cargados. Cuando el admin arme el primero te llega un aviso.
            </p>
          )}
        </Card>
      ) : (
        <>
          {hero}

          {mostrarResumen && (
            <Card className="entrada mb-4 p-4" style={{ "--i": 1 } as React.CSSProperties}>
              <div className="grid grid-cols-3 divide-x divide-border text-center">
                <ResumenStat value={ganados} label="Ganados" className="text-primary-400" />
                <ResumenStat value={empatados} label="Empatados" className="text-zinc-300" />
                <ResumenStat value={perdidos} label="Perdidos" className="text-danger-400" />
              </div>
              {/* La racha: los últimos resultados, del más viejo (izquierda) al último. */}
              <div className="mt-3 flex items-center justify-center gap-1.5 border-t border-border pt-3">
                <span className="mr-1 text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">Racha</span>
                {resultados
                  .slice(0, 8)
                  .reverse()
                  .map((r, i) => (
                    <span
                      key={i}
                      className={`entrada flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold ${RESULTADO_CLASS[r]}`}
                      style={{ "--i": i + 2 } as React.CSSProperties}
                    >
                      {r}
                    </span>
                  ))}
              </div>
            </Card>
          )}

          <div className="flex flex-col gap-3">
            {partidos.map((partido, indice) => {
              const fecha = new Date(partido.fecha + "T00:00:00");
              const resumen = resumenPorPartido.get(partido.id);
              // Entre ellos (también uno programado, si ya tiene los dos equipos armados).
              const interno = esPartidoInterno(golesPorEquipo.get(partido.id)?.jugadores2 ?? 0, partido.desafio_id, partido.nombre_equipo);
              return (
                <Link
                  key={partido.id}
                  href={`/partidos/${partido.id}`}
                  transitionTypes={["adelante"]}
                  className="entrada presionable block"
                  style={{ "--i": indice } as React.CSSProperties}
                >
                  <Card className="flex items-center justify-between gap-4 px-4 py-4 transition hover:border-border-strong hover:bg-surface-2/80">
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-white/5 py-2">
                        <span className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
                          {fecha.toLocaleDateString("es-AR", { month: "short" })}
                        </span>
                        <span className="text-lg font-bold text-white">{fecha.getDate()}</span>
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`truncate font-semibold ${partido.cancelado_en ? "text-zinc-500 line-through" : "text-white"}`}
                        >
                          {interno ? `${nombresDelPartido(partido, true, config).nosotros} vs ${partido.rival}` : `vs ${partido.rival}`}
                        </p>
                        <p className="truncate text-sm text-zinc-500">
                          {/* En un grupo que es un equipo, el partido entre ellos es la excepción: se marca. */}
                          {interno && config.modo_juego !== "entre_nosotros" && (
                            <span className="font-medium text-zinc-300">Entre nosotros · </span>
                          )}
                          {partido.desafio_id && (
                            <span className="font-medium text-gold-400">
                              {etiquetaDesafio(
                                desafioPorPartido.get(partido.id),
                                partido.jugado,
                                conGolesDeMas.has(partido.id)
                              )}{" "}
                              ·{" "}
                            </span>
                          )}
                          {partido.lugar}
                          {partido.hora && ` · ${partido.hora.slice(0, 5)}hs`}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {resumen ? (
                        <>
                          <span className="text-sm font-bold tabular-nums text-white">
                            {resumen.golesEquipo1}-{resumen.golesEquipo2}
                          </span>
                          {/* Entre ellos no hay G/E/P: ganó uno de los dos equipos del grupo. */}
                          {!resumen.interno && (
                            <span
                              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${RESULTADO_CLASS[resumen.resultado]}`}
                            >
                              {resumen.resultado}
                            </span>
                          )}
                        </>
                      ) : desafioPorPartido.get(partido.id)?.marcador_mios != null ? (
                        // Desafío con resultado pero sin los goles de los jugadores todavía
                        // (lo que falta se lee en la segunda línea, así no se corta el rival).
                        <span className="text-sm font-bold tabular-nums text-white">
                          {desafioPorPartido.get(partido.id)!.marcador_mios}-
                          {desafioPorPartido.get(partido.id)!.marcador_rival}
                        </span>
                      ) : partido.cancelado_en ? (
                        <Badge variant="danger">Cancelado</Badge>
                      ) : desafioPorPartido.get(partido.id)?.estado === "suspendido" ? (
                        <Badge variant="gold">Suspendido</Badge>
                      ) : (
                        <Badge>Programado</Badge>
                      )}
                      <IconChevronRight className="h-5 w-5 text-zinc-600" />
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/** Días de cuenta antes de pedirle sugerencias: recién llegado, todavía no conoce la app. */
const DIAS_ANTES_DE_PEDIR_SUGERENCIA = 7;

function cuentaConAntiguedad(creadaEl: string) {
  return Date.now() - new Date(creadaEl).getTime() >= DIAS_ANTES_DE_PEDIR_SUGERENCIA * 24 * 60 * 60 * 1000;
}

function ResumenStat({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className: string;
}) {
  return (
    <div className="flex flex-col items-center gap-0.5 px-2">
      <span className={`font-mono text-3xl font-extrabold tabular-nums ${className}`}>
        <ContadorAnimado valor={value} />
      </span>
      <span className="text-[11px] text-zinc-500">{label}</span>
    </div>
  );
}

/**
 * "Desafío", o con lo que importa de un vistazo: suspendido, goles por
 * corregir, resultado a confirmar, faltan goles.
 */
function etiquetaDesafio(d: DesafioVista | undefined, jugado: boolean, golesDeMas: boolean) {
  if (d?.estado === "suspendido") return "Desafío suspendido";
  if (golesDeMas) return "Desafío · corregir goles";
  if (d?.resultado_estado === "en_discusion") return "Desafío · resultado a confirmar";
  const base = d?.resultado_estado === "sin_verificar" ? "Desafío sin verificar" : "Desafío";
  return d?.marcador_mios != null && !jugado ? `${base} · faltan goles` : base;
}
