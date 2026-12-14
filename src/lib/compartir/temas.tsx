import type { CSSProperties, ReactNode } from "react";

/*
 * Fondos para las imágenes de afiche (partidos y tabla de goleadores). El
 * grupo elige un color (el de su camiseta) y un diseño; el fondo y los
 * detalles salen de ese color. Cada decoración es una capa detrás del
 * contenido, casi siempre un SVG a tamaño completo: ImageResponse lo dibuja
 * con desenfoques, degradés y humo, que con cajas de CSS no se pueden hacer.
 * Sin granulado ni ruido fino: harían la imagen de varios MB.
 */

export type DisenoId = "estadio" | "cancha" | "bengalas" | "bastones" | "neon" | "tribuna";

export const DISENOS: { id: DisenoId; nombre: string }[] = [
  { id: "estadio", nombre: "Estadio" },
  { id: "cancha", nombre: "Cancha" },
  { id: "bengalas", nombre: "Bengalas" },
  { id: "bastones", nombre: "Bastones" },
  { id: "neon", nombre: "Neón" },
  { id: "tribuna", nombre: "Tribuna" },
];

/** Los diseños que había antes (alguno puede venir recordado en el celular o en un link): el nuevo que más se le parece. */
const ANTERIORES: Record<string, DisenoId> = { marco: "estadio", franjas: "bastones", rayos: "neon" };

/** El verde de siempre. */
export const COLOR_BASE = "34d399";

/** Lo que algunos fondos usan del afiche (la tribuna escribe el nombre del grupo). */
export interface DatosFondo {
  grupo: string;
}

export interface Tema {
  /** Color de títulos, subtítulos y detalles. */
  acento: string;
  /** El fondo de base (degradé). */
  fondo: string;
  /** La decoración, a tamaño completo de la imagen. */
  decoracion: (ancho: number, alto: number, datos?: DatosFondo) => ReactNode;
}

const capa: CSSProperties = {
  position: "absolute",
  top: 0,
  left: 0,
  width: "100%",
  height: "100%",
  display: "flex",
  overflow: "hidden",
};

/** Un número corto para el SVG. */
const n = (x: number) => String(Math.round(x * 10) / 10);

/** Una capa con un SVG a tamaño completo. */
function capaSvg(w: number, h: number, cuerpo: string): ReactNode {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${cuerpo}</svg>`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- ImageResponse no usa next/image
    <img
      src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`}
      width={w}
      height={h}
      alt=""
      style={{ position: "absolute", top: 0, left: 0 }}
    />
  );
}

/** Números al azar pero siempre los mismos (la misma imagen sale igual cada vez). */
function azar(semilla: number) {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Un desenfoque, para usar con filter="url(#id)". */
const desenfoque = (id: string, cuanto: number) =>
  `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${cuanto}"/></filter>`;

/** Oscurece los bordes: el ojo va al medio, donde está lo importante. */
const vineta = (w: number, h: number, fuerza = 0.55) =>
  `<radialGradient id="vineta" cx="50%" cy="45%" r="75%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${fuerza}"/></radialGradient><rect width="${w}" height="${h}" fill="url(#vineta)"/>`;

/** Puntos de medio tono que se achican a medida que se alejan de (cx, cy). */
function medioTono(w: number, h: number, cx: number, cy: number, alcance: number, color: string, opacidad: number, paso = 26) {
  let puntos = "";
  for (let y = 0; y <= h; y += paso) {
    for (let x = (y / paso) % 2 ? paso / 2 : 0; x <= w; x += paso) {
      const t = 1 - Math.hypot(x - cx, y - cy) / alcance;
      if (t > 0.04) puntos += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(t * paso * 0.42)}"/>`;
    }
  }
  return `<g fill="${color}" fill-opacity="${opacidad}">${puntos}</g>`;
}

