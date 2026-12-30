"use client";

import { useEffect } from "react";
import { registrarAperturaRival } from "@/lib/actions/rival";

/** Anota que abrieron el link, desde el navegador (ver registrarAperturaRival). */
export default function RegistrarApertura({ codigo }: { codigo: string }) {
  useEffect(() => {
    registrarAperturaRival(codigo).catch(() => {});
  }, [codigo]);
  return null;
}
