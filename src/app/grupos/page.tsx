import Link from "next/link";
import { redirect } from "next/navigation";
import { getContexto } from "@/lib/grupo";
import {
  cambiarGrupo,
  cancelarSolicitud,
  crearGrupo,
  salirDelGrupo,
  restaurarGrupo,
  unirseGrupo,
} from "@/lib/actions/grupos";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { Input, Label } from "@/components/ui/Input";
import Switch from "@/components/ui/Switch";
import { buttonClass } from "@/components/ui/Button";
import SubmitButton from "@/components/SubmitButton";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import ActionForm from "@/components/ActionForm";
import ReglasFields from "@/components/ReglasFields";
import ModoJuegoFields from "@/components/ModoJuegoFields";
import { REGLAS_GRUPO_NUEVO } from "@/lib/config";
import { IconChevronRight } from "@/components/icons";
import { urlConGrupo } from "@/lib/grupo-cookie";

export default async function GruposPage() {
  const { supabase, user, grupos, grupo: activo } = await getContexto();
  if (!user) redirect("/login");

  const { data: solicitudesRaw } = await supabase
    .from("grupo_solicitudes")
    .select("grupo_id, grupos(nombre, logo_url)")
    .eq("jugador_id", user.id)
    .order("created_at");
  const solicitudes = (solicitudesRaw ?? []) as unknown as {
    grupo_id: string;
    grupos: { nombre: string; logo_url: string | null } | null;
  }[];

  // Los eliminados en los últimos 30 días que puede restaurar (ver 0048_eliminar_grupo.sql).
  const { data: eliminadosRaw } = await supabase.rpc("get_grupos_eliminados");
  const eliminados = (eliminadosRaw ?? []) as {
    id: string;
    nombre: string;
    logo_url: string | null;
    eliminado_en: string;
    eliminado_por_apodo: string | null;
    dias_restantes: number;
  }[];

  // Cuántos miembros y admins tiene cada grupo, para saber qué pasa si sale:
  // si es el último se elimina el grupo; si es el único admin, primero tiene
  // que nombrar a otro.
  const { data: membresias } = grupos.length
    ? await supabase
        .from("grupo_miembros")
        .select("grupo_id, rol")
        .in(
          "grupo_id",
          grupos.map((g) => g.id)
        )
    : { data: [] };
  const conteo = new Map<string, { miembros: number; admins: number }>();
  for (const m of membresias ?? []) {
    const c = conteo.get(m.grupo_id) ?? { miembros: 0, admins: 0 };
    c.miembros += 1;
    if (m.rol === "admin") c.admins += 1;
    conteo.set(m.grupo_id, c);
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <div>
        <h1 className="mb-1 text-2xl font-extrabold tracking-tight text-white">
          {grupos.length === 0 && solicitudes.length === 0 ? "Creá tu grupo o sumate a uno" : "Tus grupos"}
        </h1>
        <p className="text-sm text-zinc-500">
          {grupos.length > 0
            ? "Cada grupo tiene sus propios partidos, estadísticas y encuestas."
            : solicitudes.length > 0
              ? "Mientras esperás que te acepten, podés sumarte a otro grupo o crear el tuyo."
              : "Si organizás los partidos, creá el grupo y mandá el link por WhatsApp. Si ya te invitaron, pegá el link que te pasaron."}
        </p>
      </div>

      {grupos.length > 0 && (
        <Card className="divide-y divide-border overflow-hidden py-1">
          {grupos.map((g) => {
            const esActivo = g.id === activo?.id;
            const { miembros, admins } = conteo.get(g.id) ?? { miembros: 1, admins: 0 };
            const soyElUnico = miembros <= 1;
            const soyUnicoAdmin = !soyElUnico && g.rol === "admin" && admins <= 1;
            return (
              <div
                key={g.id}
                className={`flex items-center gap-3 px-4 py-3.5 ${
                  esActivo ? "border-l-2 border-l-primary-400 bg-primary-500/5" : ""
                }`}
              >
                <GrupoLogo src={g.logo_url} nombre={g.nombre} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{g.nombre}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge variant={g.rol === "admin" ? "gold" : "neutral"}>
                      {g.rol === "admin" ? "Admin" : "Jugador"}
                    </Badge>
                    {esActivo && <Badge variant="primary">Viendo ahora</Badge>}
                    {soyUnicoAdmin ? (
                      // El grupo no puede quedar sin admin: lo lleva a Miembros de ese grupo.
                      <Link
                        href={urlConGrupo("/admin?tab=usuarios", g.id)}
                        className="px-1.5 text-xs text-zinc-500 transition hover:text-white"
                      >
                        Para salir, nombrá otro admin
                      </Link>
                    ) : (
                      <ActionForm action={salirDelGrupo} className="flex items-center gap-1.5">
                        <input type="hidden" name="grupo_id" value={g.id} />
                        <ConfirmSubmitButton
                          confirmMessage={
                            soyElUnico
                              ? `Sos el único miembro de ${g.nombre}. Si salís, el grupo se elimina con todos sus partidos, estadísticas y encuestas. Lo podés restaurar desde acá durante 30 días.`
                              : `¿Salir de ${g.nombre}? Para volver vas a necesitar un link de invitación.`
                          }
                          confirmLabel={soyElUnico ? "Salir y borrar" : "Salir"}
                          className="px-1.5 text-xs text-zinc-500 transition hover:text-danger-400"
                        >
                          Salir del grupo
                        </ConfirmSubmitButton>
                      </ActionForm>
                    )}
                  </div>
                </div>
                {!esActivo && (
                  <form action={cambiarGrupo} className="shrink-0">
                    <input type="hidden" name="grupo_id" value={g.id} />
                    <SubmitButton pendingText="Entrando..." size="sm">
                      Entrar <IconChevronRight className="-mr-1 h-4 w-4" />
                    </SubmitButton>
                  </form>
                )}
              </div>
            );
          })}
        </Card>
      )}

      {solicitudes.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-gold-400">Esperando aprobación</p>
          <Card className="divide-y divide-border overflow-hidden py-1">
            {solicitudes.map((s) => (
              <div key={s.grupo_id} className="flex items-center gap-3 px-4 py-3">
                <GrupoLogo src={s.grupos?.logo_url} nombre={s.grupos?.nombre ?? "?"} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{s.grupos?.nombre ?? "Grupo"}</p>
                  <p className="text-xs text-zinc-500">
                    Le avisamos al admin. Cuando te acepte te llega una notificación.
                  </p>
                </div>
                <ActionForm action={cancelarSolicitud} className="flex shrink-0 flex-col items-end gap-1">
                  <input type="hidden" name="grupo_id" value={s.grupo_id} />
                  <ConfirmSubmitButton
                    confirmMessage="¿Cancelar el pedido para entrar a este grupo?"
                    confirmLabel="Cancelar pedido"
                    className={buttonClass("ghost", "sm", "!px-2 !py-0.5 text-xs")}
                  >
                    Cancelar
                  </ConfirmSubmitButton>
                </ActionForm>
              </div>
            ))}
          </Card>
        </div>
      )}

      {eliminados.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-danger-400">Eliminados</p>
          <Card className="divide-y divide-border overflow-hidden py-1">
            {eliminados.map((g) => {
              const dias = g.dias_restantes;
              return (
                <div key={g.id} className="flex items-center gap-3 px-4 py-3">
                  <GrupoLogo src={g.logo_url} nombre={g.nombre} size={44} className="opacity-50 grayscale" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-zinc-300">{g.nombre}</p>
                    <p className="text-xs text-zinc-500">
                      {g.eliminado_por_apodo ? `Lo eliminó ${g.eliminado_por_apodo}. ` : ""}
                      Se borra para siempre en {dias} {dias === 1 ? "día" : "días"}.
                    </p>
                  </div>
                  <ActionForm action={restaurarGrupo} className="flex shrink-0 flex-col items-end gap-1">
                    <input type="hidden" name="grupo_id" value={g.id} />
                    <SubmitButton pendingText="Restaurando…" size="sm" variant="secondary">
                      Restaurar
                    </SubmitButton>
                  </ActionForm>
                </div>
              );
            })}
          </Card>
        </div>
      )}

      <Card className="p-5">
        <h2 className="mb-1 font-bold text-white">Sumarme a un grupo</h2>
        <p className="mb-4 text-xs text-zinc-500">
          Pedile el link de invitación al admin del grupo. Si ya lo abriste, no hace falta esto.
        </p>
        <ActionForm action={unirseGrupo} className="flex flex-col gap-3">
          <Label>
            Link o código de invitación
            <Input type="text" name="codigo" required placeholder="https://.../unirse/abc123" />
          </Label>
          <SubmitButton pendingText="Sumándote..." size="sm" className="self-start">
            Sumarme
          </SubmitButton>
        </ActionForm>
      </Card>

      <Card className="p-5">
        <h2 className="mb-1 font-bold text-white">Crear un grupo</h2>
        <p className="mb-4 text-xs text-zinc-500">
          Quedás como admin: cargás los partidos e invitás al resto con un link.
        </p>
        <ActionForm action={crearGrupo} className="flex flex-col gap-4">
          <Label>
            Nombre del grupo
            <Input type="text" name="nombre" required maxLength={60} placeholder="Fútbol de los jueves" />
          </Label>
          <ModoJuegoFields inicial={REGLAS_GRUPO_NUEVO} />
          <Switch
            name="requiere_aprobacion"
            titulo="Pedir aprobación para entrar"
            detalle="Quien abra el link de invitación queda pendiente hasta que lo aceptes."
          />
          <details className="group rounded-xl border border-border">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-white">
              Reglas avanzadas
              <span className="text-xs font-normal text-zinc-500">Votaciones y confirmación</span>
            </summary>
            <div className="border-t border-border p-4">
              <ReglasFields inicial={REGLAS_GRUPO_NUEVO} sinModoJuego />
            </div>
          </details>
          <p className="text-xs text-zinc-500">Todo esto se puede cambiar después desde Admin.</p>
          <SubmitButton pendingText="Creando..." size="sm" className="self-start">
            Crear grupo
          </SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
