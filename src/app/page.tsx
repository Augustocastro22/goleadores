import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import EquipoDisponibilidad from "@/app/disponibilidad/EquipoDisponibilidad";
import DesafioCard from "@/app/partidos/desafios/DesafioCard";
import EjemplosAvisos from "@/components/avisos/EjemplosAvisos";
import CartaJugador from "@/components/carta/CartaJugador";
import RadarAtributos from "@/components/carta/RadarAtributos";
import { IconGoal } from "@/components/icons";
import Insignias from "@/components/Insignias";
import {
  agenda,
  CANCHA,
  CARTAS,
  CONVOCADOS,
  desafio,
  fechasDemo,
  GOLES,
  GRUPO,
  INSIGNIAS,
  J,
  PODIO,
  portada,
  RIVAL,
  SOBRE,
} from "@/components/landing/datos";
import { CanchaDosEquipos, MediaCancha, Muestra, PASTO, TITULO } from "@/components/landing/piezas";
import Marcador from "@/components/Marcador";
import MedirPaso from "@/components/MedirPaso";
import HeroProximoPartido from "@/components/partido/HeroProximoPartido";
import Podio from "@/components/Podio";
import { anton } from "@/components/resumen/fuentes";
import SobreResultado from "@/components/sobres/SobreResultado";
import Avatar from "@/components/ui/Avatar";
import Card from "@/components/ui/Card";
import { INSTAGRAM_URL } from "@/lib/redes";

/*
 * Landing: lo que ve en goleadores.ar quien todavía no tiene cuenta (con
 * sesión, el proxy manda directo a /partidos; ver src/lib/supabase/middleware.ts).
 * No usa capturas: muestra los componentes de la app con los datos de ejemplo
 * de components/landing/datos.ts, así cuando cambia la app cambia esto también.
 * Las únicas imágenes fijas son las de compartir (public/landing/compartir-*).
 */

const DESCRIPCION =
  "Convocá, armá los equipos, cargá los goles, voten al MVP y seguí los números de cada jugador. Gratis y sin descargar nada.";

export const metadata: Metadata = {
  title: "Goleadores · La app para organizar tu equipo o grupo de fútbol",
  description: DESCRIPCION,
};

const PASOS = [
  "Creás tu cuenta y tu grupo, con su nombre y su escudo.",
  "Mandás el link de invitación por WhatsApp.",
  "Cargás el primer partido y listo.",
];

const COMPARTIR = [
  { imagen: "convocados", alt: "Imagen con los ocho convocados, el día, la hora y la cancha" },
  { imagen: "resultado", alt: "Imagen del resultado: Martes FC 5, Los Leones 3, con los goleadores y el MVP" },
  { imagen: "cancha", alt: "Imagen con la formación del equipo en la cancha" },
];

const CONTENEDOR = "mx-auto w-full max-w-[1240px] px-5 sm:px-8";
const BOTON =
  "inline-flex items-center justify-center rounded-xl font-bold transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

function BotonCrear({ className = "" }: { className?: string }) {
  return (
    <Link href="/signup" className={`${BOTON} bg-white px-6 py-4 text-base text-black hover:bg-zinc-200 sm:text-lg ${className}`}>
      Armá tu grupo o sumate a uno
    </Link>
  );
}

/** El título grande de cada parte, con su bajada. */
function Encabezado({ titulo, children, className = "" }: { titulo: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h2 className={`${TITULO} text-5xl leading-[1.12] text-balance text-white sm:text-6xl lg:text-7xl`}>{titulo}</h2>
      <p className="mt-4 max-w-md text-lg leading-relaxed text-zinc-400">{children}</p>
    </div>
  );
}

