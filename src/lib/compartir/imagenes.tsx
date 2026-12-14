import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { TEMA_BASE, type Tema } from "./temas";
import { ajustarTexto } from "./medidas";

/*
 * Imágenes para compartir (WhatsApp, historias, publicaciones): la tabla de
 * goleadores (en podio o en lista; los partidos están en imagen-partido.tsx).
 * Tres formatos: historia (vertical, 1080×1920), publicación (1080×1350, la
 * de Instagram) y cuadrado (1080×1080). Las arma /api/compartir. En historia
 * el contenido queda a 250 px de arriba y de abajo: Instagram tapa ahí la
 * barra del perfil y la de responder. En publicación, lo importante queda
 * centrado y lejos de los costados: el perfil la muestra recortada a 3:4.
 */

export type Formato = "historia" | "publicacion" | "cuadrado";
export type EstiloRanking = "podio" | "lista";
/** Cómo se nombra a cada jugador: por apodo o con nombre y apellido. */
export type NombresJugador = "apodos" | "completos";

export const TAMANIOS: Record<Formato, { width: number; height: number }> = {
  historia: { width: 1080, height: 1920 },
  publicacion: { width: 1080, height: 1350 },
  cuadrado: { width: 1080, height: 1080 },
};

/** Lo que llega en la URL; si no es uno de los tres, historia. */
export function leerFormato(valor: string | null): Formato {
  return valor === "cuadrado" || valor === "publicacion" ? valor : "historia";
}

/**
 * Las medidas fijas del afiche en cada formato (márgenes, encabezado y pie),
 * para saber de antemano cuánto lugar queda para el contenido.
 */
export const MEDIDAS_LIENZO: Record<
  Formato,
  {
    arriba: number;
    abajo: number;
    costado: number;
    escudo: number;
    trasEscudo: number;
    grupo: number;
    titulo: number;
    trasTitulo: number;
    antesContenido: number;
    despuesContenido: number;
    pie: number;
  }
> = {
  historia: { arriba: 250, abajo: 250, costado: 72, escudo: 88, trasEscudo: 14, grupo: 30, titulo: 100, trasTitulo: 18, antesContenido: 28, despuesContenido: 24, pie: 34 },
  publicacion: { arriba: 56, abajo: 44, costado: 84, escudo: 72, trasEscudo: 10, grupo: 26, titulo: 80, trasTitulo: 14, antesContenido: 22, despuesContenido: 16, pie: 30 },
  cuadrado: { arriba: 48, abajo: 40, costado: 80, escudo: 62, trasEscudo: 8, grupo: 24, titulo: 70, trasTitulo: 12, antesContenido: 16, despuesContenido: 12, pie: 28 },
};

const ALTO_BARRA = 6;
const alto = (tam: number) => Math.round(tam * 1.25);

/** El lugar que queda para el contenido (entre el título y "goleadores.ar"). */
export function areaContenido(formato: Formato, conEscudo: boolean): { ancho: number; alto: number } {
  const m = MEDIDAS_LIENZO[formato];
  const { width, height } = TAMANIOS[formato];
  const encabezado =
    (conEscudo ? m.escudo + m.trasEscudo : 0) + alto(m.grupo) + m.titulo + m.trasTitulo + ALTO_BARRA;
  return {
    ancho: width - m.costado * 2,
    alto: height - m.arriba - m.abajo - encabezado - m.antesContenido - m.despuesContenido - alto(m.pie),
  };
}

export const GRIS = "#a1a1aa";
export const GRIS_OSCURO = "#52525b";
/** Lo que se apoya sobre cualquier fondo: tarjetas y renglones translúcidos. */
export const SUPERFICIE = "rgba(255,255,255,0.06)";
export const BORDE = "rgba(255,255,255,0.10)";

/** Anton (OFL, Google Fonts): la tipografía condensada y pesada de los afiches. */
let fuenteAfiche: Promise<{ name: string; data: ArrayBuffer; weight: 400; style: "normal" }[]> | null = null;
export function fuentesAfiche() {
  // Se lee del disco una sola vez por instancia: cambiar color o diseño pide la imagen de nuevo.
  fuenteAfiche ??= readFile(join(process.cwd(), "src/lib/compartir/fonts/Anton-Regular.ttf")).then((archivo) => {
    const data = archivo.buffer.slice(archivo.byteOffset, archivo.byteOffset + archivo.byteLength) as ArrayBuffer;
    return [{ name: "Anton", data, weight: 400 as const, style: "normal" as const }];
  });
  return fuenteAfiche;
}

/** Fotos ya bajadas: al probar colores y diseños se repiten las mismas, y bajarlas es lo más lento. */
const FOTOS_VIGENCIA_MS = 10 * 60 * 1000;
const FOTOS_MAXIMO = 200;
const fotosBajadas = new Map<string, { valor: string; hasta: number }>();

