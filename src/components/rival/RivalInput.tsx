"use client";

import { useId, useState } from "react";
import GrupoLogo from "@/components/ui/GrupoLogo";
import { Input } from "@/components/ui/Input";
import { filtrarRivales, type SugerenciaRival } from "@/lib/rivales-conocidos";

export interface RivalElegido {
  nombre: string;
  /** El grupo de la app, si lo eligió de la lista. */
  grupoId: string | null;
}

/**
 * Contra quién juegan: se escribe el nombre o se elige de los que ya jugaron.
 * Manda "rival" y, si es un grupo de la app, "rival_grupo_id".
 */
export default function RivalInput({
  id,
  valor,
  onChange,
  sugerencias,
  placeholder,
  notaGrupo,
}: {
  id?: string;
  valor: RivalElegido;
  onChange: (valor: RivalElegido) => void;
  sugerencias: SugerenciaRival[];
  placeholder?: string;
  /** Qué pasa al elegir un grupo de la app ("Les avisamos para que lo confirmen."). */
  notaGrupo: string;
}) {
  const listId = useId();
  const [abierto, setAbierto] = useState(false);
  const [marcada, setMarcada] = useState(-1);
  const elegido = valor.grupoId ? sugerencias.find((s) => s.grupo?.id === valor.grupoId) : undefined;

  if (elegido?.grupo) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-border bg-white/5 px-3.5 py-2.5">
        <input type="hidden" name="rival" value={elegido.nombre} />
        <input type="hidden" name="rival_grupo_id" value={elegido.grupo.id} />
        <GrupoLogo src={elegido.grupo.logoUrl} nombre={elegido.nombre} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-white">{elegido.nombre}</p>
          <p className="text-xs text-zinc-500">{notaGrupo}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ nombre: "", grupoId: null })}
          className="shrink-0 text-xs font-semibold text-primary-400 hover:text-primary-300"
        >
          Cambiar
        </button>
      </div>
    );
  }

  const opciones = filtrarRivales(sugerencias, valor.nombre);
  const seVe = abierto && opciones.length > 0;
  function elegir(s: SugerenciaRival) {
    onChange({ nombre: s.nombre, grupoId: s.grupo?.id ?? null });
    setAbierto(false);
    setMarcada(-1);
  }

  return (
    <div className="relative">
      <Input
        id={id}
        type="text"
        name="rival"
        required
        maxLength={80}
        autoComplete="off"
        role="combobox"
        aria-expanded={seVe}
        aria-controls={listId}
        placeholder={placeholder}
        value={valor.nombre}
        onChange={(e) => {
          onChange({ nombre: e.target.value, grupoId: null });
          setAbierto(true);
          setMarcada(-1);
        }}
        onFocus={() => setAbierto(true)}
        onBlur={() => setAbierto(false)}
        onKeyDown={(e) => {
          if (!seVe) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setMarcada((i) => (i + 1) % opciones.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setMarcada((i) => (i <= 0 ? opciones.length - 1 : i - 1));
          } else if (e.key === "Enter" && marcada >= 0) {
            e.preventDefault();
            elegir(opciones[marcada]);
          } else if (e.key === "Escape") {
            setAbierto(false);
          }
        }}
      />
      {seVe && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-border bg-surface py-1 shadow-lg"
        >
          {opciones.map((s, i) => (
            <li
              key={s.grupo?.id ?? s.nombre}
              role="option"
              aria-selected={i === marcada}
              // mousedown y no click: el click llega después del blur, cuando la lista ya se cerró.
              onMouseDown={(e) => {
                e.preventDefault();
                elegir(s);
              }}
              className={`flex cursor-pointer items-center gap-2.5 px-3.5 py-2 text-sm text-zinc-200 ${i === marcada ? "bg-white/10" : "hover:bg-white/5"}`}
            >
              {s.grupo && <GrupoLogo src={s.grupo.logoUrl} nombre={s.nombre} size={24} />}
              <span className="min-w-0 flex-1 truncate">{s.nombre}</span>
              {s.grupo && <span className="shrink-0 text-xs text-primary-400">En la app</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
