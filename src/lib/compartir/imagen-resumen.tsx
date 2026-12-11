import { ImageResponse } from "next/og";
import { comoDataUrl, fuentesAfiche, TAMANIOS, type Formato } from "./imagenes";
import {
  numerosDelCierre,
  TITULO_PREMIO,
  type PersonaResumen,
  type PremioResumen,
  type ResumenGrupo,
  type ResumenPersonal,
} from "@/lib/resumen";
import { C, alfa } from "@/components/resumen/paleta";

/*
 * Las imágenes para compartir del resumen de temporada (las piden las
 * tarjetas del final, ver /api/compartir): la carta dorada de la persona y el
 * afiche de premios del grupo. Con los mismos colores que las historias.
 * En historia el contenido queda a 270 px de arriba y de abajo (Instagram
 * tapa ahí el perfil y la barra de responder).
 */

const FOIL =
  "linear-gradient(140deg, #fbe39a 0%, #e2a530 35%, #fbe7a8 55%, #c98a1f 100%)";
const GRIS = "rgba(255,255,255,0.55)";

/** La foto (o la inicial) de alguien, ya como data URL. */
async function fotos(personas: PersonaResumen[]) {
  const urls = await Promise.all(personas.map((p) => comoDataUrl(p.fotoUrl)));
  return new Map(personas.map((p, i) => [p.id, urls[i]]));
}

function Cara({
  persona,
  src,
  ancho,
  alto = ancho,
  radio = ancho,
  borde,
  fondo = "#2a2a2a",
  tinta = C.oro,
}: {
  persona: PersonaResumen;
  src: string | null | undefined;
  ancho: number;
  alto?: number;
  radio?: number;
  borde?: string;
  fondo?: string;
  tinta?: string;
}) {
  // Sin propiedades en undefined: el dibujante de imágenes se rompe con ellas.
  const marco = {
    width: ancho,
    height: alto,
    borderRadius: radio,
    ...(borde ? { border: `6px solid ${borde}` } : {}),
  };
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- ImageResponse no usa next/image
      <img
        src={src}
        width={ancho}
        height={alto}
        alt=""
        style={{ ...marco, objectFit: "cover" }}
      />
    );
  }
  return (
    <div
      style={{
        ...marco,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: fondo,
        color: tinta,
        fontSize: Math.min(ancho, alto) * 0.5,
      }}
    >
      {persona.apodo.charAt(0).toUpperCase()}
    </div>
  );
}

function Estadistica({
  etiqueta,
  valor,
  tam,
}: {
  etiqueta: string;
  valor: string;
  tam: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: "33.33%",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: valor.length > 6 ? tam * 0.62 : tam,
          color: C.oro,
          lineHeight: 1.1,
        }}
      >
        {valor}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: tam * 0.32,
          color: GRIS,
          letterSpacing: 3,
          textTransform: "uppercase",
        }}
      >
        {etiqueta}
      </div>
    </div>
  );
}