function hslAHex(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const canal = (k0: number) => {
    const k = (k0 + h / 30) % 12;
    const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * v)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${canal(0)}${canal(8)}${canal(4)}`;
}

function hexAHsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: s * 100, l: l * 100 };
}

/** Un color elegido a mano: 6 dígitos hexadecimales, sin "#". */
export const esColorPropio = (valor: string | null): valor is string => !!valor && /^[0-9a-f]{6}$/i.test(valor);

/** Cuánto brilla un color para el ojo (luminancia relativa, de 0 a 1): un azul brilla mucho menos que un verde igual de "claro". */
export function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * El acento: el color del equipo llevado a un claro que se lea sobre el fondo
 * oscuro, aunque elijan un color muy oscuro, un gris o un azul (que a igual
 * claridad brilla poco): se aclara hasta que brille lo suficiente.
 */
function acentoDe(h: number, s: number, l: number): string {
  if (s < 12) return hslAHex(h, 0, 82);
  const sat = Math.max(s, 60);
  let luz = Math.min(Math.max(l, 56), 66);
  let acento = hslAHex(h, sat, luz);
  while (luminancia(acento) < 0.26 && luz < 80) {
    luz += 2;
    acento = hslAHex(h, sat, luz);
  }
  return acento;
}

/** Los tonos de un color: todos salen del color del equipo. */
function paleta(hex: string) {
  const { h, s, l } = hexAHsl(hex);
  const gris = s < 12;
  const sat = (v: number) => (gris ? 0 : v);
  return {
    acento: acentoDe(h, s, l),
    /** Para brillos y humo: el color con fuerza. */
    vivo: hslAHex(h, sat(Math.max(s, 70)), gris ? 68 : 50),
    /** Un tono vecino, para que los brillos no sean de un solo color. */
    vecino: hslAHex((h + 38) % 360, sat(Math.max(s, 65)), gris ? 45 : 52),
    tono: (luz: number) => hslAHex(h, sat(Math.max(Math.min(s, 70), 40)), luz),
    negro: hslAHex(h, sat(40), 5),
  };
}

/** El fondo de cada diseño: el degradé de base y lo que va encima. */
function disenos(hex: string): Record<DisenoId, { fondo: string; capa: Tema["decoracion"] }> {
  const { acento, vivo, vecino, tono, negro } = paleta(hex);
  const oscuro = tono(14);

  return {
    // Estadio de noche: las torres de luz arriba, los haces sobre la cancha (en perspectiva, abajo) y la tribuna con flashes.
    estadio: {
      fondo: `linear-gradient(180deg, ${negro} 0%, ${tono(10)} 45%, ${oscuro} 72%, ${negro} 100%)`,
      capa: (w, h) => {
        const r = azar(11);
        const pasto = h * 0.73;
        const fuga = { x: w / 2, y: pasto - h * 0.55 };
        // La cancha en perspectiva: x abajo → x en el borde de arriba del pasto.
        const arriba = (x: number) => fuga.x + ((x - fuga.x) * (pasto - fuga.y)) / (h - fuga.y);
        const franjas = Array.from({ length: 12 }, (_, i) => {
          const x0 = -w * 0.7 + (i * w * 2.4) / 12;
          const x1 = x0 + (w * 2.4) / 12;
          return i % 2
            ? `<polygon points="${n(arriba(x0))},${n(pasto)} ${n(arriba(x1))},${n(pasto)} ${n(x1)},${h} ${n(x0)},${h}" fill="#fff" fill-opacity="0.045"/>`
            : "";
        }).join("");
        const yMitad = pasto + (h - pasto) * 0.38;
        const enY = (x: number, y: number) => fuga.x + ((x - fuga.x) * (y - fuga.y)) / (h - fuga.y);
        let tribuna = "";
        for (let i = 0; i < 520; i++) {
          const y = Math.pow(r(), 1.5) * h * 0.4;
          const op = (0.08 + r() * 0.4) * (1 - y / (h * 0.42));
          tribuna += `<circle cx="${n(r() * w)}" cy="${n(y)}" r="${n(1 + r() * 2.2)}" fill="#fff" fill-opacity="${op.toFixed(2)}"/>`;
        }
        const torre = (x: number) => {
          const y = h * 0.055;
          const focos = Array.from({ length: 12 }, (_, i) =>
            `<circle cx="${n(x - 54 + (i % 6) * 21.6)}" cy="${n(y - 12 + Math.floor(i / 6) * 24)}" r="7.5" fill="#fff"/>`
          ).join("");
          return `<circle cx="${n(x)}" cy="${n(y)}" r="230" fill="url(#halo)"/><rect x="${n(x - 70)}" y="${n(y - 28)}" width="140" height="56" rx="10" fill="#e4e4e7" fill-opacity="0.25"/>${focos}`;
        };
        const haz = (x: number, a: number, b: number) =>
          `<polygon points="${n(x - 50)},${n(h * 0.06)} ${n(x + 50)},${n(h * 0.06)} ${n(b)},${n(pasto + 40)} ${n(a)},${n(pasto + 40)}" fill="url(#haz)"/>`;
        return (
          <div style={capa}>
            {capaSvg(
              w,
              h,
              `<defs>
                <radialGradient id="halo"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.35" stop-color="${acento}" stop-opacity="0.18"/><stop offset="1" stop-color="${acento}" stop-opacity="0"/></radialGradient>
                <linearGradient id="haz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.26"/><stop offset="1" stop-color="#fff" stop-opacity="0.03"/></linearGradient>
                <linearGradient id="cesped" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6b3a" stop-opacity="0"/><stop offset="0.18" stop-color="#1f6b3a" stop-opacity="0.85"/><stop offset="1" stop-color="#0b2a17"/></linearGradient>
                <linearGradient id="niebla" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${negro}" stop-opacity="0.9"/><stop offset="1" stop-color="${negro}" stop-opacity="0"/></linearGradient>
                <linearGradient id="pie" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></linearGradient>
                ${desenfoque("d20", 22)}${desenfoque("d60", 70)}
              </defs>
              ${tribuna}
              <polygon points="${n(arriba(-w * 0.15))},${n(pasto)} ${n(arriba(w * 1.15))},${n(pasto)} ${w * 1.6},${h} ${-w * 0.6},${h}" fill="url(#cesped)"/>
              ${franjas}
              <g stroke="#fff" stroke-opacity="0.4" stroke-width="3" fill="none">
                <line x1="${n(enY(-w * 0.15, pasto))}" y1="${n(pasto)}" x2="${n(-w * 0.15)}" y2="${h}"/>
                <line x1="${n(enY(w * 1.15, pasto))}" y1="${n(pasto)}" x2="${n(w * 1.15)}" y2="${h}"/>
                <line x1="0" y1="${n(yMitad)}" x2="${w}" y2="${n(yMitad)}"/>
                <ellipse cx="${n(w / 2)}" cy="${n(yMitad)}" rx="${n(w * 0.2)}" ry="${n((h - pasto) * 0.12)}"/>
              </g>
              <rect x="0" y="${n(pasto - 10)}" width="${w}" height="${n((h - pasto) * 0.45)}" fill="url(#niebla)"/>
              <g filter="url(#d20)">${haz(w * 0.1, w * 0.18, w * 0.62)}${haz(w * 0.9, w * 0.38, w * 0.82)}</g>
              <ellipse cx="${n(w / 2)}" cy="${n(pasto + 30)}" rx="${n(w * 0.55)}" ry="${n(h * 0.06)}" fill="${vivo}" fill-opacity="0.2" filter="url(#d60)"/>
              ${torre(w * 0.1)}${torre(w * 0.9)}
              <rect y="${n(h * 0.8)}" width="${w}" height="${n(h * 0.2)}" fill="url(#pie)"/>
              ${vineta(w, h, 0.5)}`
            )}
          </div>
        );
      },
    },

    // La cancha vista desde arriba: el césped cortado en franjas y todas las líneas, en el color del equipo.
    cancha: {
      fondo: `linear-gradient(170deg, ${tono(17)} 0%, ${oscuro} 50%, ${negro} 100%)`,
      capa: (w, h) => {
        const m = 46;
        const franja = h / 14;
        const franjas = Array.from({ length: 14 }, (_, i) =>
          i % 2 ? `<rect y="${n(i * franja)}" width="${w}" height="${n(franja)}" fill="#fff" fill-opacity="0.035"/>` : ""
        ).join("");
        const area = { w: w * 0.6, h: Math.min(h * 0.14, w * 0.25) };
        const chica = { w: w * 0.3, h: area.h * 0.38 };
        const radio = w * 0.17;
        const penal = area.h * 0.72;
        const arcos = [
          { y: m, signo: 1 },
          { y: h - m, signo: -1 },
        ]
          .map(
            ({ y, signo }) => `
              <rect x="${n((w - area.w) / 2)}" y="${n(signo > 0 ? y : y - area.h)}" width="${n(area.w)}" height="${n(area.h)}"/>
              <rect x="${n((w - chica.w) / 2)}" y="${n(signo > 0 ? y : y - chica.h)}" width="${n(chica.w)}" height="${n(chica.h)}"/>
              <circle cx="${n(w / 2)}" cy="${n(y + signo * penal)}" r="5" fill="#fff" fill-opacity="0.18" stroke="none"/>
              <path d="M ${n(w / 2 - radio * 0.6)} ${n(y + signo * area.h)} A ${n(radio)} ${n(radio)} 0 0 ${signo > 0 ? 0 : 1} ${n(w / 2 + radio * 0.6)} ${n(y + signo * area.h)}"/>`
          )
          .join("");
        const esquinas = [
          [m, m, 0, 1],
          [w - m, m, 1, 1],
          [m, h - m, 0, -1],
          [w - m, h - m, 1, -1],
        ]
          .map(([x, y, der, abajo]) => {
            const dx = der ? -26 : 26;
            const dy = abajo * 26;
            return `<path d="M ${n(x + dx)} ${n(y)} A 26 26 0 0 ${der === (abajo > 0 ? 1 : 0) ? 0 : 1} ${n(x)} ${n(y + dy)}"/>`;
          })
          .join("");
        return (
          <div style={capa}>
            {capaSvg(
              w,
              h,
              `<defs>
                <radialGradient id="brillo" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="${acento}" stop-opacity="0.32"/><stop offset="1" stop-color="${acento}" stop-opacity="0"/></radialGradient>
                <linearGradient id="barrido" x1="0" y1="0" x2="1" y2="1"><stop offset="0.35" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.06"/><stop offset="0.65" stop-color="#fff" stop-opacity="0"/></linearGradient>
              </defs>
              ${franjas}
              <rect width="${w}" height="${h}" fill="url(#barrido)"/>
              <g stroke="#fff" stroke-opacity="0.16" stroke-width="4" fill="none">
                <rect x="${m}" y="${m}" width="${w - m * 2}" height="${h - m * 2}" rx="4"/>
                <line x1="${m}" y1="${n(h / 2)}" x2="${w - m}" y2="${n(h / 2)}"/>
                <circle cx="${n(w / 2)}" cy="${n(h / 2)}" r="${n(radio)}"/>
                <circle cx="${n(w / 2)}" cy="${n(h / 2)}" r="6" fill="#fff" fill-opacity="0.18" stroke="none"/>
                ${arcos}${esquinas}
              </g>
              <rect width="${w}" height="${h}" fill="url(#brillo)"/>
              ${vineta(w, h, 0.45)}`
            )}
          </div>
        );
      },
    },

    // Bengalas de la hinchada: humo del color del equipo que sube desde abajo, los fuegos encendidos y chispas.
    bengalas: {
      fondo: `linear-gradient(180deg, ${negro} 0%, ${tono(8)} 50%, ${tono(13)} 100%)`,
      capa: (w, h) => {
        const r = azar(5);
        const focos = [
          [w * 0.12, h * 0.99],
          [w * 0.5, h * 1.01],
          [w * 0.86, h * 0.985],
        ];
        // Con colores que brillan mucho (amarillo, verde claro) el humo va más tenue: si no, tapa el texto.
        const tenue = Math.min(1, Math.max(0.38, 0.28 / luminancia(vivo)));
        // Cada bengala larga una columna de humo que sube, se abre y se va apagando.
        const nubes = (color: string, opacidad: number, cuantas: number, alto: number) =>
          focos
            .map(([fx, fy], k) => {
              let c = "";
              let x = fx;
              const deriva = (k - 1) * 0.6 + (r() - 0.5);
              for (let i = 0; i < cuantas; i++) {
                const t = i / cuantas;
                x += (deriva + (r() - 0.5) * 2.2) * w * 0.02;
                const y = fy - t * alto - r() * h * 0.03;
                const radio = w * (0.07 + t * 0.2) * (0.7 + r() * 0.6);
                c += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(radio)}" fill="${color}" fill-opacity="${(tenue * opacidad * (k === 1 ? 0.6 : 1) * (1 - t * 0.75) * (0.6 + r() * 0.4)).toFixed(2)}"/>`;
              }
              return c;
            })
            .join("");
        let chispas = "";
        for (let i = 0; i < 80; i++) {
          const [fx, fy] = focos[i % 3];
          const sube = Math.pow(r(), 0.85) * h * 0.4;
          chispas += `<circle cx="${n(fx + (r() - 0.5) * w * 0.3 * (sube / (h * 0.4) + 0.25))}" cy="${n(fy - sube)}" r="${n(1.2 + r() * 2.4)}" fill="${r() > 0.4 ? "#fde68a" : "#fff"}" fill-opacity="${(0.3 + r() * 0.6 * (1 - sube / (h * 0.5))).toFixed(2)}"/>`;
        }
        return (
          <div style={capa}>
            {capaSvg(
              w,
              h,
              `<defs>
                ${desenfoque("humo", 34)}${desenfoque("humoFino", 12)}${desenfoque("halo", 50)}
                <radialGradient id="fuego"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="0.16" stop-color="#fef3c7" stop-opacity="0.95"/><stop offset="0.38" stop-color="#fb923c" stop-opacity="0.55"/><stop offset="0.7" stop-color="${vivo}" stop-opacity="0.35"/><stop offset="1" stop-color="${vivo}" stop-opacity="0"/></radialGradient>
              </defs>
              <g filter="url(#humo)">${nubes(vivo, 0.4, 16, h * 0.58)}${nubes(tono(30), 0.4, 10, h * 0.38)}</g>
              <g filter="url(#humoFino)">${nubes("#fff", 0.06, 12, h * 0.5)}</g>
              <g filter="url(#halo)">${focos.map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(w * 0.2)}" fill="${vivo}" fill-opacity="0.45"/>`).join("")}</g>
              ${focos.map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(w * 0.14)}" fill="url(#fuego)"/>`).join("")}
              ${chispas}
              ${vineta(w, h, 0.45)}`
            )}
          </div>
        );
      },
    },

    // Bastones: las rayas verticales de una camiseta, con la trama de la tela, pliegues y la luz de arriba.
    bastones: {
      fondo: `linear-gradient(180deg, ${tono(12)} 0%, ${negro} 100%)`,
      capa: (w, h) => {
        const ancho = w / 7;
        // La trama de la tela: diagonales finas (con un <pattern> tardaría segundos).
        let trama = "";
        for (let d = -h; d < w; d += 11) trama += `<line x1="${d}" y1="0" x2="${d + h}" y2="${h}"/>`;
        const rayas = Array.from({ length: 8 }, (_, i) =>
          i % 2 ? `<rect x="${n(i * ancho - ancho / 2)}" width="${n(ancho)}" height="${h}" fill="${vivo}" fill-opacity="0.2"/>` : ""
        ).join("");
        return (
          <div style={capa}>
            {capaSvg(
              w,
              h,
              `<defs>
                <radialGradient id="luz" cx="50%" cy="0%" r="85%"><stop offset="0" stop-color="#fff" stop-opacity="0.16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
                ${desenfoque("pliegue", 45)}
              </defs>
              ${rayas}
              <g stroke="#fff" stroke-opacity="0.035" stroke-width="2">${trama}</g>
              <g filter="url(#pliegue)">
                <ellipse cx="${n(w * 0.22)}" cy="${n(h * 0.62)}" rx="${n(w * 0.06)}" ry="${n(h * 0.42)}" transform="rotate(14 ${n(w * 0.22)} ${n(h * 0.62)})" fill="#000" fill-opacity="0.32"/>
                <ellipse cx="${n(w * 0.8)}" cy="${n(h * 0.55)}" rx="${n(w * 0.05)}" ry="${n(h * 0.4)}" transform="rotate(-10 ${n(w * 0.8)} ${n(h * 0.55)})" fill="#000" fill-opacity="0.28"/>
                <ellipse cx="${n(w * 0.6)}" cy="${n(h * 0.75)}" rx="${n(w * 0.04)}" ry="${n(h * 0.3)}" transform="rotate(8 ${n(w * 0.6)} ${n(h * 0.75)})" fill="#fff" fill-opacity="0.05"/>
              </g>
              <rect width="${w}" height="${h}" fill="url(#luz)"/>
              ${vineta(w, h, 0.6)}`
            )}
          </div>
        );
      },
    },

    // Neón: luces difusas del color del equipo y uno vecino, líneas que brillan y medio tono en las esquinas.
    neon: {
      fondo: `linear-gradient(160deg, ${tono(7)} 0%, ${negro} 100%)`,
      capa: (w, h) => {
        const lineas = (x0: number, y0: number, x1: number, y1: number) =>
          [0, 30, 60]
            .map(
              (d, i) =>
                `<line x1="${n(x0)}" y1="${n(y0 + d)}" x2="${n(x1)}" y2="${n(y1 + d)}" stroke-width="${i === 0 ? 5 : 3}" stroke-opacity="${i === 0 ? 1 : 0.6}"/>`
            )
            .join("");
        const trazos = lineas(-w * 0.05, h * 0.2, w * 0.42, -h * 0.02) + lineas(w * 0.58, h * 1.0, w * 1.05, h * 0.78);
        return (
          <div style={capa}>
            {capaSvg(
              w,
              h,
              `<defs>${desenfoque("orbe", 130)}${desenfoque("brillo", 9)}</defs>
              <circle cx="${n(w * 0.95)}" cy="${n(h * 0.08)}" r="${n(w * 0.48)}" fill="${vivo}" fill-opacity="0.55" filter="url(#orbe)"/>
              <circle cx="${n(w * 0.02)}" cy="${n(h * 0.95)}" r="${n(w * 0.55)}" fill="${vecino}" fill-opacity="0.45" filter="url(#orbe)"/>
              <circle cx="${n(w * 0.55)}" cy="${n(h * 0.5)}" r="${n(w * 0.28)}" fill="${acento}" fill-opacity="0.1" filter="url(#orbe)"/>
              ${medioTono(w, h, w, 0, w * 0.75, acento, 0.22)}
              ${medioTono(w, h, 0, h, w * 0.6, vecino, 0.18)}
              <g stroke="${acento}" fill="none" filter="url(#brillo)" stroke-opacity="0.8">${trazos.replace(/stroke-width="\d"/g, 'stroke-width="14"')}</g>
              <g stroke="#fff" fill="none" stroke-linecap="round">${trazos}</g>
              <rect x="34" y="34" width="${w - 68}" height="${h - 68}" rx="34" fill="none" stroke="${acento}" stroke-width="10" stroke-opacity="0.35" filter="url(#brillo)"/>
              <rect x="34" y="34" width="${w - 68}" height="${h - 68}" rx="34" fill="none" stroke="${acento}" stroke-width="3" stroke-opacity="0.8"/>`
            )}
          </div>
        );
      },
    },

    // Tribuna: el nombre del grupo gigante y repetido, inclinado, como un trapo en la tribuna.
    tribuna: {
      fondo: `linear-gradient(165deg, ${tono(15)} 0%, ${tono(9)} 50%, ${negro} 100%)`,
      capa: (w, h, datos) => {
        const texto = (datos?.grupo || "Goleadores").toLocaleUpperCase("es");
        const tam = Math.round(w * 0.26);
        const filas = Math.ceil((h * 1.4) / (tam * 0.98));
        const renglon = Array.from({ length: 6 }, () => texto).join("  ·  ");
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(acento.slice(i, i + 2), 16));
        return (
          <div style={capa}>
            <div
              style={{
                position: "absolute",
                display: "flex",
                flexDirection: "column",
                left: -w * 0.6,
                top: -h * 0.2,
                width: w * 2.4,
                transform: "rotate(-11deg)",
              }}
            >
              {Array.from({ length: filas }, (_, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    whiteSpace: "nowrap",
                    fontSize: tam,
                    lineHeight: 0.98,
                    marginLeft: (i % 3) * -tam * 0.9,
                    color: `rgba(${r},${g},${b},${i % 2 ? 0.045 : 0.09})`,
                  }}
                >
                  {renglon}
                </div>
              ))}
            </div>
            {capaSvg(
              w,
              h,
              `<defs>
                <linearGradient id="banda" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${vivo}" stop-opacity="0"/><stop offset="0.5" stop-color="${vivo}" stop-opacity="0.22"/><stop offset="1" stop-color="${vivo}" stop-opacity="0"/></linearGradient>
                <radialGradient id="luz" cx="50%" cy="38%" r="60%"><stop offset="0" stop-color="${negro}" stop-opacity="0.55"/><stop offset="1" stop-color="${negro}" stop-opacity="0"/></radialGradient>
              </defs>
              <rect x="${n(-w * 0.5)}" y="${n(h * 0.5 - 60)}" width="${n(w * 2)}" height="120" fill="url(#banda)" transform="rotate(-11 ${n(w / 2)} ${n(h / 2)})"/>
              <rect width="${w}" height="${h}" fill="url(#luz)"/>
              ${vineta(w, h, 0.55)}`
            )}
          </div>
        );
      },
    },
  };
}

/**
 * El fondo para un color y un diseño: el mismo tono, oscuro, con la
 * decoración del diseño. El acento se lleva a un claro parecido para que el
 * texto se lea sobre el fondo oscuro aunque elijan un color muy oscuro (o gris).
 */
export function crearTema(diseno: DisenoId, hex: string): Tema {
  const { fondo, capa: decoracion } = disenos(hex)[diseno];
  return { acento: paleta(hex).acento, fondo, decoracion };
}

/** Lo que llega en la URL (diseño y color): si algo no es válido, el estadio en el verde de siempre. */
export function leerTema(diseno: string | null, color: string | null): Tema {
  const id = DISENOS.find((d) => d.id === diseno)?.id ?? ANTERIORES[diseno ?? ""] ?? DISENOS[0].id;
  return crearTema(id, esColorPropio(color) ? color : COLOR_BASE);
}

/** El tema de siempre, para cuando no se elige nada. */
export const TEMA_BASE: Tema = crearTema(DISENOS[0].id, COLOR_BASE);
