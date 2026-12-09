import type { Nivel } from "@/lib/carta";

/** Los colores de cada nivel de la carta; gris para quien todavía no tiene media. */
export const COLORES: Record<Nivel | "sin", { borde: string; fondo: string; tinta: string; foto: string }> = {
  oro: { borde: "#a67c12", fondo: "#f2cf6b", tinta: "#3d2c02", foto: "#dcb54a" },
  plata: { borde: "#7d8791", fondo: "#cfd6dc", tinta: "#1f262d", foto: "#b4bdc5" },
  bronce: { borde: "#8a5a2b", fondo: "#c9925a", tinta: "#3b230d", foto: "#b07a45" },
  sin: { borde: "#3a4049", fondo: "#1c2128", tinta: "#c4ccd4", foto: "#262c33" },
};