/** La carta dorada: foto, apodo y seis números del año. */
export async function imagenResumenPersonal({
  formato,
  r,
}: {
  formato: Formato;
  r: ResumenPersonal;
}) {
  const historia = formato === "historia";
  const foto = (await fotos([r.yo])).get(r.yo.id);
  // Como en la tarjeta de cierre: uno o dos grupos por nombre; más, cuántos.
  const grupos = r.grupos.length > 2 ? `${r.grupos.length} grupos` : r.grupos.map((g) => g.nombre).join(" · ");
  const stats = numerosDelCierre(r);

  const contenido = historia ? (
    // Vertical: la carta entera, como en la última historia.
    <div
      style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 34,
          letterSpacing: 8,
          color: C.oro,
          textTransform: "uppercase",
        }}
      >
        Mi {r.anio} en Goleadores
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 40,
          width: 800,
          padding: 22,
          borderRadius: 52,
          background: FOIL,
          boxShadow: "0 40px 90px -30px rgba(0,0,0,0.9)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            padding: 38,
            borderRadius: 36,
            background: "#121212",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 84,
                color: C.oro,
                lineHeight: 1,
              }}
            >
              {r.anio}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 26,
                color: GRIS,
                letterSpacing: 4,
                textTransform: "uppercase",
                maxWidth: 420,
              }}
            >
              {grupos}
            </div>
          </div>
          <div style={{ display: "flex", marginTop: 28 }}>
            <Cara
              persona={r.yo}
              src={foto}
              ancho={680}
              alto={560}
              radio={26}
              borde={C.oro}
            />
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              marginTop: 22,
              fontSize: 130,
              color: "white",
              lineHeight: 1,
              textTransform: "uppercase",
            }}
          >
            {r.yo.apodo}
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              marginTop: 26,
              paddingTop: 28,
              rowGap: 26,
              borderTop: "2px solid rgba(255,255,255,0.15)",
            }}
          >
            {stats.map(([et, valor]) => (
              <Estadistica key={et} etiqueta={et} valor={valor} tam={76} />
            ))}
          </div>
        </div>
      </div>
    </div>
  ) : (
    // Cuadrado: la foto a la izquierda y los números a la derecha, adentro del mismo marco dorado.
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        padding: 18,
        borderRadius: 52,
        background: FOIL,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          padding: 44,
          borderRadius: 38,
          background: "#121212",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 30,
              letterSpacing: 7,
              color: C.oro,
              textTransform: "uppercase",
            }}
          >
            Mi {r.anio} en Goleadores
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 24,
              color: GRIS,
              letterSpacing: 4,
              textTransform: "uppercase",
              maxWidth: 380,
            }}
          >
            {grupos}
          </div>
        </div>
        <div style={{ display: "flex", flex: 1, marginTop: 34 }}>
          <Cara
            persona={r.yo}
            src={foto}
            ancho={400}
            alto={520}
            radio={24}
            borde={C.oro}
          />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              flex: 1,
              marginLeft: 40,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div
                style={{
                  display: "flex",
                  fontSize: 92,
                  color: C.oro,
                  lineHeight: 1,
                }}
              >
                {r.anio}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: r.yo.apodo.length > 8 ? 84 : 110,
                  color: "white",
                  lineHeight: 1.05,
                  textTransform: "uppercase",
                }}
              >
                {r.yo.apodo}
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", rowGap: 22 }}>
              {stats.map(([et, valor]) => (
                <div key={et} style={{ display: "flex", width: "50%" }}>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <div
                      style={{
                        display: "flex",
                        fontSize: valor.length > 6 ? 44 : 64,
                        color: C.oro,
                        lineHeight: 1.1,
                      }}
                    >
                      {valor}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        fontSize: 22,
                        color: GRIS,
                        letterSpacing: 3,
                        textTransform: "uppercase",
                      }}
                    >
                      {et}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            marginTop: 26,
            fontSize: 28,
            color: C.verde,
          }}
        >
          goleadores.ar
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
        background: `radial-gradient(circle at 50% 46%, ${alfa(C.oro, 0.2)}, transparent 62%), ${C.negro}`,
      }}
    >
      {contenido}
      {historia && (
        <div style={{ display: "flex", fontSize: 36, color: C.verde }}>
          goleadores.ar
        </div>
      )}
    </div>,
    { ...TAMANIOS[formato], fonts: await fuentesAfiche() },
  );
}

/** Uno o dos (encimados) de un premio. */
function CarasPremio({
  premio,
  fotos: srcs,
  tam,
}: {
  premio: PremioResumen;
  fotos: Map<string, string | null>;
  tam: number;
}) {
  return (
    <div style={{ display: "flex", width: tam * 1.65, flexShrink: 0 }}>
      {premio.personas.slice(0, 2).map((p, i) => (
        <div
          key={p.id}
          style={{
            display: "flex",
            marginLeft: i > 0 ? -tam * 0.35 : 0,
            borderRadius: tam,
            border: `4px solid ${C.blanco}`,
          }}
        >
          <Cara
            persona={p}
            src={srcs.get(p.id)}
            ancho={tam}
            fondo={C.pasto}
            tinta={C.verde}
          />
        </div>
      ))}
    </div>
  );
}

