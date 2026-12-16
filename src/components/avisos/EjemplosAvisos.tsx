/**
 * Los avisos que llegan, con la pinta de una notificación del celular: así se entiende para qué sirven.
 * Son los textos que manda la app de verdad (ver avisoConvocatoria y los avisos de equipos y votación
 * en lib/actions/partidos.ts), con datos de un partido inventado. Si cambian allá, cambiarlos acá.
 */
const ejemplos = (dia: string, diaCorto: string) => [
  {
    titulo: "Nuevo partido",
    texto: `${dia} a las 21:00 vs Los Leones en Once Unidos. Estás convocado: confirmá si jugás.`,
  },
  { titulo: "Ya están los equipos", texto: `Blancos vs Negros del ${diaCorto} a las 21:00: jugás en Blancos.` },
  {
    titulo: "¡Se abrió la votación!",
    texto: "Martes FC 5 – 3 Los Leones. Votá Mejor Jugador del partido: tenés 48 horas.",
  },
];

export default function EjemplosAvisos({
  dia = "16 de diciembre",
  diaCorto = "16 DIC",
}: {
  /** El día del partido inventado, como lo escriben los avisos. */
  dia?: string;
  diaCorto?: string;
}) {
  return (
    <ul className="flex flex-col gap-2" aria-label="Ejemplos de avisos">
      {ejemplos(dia, diaCorto).map((e, i) => (
        <li
          key={e.titulo}
          className="entrada flex items-start gap-2.5 rounded-2xl bg-zinc-800/70 px-3 py-2.5 ring-1 ring-white/5"
          style={{ "--i": i + 1 } as React.CSSProperties}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="mt-0.5 h-8 w-8 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate text-sm font-semibold text-white">{e.titulo}</p>
              <span className="shrink-0 text-[11px] text-zinc-500">ahora</span>
            </div>
            <p className="text-xs text-zinc-400">{e.texto}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
