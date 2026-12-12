import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import AvisosPagina from "./AvisosPagina";

export const metadata: Metadata = {
  title: "Activá los avisos · Goleadores",
  description: "Cómo activar los avisos de Goleadores en iPhone y en Android.",
};

/**
 * Cómo activar los avisos, para mandar por WhatsApp: muestra los pasos de ese
 * celular (y los del otro, por las dudas). Se ve sin sesión; para activarlos
 * hay que entrar.
 */
export default async function AvisosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-1 text-2xl font-extrabold tracking-tight text-white">Avisos</h1>
      <p className="mb-5 text-sm text-zinc-500">
        Para enterarte cuando te convocan, cuando salen los equipos y cuando se abre la votación.
      </p>
      <AvisosPagina conSesion={Boolean(user)} />
    </div>
  );
}
