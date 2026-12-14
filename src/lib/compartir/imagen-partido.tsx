import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";
import { ImageResponse } from "next/og";
import {
  BORDE,
  Foto,
  GRIS,
  Lienzo,
  SUPERFICIE,
  TAMANIOS,
  areaContenido,
  comoDataUrl,
  fuentesAfiche,
  type Formato,
  type NombresJugador,
} from "./imagenes";
import { TEMA_BASE, type Tema } from "./temas";
import { CanchaAfiche, FichaJugador, medidasFicha, suplentesEnCancha, type EquipoEnCancha } from "./cancha-afiche";
import { ajustarTexto, anchoTexto, iniciales, recortar, tamQueEntra } from "./medidas";
import type { FormacionGuardada } from "@/lib/formacion";

const ORO = "#fbbf24";
/** El segundo equipo cuando juegan entre ellos: blanco, que se distingue de cualquier color de acento. */
const EQUIPO2 = "#f4f4f5";

/*
 * Imagen de un partido para compartir (ver imagenes.tsx y /api/compartir),
 * estilo afiche de club:
 * - resultado: el marcador entre los dos escudos, los goleadores de cada lado
 *   (una pelota por gol) y el MVP;
 * - convocados: los dos equipos arriba, día, hora y cancha, y las fotos de
 *   los convocados en grilla (o un equipo por columna, si juegan entre ellos);
 * - cancha: los convocados ubicados en la cancha (la formación que guardó el
 *   admin, o una armada sola).
 * Todo se mide antes de dibujar (medidas.ts): los nombres largos se achican o
 * pasan a dos renglones, y si hay muchos jugadores los renglones se achican,
 * pasan a dos columnas o queda "+N más". Nada se sale de la imagen.
 */

export type VistaPartido = "resultado" | "convocados" | "cancha";

export interface JugadorPartido {
  /** Para ubicarlo en la formación guardada. */
  id?: string;
  apodo: string;
  /** Nombre y apellido. */
  nombre: string;
  fotoUrl: string | null;
  goles: number;
}

export interface DatosPartido {
  /** El nombre del grupo, o del primer equipo cuando juegan entre ellos. */
  nosotros: string;
  rival: string;
  /** null: todavía sin resultado (un desafío sin acordar). */
  golesNosotros: number | null;
  golesRival: number | null;
  /** "Sábado 12 de diciembre" */
  dia: string;
  /** "16:00", o null si no tiene hora. */
  hora: string | null;
  lugar: string;
  equipo1: JugadorPartido[];
  /** Vacío cuando se juega contra un equipo de afuera. */
  equipo2: JugadorPartido[];
  /** Goles de cada lado que no son de ningún jugador del grupo (invitados). */
  otros1: number;
  otros2: number;
  /** El o los MVP, si la votación ya cerró. */
  mvp?: JugadorPartido[];
  /** La formación que guardó el admin en La cancha (para la vista cancha). */
  formacion?: FormacionGuardada | null;
}

/**
 * Los bloques del cuerpo como hijos sueltos: ImageResponse trata un fragmento
 * (<>…</>) como una caja más, en fila, y desarma la columna.
 */
function bloques(cuerpo: ReactNode): ReactNode[] {
  if (isValidElement(cuerpo) && cuerpo.type === Fragment) {
    return Children.toArray((cuerpo as ReactElement<{ children: ReactNode }>).props.children);
  }
  return [cuerpo];
}

/** Cuánto se achica todo respecto de la historia. */
const ESCALA: Record<Formato, number> = { historia: 1, publicacion: 0.86, cuadrado: 0.74 };