/** El afiche de premios del grupo, para mandar al grupo. */
export async function imagenResumenGrupo({
  formato,
  r,
}: {
  formato: Formato;
  r: ResumenGrupo;
}) {
  const historia = formato === "historia";
  const premios = [...r.losQueMas, ...r.losQueMenos];
  const personas = [
    ...new Map(
      premios.flatMap((p) => p.personas).map((p) => [p.id, p]),
    ).values(),
  ];
  const [srcs, escudo] = await Promise.all([
    fotos(personas),
    comoDataUrl(r.grupo.logoUrl),
  ]);
  const tamCara = historia ? 84 : 58;
  const tamNombre = historia ? 50 : 36;
  const linea = `1px solid ${alfa(C.pasto, 0.15)}`;
  const resumenNumeros = `${r.partidos} partidos · ${r.goles} goles${r.externos > 0 ? ` · ${r.ganados}G ${r.empatados}E ${r.perdidos}P` : ""}`;

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        width: "100%",
        height: "100%",
        padding: historia ? "270px 70px" : 40,
        fontFamily: "Anton",
        background: `radial-gradient(ellipse 90% 55% at 50% -8%, ${alfa(C.verde, 0.22)}, transparent 70%), ${C.pasto}`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          padding: historia ? 56 : 40,
          borderRadius: historia ? 48 : 40,
          background: C.blanco,
          color: C.pasto,
          boxShadow: "0 40px 90px -30px rgba(0,0,0,0.8)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          {escudo ? (
            // eslint-disable-next-line @next/next/no-img-element -- ImageResponse no usa next/image
            <img
              src={escudo}
              width={historia ? 150 : 104}
              height={historia ? 150 : 104}
              alt=""
              style={{ objectFit: "contain" }}
            />
          ) : (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: historia ? 150 : 104,
                height: historia ? 150 : 104,
                borderRadius: 200,
                background: C.verde,
                color: C.verdeTinta,
                fontSize: historia ? 72 : 50,
              }}
            >
              {r.grupo.nombre.charAt(0).toUpperCase()}
            </div>
          )}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginLeft: historia ? 30 : 24,
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: historia ? 30 : 24,
                letterSpacing: 6,
                opacity: 0.6,
                textTransform: "uppercase",
              }}
            >
              {r.grupo.nombre}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: historia ? 112 : 80,
                lineHeight: 1,
                textTransform: "uppercase",
              }}
            >
              Premios {r.anio}
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: historia ? 40 : 26,
            borderTop: linea,
            borderBottom: linea,
          }}
        >
          {premios.map((premio, i) => (
            <div
              key={premio.clave}
              style={{
                display: "flex",
                alignItems: "center",
                padding: historia ? "20px 0" : "10px 0",
                ...(i > 0 ? { borderTop: linea } : {}),
              }}
            >
              <CarasPremio premio={premio} fotos={srcs} tam={tamCara} />
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  marginLeft: historia ? 24 : 18,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    fontSize: historia ? 24 : 18,
                    letterSpacing: 4,
                    textTransform: "uppercase",
                    color: r.losQueMenos.includes(premio)
                      ? C.rojoTinta
                      : alfa(C.pasto, 0.6),
                  }}
                >
                  {TITULO_PREMIO[premio.clave]} · {premio.valor}
                </div>
                <div
                  style={{
                    display: "flex",
                    fontSize:
                      premio.personas.length > 1 ? tamNombre * 0.82 : tamNombre,
                    lineHeight: 1.1,
                    textTransform: "uppercase",
                  }}
                >
                  {premio.personas.map((p) => p.apodo).join(" y ")}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginTop: historia ? 28 : 18,
            fontSize: historia ? 26 : 20,
            letterSpacing: 4,
            opacity: 0.6,
            textTransform: "uppercase",
          }}
        >
          <div style={{ display: "flex" }}>{resumenNumeros}</div>
          {!historia && <div style={{ display: "flex" }}>goleadores.ar</div>}
        </div>
      </div>
      {historia && (
        // El afiche va centrado; la firma, abajo, adentro de la zona que no tapa Instagram.
        <div style={{ display: "flex", position: "absolute", bottom: 280, left: 0, right: 0, justifyContent: "center", fontSize: 36, color: C.verde }}>
          goleadores.ar
        </div>
      )}
    </div>,
    { ...TAMANIOS[formato], fonts: await fuentesAfiche() },
  );
}
