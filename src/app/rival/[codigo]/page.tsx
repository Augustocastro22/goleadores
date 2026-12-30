import type { Metadata } from "next";
import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import Marcador from "@/components/Marcador";
import SubmitButton from "@/components/SubmitButton";
import { buttonClass } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { Input, Label } from "@/components/ui/Input";
import { crearGrupo } from "@/lib/actions/grupos";
import { rechazarInvitacionRival } from "@/lib/actions/rival";
import { getCanchas } from "@/lib/canchas";
import { REGLAS_GRUPO_NUEVO } from "@/lib/config";
import { hoyArgentina, partidoYaPaso } from "@/lib/confirmacion";
import { getContexto } from "@/lib/grupo";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { getInvitacionRival } from "@/lib/invitacion-rival";
import { cuandoSeJuega } from "@/lib/mensajes-rival";
import { partidosDeEsosDias, resumenDePartidos } from "@/lib/partidos-viejos";
import AceptarPartido from "./AceptarPartido";
import CompartirConAdmin from "./CompartirConAdmin";
import MedirPaso from "@/components/MedirPaso";
import RegistrarApertura from "./RegistrarApertura";

/** La vista previa del link en WhatsApp (la imagen la arma imagen/route.tsx). */
export async function generateMetadata({ params }: { params: Promise<{ codigo: string }> }): Promise<Metadata> {
  const { codigo } = await params;
  const inv = await getInvitacionRival(codigo);
  if (!inv || inv.cancelado) return {};

  const { grupo, resultado } = inv;
  const title = resultado
    ? `${grupo.nombre} ${resultado.mios} - ${resultado.suyos} ${inv.rivalEscrito}`
    : `Partido contra ${grupo.nombre}`;
  const description = resultado
    ? `Partido del ${cuandoSeJuega(inv.fecha, null)}. Confirmen el resultado y miren el historial entre los dos.`
    : `${cuandoSeJuega(inv.fecha, inv.hora)} en ${inv.lugar}. Confirmen que ${partidoYaPaso(inv.fecha, inv.hora) ? "jugaron" : "juegan"}.`;
  const imagen = `/rival/${codigo}/imagen${resultado ? `?resultado=${resultado.mios}-${resultado.suyos}` : ""}`;
  return {
    title,
    description,
    // Va completo: el openGraph de una página reemplaza al del layout, no se combina.
    openGraph: {
      title,
      description,
      siteName: "Goleadores",
      locale: "es_AR",
      type: "website",
      images: [{ url: imagen, width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", title, description, images: [imagen] },
  };
}

/**
 * El partido que un grupo le manda a su rival (/rival/<codigo>, ver
 * docs/plan-link-rival.md). Se ve sin sesión; para aceptarlo hay que ser admin
 * de un grupo, y si no tiene ninguno lo crea acá mismo.
 */
export default async function RivalPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const [{ supabase, user, grupos, grupo: activo }, inv] = await Promise.all([
    getContexto(),
    getInvitacionRival(codigo),
  ]);

  if (!inv) {
    return (
      <Aviso titulo="Este link ya no sirve">
        El partido se borró o les mandaron un link nuevo. Pedíselo de nuevo a quien te lo pasó.
      </Aviso>
    );
  }
  const { grupo: rival, resultado } = inv;
  if (inv.cancelado) {
    return <Aviso titulo="Este partido se canceló">{`${rival.nombre} canceló el partido del ${cuandoSeJuega(inv.fecha, null)}.`}</Aviso>;
  }
  if (inv.aceptado) {
    const mio = grupos.find((g) => g.id === inv.aceptadoPorGrupoId);
    const delRival = grupos.some((g) => g.id === rival.id);
    return (
      <Aviso
        titulo={mio ? "Ya lo confirmaron" : "Este partido ya está confirmado"}
        href={mio ? urlConGrupo("/partidos", mio.id) : delRival ? urlConGrupo(`/partidos/${inv.partidoId}`, rival.id) : "/partidos"}
        boton={delRival && !mio ? "Ver el partido" : "Ir a partidos"}
      >
        {mio
          ? `${mio.nombre} ya aceptó este partido contra ${rival.nombre}.`
          : `Otro grupo ya aceptó este partido contra ${rival.nombre}. Si eran ustedes, avísenles.`}
      </Aviso>
    );
  }

  // Con cuáles puede aceptar: donde es admin, menos el que lo mandó.
  // Si le avisaron directo a un grupo, el link es solo para ese hasta que responda.
  const deAfuera = grupos.filter((g) => g.id !== rival.id && (!inv.destino || g.id === inv.destino.id));
  const comoAdmin = deAfuera.filter((g) => g.rol === "admin");
  const esDelQueInvita = grupos.some((g) => g.id === rival.id);
  if (user && inv.destino && deAfuera.length === 0 && !esDelQueInvita) {
    return (
      <Aviso titulo={`Este partido es para ${inv.destino.nombre}`}>
        {`${rival.nombre} los invitó a ellos. Si son ustedes, pídanle que les mande el link de nuevo.`}
      </Aviso>
    );
  }
  const next = encodeURIComponent(`/rival/${codigo}`);
  const ids = comoAdmin.map((g) => g.id);
  const [canchas, mismoDia] = await Promise.all([
    getCanchas(supabase, ids),
    partidosDeEsosDias(supabase, ids, [inv.fecha], resultado !== null),
  ]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center">
      {!esDelQueInvita && <RegistrarApertura codigo={codigo} />}
      {!user && <MedirPaso paso="visita" next={`/rival/${codigo}`} />}
      <Card className="w-full max-w-sm p-6">
        <div className="mb-5 text-center">
          <GrupoLogo src={rival.logoUrl} nombre={rival.nombre} size={88} className="mx-auto" />
          <p className="mt-4 text-sm text-zinc-500">{resultado ? "Jugaron contra" : "Partido contra"}</p>
          <h1 className="text-2xl font-extrabold tracking-tight break-words text-white">{rival.nombre}</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {cuandoSeJuega(inv.fecha, inv.hora)} · {inv.lugar}
          </p>
          {resultado && (
            <div className="mt-4">
              {/* Un poco más ancho que el texto: con nombres largos no se parten las palabras. */}
              <Marcador
                className="-mx-4"
                nosotros={rival.nombre}
                golesNosotros={resultado.mios}
                golesRival={resultado.suyos}
                rival={inv.rivalEscrito}
              />
              <p className="mt-3 text-sm font-semibold text-white">¿Fue así?</p>
            </div>
          )}
          {inv.viejos.length > 0 && (
            <p className="mt-4 rounded-xl bg-white/5 px-4 py-3 text-sm text-zinc-300">
              {rival.nombre} tiene {resultado ? "otros partidos anotados" : "partidos anotados"} contra ustedes.{" "}
              <span className="font-semibold text-white">{resumenDePartidos(inv.viejos)}.</span> Al aceptar, los
              confirman uno por uno.
            </p>
          )}
        </div>

        {!user ? (
          <div className="flex flex-col gap-3 text-center">
            <p className="text-sm text-zinc-400">
              {resultado
                ? "Confirmalo y empezá el historial entre los dos equipos. Es gratis."
                : partidoYaPaso(inv.fecha, inv.hora)
                  ? "Confirmá que jugaron, carguen el resultado y empiecen el historial entre los dos equipos. Es gratis."
                  : "Confirmá que juegan y convocá a los tuyos. Después queda el historial entre los dos equipos. Es gratis."}
            </p>
            <Link href={`/signup?next=${next}`} className={buttonClass("primary", "md", "w-full")}>
              Crear mi cuenta
            </Link>
            <Link href={`/login?next=${next}`} className={buttonClass("secondary", "md", "w-full")}>
              Ya tengo cuenta
            </Link>
          </div>
        ) : comoAdmin.length > 0 ? (
          <>
            <AceptarPartido
              codigo={codigo}
              rival={rival.nombre}
              fecha={inv.fecha}
              hora={inv.hora}
              lugar={inv.lugar}
              // Desde el lado de quien acepta.
              resultado={resultado && { mios: resultado.suyos, suyos: resultado.mios }}
              grupos={comoAdmin.map((g) => ({ id: g.id, nombre: g.nombre, canchas, mismoDia: mismoDia.get(`${g.id}|${inv.fecha}`) ?? [] }))}
              preseleccionadoId={comoAdmin.find((g) => g.id === activo?.id)?.id}
              hoy={hoyArgentina()}
            />
            {inv.destino && (
              <ActionForm action={rechazarInvitacionRival} className="mt-4 flex flex-col gap-1 border-t border-border pt-4">
                <input type="hidden" name="codigo" value={codigo} />
                <input type="hidden" name="grupo_id" value={inv.destino.id} />
                <ConfirmSubmitButton
                  confirmMessage={
                    resultado
                      ? `¿No jugaron este partido contra ${rival.nombre}? Les avisamos.`
                      : `¿No pueden jugar contra ${rival.nombre}? Les avisamos. Si pueden otro día, mejor proponeles la fecha.`
                  }
                  confirmLabel={resultado ? "No fuimos nosotros" : "No podemos"}
                  className={buttonClass("ghost", "sm", "w-full")}
                >
                  {resultado ? "No fuimos nosotros" : "No podemos jugarlo"}
                </ConfirmSubmitButton>
              </ActionForm>
            )}
          </>
        ) : esDelQueInvita ? (
          <div className="flex flex-col gap-3 text-center">
            <p className="text-sm text-zinc-400">
              Así lo ve {inv.rivalEscrito}. Este link es para ellos: lo tiene que aceptar un admin de su equipo.
            </p>
            <Link
              href={urlConGrupo(`/partidos/${inv.partidoId}`, rival.id)}
              className={buttonClass("secondary", "md", "w-full")}
            >
              Volver al partido
            </Link>
          </div>
        ) : deAfuera.length > 0 ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 text-center">
              <p className="text-sm text-zinc-400">
                Lo tiene que aceptar un admin de {deAfuera.length === 1 ? deAfuera[0].nombre : "tu grupo"}.
              </p>
              <CompartirConAdmin rival={rival.nombre} />
            </div>
            {!inv.destino && (
              <details>
                <summary className="cursor-pointer list-none text-center text-sm font-semibold text-primary-400 hover:text-primary-300 [&::-webkit-details-marker]:hidden">
                  Jugamos con otro equipo
                </summary>
                <div className="mt-4">
                  <CrearGrupo codigo={codigo} nombre={inv.rivalEscrito} />
                </div>
              </details>
            )}
          </div>
        ) : (
          <CrearGrupo codigo={codigo} nombre={inv.rivalEscrito} />
        )}
      </Card>
    </div>
  );
}

/** El grupo del rival, con lo mínimo: las reglas van por defecto y se cambian desde Admin. */
function CrearGrupo({ codigo, nombre }: { codigo: string; nombre: string }) {
  const reglas = REGLAS_GRUPO_NUEVO;
  return (
    <ActionForm action={crearGrupo} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={`/rival/${codigo}`} />
      <input type="hidden" name="modo_juego" value="equipo" />
      <input type="hidden" name="nombre_equipo_1" value={reglas.nombre_equipo_1} />
      <input type="hidden" name="nombre_equipo_2" value={reglas.nombre_equipo_2} />
      <input type="hidden" name="min_jugadores_votacion" value={reglas.min_jugadores_votacion} />
      {reglas.vota_mvp && <input type="hidden" name="vota_mvp" value="on" />}
      {reglas.vota_peor && <input type="hidden" name="vota_peor" value="on" />}
      {reglas.pedir_confirmacion && <input type="hidden" name="pedir_confirmacion" value="on" />}
      <Label>
        ¿Cómo se llama tu equipo?
        <Input type="text" name="nombre" required maxLength={60} defaultValue={nombre.slice(0, 60)} />
      </Label>
      <p className="text-xs text-zinc-500">
        Así los tienen anotados: ponele el nombre que usan ustedes. Quedás como admin y después invitás al resto.
      </p>
      <SubmitButton pendingText="Creando…" className="w-full">
        Crear el equipo y seguir
      </SubmitButton>
    </ActionForm>
  );
}

function Aviso({
  titulo,
  href = "/partidos",
  boton = "Ir a partidos",
  children,
}: {
  titulo: string;
  href?: string;
  boton?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="mx-auto max-w-sm p-6 text-center">
      <p className="mb-1 font-bold text-white">{titulo}</p>
      <p className="mb-4 text-sm text-zinc-500">{children}</p>
      <Link href={href} className={buttonClass("secondary", "sm")}>
        {boton}
      </Link>
    </Card>
  );
}
