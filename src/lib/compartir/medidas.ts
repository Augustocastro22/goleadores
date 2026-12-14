/*
 * Cuánto ocupa un texto en Anton (la tipografía de los afiches), para elegir
 * el tamaño antes de dibujar: ImageResponse no avisa si algo no entra, lo
 * corta o lo deja salir de la imagen. Los anchos salen del archivo de la
 * fuente (avance de cada letra, en fracciones del tamaño). Los textos de los
 * afiches van en mayúsculas, así que se mide la versión en mayúsculas.
 */

const ANCHOS: Record<string, number> = {
  " ": 0.234, "!": 0.229, '"': 0.429, "#": 0.546, $: 0.462, "%": 1.057, "&": 0.52, "'": 0.214, "(": 0.291, ")": 0.291,
  "*": 0.452, "+": 0.355, ",": 0.236, "-": 0.311, ".": 0.229, "/": 0.405, ":": 0.242, ";": 0.245, "?": 0.492, "@": 0.864,
  "0": 0.494, "1": 0.331, "2": 0.494, "3": 0.494, "4": 0.494, "5": 0.494, "6": 0.494, "7": 0.494, "8": 0.494, "9": 0.494,
  A: 0.485, B: 0.479, C: 0.474, D: 0.493, E: 0.412, F: 0.399, G: 0.485, H: 0.499, I: 0.227, J: 0.466, K: 0.472, L: 0.397,
  M: 0.746, N: 0.498, O: 0.486, P: 0.472, Q: 0.494, R: 0.477, S: 0.461, T: 0.396, U: 0.474, V: 0.469, W: 0.712, X: 0.484,
  Y: 0.446, Z: 0.41, Á: 0.485, É: 0.412, Í: 0.227, Ó: 0.486, Ú: 0.474, Ü: 0.474, Ñ: 0.498, "¿": 0.493, "¡": 0.227,
  "·": 0.234, "–": 0.311, "—": 0.563, "°": 0.389, º: 0.397, ª: 0.392,
};
/** Para letras que no están en la tabla (otros alfabetos, emojis): un ancho generoso. */
const ANCHO_DESCONOCIDO = 0.6;

/** Ancho en px de un texto en mayúsculas, con `espaciado` px extra entre letras (letterSpacing). */
export function anchoTexto(texto: string, tam: number, espaciado = 0): number {
  let em = 0;
  const letras = [...texto.toLocaleUpperCase("es")];
  for (const c of letras) em += ANCHOS[c] ?? ANCHO_DESCONOCIDO;
  return em * tam + espaciado * Math.max(0, letras.length - 1);
}

/** El tamaño más grande (entre `min` y `max`) con el que el texto entra en una línea de `ancho`. */
export function tamQueEntra(texto: string, ancho: number, max: number, min: number, espaciado = 0): number {
  const enUno = anchoTexto(texto, 1, 0);
  if (enUno === 0) return max;
  const letras = Math.max(0, [...texto].length - 1);
  const tam = Math.floor((ancho - espaciado * letras) / enUno);
  return Math.max(min, Math.min(max, tam));
}

/** Parte un texto en renglones de hasta `ancho` px (por palabras; una palabra sola muy larga queda en su renglón). */
export function partirEnLineas(texto: string, ancho: number, tam: number, espaciado = 0): string[] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  const lineas: string[] = [];
  let actual = "";
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (!actual || anchoTexto(prueba, tam, espaciado) <= ancho) actual = prueba;
    else {
      lineas.push(actual);
      actual = p;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

export interface TextoAjustado {
  tam: number;
  lineas: string[];
}

/**
 * El tamaño más grande con el que el texto entra en `ancho` usando hasta
 * `maxLineas` renglones. Si ni con `min` entra, va con `min` y el último
 * renglón se corta con "…" (nunca se sale del lugar).
 */
export function ajustarTexto(
  texto: string,
  {
    ancho,
    max,
    min,
    maxLineas = 1,
    espaciado = 0,
    unRenglonHasta,
  }: {
    ancho: number;
    max: number;
    min: number;
    maxLineas?: number;
    espaciado?: number;
    /** Si entra en un renglón con este tamaño o más, va en uno (antes que partirlo en dos más grande). */
    unRenglonHasta?: number;
  }
): TextoAjustado {
  if (unRenglonHasta !== undefined && maxLineas > 1) {
    for (let tam = max; tam >= Math.max(min, unRenglonHasta); tam -= 2) {
      if (anchoTexto(texto, tam, espaciado) <= ancho) return { tam, lineas: [texto] };
    }
  }
  for (let tam = max; tam >= min; tam -= 2) {
    const lineas = partirEnLineas(texto, ancho, tam, espaciado);
    if (lineas.length <= maxLineas && lineas.every((l) => anchoTexto(l, tam, espaciado) <= ancho)) return { tam, lineas };
  }
  const lineas = partirEnLineas(texto, ancho, min, espaciado);
  const visibles = lineas.slice(0, maxLineas);
  // Lo que sobra se suma al último renglón, y ese se recorta hasta que entre con "…".
  let ultimo = [visibles[visibles.length - 1] ?? "", ...lineas.slice(maxLineas)].join(" ");
  if (anchoTexto(ultimo, min, espaciado) > ancho) {
    while (ultimo.length > 1 && anchoTexto(`${ultimo}…`, min, espaciado) > ancho) ultimo = ultimo.slice(0, -1).trimEnd();
    ultimo = `${ultimo}…`;
  }
  visibles[visibles.length - 1] = ultimo;
  return { tam: min, lineas: visibles };
}

/** Recorta un texto con "…" para que entre en una línea de `ancho` con tamaño `tam`. */
export function recortar(texto: string, ancho: number, tam: number, espaciado = 0): string {
  if (anchoTexto(texto, tam, espaciado) <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && anchoTexto(`${t}…`, tam, espaciado) > ancho) t = t.slice(0, -1).trimEnd();
  return `${t}…`;
}

/** Las iniciales de un nombre de equipo para su escudo ("Bover FC" → "BF", "Negros" → "NE"). */
export function iniciales(nombre: string): string {
  const palabras = nombre
    .trim()
    .split(/\s+/)
    .filter((p) => /[\p{L}\p{N}]/u.test(p));
  if (palabras.length === 0) return "?";
  if (palabras.length === 1) return [...palabras[0]].slice(0, 2).join("").toLocaleUpperCase("es");
  return palabras
    .slice(0, 3)
    .map((p) => [...p][0])
    .join("")
    .toLocaleUpperCase("es");
}
