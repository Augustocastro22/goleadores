import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireGrupo } from "@/lib/grupo";
import { getCanchas } from "@/lib/canchas";
import { linksDeDesafios } from "@/lib/links-rival";
import { urlConGrupo } from "@/lib/grupo-cookie";
import { hoyArgentina } from "@/lib/confirmacion";
import { seccionDesafio, type DesafioVista, type SeccionDesafio } from "@/lib/desafios";
import Card from "@/components/ui/Card";
import { buttonClass } from "@/components/ui/Button";
import { IconChevronRight } from "@/components/icons";
import InvitacionCard from "./InvitacionCard";
import ProponerPartidoForm from "./ProponerPartidoForm";
import DesafioCard from "./DesafioCard";
import PartidosPorConfirmar from "./PorConfirmar";
import { partidosDeEsosDias, partidosPorConfirmar, type PorConfirmar } from "@/lib/partidos-viejos";
import {
  getRivalesConocidos,
  invitacionesRecibidas,
  nombresDeRivales,
  sugerenciasDeRival,
  type RivalConocido,
} from "@/lib/rivales-conocidos";
import PropuestasDesafio, { type PropuestaVista } from "./PropuestasDesafio";

const SECCIONES: { id: SeccionDesafio; titulo: string }[] = [
  { id: "responder", titulo: "Para responder" },
  { id: "proximos", titulo: "Próximos" },
  { id: "enviados", titulo: "Enviados" },
  { id: "historial", titulo: "Historial" },
];

/**
 * Las propuestas pendientes que puede ver: todas si es admin, las suyas si no
 * (lo decide RLS). Las que vienen de un link de desafío, con el grupo de ese código.
 */
async function cargarPropuestas(
  supabase: SupabaseClient,
  grupoId: string,
  conocidos: RivalConocido[]
): Promise<PropuestaVista[]> {
  const { data } = await supabase
    .from("propuestas_desafio")
    .select("id, autor_id, codigo, rival_nombre, rival_grupo_id, fecha, hora, lugar, autor:profiles!propuestas_desafio_autor_id_fkey(apodo)")
    .eq("grupo_id", grupoId)
    .eq("estado", "pendiente")
    .order("created_at");
  const filas = (data ?? []) as unknown as {
    id: string;
    autor_id: string;
    codigo: string | null;
    rival_nombre: string | null;
    rival_grupo_id: string | null;
    fecha: string;
    hora: string | null;
    lugar: string;
    autor: { apodo: string } | null;
  }[];
  const codigos = [...new Set(filas.flatMap((f) => f.codigo ?? []))];
  const rivales = new Map(
    await Promise.all(
      codigos.map(async (c) => {
        const { data: r } = await supabase
          .rpc("get_grupo_por_codigo_desafio", { p_codigo: c })
          .maybeSingle<{ nombre: string; logo_url: string | null }>();
        return [c, r ? { nombre: r.nombre, logoUrl: r.logo_url } : null] as const;
      })
    )
  );
  return filas.map((f) => ({
    id: f.id,
    autorId: f.autor_id,
    autor: f.autor?.apodo ?? "Un jugador",
    fecha: f.fecha,
    hora: f.hora,
    lugar: f.lugar,
    porLink: f.codigo !== null,
    rival: f.codigo
      ? (rivales.get(f.codigo) ?? null)
      : { nombre: f.rival_nombre!, logoUrl: conocidos.find((c) => c.id === f.rival_grupo_id)?.logoUrl ?? null },
  }));
}

