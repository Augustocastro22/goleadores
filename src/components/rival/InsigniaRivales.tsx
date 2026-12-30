import { IconUsers } from "@/components/icons";
import { insigniaDeRivales, NIVELES_RIVALES } from "@/lib/insignia-rivales";

/** La insignia del grupo por los rivales que sumó: las ganadas en dorado y las que faltan en gris. */
export default function InsigniaRivales({ sumados, esAdmin }: { sumados: number; esAdmin: boolean }) {
  const { siguiente, faltan } = insigniaDeRivales(sumados);
  let detalle = "Ya ganaron todas las insignias.";
  if (sumados === 0) {
    detalle = esAdmin
      ? "Mandale un partido a un rival. Cuando lo acepte, ganan la primera."
      : "Cuando un rival acepte un partido de ustedes, ganan la primera.";
  } else if (siguiente !== null) {
    detalle = `${faltan === 1 ? "Les falta 1" : `Les faltan ${faltan}`} para la próxima insignia.`;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border px-4 py-3">
      <div className="min-w-40 flex-1">
        <p className="text-sm font-semibold text-white">
          {sumados === 0
            ? "Insignia por sumar rivales"
            : sumados === 1
              ? "Sumaron 1 rival a la app"
              : `Sumaron ${sumados} rivales a la app`}
        </p>
        <p className="mt-0.5 text-xs text-zinc-500">{detalle}</p>
      </div>
      <ul className="flex shrink-0 gap-2">
        {NIVELES_RIVALES.map((n) => {
          const ganada = sumados >= n;
          const texto = `${n === 1 ? "1 rival" : `${n} rivales`}: ${ganada ? "ganada" : "falta"}`;
          return (
            <li
              key={n}
              title={texto}
              className={`relative flex h-10 w-10 items-center justify-center rounded-full ${
                ganada
                  ? "bg-gradient-to-br from-gold-400 to-gold-500 text-[#412402] shadow-lg shadow-gold-500/25"
                  : "bg-white/[0.06] text-zinc-600"
              }`}
            >
              <span className="sr-only">{texto}</span>
              <IconUsers aria-hidden className="h-5 w-5" />
              <span
                aria-hidden
                className={`absolute -right-1 -bottom-1 flex h-5 min-w-5 items-center justify-center rounded-full border border-border bg-surface px-1 text-[10px] font-bold tabular-nums ${
                  ganada ? "text-gold-400" : "text-zinc-500"
                }`}
              >
                {n}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
