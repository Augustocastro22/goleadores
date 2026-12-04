import Link from "next/link";
import Card from "@/components/ui/Card";

/** Para el admin, en Partidos: correcciones de goles que mandaron los jugadores y falta revisar. */
export default function AvisoCorreccionesGoles({
  correcciones,
}: {
  correcciones: { partidoId: string; rival: string; apodo: string }[];
}) {
  const [primera] = correcciones;
  const contra = primera.rival ? ` del partido contra ${primera.rival}` : "";
  const texto =
    correcciones.length === 1
      ? `${primera.apodo} sugiere corregir los goles${contra}.`
      : `Hay ${correcciones.length} correcciones de goles que mandaron los jugadores para revisar.`;
  return (
    <Card className="mb-4 flex flex-col gap-2 border-gold-500/20 px-4 py-3">
      <p className="text-sm text-zinc-300">{texto}</p>
      <Link
        href={`/partidos/${primera.partidoId}`}
        transitionTypes={["adelante"]}
        className="self-start text-sm font-semibold text-primary-400 hover:text-primary-300"
      >
        Revisar
      </Link>
    </Card>
  );
}
