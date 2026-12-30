import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { Input, Label } from "@/components/ui/Input";
import { crearGrupo } from "@/lib/actions/grupos";
import { REGLAS_GRUPO_NUEVO } from "@/lib/config";
import CompartirConAdmin from "./CompartirConAdmin";

/**
 * Para quien abre el link y no tiene un grupo con el que aceptarlo. Si el rival
 * ya jugó contra un grupo con ese nombre, primero se le avisa que ya está: si no,
 * cada jugador que abre un link nuevo crearía otra vez el mismo equipo.
 */
export default function CrearGrupo({
  codigo,
  nombre,
  rival,
  yaEsta,
  esMiGrupo = false,
}: {
  codigo: string;
  /** Cómo los tienen escritos. */
  nombre: string;
  /** El grupo que mandó el link. */
  rival: string;
  yaEsta: { id: string; nombre: string; logoUrl: string | null } | null;
  /** Ya es jugador de ese grupo: no hace falta avisarle que existe. */
  esMiGrupo?: boolean;
}) {
  if (!yaEsta) return <Formulario codigo={codigo} nombre={nombre} />;
  // El nombre va vacío: el que tienen anotado es el del grupo que ya existe.
  if (esMiGrupo) return <Formulario codigo={codigo} nombre="" />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-xl bg-white/5 p-4">
        <GrupoLogo src={yaEsta.logoUrl} nombre={yaEsta.nombre} size={40} />
        <div className="min-w-0 flex-1">
          <p className="font-bold break-words text-white">{yaEsta.nombre} ya está en Goleadores</p>
          <p className="mt-1 text-sm text-zinc-400">
            Si es tu equipo, no lo crees de nuevo: pasale el partido a un admin y pedile que te sume al grupo.
          </p>
        </div>
      </div>
      <CompartirConAdmin rival={rival} />
      <details>
        <summary className="cursor-pointer list-none text-center text-sm font-semibold text-primary-400 hover:text-primary-300 [&::-webkit-details-marker]:hidden">
          Somos otro equipo
        </summary>
        <div className="mt-4">
          <Formulario codigo={codigo} nombre="" />
        </div>
      </details>
    </div>
  );
}

/** El grupo del rival, con lo mínimo: las reglas van por defecto y se cambian desde Admin. */
function Formulario({ codigo, nombre }: { codigo: string; nombre: string }) {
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
        {nombre && "Así los tienen anotados: ponele el nombre que usan ustedes. "}Quedás como admin y después invitás al
        resto.
      </p>
      <SubmitButton pendingText="Creando…" className="w-full">
        Crear el equipo y seguir
      </SubmitButton>
    </ActionForm>
  );
}
