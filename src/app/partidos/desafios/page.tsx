import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireGrupo } from "@/lib/grupo";
import { getCanchas } from "@/lib/canchas";
import { getSiteUrl } from "@/lib/site-url";
import { hoyArgentina } from "@/lib/confirmacion";
import { seccionDesafio, type DesafioVista, type SeccionDesafio } from "@/lib/desafios";
import { regenerarCodigoDesafio } from "@/lib/actions/desafios";
import Card from "@/components/ui/Card";
import { buttonClass } from "@/components/ui/Button";
import ActionForm from "@/components/ActionForm";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import { IconChevronRight } from "@/components/icons";
import DesafiarForm from "./DesafiarForm";
import CodigoDesafio from "./CodigoDesafio";
import DesafioCard from "./DesafioCard";
import PropuestasDesafio, { type PropuestaVista } from "./PropuestasDesafio";

const SECCIONES: { id: SeccionDesafio; titulo: string }[] = [
  { id: "responder", titulo: "Para responder" },
  { id: "proximos", titulo: "Próximos" },
  { id: "enviados", titulo: "Enviados" },
  { id: "historial", titulo: "Historial" },
];

/**
 * Las propuestas de desafío pendientes que puede ver: todas si es admin, las
 * suyas si no (lo decide RLS). Con el nombre y escudo del rival, por su código.
 */
async function cargarPropuestas(supabase: SupabaseClient, grupoId: string): Promise<PropuestaVista[]> {
  const { data } = await supabase
    .from("propuestas_desafio")
    .select("id, autor_id, codigo, fecha, hora, lugar, autor:profiles!propuestas_desafio_autor_id_fkey(apodo)")
    .eq("grupo_id", grupoId)
    .eq("estado", "pendiente")
    .order("created_at");
  const filas = (data ?? []) as unknown as {
    id: string;
    autor_id: string;
    codigo: string;
    fecha: string;
    hora: string | null;
    lugar: string;
    autor: { apodo: string } | null;
  }[];
  const codigos = [...new Set(filas.map((f) => f.codigo))];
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
    rival: rivales.get(f.codigo) ?? null,
  }));
}

export default async function DesafiosPage() {
  const { supabase, user, grupo } = await requireGrupo();
  const esAdmin = grupo.rol === "admin";
  const hoy = hoyArgentina();

  const [{ data }, { data: grupoRow }, canchas, propuestas] = await Promise.all([
    supabase.rpc("get_desafios", { p_grupo_id: grupo.id }),
    esAdmin
      ? supabase.from("grupos").select("codigo_desafio").eq("id", grupo.id).single()
      : Promise.resolve({ data: null }),
    getCanchas(supabase, grupo.id),
    cargarPropuestas(supabase, grupo.id),
  ]);
  const desafios = (data ?? []) as DesafioVista[];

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
          Partidos contra otros grupos de Goleadores. Si el otro grupo acepta, el partido aparece en
          Partidos de los dos.
        </p>
      </div>

      <DesafiarForm hoy={hoy} canchas={canchas} esAdmin={esAdmin} />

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
          Todavía no hay desafíos.
          {esAdmin && (
            <span className="mt-1 block">
              Pedile el link de desafío a un admin del otro grupo, o pasale el de ustedes (está
              abajo).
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
                />
              ))}
            </div>
          </section>
        ))
      )}

      {esAdmin && grupoRow?.codigo_desafio && (
        <Card className="p-5">
          <h2 className="mb-1 font-bold text-white">Link de desafío de {grupo.nombre}</h2>
          <p className="mb-4 text-xs text-zinc-500">
            Mandáselo por WhatsApp al admin de otro grupo: lo abre y los desafía desde ahí. Solo sirve
            para desafiar: no deja entrar al grupo ni ver nada de ustedes.
          </p>
          <CodigoDesafio
            url={`${await getSiteUrl()}/desafiar/${grupoRow.codigo_desafio}`}
            nombreGrupo={grupo.nombre}
          />
          <ActionForm action={regenerarCodigoDesafio} className="mt-3 flex flex-col gap-1">
            <ConfirmSubmitButton
              confirmMessage="¿Generar un link nuevo? El actual deja de funcionar (los desafíos que ya mandaron siguen igual)."
              confirmLabel="Generar"
              className={buttonClass("ghost", "sm", "self-start !px-2 text-xs")}
            >
              Generar link nuevo
            </ConfirmSubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
