"use client";

import { useRef, useState } from "react";
import type { Profile, Rol } from "@/lib/types";
import { updateProfile, uploadAvatar } from "@/lib/actions/profile";
import Card from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import RecortarFoto from "@/components/ui/RecortarFoto";
import { IconCamera } from "@/components/icons";

export default function PerfilForm({ profile, rol }: { profile: Profile; rol: Rol | null }) {
  const [fotoUrl, setFotoUrl] = useState(profile.foto_url);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // "Guardar cambios" solo cuando cambió algo respecto de lo guardado.
  const datos = (fd: FormData) => JSON.stringify(["nombre", "apellido", "apodo"].map((k) => String(fd.get(k) ?? "").trim()));
  const [guardado, setGuardado] = useState(() =>
    JSON.stringify([profile.nombre, profile.apellido, profile.apodo].map((v) => v.trim()))
  );
  const [actual, setActual] = useState(guardado);

  const [elegida, setElegida] = useState<File | null>(null);

  // Primero se encuadra; recién al confirmar se sube.
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setMessage({ type: "error", text: "La foto no puede superar los 25 MB." });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setMessage(null);
    setElegida(file);
  }

  function cerrarEncuadre() {
    setElegida(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function subirFoto(recortada: File) {
    cerrarEncuadre();
    setUploading(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.set("file", recortada);
      const result = await uploadAvatar(formData);
      if (result.error) {
        setMessage({ type: "error", text: result.error });
      } else if (result.foto_url) {
        setFotoUrl(result.foto_url);
        setMessage({ type: "ok", text: "Foto actualizada." });
      }
    } catch {
      setMessage({ type: "error", text: "No se pudo subir la foto." });
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(formData: FormData) {
    setSaving(true);
    setMessage(null);
    const result = await updateProfile(formData);
    setSaving(false);
    if (result.error) {
      setMessage({ type: "error", text: result.error });
    } else {
      setGuardado(datos(formData));
      setMessage({ type: "ok", text: "Perfil actualizado." });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col items-center gap-3 p-6">
        <div className="relative">
          <Avatar src={fotoUrl} alt={profile.apodo} size={96} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="absolute -right-1 -bottom-1 flex h-8 w-8 items-center justify-center rounded-full bg-primary-500 text-black shadow-lg ring-2 ring-surface transition hover:brightness-110 disabled:opacity-50"
          >
            <IconCamera className="h-4 w-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            disabled={uploading}
            className="hidden"
          />
          <RecortarFoto
            archivo={elegida}
            forma="circulo"
            tamaño={512}
            formato="jpeg"
            calidad={0.85}
            onListo={subirFoto}
            onCancelar={cerrarEncuadre}
          />
        </div>
        <div className="text-center">
          <p className="font-semibold text-white">{profile.apodo}</p>
          {rol && (
            <Badge variant={rol === "admin" ? "gold" : "neutral"} className="mt-1.5">
              {rol === "admin" ? "Admin" : "Jugador"}
            </Badge>
          )}
        </div>
        {uploading && <p className="text-xs text-zinc-500">Subiendo foto...</p>}
      </Card>

      <Card className="p-6">
        <form
          action={handleSubmit}
          onInput={(e) => setActual(datos(new FormData(e.currentTarget)))}
          className="flex flex-col gap-4"
        >
          <Label>
            Nombre
            <Input type="text" name="nombre" defaultValue={profile.nombre} required />
          </Label>
          <Label>
            Apellido
            <Input type="text" name="apellido" defaultValue={profile.apellido} required />
          </Label>
          <Label>
            Apodo
            <Input type="text" name="apodo" defaultValue={profile.apodo} required />
          </Label>
          <Button type="submit" disabled={saving || actual === guardado} className="mt-1">
            {saving ? "Guardando..." : "Guardar cambios"}
          </Button>
        </form>
      </Card>

      {message && (
        <p
          className={`rounded-xl border px-3.5 py-2.5 text-sm ${
            message.type === "ok"
              ? "border-primary-500/20 bg-primary-500/10 text-primary-400"
              : "border-danger-500/20 bg-danger-500/10 text-danger-400"
          }`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