export default async function DesafiosPage() {
  const { supabase, user, grupo } = await requireGrupo();
  const esAdmin = grupo.rol === "admin";
  const hoy = hoyArgentina();

  const conocidos = await getRivalesConocidos(supabase, grupo.id);
  const [{ data }, canchas, propuestas, invitaciones, nombres] = await Promise.all([
    supabase.rpc("get_desafios", { p_grupo_id: grupo.id }),
    getCanchas(supabase, grupo.id),
    cargarPropuestas(supabase, grupo.id, conocidos),
    esAdmin ? invitacionesRecibidas(supabase, grupo.id) : [],
    esAdmin ? [] : nombresDeRivales(supabase, grupo.id),
  ]);
  const desafios = (data ?? []) as DesafioVista[];
  // Partidos ya jugados que otros grupos tienen anotados contra este, juntos por rival.
  const porConfirmar = esAdmin ? await partidosPorConfirmar(supabase, grupo.id) : [];
  const porRival = new Map<string, PorConfirmar[]>();
  for (const p of porConfirmar) porRival.set(p.rival_id, [...(porRival.get(p.rival_id) ?? []), p]);
  const propios = await partidosDeEsosDias(supabase, [grupo.id], porConfirmar.map((p) => p.fecha), true);
  const propiosPorFecha = Object.fromEntries([...propios].map(([clave, lista]) => [clave.split("|")[1], lista]));
  const links = await linksDeDesafios(desafios.map((d) => d.id));

  const porSeccion = new Map<SeccionDesafio, DesafioVista[]>();
  for (const d of desafios) {
    const seccion = seccionDesafio(d, hoy);
    porSeccion.set(seccion, [...(porSeccion.get(seccion) ?? []), d]);
  }
  // Lo que viene, del más cercano al más lejano.
  for (const id of ["responder", "proximos", "enviados"] as const) {
    porSeccion.get(id)?.sort((a, b) => a.fecha.localeCompare(b.fecha));
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/partidos"
        transitionTypes={["atras"]}
        className="inline-flex w-fit items-center gap-1 text-sm text-zinc-500 hover:text-white"
      >
        <IconChevronRight className="h-4 w-4 rotate-180" /> Partidos
      </Link>

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Desafíos</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Partidos contra otros equipos que están en la app. Cuando el otro acepta, el partido aparece en
          Partidos de los dos.
        </p>
      </div>

      {porRival.size > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold text-white">Partidos que ya jugaron</h2>
          <div className="flex flex-col gap-3">
            {[...porRival].map(([rivalId, lista]) => (
              <PartidosPorConfirmar
                key={rivalId}
                partidos={lista}
                grupo={{ id: grupo.id, nombre: grupo.nombre }}
                propios={propiosPorFecha}
              />
            ))}
          </div>
        </section>
      )}

      {invitaciones.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold text-white">Los invitaron a jugar</h2>
          <div className="flex flex-col gap-3">
            {invitaciones.map((i) => (
              <InvitacionCard key={i.partido_id} invitacion={i} grupoId={grupo.id} />
            ))}
          </div>
        </section>
      )}

      {esAdmin ? (
        <Link
          href={urlConGrupo("/partidos/nuevo?contra=1", grupo.id)}
          transitionTypes={["adelante"]}
          className={buttonClass("primary", "md", "w-full")}
        >
          Armar un partido
        </Link>
      ) : (
        <ProponerPartidoForm
          hoy={hoy}
          canchas={canchas}
          sugerencias={sugerenciasDeRival(conocidos, nombres)}
          grupoId={grupo.id}
        />
      )}

      <PropuestasDesafio
        propuestas={propuestas}
        esAdmin={esAdmin}
        yoId={user.id}
        grupoId={grupo.id}
        hoy={hoy}
        canchas={canchas}
      />

      {desafios.length === 0 ? (
        <Card className="px-5 py-10 text-center text-sm text-zinc-500">
          Todavía no hay partidos confirmados con otros equipos.
          {esAdmin && (
            <span className="mt-1 block">
              Armá uno y mandale el link al rival: cuando lo acepta, queda el historial entre los dos.
            </span>
          )}
        </Card>
      ) : (
        SECCIONES.filter((s) => porSeccion.has(s.id)).map((s) => (
          <section key={s.id}>
            <h2 className="mb-3 text-lg font-bold text-white">{s.id === "responder" && !esAdmin ? "Esperando respuesta de los admins" : s.titulo}</h2>
            <div className="flex flex-col gap-3">
              {porSeccion.get(s.id)!.map((d) => (
                <DesafioCard
                  key={d.id}
                  desafio={d}
                  hoy={hoy}
                  esAdmin={esAdmin}
                  grupoId={grupo.id}
                  miGrupo={{ nombre: grupo.nombre, logoUrl: grupo.logo_url }}
                  link={links.get(d.id)}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