/** Una imagen (escudo, foto) como data URL; si no se puede bajar, null. */
export async function comoDataUrl(url: string | null): Promise<string | null> {
  if (!url) return null;
  const guardada = fotosBajadas.get(url);
  if (guardada && guardada.hasta > Date.now()) return guardada.valor;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const tipo = res.headers.get("content-type") ?? "image/png";
    const valor = `data:${tipo};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
    if (fotosBajadas.size >= FOTOS_MAXIMO) fotosBajadas.delete(fotosBajadas.keys().next().value as string);
    fotosBajadas.set(url, { valor, hasta: Date.now() + FOTOS_VIGENCIA_MS });
    return valor;
  } catch {
    return null;
  }
}

export interface FilaRanking {
  puesto: number;
  apodo: string;
  /** Nombre y apellido. */
  nombre: string;
  fotoUrl: string | null;
  valor: number;
}

export interface Encabezado {
  grupoNombre: string;
  grupoLogoUrl: string | null;
  /** "Tabla de goleadores", "Victoria"... */
  titulo: string;
  /** Color del título (el acento del fondo, o uno sobrio). */
  color: string;
}

/** La foto redonda del jugador; sin foto, su inicial sobre el acento del fondo. */
export function Foto({ src, apodo, size, acento }: { src: string | null; apodo: string; size: number; acento: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- ImageResponse no usa next/image
    return <img src={src} width={size} height={size} alt="" style={{ borderRadius: size, objectFit: "cover" }} />;
  }
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size,
        background: `${acento}33`,
        color: acento,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.5,
      }}
    >
      {apodo.charAt(0).toUpperCase()}
    </div>
  );
}

/**
 * El afiche: el fondo del tema, escudo y nombre del grupo arriba, el título
 * grande, el contenido al medio y "goleadores.ar" abajo. Todo con alturas
 * fijas (ver MEDIDAS_LIENZO), para que el contenido sepa cuánto lugar tiene.
 */
export async function Lienzo({
  formato,
  encabezado,
  tema,
  children,
}: {
  formato: Formato;
  encabezado: Encabezado;
  tema: Tema;
  children: React.ReactNode;
}) {
  const escudo = await comoDataUrl(encabezado.grupoLogoUrl);
  const m = MEDIDAS_LIENZO[formato];
  const { width, height } = TAMANIOS[formato];
  const ancho = width - m.costado * 2;
  // El nombre del grupo y el título siempre en una línea: si son largos, más chicos.
  const grupo = ajustarTexto(encabezado.grupoNombre, { ancho, max: m.grupo, min: Math.round(m.grupo * 0.6), espaciado: 6 });
  const titulo = ajustarTexto(encabezado.titulo, { ancho, max: m.titulo, min: Math.round(m.titulo * 0.5), espaciado: 1 });
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        fontFamily: "Anton",
        background: tema.fondo,
        color: "white",
        padding: `${m.arriba}px ${m.costado}px ${m.abajo}px`,
      }}
    >
      {tema.decoracion(width, height, { grupo: encabezado.grupoNombre })}

      {escudo && (
        // eslint-disable-next-line @next/next/no-img-element -- ImageResponse no usa next/image
        <img
          src={escudo}
          width={m.escudo}
          height={m.escudo}
          alt=""
          style={{ borderRadius: m.escudo * 0.26, marginBottom: m.trasEscudo, objectFit: "cover" }}
        />
      )}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          height: alto(m.grupo),
          fontSize: grupo.tam,
          letterSpacing: 6,
          color: GRIS,
          textTransform: "uppercase",
          whiteSpace: "nowrap",
        }}
      >
        {grupo.lineas[0]}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          height: m.titulo,
          fontSize: titulo.tam,
          letterSpacing: 1,
          color: encabezado.color,
          textTransform: "uppercase",
          lineHeight: 1,
          whiteSpace: "nowrap",
        }}
      >
        {titulo.lineas[0]}
      </div>
      <div
        style={{
          display: "flex",
          width: Math.round(m.titulo * 2),
          height: ALTO_BARRA,
          borderRadius: ALTO_BARRA,
          background: encabezado.color,
          marginTop: m.trasTitulo,
        }}
      />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          width: "100%",
          justifyContent: "center",
          marginTop: m.antesContenido,
          marginBottom: m.despuesContenido,
        }}
      >
        {children}
      </div>

      <div style={{ display: "flex", alignItems: "center", height: alto(m.pie), fontSize: m.pie, color: tema.acento }}>
        goleadores.ar
      </div>
    </div>
  );
}

/** Oro, plata y bronce, como los puestos de Estadísticas. */
const MEDALLAS = ["#fbbf24", "#d4d4d8", "#fb923c"];
const medalla = (puesto: number) => MEDALLAS[Math.min(puesto, 3) - 1];

/**
 * Podio con los tres primeros (el 1° al medio y más alto, el 2° a la
 * izquierda, el 3° a la derecha) y, abajo, el resto en lista; o todos en lista.
 */
export async function imagenRanking({
  formato,
  encabezado,
  filas,
  unidad,
  vacio,
  estilo = "podio",
  nombres = "apodos",
  tema = TEMA_BASE,
}: {
  formato: Formato;
  encabezado: Omit<Encabezado, "color">;
  filas: FilaRanking[];
  /** "goles", "veces": debajo del número de cada uno del podio. */
  unidad: string;
  vacio: string;
  /** "podio": los tres primeros arriba y el resto en lista; "lista": todos en lista. */
  estilo?: EstiloRanking;
  nombres?: NombresJugador;
  tema?: Tema;
}) {
  const historia = formato === "historia";
  const enLista = estilo === "lista";
  const etiqueta = (f: FilaRanking) => (nombres === "completos" && f.nombre ? f.nombre : f.apodo);
  const podio = enLista ? [] : filas.slice(0, 3);
  const resto = enLista ? filas.slice(0, historia ? 7 : 6) : filas.slice(3, historia ? 6 : 5);
  const [fotosPodio, fotosResto] = await Promise.all([
    Promise.all(podio.map((f) => comoDataUrl(f.fotoUrl))),
    Promise.all(resto.map((f) => comoDataUrl(f.fotoUrl))),
  ]);

  // Lugar en el podio: 0 = el del medio (1°), 1 = izquierda (2°), 2 = derecha (3°).
  const orden = [1, 0, 2].filter((i) => i < podio.length);
  const altoPedestal = historia ? [170, 120, 80] : [100, 70, 46];
  const fotoPodio = historia ? [170, 140, 140] : [104, 84, 84];
  const altoFila = enLista ? (historia ? 104 : 76) : historia ? 92 : 62;

  const columna = (i: number) => {
    const f = podio[i];
    const color = medalla(f.puesto);
    return (
      <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: historia ? 300 : 300 }}>
        <div style={{ display: "flex", borderRadius: 999, border: `${historia ? 8 : 6}px solid ${color}` }}>
          <Foto src={fotosPodio[i]} apodo={f.apodo} size={fotoPodio[i]} acento={tema.acento} />
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 14,
            fontSize: historia ? 50 : 34,
            lineHeight: 1.1,
            textTransform: "uppercase",
            textAlign: "center",
          }}
        >
          {etiqueta(f)}
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 2 }}>
          <span style={{ fontSize: historia ? 76 : 52, color }}>{f.valor}</span>
          <span style={{ fontSize: historia ? 28 : 22, color: GRIS, textTransform: "uppercase" }}>{unidad}</span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            width: "100%",
            height: altoPedestal[i],
            marginTop: 10,
            paddingTop: historia ? 18 : 8,
            borderRadius: "24px 24px 0 0",
            background: SUPERFICIE,
            borderTop: `6px solid ${color}`,
            // Discreto: el orden ya lo dicen la altura y el color; el número aclara los empates.
            fontSize: historia ? 44 : 30,
            color: GRIS_OSCURO,
          }}
        >
          {f.puesto}
        </div>
      </div>
    );
  };

  return new ImageResponse(
    await Lienzo({
      formato,
      tema,
      encabezado: { ...encabezado, color: tema.acento },
      children:
        filas.length === 0 ? (
          <div style={{ display: "flex", justifyContent: "center", fontSize: 40, color: GRIS }}>{vacio}</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: historia ? 40 : 26 }}>
            {podio.length > 0 && (
              <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 16 }}>
                {orden.map(columna)}
              </div>
            )}
            {resto.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: historia ? 12 : 8 }}>
                {resto.map((f, i) => (
                  <div
                    key={`${f.apodo}-${i}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 22,
                      height: altoFila,
                      padding: "0 28px",
                      borderRadius: 22,
                      background: SUPERFICIE,
                      border: `2px solid ${BORDE}`,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        width: 50,
                        fontSize: historia ? 42 : 32,
                        color: enLista && f.puesto <= 3 ? medalla(f.puesto) : GRIS,
                      }}
                    >
                      {f.puesto}
                    </div>
                    <Foto src={fotosResto[i]} apodo={f.apodo} size={Math.round(altoFila * 0.68)} acento={tema.acento} />
                    <div style={{ display: "flex", flex: 1, fontSize: historia ? 44 : 34, textTransform: "uppercase" }}>
                      {etiqueta(f)}
                    </div>
                    <div style={{ display: "flex", fontSize: historia ? 54 : 42, color: tema.acento }}>{f.valor}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ),
    }),
    { ...TAMANIOS[formato], fonts: await fuentesAfiche() }
  );
}
