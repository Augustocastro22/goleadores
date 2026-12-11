"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/partidos", label: "Partidos" },
  { href: "/jugadores", label: "Jugadores" },
  { href: "/estadisticas", label: "Estadísticas" },
  { href: "/disponibilidad", label: "Agenda" },
  { href: "/encuestas", label: "Encuestas" },
];

/** `pendientes`: hay algo para confirmar o votar (el puntito en Partidos, como en la barra de abajo). */
export default function NavLinks({ pendientes = false }: { pendientes?: boolean }) {
  const pathname = usePathname();

  return (
    <div className="hidden shrink-0 items-center gap-1 md:flex">
      {links.map((l) => {
        const active = pathname === l.href || pathname.startsWith(l.href + "/");
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`relative rounded-lg px-3 py-2 text-sm font-medium transition ${
              active
                ? "bg-white/10 text-white"
                : "text-zinc-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            {l.label}
            {pendientes && l.href === "/partidos" && (
              <span aria-label="Tenés algo pendiente" className="absolute top-1.5 right-1 h-2 w-2 rounded-full bg-gold-400" />
            )}
          </Link>
        );
      })}
    </div>
  );
}