/** Una pelota dibujada (los emojis no se ven en estas imágenes). */
function Pelota({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="11" fill="white" stroke="#18181b" strokeWidth="1.5" />
      <polygon points="12,7 16.6,10.3 14.8,15.7 9.2,15.7 7.4,10.3" fill="#18181b" />
      <path
        d="M12 7V2.5M16.6 10.3l4.4-1.4M14.8 15.7l2.7 3.8M9.2 15.7l-2.7 3.8M7.4 10.3L3 8.9"
        stroke="#18181b"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/**
 * Los goles de un jugador: una pelota por gol, en el lugar que le deja el
 * nombre (`libre` de ancho, `altoMax` de alto). Primero en un renglón; si no
 * entran, en dos; si tampoco, toman más lugar del nombre y, al final, se enciman
 * un poco. Solo con muchísimos goles, una pelota y el número.
 */
function golesComo(goles: number, tam: number, libre: number, altoMax: number) {
  const separacion = Math.round(tam * 0.16);
  // [renglones, el paso mínimo entre pelotas (en tamaños: menos de 1 es encimadas), qué parte del renglón pueden usar]
  const intentos = [
    [1, 1, 0.46],
    [2, 1, 0.46],
    [2, 1, 0.6],
    [2, 0.72, 0.6],
  ] as const;
  for (const [renglones, pasoMin, parte] of intentos) {
    const anchoMax = libre * parte;
    const porRenglon = Math.ceil(goles / renglones);
    if (renglones > 1 && porRenglon < 2) continue;
    const t = renglones === 1 ? tam : Math.min(tam, Math.floor((altoMax - separacion) / 2));
    const paso = porRenglon > 1 ? Math.min(t + separacion, (anchoMax - t) / (porRenglon - 1)) : t;
    if (t >= tam * 0.7 && paso >= t * pasoMin) {
      return {
        renglones: Array.from({ length: renglones }, (_, r) => Math.min(porRenglon, goles - r * porRenglon)),
        tam: t,
        paso: Math.floor(paso),
        numero: null as number | null,
        ancho: Math.ceil(t + (porRenglon - 1) * Math.floor(paso)),
        tamNumero: 0,
      };
    }
  }
  const tamNumero = Math.round(tam * 1.15);
  return {
    renglones: [1],
    tam,
    paso: tam,
    numero: goles,
    ancho: tam + separacion + anchoTexto(String(goles), tamNumero),
    tamNumero,
  };
}

/** El escudo de un equipo: el del grupo si hay, o un círculo con las iniciales. */
function Escudo({ src, nombre, size, color }: { src: string | null; nombre: string; size: number; color: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- ImageResponse no usa next/image
    return <img src={src} width={size} height={size} alt="" style={{ borderRadius: size * 0.26, objectFit: "cover" }} />;
  }
  const texto = iniciales(nombre);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        borderRadius: size,
        border: `${Math.max(3, Math.round(size * 0.035))}px solid ${color}`,
        background: "rgba(0,0,0,0.35)",
        color,
        fontSize: tamQueEntra(texto, size * 0.66, size * 0.44, size * 0.2),
        lineHeight: 1,
      }}
    >
      {texto}
    </div>
  );
}

/** Un texto ya ajustado (uno o dos renglones), centrado. */
function TextoAjustado({
  lineas,
  tam,
  color = "white",
  alto,
  alinear = "center",
  espaciado = 0,
}: {
  lineas: string[];
  tam: number;
  color?: string;
  alto: number;
  alinear?: "center" | "flex-start";
  espaciado?: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: alinear,
        justifyContent: "flex-start",
        height: alto,
        fontSize: tam,
        lineHeight: 1.08,
        color,
        textTransform: "uppercase",
        letterSpacing: espaciado,
      }}
    >
      {lineas.map((l, i) => (
        <span key={i} style={{ display: "flex", whiteSpace: "nowrap" }}>
          {l}
        </span>
      ))}
    </div>
  );
}

