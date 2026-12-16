"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Card from "@/components/ui/Card";
import { IconBell } from "@/components/icons";

/*
 * Las listas de personas y grupos de /metricas, con buscador, filtros y orden.
 * Las fechas llegan ya escritas desde el servidor (así no cambian al hidratar).
 */

export interface PersonaEntro {
  id: string;
  nombre: string;
  grupos: string[];
  dias: number;
  ultimo: string;
  ultimoTexto: string;
  conAvisos: boolean;
}

export interface PersonaNueva {
  id: string;
  nombre: string;
  email: string;
  creado: string;
  creadoTexto: string;
  grupos: string[];
  entroDespues: boolean;
  conAvisos: boolean;
}

export interface GrupoMovimiento {
  id: string;
  nombre: string;
  activos: number;
  partidos: number;
  resultados: number;
  votos: number;
  nuevosMiembros: number;
}

export const porNombre = (a: { nombre: string }, b: { nombre: string }) => a.nombre.localeCompare(b.nombre, "es");

/** Sin mayúsculas ni tildes, para buscar "jose" y encontrar "José". */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function coincide(busqueda: string, ...textos: string[]): boolean {
  const b = normalizar(busqueda.trim());
  return !b || textos.some((t) => normalizar(t).includes(b));
}

export function Buscador({ valor, onCambiar, placeholder }: { valor: string; onCambiar: (v: string) => void; placeholder: string }) {
  return (
    <input
      type="search"
      value={valor}
      onChange={(e) => onCambiar(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-border bg-white/5 px-3 py-1.5 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-primary-400/60"
    />
  );
}

function Chips<T extends string>({
  opciones,
  actual,
  onCambiar,
}: {
  opciones: { valor: T; texto: string; cantidad?: number }[];
  actual: T;
  onCambiar: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          onClick={() => onCambiar(o.valor)}
          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold transition ${
            actual === o.valor
              ? "border-primary-500/40 bg-primary-500/10 text-primary-400"
              : "border-border text-zinc-400 hover:text-white"
          }`}
        >
          {o.texto}
          {o.cantidad !== undefined && <span className="ml-1 font-normal tabular-nums opacity-70">{o.cantidad}</span>}
        </button>
      ))}
    </div>
  );
}

export function Orden<T extends string>({
  opciones,
  actual,
  onCambiar,
}: {
  opciones: { valor: T; texto: string }[];
  actual: T;
  onCambiar: (v: T) => void;
}) {
  return (
    <label className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-500">
      Ordenar
      <select
        value={actual}
        onChange={(e) => onCambiar(e.target.value as T)}
        className="rounded-lg border border-border bg-surface px-2 py-1 text-xs text-white outline-none focus:border-primary-400/60"
      >
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Controles({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-2 border-b border-border/60 px-4 py-3">{children}</div>;
}

function MarcaAvisos({ tiene }: { tiene: boolean }) {
  if (!tiene) return null;
  return (
    <span title="Tiene los avisos activados" className="text-primary-400">
      <IconBell className="inline h-3.5 w-3.5" />
    </span>
  );
}

function SinResultados() {
  return <p className="p-4 text-sm text-zinc-500">Nadie coincide con la búsqueda o el filtro.</p>;
}

// ─── Quiénes entraron esta semana ────────────────────────────────────────────

type FiltroEntraron = "todos" | "con_avisos" | "sin_avisos" | "sin_grupo";
type OrdenEntraron = "dias" | "reciente" | "nombre";

function entraEnFiltroEntraron(p: PersonaEntro, f: FiltroEntraron): boolean {
  return (
    f === "todos" ||
    (f === "con_avisos" && p.conAvisos) ||
    (f === "sin_avisos" && !p.conAvisos) ||
    (f === "sin_grupo" && p.grupos.length === 0)
  );
}

export function ListaEntraron({ personas }: { personas: PersonaEntro[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<FiltroEntraron>("todos");
  const [orden, setOrden] = useState<OrdenEntraron>("dias");

  const visibles = useMemo(
    () =>
      personas
        .filter((p) => entraEnFiltroEntraron(p, filtro) && coincide(busqueda, p.nombre, ...p.grupos))
        .sort((a, b) =>
          orden === "nombre"
            ? porNombre(a, b)
            : orden === "reciente"
              ? b.ultimo.localeCompare(a.ultimo) || b.dias - a.dias || porNombre(a, b)
              : b.dias - a.dias || b.ultimo.localeCompare(a.ultimo) || porNombre(a, b)
        ),
    [personas, filtro, busqueda, orden]
  );

  if (personas.length === 0) {
    return (
      <Card>
        <p className="p-4 text-sm text-zinc-500">Nadie todavía.</p>
      </Card>
    );
  }

  const cantidad = (f: FiltroEntraron) => personas.filter((p) => entraEnFiltroEntraron(p, f)).length;
  return (
    <Card>
      <Controles>
        <div className="flex items-center gap-2">
          <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar persona o grupo" />
          <Orden
            actual={orden}
            onCambiar={setOrden}
            opciones={[
              { valor: "dias", texto: "Más días" },
              { valor: "reciente", texto: "Más reciente" },
              { valor: "nombre", texto: "Nombre" },
            ]}
          />
        </div>
        <Chips
          actual={filtro}
          onCambiar={setFiltro}
          opciones={[
            { valor: "todos", texto: "Todos", cantidad: personas.length },
            { valor: "con_avisos", texto: "Con avisos", cantidad: cantidad("con_avisos") },
            { valor: "sin_avisos", texto: "Sin avisos", cantidad: cantidad("sin_avisos") },
            { valor: "sin_grupo", texto: "Sin grupo", cantidad: cantidad("sin_grupo") },
          ]}
        />
      </Controles>
      <div className="divide-y divide-border/60">
        {visibles.length === 0 && <SinResultados />}
        {visibles.map((u) => (
          <div key={u.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm text-white">
                <span className="truncate">{u.nombre}</span>
                <MarcaAvisos tiene={u.conAvisos} />
              </div>
              <div className="truncate text-xs text-zinc-500">{u.grupos.join(", ") || "Sin grupo"}</div>
            </div>
            <div className="shrink-0 text-right text-xs text-zinc-400 tabular-nums">
              {u.dias} {u.dias === 1 ? "día" : "días"}
              <div className="text-zinc-600">últ. {u.ultimoTexto}</div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Usuarios nuevos ─────────────────────────────────────────────────────────

type FiltroNuevos = "todos" | "sin_grupo" | "volvieron" | "no_volvieron" | "con_avisos";
type OrdenNuevos = "recientes" | "viejos" | "nombre";

function entraEnFiltroNuevos(p: PersonaNueva, f: FiltroNuevos): boolean {
  return (
    f === "todos" ||
    (f === "sin_grupo" && p.grupos.length === 0) ||
    (f === "volvieron" && p.entroDespues) ||
    (f === "no_volvieron" && !p.entroDespues) ||
    (f === "con_avisos" && p.conAvisos)
  );
}

export function ListaNuevos({ personas }: { personas: PersonaNueva[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<FiltroNuevos>("todos");
  const [orden, setOrden] = useState<OrdenNuevos>("recientes");

  const visibles = useMemo(
    () =>
      personas
        .filter((p) => entraEnFiltroNuevos(p, filtro) && coincide(busqueda, p.nombre, p.email, ...p.grupos))
        .sort((a, b) =>
          orden === "nombre"
            ? porNombre(a, b)
            : orden === "viejos"
              ? a.creado.localeCompare(b.creado)
              : b.creado.localeCompare(a.creado)
        ),
    [personas, filtro, busqueda, orden]
  );

  if (personas.length === 0) {
    return (
      <Card>
        <p className="p-4 text-sm text-zinc-500">Nadie se registró.</p>
      </Card>
    );
  }

  const cantidad = (f: FiltroNuevos) => personas.filter((p) => entraEnFiltroNuevos(p, f)).length;
  return (
    <Card>
      <Controles>
        <div className="flex items-center gap-2">
          <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar nombre, email o grupo" />
          <Orden
            actual={orden}
            onCambiar={setOrden}
            opciones={[
              { valor: "recientes", texto: "Más recientes" },
              { valor: "viejos", texto: "Más viejos" },
              { valor: "nombre", texto: "Nombre" },
            ]}
          />
        </div>
        <Chips
          actual={filtro}
          onCambiar={setFiltro}
          opciones={[
            { valor: "todos", texto: "Todos", cantidad: personas.length },
            { valor: "sin_grupo", texto: "Sin grupo", cantidad: cantidad("sin_grupo") },
            { valor: "volvieron", texto: "Volvieron", cantidad: cantidad("volvieron") },
            { valor: "no_volvieron", texto: "No volvieron", cantidad: cantidad("no_volvieron") },
            { valor: "con_avisos", texto: "Con avisos", cantidad: cantidad("con_avisos") },
          ]}
        />
      </Controles>
      <div className="divide-y divide-border/60">
        {visibles.length === 0 && <SinResultados />}
        {visibles.map((u) => (
          <div key={u.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm text-white">
                <span className="truncate">{u.nombre}</span>
                <MarcaAvisos tiene={u.conAvisos} />
              </div>
              <div className="truncate text-xs text-zinc-500">{u.email}</div>
              <div className={`truncate text-xs ${u.grupos.length ? "text-zinc-400" : "text-gold-400"}`}>
                {u.grupos.join(", ") || "Sin grupo"}
              </div>
            </div>
            <div className="shrink-0 text-right text-xs text-zinc-400 tabular-nums">
              {u.creadoTexto}
              {u.entroDespues && <div className="text-primary-400">volvió</div>}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Grupos con movimiento ───────────────────────────────────────────────────

type ColumnaGrupo = "nombre" | "activos" | "partidos" | "resultados" | "votos" | "nuevosMiembros";

const COLUMNAS_GRUPO: { clave: Exclude<ColumnaGrupo, "nombre">; texto: string }[] = [
  { clave: "activos", texto: "Entraron" },
  { clave: "partidos", texto: "Partidos" },
  { clave: "resultados", texto: "Result." },
  { clave: "votos", texto: "Votos" },
  { clave: "nuevosMiembros", texto: "Nuevos" },
];

export function TablaGrupos({ grupos }: { grupos: GrupoMovimiento[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<ColumnaGrupo>("activos");

  const visibles = useMemo(
    () =>
      grupos
        .filter((g) => coincide(busqueda, g.nombre))
        .sort((a, b) => (orden === "nombre" ? porNombre(a, b) : b[orden] - a[orden] || b.activos - a.activos || porNombre(a, b))),
    [grupos, busqueda, orden]
  );

  if (grupos.length === 0) {
    return (
      <Card>
        <p className="p-4 text-sm text-zinc-500">Ningún grupo tuvo actividad.</p>
      </Card>
    );
  }

  // Tocar un título ordena por esa columna (los números, de mayor a menor).
  const encabezado = (clave: ColumnaGrupo, texto: string, alinear: "left" | "right") => (
    <th key={clave} className={`px-2 py-2 font-medium first:pl-3 last:pr-3 ${alinear === "left" ? "text-left" : "text-right"}`}>
      <button
        type="button"
        onClick={() => setOrden(clave)}
        className={`whitespace-nowrap transition ${orden === clave ? "text-primary-400" : "hover:text-white"}`}
      >
        {texto}
        {orden === clave && (clave === "nombre" ? " ▲" : " ▼")}
      </button>
    </th>
  );

  return (
    <Card>
      <Controles>
        <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar grupo" />
        <p className="text-[11px] text-zinc-500">Tocá un título para ordenar por esa columna.</p>
      </Controles>
      <div className="overflow-x-auto">
        {visibles.length === 0 ? (
          <p className="p-4 text-sm text-zinc-500">Ningún grupo coincide con la búsqueda.</p>
        ) : (
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border text-[11px] text-zinc-500">
                {encabezado("nombre", "Grupo", "left")}
                {COLUMNAS_GRUPO.map((c) => encabezado(c.clave, c.texto, "right"))}
              </tr>
            </thead>
            <tbody className="text-zinc-300">
              {visibles.map((g) => (
                <tr key={g.id} className="border-b border-border/50 last:border-0">
                  <td className="max-w-[9rem] truncate px-3 py-1.5 text-white">
                    <Link href={`/metricas/grupos/${g.id}`} transitionTypes={["adelante"]} className="hover:text-primary-400">
                      {g.nombre}
                    </Link>
                  </td>
                  {COLUMNAS_GRUPO.map(({ clave }) => (
                    <td
                      key={clave}
                      className={`px-2 py-1.5 text-right last:pr-3 ${g[clave] === 0 ? "text-zinc-600" : ""} ${
                        orden === clave ? "font-semibold text-white" : ""
                      }`}
                    >
                      {g[clave]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  );
}