/** Una función: qué es, en dos líneas, y abajo cómo se ve en la app. */
function Funcion({ titulo, texto, children }: { titulo: string; texto: string; children?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-bold tracking-tight text-white">{titulo}</h3>
      <p className="mt-1.5 leading-relaxed text-zinc-400">{texto}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export default function Landing() {
  const f = fechasDemo();
  const { jugadores, bloqueos } = agenda(f);
  const diaCorto = `${Number(f.proximo.slice(8, 10))} ${f.proximoLargo.split(" de ")[1].slice(0, 3).toUpperCase()}`;

  return (
    <div data-ancho-completo className={`${anton.variable} overflow-x-clip`}>
      <MedirPaso paso="visita" />
      {/* Portada: la cancha. */}
      <header className="relative pb-12 lg:pb-16" style={{ background: PASTO }}>
        <div className={`${CONTENEDOR} flex items-center justify-between gap-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-5`}>
          <span className="flex items-center gap-2.5">
            <Image src="/icons/icon-192.png" alt="" width={40} height={40} className="rounded-xl" loading="eager" />
            <span className="text-xl font-extrabold tracking-tight text-white">Goleadores</span>
          </span>
          <Link href="/login" className={`${BOTON} border border-white/50 px-4 py-2 text-sm text-white hover:bg-white/10`}>
            Ya tengo cuenta
          </Link>
        </div>

        <div className={`${CONTENEDOR} grid items-center gap-12 pt-8 lg:grid-cols-[1fr_1.02fr] lg:gap-14 lg:pt-6`}>
          <div>
            <h1 className={`${TITULO} text-[clamp(3.1rem,14.5vw,5rem)] leading-[1.14] text-white lg:text-[clamp(4rem,6.1vw,5.6rem)]`}>
              La app para organizar tu equipo o grupo de fútbol
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-white sm:text-xl">
              Convocatoria, equipos, goles, MVP y los números de cada jugador. Gratis y sin descargar nada.
            </p>
            <BotonCrear className="mt-7 w-full sm:w-auto" />
            <p className="mt-4 text-sm text-white/90">Fútbol 5, 7, 8, 9 u 11, entre amigos o contra otros equipos.</p>
          </div>
          <MediaCancha />
        </div>
      </header>

        {/* Antes del partido */}
        <section className={`${CONTENEDOR} grid gap-12 py-20 lg:grid-cols-12 lg:gap-10 lg:py-32`}>
          <Encabezado titulo="Antes del partido" className="lg:sticky lg:top-12 lg:col-span-4 lg:self-start">
            Elegís el día, convocás y te olvidás de andar contando quién va.
          </Encabezado>
          <div className="grid gap-x-8 gap-y-14 md:grid-cols-2 lg:col-span-8">
            <Funcion
              titulo="¿Quién juega?"
              texto="Cada uno confirma con un toque. Ves quiénes van, quiénes no y quiénes faltan responder."
            >
              <Muestra>
                <HeroProximoPartido
                  href="/signup"
                  titulo={`vs ${RIVAL}`}
                  fecha={f.proximo}
                  hora="21:00"
                  diaTexto={f.proximoCorto}
                  lugar={CANCHA}
                  convocados={CONVOCADOS}
                  miId={J.mati.id}
                  conConfirmacion
                  esHoy={false}
                />
              </Muestra>
            </Funcion>
            <Funcion
              titulo="Les llega el aviso al celular"
              texto="Cuando los convocás, cuando están los equipos y cuando hay que votar. Al que no contestó se le recuerda."
            >
              <Muestra>
                <EjemplosAvisos dia={f.proximoLargo} diaCorto={diaCorto} />
              </Muestra>
            </Funcion>
            <Funcion
              titulo="Equipos parejos"
              texto="Si juegan entre ustedes, la app reparte los equipos según el historial de cada uno. También al azar o a mano."
            >
              <Muestra>
                <CanchaDosEquipos />
              </Muestra>
            </Funcion>
            <Funcion
              titulo="¿Qué día pueden todos?"
              texto="Cada uno marca cuándo puede y la agenda muestra los horarios en los que se juntan más."
            >
              <Muestra className="max-h-[30rem] overflow-hidden [mask-image:linear-gradient(#000_78%,transparent)]">
                <EquipoDisponibilidad
                  jugadores={jugadores}
                  bloqueos={bloqueos}
                  hoy={f.lunes}
                  horaActual={0}
                  yoId={J.mati.id}
                  esAdmin={false}
                />
              </Muestra>
            </Funcion>
          </div>
        </section>

        {/* Después */}
        <section className="border-y border-border bg-surface/60">
          <div className={`${CONTENEDOR} py-20 lg:py-32`}>
            <Encabezado titulo="Termina el partido">Se cargan los goles y se abre la votación para los que jugaron.</Encabezado>
            <div className="mt-12 grid gap-x-10 gap-y-14 lg:mt-16 lg:grid-cols-[1.35fr_1fr]">
              <Funcion
                titulo="Goles y resultado"
                texto="Quién hizo cada gol, partido por partido. Si falta uno, el jugador lo sugiere y el admin lo acepta."
              >
                <Muestra>
                  <Card className="p-5 sm:p-8">
                    <div className="flex justify-between gap-3 text-xs text-zinc-400 sm:text-sm">
                      <span>{f.ultimoLargo}</span>
                      <span>{CANCHA}</span>
                    </div>
                    <Marcador golesNosotros={5} golesRival={3} rival={RIVAL} nosotros={GRUPO.nombre} className="my-7 sm:my-10 sm:[zoom:1.25]" />
                    <ul className="divide-y divide-border border-t border-border">
                      {GOLES.map(({ jugador: j, goles }) => (
                        <li key={j.id} className="flex items-center gap-3 py-3">
                          <Avatar src={j.fotoUrl} alt="" size={36} />
                          <span className="min-w-0 flex-1 truncate font-medium text-white">
                            {j.nombre} {j.apellido} <span className="text-zinc-500 max-sm:hidden">({j.apodo})</span>
                          </span>
                          <span className="flex items-center gap-0.5 text-primary-400">
                            {Array.from({ length: goles }, (_, i) => (
                              <IconGoal key={i} className="h-4 w-4" />
                            ))}
                          </span>
                          <span className="w-5 text-right text-lg font-bold tabular-nums text-white">{goles}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                </Muestra>
              </Funcion>
              <div className="flex flex-col gap-10">
                <Funcion
                  titulo="El MVP sale de un sobre"
                  texto="Votan los que jugaron y el resultado llega cerrado. Este se puede abrir: probalo."
                >
                  <SobreResultado {...SOBRE} portada={portada(f)} />
                </Funcion>
                <Funcion
                  titulo="Encuestas"
                  texto="¿Asado después? ¿Cambiamos de cancha? Se pregunta en la app y cada uno vota una opción o varias."
                />
              </div>
            </div>
          </div>
        </section>

        {/* Los números */}
        <section className="py-20 lg:py-32">
          <div className={CONTENEDOR}>
            <Encabezado titulo="Cada partido suma">
              Con lo que juega, cada uno tiene su carta del 45 al 95: goles, puntos, presencia, veces MVP y racha.
            </Encabezado>
          </div>
          {/* El deslizable va afuera de la muestra: adentro (inert) no se podría arrastrar con el dedo. */}
          <div className="no-scrollbar mt-12 overflow-x-auto lg:mt-16">
            <Muestra className="mx-auto flex w-max gap-4 px-5 sm:px-8 lg:w-full lg:max-w-[1240px] lg:gap-6">
              {CARTAS.map(({ jugador: j, carta }) => (
                <CartaJugador
                  key={j.id}
                  carta={carta}
                  apodo={j.apodo}
                  fotoUrl={j.fotoUrl}
                  pie={GRUPO.nombre}
                  className="w-[190px] shrink-0 lg:w-auto lg:flex-1"
                />
              ))}
            </Muestra>
          </div>
          <div className={`${CONTENEDOR} mt-16 grid gap-x-10 gap-y-14 md:grid-cols-2 lg:mt-24 lg:grid-cols-3`}>
            <Funcion titulo="Tabla de goleadores" texto="Y la de los más votados MVP, con todos los partidos del grupo.">
              <Muestra>
                <Card className="overflow-hidden pt-2">
                  <Podio puestos={PODIO} unidad="goles" />
                </Card>
              </Muestra>
            </Funcion>
            <Funcion titulo="En qué es bueno cada uno" texto="El radar del perfil muestra si es goleador, si no falta nunca o si lo votan siempre.">
              <Muestra>
                <Card className="p-4">
                  <RadarAtributos carta={CARTAS[0].carta} />
                </Card>
              </Muestra>
            </Funcion>
            <Funcion titulo="Logros para desbloquear" texto="Rachas, hat-tricks y presencia: cada perfil junta los suyos.">
              <Muestra>
                <Insignias jugadorId="landing" insignias={INSIGNIAS} />
              </Muestra>
            </Funcion>
          </div>
        </section>

        {/* Contra otros grupos */}
        <section className="border-y border-border bg-surface/60">
          <div className={`${CONTENEDOR} grid items-center gap-12 py-20 lg:grid-cols-2 lg:gap-20 lg:py-28`}>
            <Encabezado titulo="Desafíen a otro grupo">
              Si el otro grupo también usa Goleadores, le mandan el desafío. El resultado lo acuerdan los dos y queda el historial.
            </Encabezado>
            <Muestra className="sm:[zoom:1.25]">
              <DesafioCard desafio={desafio(f)} hoy={f.hoy} esAdmin={false} grupoId="landing" miGrupo={GRUPO} />
            </Muestra>
          </div>
        </section>

        {/* Compartir */}
        <section className="py-20 lg:py-32">
          <div className={CONTENEDOR}>
            <Encabezado titulo="Listo para mandar al grupo">
              Los convocados, la formación y el resultado salen como imagen, con el color y el fondo que elijan.
            </Encabezado>
          </div>
          <div className="no-scrollbar mt-12 snap-x overflow-x-auto scroll-px-5 lg:mt-16">
            <div className="mx-auto flex w-max gap-4 px-5 sm:px-8 lg:grid lg:w-full lg:max-w-[1240px] lg:grid-cols-3 lg:gap-8">
              {COMPARTIR.map(({ imagen, alt }) => (
                <Image
                  key={imagen}
                  src={`/landing/compartir-${imagen}.webp`}
                  alt={alt}
                  width={720}
                  height={900}
                  sizes="(min-width: 1024px) 380px, 270px"
                  className="w-[270px] snap-start rounded-2xl ring-1 ring-white/10 lg:w-full"
                />
              ))}
            </div>
          </div>
        </section>

      {/* Cómo empezar y cierre: otra vez la cancha. */}
      <section style={{ background: PASTO }}>
        <div className={`${CONTENEDOR} grid gap-12 py-20 lg:grid-cols-2 lg:gap-20 lg:py-28`}>
          <div>
            <h2 className={`${TITULO} text-5xl leading-[1.12] text-balance text-white sm:text-6xl lg:text-7xl`}>Empezá en un minuto</h2>
            <BotonCrear className="mt-8 w-full sm:w-auto" />
          </div>
          <ol className="flex flex-col divide-y divide-white/25 border-y border-white/25">
            {PASOS.map((paso, i) => (
              <li key={paso} className="flex items-center gap-5 py-5">
                <span className={`${TITULO} w-8 shrink-0 text-4xl leading-none text-white`}>{i + 1}</span>
                <span className="text-lg text-white">{paso}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer className={`${CONTENEDOR} flex flex-wrap gap-x-6 gap-y-2 py-8 text-sm text-zinc-400`}>
        <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="hover:text-white">
          Instagram
        </a>
        <Link href="/privacidad" className="hover:text-white">
          Política de privacidad
        </Link>
        <Link href="/contacto" className="hover:text-white">
          Contacto
        </Link>
      </footer>
    </div>
  );
}
