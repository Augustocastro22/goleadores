"use client";

import { useRef, useState } from "react";
import { quitarLogoGrupo, subirLogoGrupo } from "@/lib/actions/admin";
import GrupoLogo from "@/components/ui/GrupoLogo";
import Button from "@/components/ui/Button";
import RecortarFoto from "@/components/ui/RecortarFoto";

export default function LogoUploader({
  grupoId,
  nombre,
  logoInicial,
}: {
  grupoId: string;
  nombre: string;
  logoInicial: string | null;
}) {
  const [logo, setLogo] = useState(logoInicial);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elegida, setElegida] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Primero se encuadra; recién al confirmar se sube.
  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setError("La imagen no puede superar los 25 MB.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setError(null);
    setElegida(file);
  }

  function cerrarEncuadre() {
    setElegida(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function subir(recortada: File) {
    cerrarEncuadre();
    setSubiendo(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("file", recortada);
      formData.set("grupo_id", grupoId);
      const result = await subirLogoGrupo(formData);
      if (result.error) setError(result.error);
      else if (result.logo_url) setLogo(result.logo_url);
    } catch {
      setError("No se pudo subir la imagen.");
    } finally {
      setSubiendo(false);
    }
  }

  async function handleQuitar() {
    setSubiendo(true);
    setError(null);
    const result = await quitarLogoGrupo(grupoId);
    setSubiendo(false);
    if (result.error) setError(result.error);
    else setLogo(null);
  }

  return (
    <div className="flex items-center gap-4">
      <GrupoLogo src={logo} nombre={nombre} size={72} />
      <div className="flex flex-col items-start gap-1.5">
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={subiendo}
            onClick={() => inputRef.current?.click()}
          >
            {subiendo ? "Subiendo..." : logo ? "Cambiar escudo" : "Subir escudo"}
          </Button>
          {logo && (
            <Button type="button" size="sm" variant="ghost" disabled={subiendo} onClick={handleQuitar}>
              Quitar
            </Button>
          )}
        </div>
        <p className="text-xs text-zinc-500">Al elegirla la podés encuadrar. PNG con fondo transparente queda mejor.</p>
        {error && <p className="text-xs text-danger-400">{error}</p>}
      </div>
      <input ref={inputRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
      <RecortarFoto
        archivo={elegida}
        forma="escudo"
        tamaño={256}
        formato="png"
        onListo={subir}
        onCancelar={cerrarEncuadre}
      />
    </div>
  );
}