export async function imagenPartido({
  formato,
  grupo,
  vista,
  partido,
  nombres = "apodos",
  tema = TEMA_BASE,
}: {
  formato: Formato;
  grupo: { nombre: string; logoUrl: string | null };
  vista: VistaPartido;
  partido: DatosPartido;
  nombres?: NombresJugador;
  tema?: Tema;
}) {
  const k = ESCALA[formato];
  const px = (n: number) => Math.round(n * k);
  const acento = tema.acento;
  const completos = nombres === "completos";
  const etiqueta = (j: JugadorPartido) => (completos && j.nombre ? j.nombre : j.apodo);
  const dosEquipos = partido.equipo2.length > 0;
  const resultado = vista === "resultado";
  const hayMarcador = resultado && partido.golesNosotros != null && partido.golesRival != null;
  const escudo = await comoDataUrl(grupo.logoUrl);
  const area = areaContenido(formato, !!escudo);
  const W = area.ancho;
  const colores: [string, string] = dosEquipos ? [acento, EQUIPO2] : [acento, "#d4d4d8"];

  // ── El título: cómo salió (la derrota, sobria) o qué es. ──
  let titulo = vista === "cancha" ? (partido.formacion ? "La formación" : "Convocados") : resultado ? "Resultado final" : "Convocados";
  let colorTitulo = acento;
  if (hayMarcador) {
    const a = partido.golesNosotros as number;
    const b = partido.golesRival as number;
    if (a === b) titulo = "Empate";
    else if (dosEquipos) titulo = `Ganó ${a > b ? partido.nosotros : partido.rival}`;
    else if (a > b) titulo = "Victoria";
    else colorTitulo = "#e4e4e7";
  }

  // ── El marcador: los dos escudos con su nombre abajo y, al medio, el resultado o "VS". ──
  const lado = Math.round(W * 0.28);
  const centro = W - lado * 2;
  const tamEscudo = px(formato === "historia" ? 150 : 132);
  const nombreLado = (texto: string) => ajustarTexto(texto, { ancho: lado, max: px(46), min: px(28), maxLineas: 2 });
  const nombre1 = nombreLado(partido.nosotros);
  const nombre2 = nombreLado(partido.rival);
  const altoNombres = Math.round(Math.max(nombre1.tam * nombre1.lineas.length, nombre2.tam * nombre2.lineas.length) * 1.08) + 4;
  const marcadorTexto = hayMarcador ? [String(partido.golesNosotros), String(partido.golesRival)] : null;
  // El tamaño de los números: el más grande que entra al medio (dos dígitos de cada lado incluidos).
  const separacionGoles = px(18);
  const tamGoles = marcadorTexto
    ? Math.min(
        px(230),
        Math.floor((centro - separacionGoles * 2) / (anchoTexto(marcadorTexto[0], 1) + anchoTexto(marcadorTexto[1], 1) + 0.311 * 0.6))
      )
    : 0;
  const gapEscudoNombre = px(16);
  const altoMarcador = Math.max(tamEscudo, tamGoles) + gapEscudoNombre + altoNombres;
  const columnaEquipo = (src: string | null, nombre: string, ajustado: typeof nombre1, color: string) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: lado, gap: gapEscudoNombre }}>
      <div style={{ display: "flex", alignItems: "center", height: Math.max(tamEscudo, tamGoles) }}>
        <Escudo src={src} nombre={nombre} size={tamEscudo} color={color} />
      </div>
      <TextoAjustado lineas={ajustado.lineas} tam={ajustado.tam} alto={altoNombres} />
    </div>
  );
  const marcador = (
    <div style={{ display: "flex", width: W, height: altoMarcador }}>
      {columnaEquipo(dosEquipos ? null : escudo, partido.nosotros, nombre1, colores[0])}
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", width: centro, height: Math.max(tamEscudo, tamGoles) }}>
        {marcadorTexto ? (
          <div style={{ display: "flex", alignItems: "center", gap: separacionGoles, fontSize: tamGoles, lineHeight: 1 }}>
            <span>{marcadorTexto[0]}</span>
            <span style={{ fontSize: Math.round(tamGoles * 0.6), color: acento }}>-</span>
            <span>{marcadorTexto[1]}</span>
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: px(96), color: acento, lineHeight: 1 }}>VS</div>
        )}
      </div>
      {columnaEquipo(null, partido.rival, nombre2, colores[1])}
    </div>
  );

  // ── Cuándo y dónde: en el resultado una línea gris; en convocados, tres datos bien visibles. ──
  const lineaFecha = [partido.dia, partido.hora ? `${partido.hora}hs` : null, partido.lugar].filter(Boolean).join(" · ");
  const fechaAjustada = ajustarTexto(lineaFecha, { ancho: W, max: px(32), min: px(22), maxLineas: 2, espaciado: 2 });
  const altoFechaLinea = Math.round(fechaAjustada.tam * 1.3 * fechaAjustada.lineas.length);
  const fechaLinea = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        height: altoFechaLinea,
        fontSize: fechaAjustada.tam,
        color: GRIS,
        letterSpacing: 2,
        textTransform: "uppercase",
        lineHeight: 1.3,
      }}
    >
      {fechaAjustada.lineas.map((l, i) => (
        <span key={i} style={{ display: "flex", whiteSpace: "nowrap" }}>
          {l}
        </span>
      ))}
    </div>
  );
  const datos = [
    { rotulo: "Día", valor: partido.dia },
    ...(partido.hora ? [{ rotulo: "Hora", valor: `${partido.hora}hs` }] : []),
    { rotulo: "Cancha", valor: partido.lugar },
  ];
  const anchoDato = Math.floor((W - px(12) * (datos.length - 1)) / datos.length);
  const tamRotulo = px(22);
  const datosAjustados = datos.map((d) => ({
    ...d,
    ...ajustarTexto(d.valor, { ancho: anchoDato - px(28), max: px(36), min: px(22), maxLineas: 2 }),
  }));
  const altoValor = Math.round(Math.max(...datosAjustados.map((d) => d.tam * d.lineas.length)) * 1.12);
  const altoRotuloDato = Math.round(tamRotulo * 1.2);
  const altoDatos = px(16) * 2 + altoRotuloDato + px(8) + altoValor + 4;
  const fichaDatos = (
    <div style={{ display: "flex", gap: px(12), width: W, height: altoDatos }}>
      {datosAjustados.map((d) => (
        <div
          key={d.rotulo}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            width: anchoDato,
            padding: `${px(16)}px ${px(14)}px`,
            gap: px(8),
            borderRadius: px(22),
            background: SUPERFICIE,
            border: `2px solid ${BORDE}`,
          }}
        >
          <span
            style={{
              display: "flex",
              alignItems: "center",
              height: altoRotuloDato,
              fontSize: tamRotulo,
              lineHeight: 1,
              color: acento,
              letterSpacing: 3,
              textTransform: "uppercase",
            }}
          >
            {d.rotulo}
          </span>
          <TextoAjustado lineas={d.lineas} tam={d.tam} alto={altoValor} />
        </div>
      ))}
    </div>
  );

  const rotuloSeccion = (texto: string, color = acento) => (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        height: Math.round(px(34) * 1.25),
        alignItems: "center",
        fontSize: px(34),
        color,
        letterSpacing: 4,
        textTransform: "uppercase",
      }}
    >
      {texto}
    </div>
  );
  const altoRotulo = Math.round(px(34) * 1.25);

  let cuerpo: ReactNode;

  if (resultado) {
    // ── Goleadores de cada lado (los goles de invitados van aparte, como nota). ──
    const goleadores = (lista: JugadorPartido[]) => lista.filter((j) => j.goles > 0).sort((a, b) => b.goles - a.goles);
    const lados = [
      { filas: goleadores(partido.equipo1), otros: partido.otros1, color: colores[0] },
      ...(dosEquipos ? [{ filas: goleadores(partido.equipo2), otros: partido.otros2, color: colores[1] }] : []),
    ];
    const hayGoles = lados.some((l) => l.filas.length > 0 || l.otros > 0);

    // El MVP (si la votación cerró): una tarjeta dorada abajo.
    const mvps = (partido.mvp ?? []).slice(0, 3);
    const altoMvp = mvps.length > 0 ? px(150) : 0;

    const gapMin = px(26);
    const tamNota = px(28);
    const altoNota = lados.some((l) => l.otros > 0) ? Math.round(tamNota * 1.4) : 0;
    const altoBarra = dosEquipos ? px(5) + px(10) : 0;
    const disponible =
      area.alto -
      altoMarcador -
      px(14) -
      altoFechaLinea -
      altoMvp -
      (hayGoles ? altoRotulo + px(12) + altoNota + altoBarra : px(40)) -
      gapMin * (mvps.length > 0 ? 3 : 2);

    // Los renglones: del tamaño ideal para abajo; si no entran, en dos columnas (un solo equipo) o "+N más".
    const altoIdeal = px(100);
    const altoMin = px(58);
    const gapFila = px(10);
    const entran = (alto: number) => Math.max(1, Math.floor((disponible + gapFila) / (alto + gapFila)));
    const maxFilas = Math.max(...lados.map((l) => l.filas.length), 0);
    const altoCon = (columnas: number) =>
      Math.min(altoIdeal, Math.floor((disponible + gapFila) / Math.max(1, Math.ceil(maxFilas / columnas))) - gapFila);
    let columnasPorLado = 1;
    if (!dosEquipos && maxFilas >= 4 && (altoCon(1) < altoMin || altoCon(2) > altoCon(1) * 1.3)) columnasPorLado = 2;
    const filasPorColumna = Math.min(Math.ceil(maxFilas / columnasPorLado), entran(altoMin));
    const altoFila = filasPorColumna > 0 ? Math.max(altoMin, Math.min(altoIdeal, Math.floor((disponible + gapFila) / filasPorColumna) - gapFila)) : altoIdeal;
    const capacidad = filasPorColumna * columnasPorLado;
    const totalColumnas = lados.length * columnasPorLado;
    const gapColumnas = px(20);
    // Un solo equipo en una columna: no todo el ancho, para que no quede un renglón larguísimo y vacío.
    const anchoColumna =
      totalColumnas === 1 ? Math.min(W, px(820)) : Math.floor((W - gapColumnas * (totalColumnas - 1)) / totalColumnas);
    const tamFoto = Math.round(altoFila * 0.74);
    const tamPelota = Math.round(altoFila * (totalColumnas > 1 ? 0.36 : 0.42));
    const fotos = await Promise.all(lados.map((l) => Promise.all(l.filas.slice(0, capacidad).map((j) => comoDataUrl(j.fotoUrl)))));

    const fila = (j: JugadorPartido, foto: string | null, color: string, i: number) => {
      const padIzq = Math.round(altoFila * 0.13);
      const padDer = Math.round(altoFila * 0.24);
      const gap = Math.round(altoFila * 0.2);
      // El lugar para el nombre y las pelotas: las pelotas toman lo que necesitan (hasta un poco más de la mitad).
      const libre = anchoColumna - padIzq - padDer - tamFoto - gap * 2 - 4;
      const g = golesComo(j.goles, tamPelota, libre, Math.round(altoFila * 0.82));
      const anchoNombre = libre - g.ancho;
      const tamMax = Math.round(altoFila * (totalColumnas > 1 ? 0.46 : 0.52));
      const tam = tamQueEntra(etiqueta(j), anchoNombre, tamMax, Math.round(tamMax * 0.72));
      return (
        <div
          key={`${j.apodo}-${i}`}
          style={{
            display: "flex",
            alignItems: "center",
            gap,
            width: anchoColumna,
            height: altoFila,
            padding: `0 ${padDer}px 0 ${padIzq}px`,
            borderRadius: Math.round(altoFila * 0.32),
            background: SUPERFICIE,
            border: `2px solid ${BORDE}`,
          }}
        >
          <Foto src={foto} apodo={j.apodo} size={tamFoto} acento={color} />
          <span style={{ display: "flex", width: anchoNombre, fontSize: tam, textTransform: "uppercase", whiteSpace: "nowrap" }}>
            {recortar(etiqueta(j), anchoNombre, tam)}
          </span>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: Math.round(tamPelota * 0.12) }}>
            {g.renglones.map((cuantas, r) => (
              <div key={r} style={{ display: "flex", alignItems: "center", gap: Math.round(tamPelota * 0.16) }}>
                <div style={{ display: "flex", width: g.tam + (cuantas - 1) * g.paso, height: g.tam, position: "relative" }}>
                  {Array.from({ length: cuantas }, (_, p) => (
                    <div key={p} style={{ display: "flex", position: "absolute", left: p * g.paso, top: 0 }}>
                      <Pelota size={g.tam} />
                    </div>
                  ))}
                </div>
                {g.numero !== null && <span style={{ fontSize: g.tamNumero, color: acento, lineHeight: 1 }}>{g.numero}</span>}
              </div>
            ))}
          </div>
        </div>
      );
    };

    const columnaGoles = (lado: (typeof lados)[number], li: number) => {
      const visibles = lado.filas.slice(0, capacidad);
      const resto = lado.filas.length - visibles.length;
      const grupos = Array.from({ length: columnasPorLado }, (_, c) => visibles.slice(c * filasPorColumna, (c + 1) * filasPorColumna));
      return (
        <div key={li} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: gapFila }}>
          {dosEquipos && <div style={{ display: "flex", width: anchoColumna, height: px(5), borderRadius: px(5), background: lado.color }} />}
          <div style={{ display: "flex", gap: gapColumnas }}>
            {grupos.map((g, gi) => (
              <div key={gi} style={{ display: "flex", flexDirection: "column", gap: gapFila }}>
                {g.map((j, i) => fila(j, fotos[li][gi * filasPorColumna + i], lado.color, gi * filasPorColumna + i))}
              </div>
            ))}
          </div>
          {lado.filas.length === 0 && lado.otros === 0 && (
            <div style={{ display: "flex", fontSize: px(28), color: GRIS, height: altoFila, alignItems: "center" }}>Sin goles</div>
          )}
          {(lado.otros > 0 || resto > 0) && (
            <div style={{ display: "flex", fontSize: tamNota, color: GRIS, height: altoNota || Math.round(tamNota * 1.4), alignItems: "center" }}>
              {[
                resto > 0 ? `+${resto} ${resto === 1 ? "goleador más" : "goleadores más"}` : null,
                lado.otros > 0
                  ? `${visibles.length > 0 ? "+" : ""}${lado.otros} ${lado.otros === 1 ? "gol de invitado" : "goles de invitados"}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
        </div>
      );
    };

    const fotosMvp = await Promise.all(mvps.map((j) => comoDataUrl(j.fotoUrl)));
    const tamFotoMvp = px(mvps.length > 1 ? 92 : 108);
    const anchoTextoMvp = W - px(68) - mvps.length * (tamFotoMvp + px(10)) + (mvps.length - 1) * px(30) - px(24);
    const nombreMvp = ajustarTexto(mvps.map(etiqueta).join(" · "), { ancho: anchoTextoMvp, max: px(60), min: px(32) });
    const tarjetaMvp =
      mvps.length > 0 ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: px(24),
            width: W,
            height: altoMvp,
            padding: `0 ${px(34)}px`,
            borderRadius: px(32),
            border: `${px(5)}px solid ${ORO}`,
            background: "rgba(251,191,36,0.10)",
          }}
        >
          <div style={{ display: "flex" }}>
            {mvps.map((j, i) => (
              // Aro dorado con el centro oscuro: sin foto, la inicial dorada se lee igual.
              <div
                key={i}
                style={{
                  display: "flex",
                  padding: px(5),
                  borderRadius: 999,
                  background: ORO,
                  marginLeft: i === 0 ? 0 : -px(30),
                }}
              >
                <div style={{ display: "flex", borderRadius: 999, background: "#17130a" }}>
                  <Foto src={fotosMvp[i]} apodo={j.apodo} size={tamFotoMvp} acento={ORO} />
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: px(4) }}>
            <span style={{ display: "flex", fontSize: px(30), color: ORO, letterSpacing: 4, textTransform: "uppercase" }}>
              {mvps.length > 1 ? "MVP compartido" : "MVP del partido"}
            </span>
            <span style={{ display: "flex", fontSize: nombreMvp.tam, textTransform: "uppercase", lineHeight: 1.05, whiteSpace: "nowrap" }}>
              {nombreMvp.lineas[0]}
            </span>
          </div>
        </div>
      ) : null;

    cuerpo = (
      <>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: px(14) }}>
          {marcador}
          {fechaLinea}
        </div>
        {hayGoles ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: px(12) }}>
            {rotuloSeccion(dosEquipos ? "Goles" : "Goleadores")}
            <div style={{ display: "flex", gap: gapColumnas, justifyContent: "center" }}>{lados.map(columnaGoles)}</div>
          </div>
        ) : (
          <div style={{ display: "flex", justifyContent: "center", fontSize: px(32), color: GRIS }}>
            Sin goles de jugadores cargados
          </div>
        )}
        {tarjetaMvp}
      </>
    );
  } else if (vista === "convocados") {
    // ── Convocados: un solo equipo en grilla de fotos; entre ellos, un equipo por columna. ──
    const gapMin = px(28);
    const disponible = area.alto - altoMarcador - px(18) - altoDatos - altoRotulo - px(14) - gapMin * 2 - (dosEquipos ? px(15) : 0);
    const alfabetico = (lista: JugadorPartido[]) => [...lista].sort((a, b) => etiqueta(a).localeCompare(etiqueta(b), "es"));

    if (!dosEquipos) {
      const lista = alfabetico([...partido.equipo1, ...partido.equipo2]);
      // La grilla con las fotos más grandes que entran: se prueba de 2 a 6 columnas.
      const gap = px(16);
      const tamNombreMax = px(completos ? 34 : 40);
      const tamNombreMin = px(24);
      const anilloDe = (foto: number) => Math.max(3, Math.round(foto * 0.045));
      // El nombre acompaña a la foto: con fotos chicas, letras más chicas.
      const tamNombreDe = (foto: number) => Math.max(tamNombreMin, Math.min(tamNombreMax, Math.round(foto * 0.4)));
      // Un renglón si entra sin achicarse mucho; si no, dos (y todos los nombres tienen lugar para dos).
      const nombreEnCelda = (j: JugadorPartido, ancho: number, tam: number) =>
        ajustarTexto(etiqueta(j), {
          ancho: ancho - 6,
          max: tam,
          min: Math.round(tam * 0.7),
          maxLineas: 2,
          unRenglonHasta: Math.round(tam * 0.78),
        });
      const renglonesNombre = (ancho: number, tam: number) => (lista.some((j) => nombreEnCelda(j, ancho, tam).lineas.length > 1) ? 2 : 1);
      const altoCeldaPara = (foto: number, ancho: number) => {
        const tam = tamNombreDe(foto);
        return foto + anilloDe(foto) * 2 + px(8) + Math.round(tam * 1.15) * renglonesNombre(ancho, tam);
      };
      // La grilla con las fotos más grandes que entran: se prueba de 2 a 6 columnas.
      let mejor = { columnas: 3, foto: 0, filas: 1, mostrar: lista.length };
      for (let columnas = 2; columnas <= 6; columnas++) {
        const filas = Math.max(1, Math.ceil(lista.length / columnas));
        const anchoCelda = (W - gap * (columnas - 1)) / columnas;
        const altoCelda = (disponible - gap * (filas - 1)) / filas;
        for (let foto = Math.floor(Math.min(anchoCelda * 0.72, px(190))); foto > mejor.foto; foto -= 2) {
          if (altoCeldaPara(foto, anchoCelda) <= altoCelda) {
            mejor = { columnas, foto, filas, mostrar: lista.length };
            break;
          }
        }
      }
      // Demasiados para el lugar (fotos muy chicas): se muestran los que entran con una foto razonable.
      const fotoMin = px(64);
      if (mejor.foto < fotoMin) {
        const columnas = 6;
        const altoCelda = altoCeldaPara(fotoMin, (W - gap * 5) / 6);
        const filas = Math.max(1, Math.floor((disponible - px(40) + gap) / (altoCelda + gap)));
        mejor = { columnas, foto: fotoMin, filas, mostrar: Math.min(lista.length, columnas * filas - 1) };
      }
      const tamNombre = tamNombreDe(mejor.foto);
      const visibles = lista.slice(0, mejor.mostrar);
      const resto = lista.length - visibles.length;
      const anchoCelda = Math.floor((W - gap * (mejor.columnas - 1)) / mejor.columnas);
      const fotos = await Promise.all(visibles.map((j) => comoDataUrl(j.fotoUrl)));
      const filas = Array.from({ length: Math.ceil(visibles.length / mejor.columnas) }, (_, f) =>
        visibles.slice(f * mejor.columnas, (f + 1) * mejor.columnas)
      );
      const anillo = anilloDe(mejor.foto);
      cuerpo = (
        <>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: px(18) }}>
            {marcador}
            {fichaDatos}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: px(14) }}>
            {rotuloSeccion(`${lista.length} convocados`)}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap }}>
              {filas.map((f, fi) => (
                <div key={fi} style={{ display: "flex", gap, justifyContent: "center" }}>
                  {f.map((j, i) => {
                    const nombre = nombreEnCelda(j, anchoCelda, tamNombre);
                    return (
                      <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: anchoCelda, gap: px(8) }}>
                        <div style={{ display: "flex", padding: anillo, borderRadius: 999, background: acento }}>
                          <div style={{ display: "flex", borderRadius: 999, background: "#0b0c0f" }}>
                            <Foto src={fotos[fi * mejor.columnas + i]} apodo={j.apodo} size={mejor.foto} acento={acento} />
                          </div>
                        </div>
                        <TextoAjustado lineas={nombre.lineas} tam={nombre.tam} alto={Math.round(tamNombre * 1.15) * nombre.lineas.length} />
                      </div>
                    );
                  })}
                </div>
              ))}
              {resto > 0 && <div style={{ display: "flex", fontSize: px(30), color: GRIS }}>+{resto} más</div>}
            </div>
          </div>
        </>
      );
    } else {
      // Entre ellos: un equipo por columna, con el nombre arriba en su color.
      const equipos = [
        { lista: alfabetico(partido.equipo1), color: colores[0] },
        { lista: alfabetico(partido.equipo2), color: colores[1] },
      ];
      const gapColumnas = px(24);
      const anchoColumna = Math.floor((W - gapColumnas) / 2);
      const gapFila = px(10);
      const maxFilas = Math.max(...equipos.map((e) => e.lista.length));
      const entran = Math.max(1, Math.floor((disponible + gapFila) / (px(60) + gapFila)));
      const filasVisibles = Math.min(maxFilas, entran);
      const altoFila = Math.max(px(60), Math.min(px(96), Math.floor((disponible + gapFila) / Math.max(1, filasVisibles)) - gapFila));
      const fotos = await Promise.all(equipos.map((e) => Promise.all(e.lista.slice(0, filasVisibles).map((j) => comoDataUrl(j.fotoUrl)))));
      cuerpo = (
        <>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: px(18) }}>
            {marcador}
            {fichaDatos}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: px(14) }}>
            {rotuloSeccion("Equipos")}
            <div style={{ display: "flex", gap: gapColumnas }}>
              {equipos.map((e, ei) => {
                const visibles = e.lista.slice(0, filasVisibles);
                const resto = e.lista.length - visibles.length;
                return (
                  <div key={ei} style={{ display: "flex", flexDirection: "column", gap: gapFila, width: anchoColumna }}>
                    <div style={{ display: "flex", width: anchoColumna, height: px(5), borderRadius: px(5), background: e.color }} />
                    {visibles.map((j, i) => {
                      const tamFoto = Math.round(altoFila * 0.72);
                      const anchoNombre = anchoColumna - tamFoto - Math.round(altoFila * 0.5);
                      const tam = tamQueEntra(etiqueta(j), anchoNombre, Math.round(altoFila * 0.48), Math.round(altoFila * 0.34));
                      return (
                        <div
                          key={i}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: Math.round(altoFila * 0.2),
                            height: altoFila,
                            padding: `0 ${Math.round(altoFila * 0.15)}px`,
                            borderRadius: Math.round(altoFila * 0.3),
                            background: SUPERFICIE,
                            border: `2px solid ${BORDE}`,
                          }}
                        >
                          <Foto src={fotos[ei][i]} apodo={j.apodo} size={tamFoto} acento={e.color} />
                          <span style={{ display: "flex", fontSize: tam, textTransform: "uppercase", whiteSpace: "nowrap" }}>
                            {recortar(etiqueta(j), anchoNombre, tam)}
                          </span>
                        </div>
                      );
                    })}
                    {resto > 0 && (
                      <div style={{ display: "flex", justifyContent: "center", fontSize: px(28), color: GRIS }}>+{resto} más</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      );
    }
  } else {
    // ── La cancha: los convocados ubicados (la formación guardada, o una armada sola). ──
    const alfabetico = (lista: JugadorPartido[]) => [...lista].sort((a, b) => a.apodo.localeCompare(b.apodo, "es"));
    const aCancha = async (lista: JugadorPartido[]) =>
      Promise.all(
        alfabetico(lista).map(async (j) => ({ id: j.id, etiqueta: etiqueta(j), apodo: j.apodo, foto: await comoDataUrl(j.fotoUrl) }))
      );
    const equipos: EquipoEnCancha[] = dosEquipos
      ? [
          { nombre: partido.nosotros, color: colores[0], jugadores: await aCancha(partido.equipo1) },
          { nombre: partido.rival, color: colores[1], jugadores: await aCancha(partido.equipo2) },
        ]
      : [{ nombre: partido.nosotros, color: acento, jugadores: await aCancha(partido.equipo1) }];
    const enfrentamiento = ajustarTexto(`${partido.nosotros} vs ${partido.rival}`, { ancho: W, max: px(60), min: px(32), espaciado: 1 });
    const altoArriba = dosEquipos ? 0 : Math.round(enfrentamiento.tam * 1.2);
    const encabezadoCancha = dosEquipos ? null : (
      <div style={{ display: "flex", alignItems: "center", height: altoArriba, fontSize: enfrentamiento.tam, textTransform: "uppercase", letterSpacing: 1 }}>
        {enfrentamiento.lineas[0]}
      </div>
    );
    // El banco: los que no están en la formación (o sobran), con foto, abajo de la cancha.
    const afuera = suplentesEnCancha(equipos, partido.formacion ?? null);
    const fotoBanco = px(64);
    const fichaBanco = medidasFicha(fotoBanco);
    const gapBanco = px(10);
    const porFila = Math.max(1, Math.floor((W + gapBanco) / (fichaBanco.ancho + gapBanco)));
    const filasBanco = Math.min(2, Math.ceil(afuera.length / porFila));
    const lugaresBanco = porFila * filasBanco;
    // Si no entran todos, el último lugar dice cuántos más hay.
    const enBanco = afuera.length > lugaresBanco ? afuera.slice(0, lugaresBanco - 1) : afuera;
    const sobranBanco = afuera.length - enBanco.length;
    const suplentes = afuera.length > 0;
    const altoSuplentes = suplentes ? altoRotulo + px(8) + filasBanco * fichaBanco.alto + (filasBanco - 1) * gapBanco : 0;
    const gapMin = px(24);
    const altoCancha = Math.min(Math.round(W * 1.5), area.alto - altoArriba - altoFechaLinea - altoSuplentes - gapMin * (2 + (suplentes ? 1 : 0)));
    const anchoCancha = W;
    const dibujoCancha = CanchaAfiche({
      equipos,
      formacion: partido.formacion ?? null,
      ancho: anchoCancha,
      alto: altoCancha,
    });
    cuerpo = (
      <>
        {encabezadoCancha}
        {fechaLinea}
        {dibujoCancha}
        {suplentes ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: px(8), height: altoSuplentes }}>
            {rotuloSeccion("Suplentes", GRIS)}
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: gapBanco, width: W }}>
              {enBanco.map((sup, i) => (
                <FichaJugador key={i} jugador={sup.jugador} color={equipos[sup.equipo - 1]?.color ?? acento} foto={fotoBanco} />
              ))}
              {sobranBanco > 0 && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: fichaBanco.ancho,
                    height: fotoBanco + fichaBanco.anillo * 2,
                    fontSize: px(34),
                    color: GRIS,
                  }}
                >
                  +{sobranBanco}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return new ImageResponse(
    await Lienzo({
      formato,
      tema,
      encabezado: { grupoNombre: grupo.nombre, grupoLogoUrl: grupo.logoUrl, titulo, color: colorTitulo },
      children: (
        // Exactamente el alto que queda: los bloques se reparten el aire que sobra.
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-around",
            width: W,
            height: area.alto,
            overflow: "hidden",
          }}
        >
          {bloques(cuerpo)}
        </div>
      ),
    }),
    { ...TAMANIOS[formato], fonts: await fuentesAfiche() }
  );
}
