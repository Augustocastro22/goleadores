import { ImageResponse } from "next/og";
import { comoDataUrl, fuentesAfiche, TAMANIOS, type Formato } from "./imagenes";
import type { Carta } from "@/lib/carta";
import { COLORES } from "@/components/carta/colores";
import { C, alfa } from "@/components/resumen/paleta";

/*
 * La carta de jugador para compartir (/api/compartir?que=carta): la misma de
 * la pantalla, grande y centrada sobre la noche, con el color de su nivel.
 * La forma se dibuja con un SVG atrás (el dibujante no corta con clip-path).
 * Sin propiedades en undefined: el dibujante se rompe con ellas.
 */

/** Las esquinas de arriba cortadas y la punta abajo, como en la pantalla. */
function puntos(ancho: number, alto: number) {
  return [
    [0, 0.07 * alto],
    [0.09 * ancho, 0],
    [0.91 * ancho, 0],
    [ancho, 0.07 * alto],
    [ancho, 0.85 * alto],
    [0.5 * ancho, alto],
    [0, 0.85 * alto],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(" ");
}

export async function imagenCarta({
  formato,
  carta,
  apodo,
  fotoUrl,
  grupo,
}: {
  formato: Formato;
  carta: Carta;
  apodo: string;
  fotoUrl: string | null;
  grupo: string;
}) {
  const historia = formato === "historia";
  const c = COLORES[carta.nivel ?? "sin"];
  const ancho = historia ? 680 : 560;
  const alto = Math.round(ancho / 0.7);
  const u = ancho / 100; // 1 "cqw" de la carta de la pantalla
  const borde = 1.8 * u;
  const foto = await comoDataUrl(fotoUrl);
  const nombre = apodo.toUpperCase();

  const cartaJsx = (
    <div style={{ display: "flex", position: "relative", width: ancho, height: alto }}>
      <svg width={ancho} height={alto} style={{ position: "absolute", top: 0, left: 0 }}>
        <polygon points={puntos(ancho, alto)} fill={c.borde} />
        <polygon
          points={puntos(ancho - 2 * borde, alto - 2 * borde)}
          fill={c.fondo}
          transform={`translate(${borde} ${borde})`}
        />
      </svg>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          position: "absolute",
          top: borde + 8 * u,
          left: borde + 8 * u,
          right: borde + 8 * u,
          color: c.tinta,
        }}
      >
        <div style={{ display: "flex" }}>
          <div style={{ display: "flex", flexDirection: "column", width: 26 * u, marginRight: 4 * u }}>
            <div style={{ display: "flex", fontSize: 24 * u, lineHeight: 0.85 }}>{String(carta.media ?? "–")}</div>
            <div style={{ display: "flex", fontSize: 4.4 * u, letterSpacing: 2, marginTop: 2.5 * u, textTransform: "uppercase" }}>
              {grupo}
            </div>
            <div style={{ display: "flex", fontSize: 4.4 * u, letterSpacing: 2, marginTop: 0.5 * u }}>{String(carta.anio)}</div>
          </div>
          <div
            style={{
              display: "flex",
              flex: 1,
              height: 50 * u,
              borderRadius: 3 * u,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
              background: c.foto,
            }}
          >
            {foto ? (
              // eslint-disable-next-line @next/next/no-img-element -- ImageResponse no usa next/image
              <img src={foto} alt="" width={ancho - 2 * borde - 16 * u - 30 * u} height={50 * u} style={{ objectFit: "cover" }} />
            ) : (
              <div style={{ display: "flex", fontSize: 20 * u, opacity: 0.6 }}>{nombre.charAt(0)}</div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "center", fontSize: (nombre.length > 9 ? 11 : 13.5) * u, marginTop: 4 * u, lineHeight: 1 }}>
          {nombre}
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            marginTop: 3 * u,
            paddingTop: 3 * u,
            borderTop: `${0.6 * u}px solid ${alfa(c.tinta, 0.2)}`,
          }}
        >
          {carta.atributos.map((a) => (
            <div key={a.clave} style={{ display: "flex", alignItems: "flex-end", width: "50%", marginBottom: 1.5 * u }}>
              <div style={{ display: "flex", fontSize: 9 * u, lineHeight: 1.1, width: 13 * u }}>{a.valor === null ? "–" : String(a.valor)}</div>
              <div style={{ display: "flex", fontSize: 5 * u, letterSpacing: 2, marginBottom: 0.8 * u }}>{a.clave}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: historia ? "space-between" : "center",
        width: "100%",
        height: "100%",
        padding: historia ? "270px 70px" : 40,
        fontFamily: "Anton",
        color: "white",
        background: `radial-gradient(circle at 50% 46%, ${alfa(c.fondo, 0.22)}, transparent 62%), ${C.noche}`,
      }}
    >
      {historia && <div style={{ display: "flex", fontSize: 40, letterSpacing: 6, color: c.fondo }}>{`MI CARTA ${carta.anio}`}</div>}
      {cartaJsx}
      <div style={{ display: "flex", fontSize: historia ? 36 : 26, color: C.verde, marginTop: historia ? 0 : 16 }}>goleadores.ar</div>
    </div>,
    { ...TAMANIOS[formato], fonts: await fuentesAfiche() }
  );
}
