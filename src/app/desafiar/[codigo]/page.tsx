import type { Metadata } from "next";
import Link from "next/link";
import { getContexto } from "@/lib/grupo";
import { getGrupoDeDesafio } from "@/lib/invitacion";
import { proponerDesafio } from "@/lib/actions/propuestas-desafio";
import { hoyArgentina } from "@/lib/confirmacion";
import Card from "@/components/ui/Card";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { buttonClass } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import HoraSelect from "@/components/HoraSelect";
import { getCanchas } from "@/lib/canchas";
import GrupoYCancha from "./GrupoYCancha";

/** Vista previa del link (la imagen está en opengraph-image.tsx, al lado). */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ codigo: string }>;
}): Promise<Metadata> {
  const { codigo } = await params;
  const grupo = await getGrupoDeDesafio(codigo);
  if (!grupo) return {};

  const title = `Desafiá a ${grupo.nombre}`;
  const description = `${grupo.nombre} los desafía a jugar un partido en Goleadores. Elegí cuándo y dónde y mandales el desafío.`;
  return {
    title,
    description,
    // Va completo: el openGraph de una página reemplaza al del layout, no se combina.
    openGraph: { title, description, siteName: "Goleadores", locale: "es_AR", type: "website" },
  };
}

/**
 * Link de desafío (/desafiar/<codigo>): lo comparte el admin de un grupo
 * para que otro grupo lo desafíe. Se ve sin sesión (muestra el grupo y
 * manda a entrar); con sesión, elige desde cuál de sus grupos desafía: si
 * es admin lo manda, si no se lo propone a los admins.
 */
export default async function DesafiarPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const [{ supabase, user, grupos, grupo: activo }, rival] = await Promise.all([
    getContexto(),
    getGrupoDeDesafio(codigo),
  ]);

  if (!rival) {
    return (
      <Card className="mx-auto max-w-sm p-6 text-center">
        <p className="mb-1 font-bold text-white">Link inválido</p>
        <p className="mb-4 text-sm text-zinc-500">
          Este link de desafío no existe o el grupo lo renovó. Pediles el link nuevo.
        </p>
        <Link href="/partidos" className={buttonClass("secondary", "sm")}>
          Ir a partidos
        </Link>
      </Card>
    );
  }

  // Desde qué grupos puede desafiar (todos menos el propio rival): donde es
  // admin lo manda; donde no, se lo propone a los admins (proponerDesafio).
  const misGrupos = grupos.filter((g) => g.id !== rival.id);
  const todosAdmin = misGrupos.every((g) => g.rol === "admin");
  const ningunoAdmin = misGrupos.every((g) => g.rol !== "admin");
  const preseleccionado = misGrupos.find((g) => g.id === activo?.id) ?? misGrupos[0];
  const next = encodeURIComponent(`/desafiar/${codigo}`);
  const canchas = await getCanchas(supabase, misGrupos.map((g) => g.id));

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center">
      <Card className="w-full max-w-sm p-6">
        <div className="text-center">
          <GrupoLogo src={rival.logoUrl} nombre={rival.nombre} size={88} className="mx-auto" />
          <p className="mt-4 text-sm text-zinc-500">Desafiá a</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">{rival.nombre}</h1>
          <p className="mt-1 mb-5 text-sm text-zinc-500">
            {rival.jugados === 0
              ? "Todavía no jugó desafíos"
              : `${rival.jugados} ${rival.jugados === 1 ? "desafío jugado" : "desafíos jugados"} · ${rival.sinVerificar} sin verificar`}
          </p>
        </div>

        {!user ? (
          <div className="flex flex-col gap-3 text-center">
            <p className="text-sm text-zinc-400">
              Para desafiarlos tenés que estar en un grupo de Goleadores. Entrá con tu cuenta y volvés
              acá solo.
            </p>
            <Link href={`/login?next=${next}`} className={buttonClass("primary", "md", "w-full")}>
              Entrar
            </Link>
            <Link href={`/signup?next=${next}`} className={buttonClass("secondary", "md", "w-full")}>
              Crear mi cuenta
            </Link>
          </div>
        ) : misGrupos.length === 0 ? (
          <div className="flex flex-col gap-3 text-center">
            <p className="text-sm text-zinc-400">
              {grupos.length === 0
                ? "Para desafiarlos tenés que estar en un grupo de Goleadores."
                : "Es el link de desafío de tu propio grupo: pasáselo a alguien del grupo con el que quieran jugar."}
            </p>
            <Link href="/partidos" className={buttonClass("secondary", "md", "w-full")}>
              Ir a partidos
            </Link>
          </div>
        ) : (
          <ActionForm action={proponerDesafio} className="flex flex-col gap-3">
            <input type="hidden" name="codigo" value={codigo} />
            <GrupoYCancha grupos={misGrupos} preseleccionadoId={preseleccionado?.id} canchas={canchas}>
              <div className="flex gap-3">
                <Label className="flex-1">
                  Fecha
                  <Input type="date" name="fecha" required min={hoyArgentina()} />
                </Label>
                <Label className="w-28 shrink-0">
                  Hora
                  <HoraSelect />
                </Label>
              </div>
            </GrupoYCancha>
            <p className="text-xs text-zinc-500">
              {misGrupos.length === 1 ? `Lo mandan como ${misGrupos[0].nombre}. ` : ""}
              {todosAdmin
                ? `Le llega a los admins de ${rival.nombre}. Si aceptan, el partido aparece en Partidos de los dos grupos.`
                : ningunoAdmin
                  ? `Como no sos admin, se lo proponés a los admins de tu grupo: si lo aprueban, se lo mandan a ${rival.nombre}.`
                  : `Desde un grupo donde sos admin se manda directo; desde otro, se lo proponés a sus admins.`}
            </p>
            <SubmitButton pendingText="Enviando…" className="w-full">
              {ningunoAdmin ? "Proponer a los admins" : "Mandar desafío"}
            </SubmitButton>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
