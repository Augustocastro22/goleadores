import Link from "next/link";
import type { Miembro } from "@/lib/types";
import type { Carta } from "@/lib/carta";
import Card from "@/components/ui/Card";
import CartaJugador from "@/components/carta/CartaJugador";

/** La solapa Cartas del plantel: de la media más alta a la más baja; los que todavía no tienen media, al final. */
export default function CartasGrid({ jugadores, cartas }: { jugadores: Miembro[]; cartas: Record<string, Carta> }) {
  if (jugadores.length === 0) {
    return (
      <Card className="px-5 py-10 text-center text-sm text-zinc-500">
        Todavía no hay jugadores registrados.
      </Card>
    );
  }

  const orden = [...jugadores].sort(
    (a, b) =>
      (cartas[b.id]?.media ?? -1) - (cartas[a.id]?.media ?? -1) ||
      (cartas[b.id]?.partidos ?? 0) - (cartas[a.id]?.partidos ?? 0) ||
      a.apodo.localeCompare(b.apodo)
  );

  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-5">
      {orden.map((j, indice) => (
        <Link
          key={j.id}
          href={`/jugadores/${j.id}`}
          transitionTypes={["adelante"]}
          className="entrada presionable block min-w-0 text-center"
          style={{ "--i": indice } as React.CSSProperties}
        >
          <CartaJugador carta={cartas[j.id] ?? null} apodo={j.apodo} fotoUrl={j.foto_url} mini />
          <p className="mt-1.5 truncate text-[11px] text-zinc-500">
            {j.nombre} {j.apellido}
          </p>
        </Link>
      ))}
    </div>
  );
}
