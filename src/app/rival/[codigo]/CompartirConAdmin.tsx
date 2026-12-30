"use client";

import Button from "@/components/ui/Button";
import { linkWhatsApp } from "@/lib/mensajes-rival";

/** Para quien abrió el link y no es admin: pasárselo al que sí puede aceptar. */
export default function CompartirConAdmin({ rival }: { rival: string }) {
  return (
    <Button
      type="button"
      className="w-full"
      onClick={() => {
        const mensaje = `${rival} nos mandó el partido. ¿Lo confirmás vos, que sos admin? ${window.location.href}`;
        window.open(linkWhatsApp(mensaje), "_blank", "noopener");
      }}
    >
      Pasárselo al admin
    </Button>
  );
}
