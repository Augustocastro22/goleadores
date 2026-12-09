import { MEDIA_MAX, MEDIA_MIN, MIN_PARTIDOS_CARTA, NOMBRE_ATRIBUTO, type ClaveAtributo } from "@/lib/carta";

const CLAVES: ClaveAtributo[] = ["GOL", "GAN", "PRE", "MVP", "CON", "RAC"];

/** Plegado debajo de la carta: qué es cada atributo y cómo sale la media. */
export default function ComoSeCalcula({ anio, partidos }: { anio: number; partidos: number }) {
  return (
    <details className="w-full text-left text-xs text-zinc-400">
      <summary className="cursor-pointer text-center font-semibold text-zinc-500 hover:text-zinc-300">
        ¿Cómo se calcula la carta?
      </summary>
      <div className="mt-3 space-y-2 rounded-xl border border-border bg-white/[0.03] p-3">
        <p>
          Con lo jugado en {anio} en este grupo. La media va de {MEDIA_MIN} a {MEDIA_MAX}: bronce hasta 64, plata de 65 a 74 y
          oro desde 75.
          {partidos < MIN_PARTIDOS_CARTA && ` Hace falta jugar al menos ${MIN_PARTIDOS_CARTA} partidos para tener media.`}
        </p>
        <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {CLAVES.map((c) => (
            <li key={c}>
              <span className="font-mono font-semibold text-zinc-300">{c}</span> · {NOMBRE_ATRIBUTO[c]}
            </li>
          ))}
        </ul>
        <p className="text-zinc-500">Pesan más los puntos sacados, los goles y los MVP.</p>
      </div>
    </details>
  );
}
