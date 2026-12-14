import type { ReactNode } from "react";
import { armarSlots, FORMACIONES_PRESET, futbolPara, parseFormacion, repartir, type Equipo, type Slot } from "@/lib/cancha";
import type { FormacionGuardada } from "@/lib/formacion";
import { Foto } from "./imagenes";
import { recortar } from "./medidas";

/*
 * La cancha para las imágenes para compartir (ImageResponse de next/og): las
 * franjas de pasto, las líneas de cal hechas con cajas con borde (sin SVG, que
 * ImageResponse dibuja a medias) y los jugadores con foto y nombre. Con dos
 * equipos, cada uno en su mitad (el segundo arriba). Si el admin guardó la
 * formación en La cancha, va esa; si no, se arma sola con la más común.
 * El tamaño de las fotos sale de cuánto lugar hay entre jugador y jugador:
 * nunca se pisan.
 */

export interface JugadorEnCancha {
  id?: string;
  etiqueta: string;
  apodo: string;
  foto: string | null;
}

export interface EquipoEnCancha {
  nombre: string;
  color: string;
  jugadores: JugadorEnCancha[];
}

/** Uno que no entró en la cancha: va al banco. */
export interface Suplente {
  jugador: JugadorEnCancha;
  equipo: Equipo;
}

interface Ubicado {
  jugador: JugadorEnCancha;
  equipo: Equipo;
  /** En % de la cancha. */
  x: number;
  y: number;
}

const CAL = "rgba(255,255,255,0.72)";
/** El ancho de cada jugador (foto con el nombre abajo), en fotos: el nombre puede ser más ancho que la foto. */
const ANCHO_FICHA = 1.9;

/**
 * Con dos equipos, cada uno ocupa de su arco a cerca de la mitad: las líneas
 * se separan un poco más que en la app (en la imagen cada jugador lleva su
 * nombre abajo y necesita más lugar).
 */
function estirarMitad(y: number): number {
  const abajo = y >= 50;
  const d = abajo ? y : 100 - y; // de 50 (mitad) a 100 (arco)
  // Los de campo, de 61-77 a 57-82 (las líneas quedan parejas); el arquero, de 90 a 95.
  const estirado = d <= 77 ? 57 + ((d - 61) * 25) / 16 : d + 5;
  const final = Math.max(55, Math.min(96, estirado));
  return abajo ? final : 100 - final;
}

/** Dónde va cada uno: la formación guardada (con invitados y posiciones movidas a mano) o una armada sola. */
function ubicar(equipos: EquipoEnCancha[], formacion: FormacionGuardada | null): { ubicados: Ubicado[]; afuera: Suplente[] } {
  const dos = equipos.length === 2;
  const mitadDe = (equipo: Equipo) => (dos ? (equipo === 1 ? "abajo" : "arriba") : "completa");
  const ubicados: Ubicado[] = [];
  const afuera: Suplente[] = [];
  const lineasGuardadas = formacion ? parseFormacion(formacion.formacion) : null;

  equipos.forEach((e, i) => {
    const equipo = (i + 1) as Equipo;
    if (formacion && lineasGuardadas) {
      const slots = armarSlots(lineasGuardadas, equipo, mitadDe(equipo));
      const puestos = new Set<string>();
      for (const s of slots) {
        const lugar = formacion.lugares[s.id];
        if (!lugar) continue;
        const pos = formacion.posiciones[s.id] ?? { x: s.xPct, y: s.yPct };
        let jugador: JugadorEnCancha | undefined;
        if ("jugador" in lugar) {
          jugador = e.jugadores.find((j) => j.id === lugar.jugador);
          if (jugador) puestos.add(lugar.jugador);
        } else jugador = { etiqueta: lugar.invitado, apodo: lugar.invitado, foto: null };
        if (jugador) ubicados.push({ jugador, equipo, x: pos.x, y: dos ? estirarMitad(pos.y) : pos.y });
      }
      afuera.push(...e.jugadores.filter((j) => !j.id || !puestos.has(j.id)).map((jugador) => ({ jugador, equipo })));
      return;
    }
    // Sin formación guardada: la más común para esa cantidad, en orden.
    const futbol = futbolPara(Math.max(...equipos.map((x) => x.jugadores.length)));
    const lineas = parseFormacion(FORMACIONES_PRESET[futbol][0])!;
    const slots: Slot[] = armarSlots(lineas, equipo, mitadDe(equipo));
    const asign = repartir(
      e.jugadores.map((_, k) => String(k)),
      slots
    );
    for (const s of slots) {
      const k = asign[s.id];
      if (k !== undefined) ubicados.push({ jugador: e.jugadores[Number(k)], equipo, x: s.xPct, y: dos ? estirarMitad(s.yPct) : s.yPct });
    }
    afuera.push(...e.jugadores.slice(slots.length).map((jugador) => ({ jugador, equipo })));
  });
  return { ubicados, afuera };
}

/** Las medidas de la ficha de un jugador (foto con aro y el nombre apoyado abajo) para un tamaño de foto. */
export function medidasFicha(foto: number) {
  const anillo = Math.max(4, Math.round(foto * 0.07));
  const tamNombre = Math.max(18, Math.min(32, Math.round(foto * 0.34)));
  const solape = Math.round(tamNombre * 0.45);
  const radio = foto / 2 + anillo;
  return {
    anillo,
    tamNombre,
    solape,
    radio,
    ancho: Math.round(foto * ANCHO_FICHA),
    alto: Math.round(radio * 2 + tamNombre * 1.25 + 4 - solape),
  };
}

/**
 * El centro de la foto de cada uno, en px. El alto se reparte dejando lugar
 * arriba y abajo para la ficha entera, así el arquero no se sale ni se
 * encima con la defensa; a lo ancho se abren un poco (en la imagen sobra).
 */
function centros(ubicados: Ubicado[], ancho: number, alto: number, foto: number) {
  const f = medidasFicha(foto);
  const arriba = f.radio + 8;
  const abajo = f.alto - f.radio + 8;
  const lado = f.ancho / 2 + 4;
  return ubicados.map((u) => ({
    x: Math.max(lado, Math.min(ancho - lado, ((50 + (u.x - 50) * 1.2) / 100) * ancho)),
    y: arriba + (u.y / 100) * (alto - arriba - abajo),
  }));
}

/** La foto más grande con la que ningún jugador pisa a otro. */
function tamFicha(ubicados: Ubicado[], ancho: number, alto: number): number {
  const max = Math.round(Math.min(ancho * 0.13, 120));
  const min = 40;
  for (let foto = max; foto > min; foto -= 2) {
    const f = medidasFicha(foto);
    const c = centros(ubicados, ancho, alto, foto);
    const choca = c.some((a, i) => c.some((b, j) => j > i && Math.abs(a.x - b.x) < f.ancho + 4 && Math.abs(a.y - b.y) < f.alto + 4));
    if (!choca) return foto;
  }
  return min;
}

/** Los que no entran en la cancha (no están en la formación, o sobran): van al banco, abajo. */
export function suplentesEnCancha(equipos: EquipoEnCancha[], formacion: FormacionGuardada | null): Suplente[] {
  return ubicar(equipos, formacion).afuera;
}

/** Un jugador: la foto con un aro del color del equipo y el nombre apoyado abajo. En la cancha y en el banco. */
export function FichaJugador({ jugador, color, foto }: { jugador: JugadorEnCancha; color: string; foto: number }) {
  const { anillo, tamNombre, solape, ancho } = medidasFicha(foto);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: ancho }}>
      <div style={{ display: "flex", padding: anillo, borderRadius: 999, background: color }}>
        {jugador.foto ? (
          <Foto src={jugador.foto} apodo={jugador.apodo} size={foto} acento={color} />
        ) : (
          // Sin foto: la inicial en el color del equipo sobre fondo oscuro.
          <div
            style={{
              display: "flex",
              width: foto,
              height: foto,
              borderRadius: foto,
              alignItems: "center",
              justifyContent: "center",
              background: "#0f2a1f",
              color,
              fontSize: foto * 0.5,
            }}
          >
            {jugador.apodo.charAt(0).toUpperCase()}
          </div>
        )}
      </div>
      {/* El nombre se apoya sobre el borde de abajo de la foto: la ficha ocupa menos alto. */}
      <div
        style={{
          display: "flex",
          marginTop: -solape,
          padding: `0 ${Math.round(tamNombre * 0.45)}px`,
          borderRadius: Math.round(tamNombre * 0.4),
          background: "rgba(8,9,12,0.88)",
          border: `2px solid ${color}`,
          fontSize: tamNombre,
          lineHeight: 1.25,
          textTransform: "uppercase",
          whiteSpace: "nowrap",
        }}
      >
        {recortar(jugador.etiqueta, ancho - tamNombre, tamNombre)}
      </div>
    </div>
  );
}

function Linea(props: { left: number; top: number; width: number; height: number; radius?: number; sinArriba?: boolean; sinAbajo?: boolean }) {
  return (
    <div
      style={{
        position: "absolute",
        display: "flex",
        left: props.left,
        top: props.top,
        width: props.width,
        height: props.height,
        border: `4px solid ${CAL}`,
        borderTopWidth: props.sinArriba ? 0 : 4,
        borderBottomWidth: props.sinAbajo ? 0 : 4,
        borderRadius: props.radius ?? 0,
      }}
    />
  );
}

/** La cancha dibujada con los que juegan (los de afuera van al banco: suplentesEnCancha). */
export function CanchaAfiche({
  equipos,
  formacion,
  ancho,
  alto,
}: {
  equipos: EquipoEnCancha[];
  formacion: FormacionGuardada | null;
  ancho: number;
  alto: number;
}): ReactNode {
  const { ubicados } = ubicar(equipos, formacion);
  const foto = tamFicha(ubicados, ancho, alto);
  const { radio, ancho: anchoFicha } = medidasFicha(foto);
  const lugares = centros(ubicados, ancho, alto, foto);
  const franjas = 12;
  const m = Math.round(ancho * 0.04);
  const areaW = ancho * 0.52;
  const areaH = alto * 0.14;
  const chicaW = ancho * 0.26;
  const chicaH = alto * 0.05;
  const circulo = ancho * 0.24;
  const color = (equipo: Equipo) => equipos[equipo - 1]?.color ?? CAL;

  const dibujo = (
    <div
      style={{
        position: "relative",
        display: "flex",
        width: ancho,
        height: alto,
        borderRadius: Math.round(ancho * 0.05),
        overflow: "hidden",
        background: "#1d7a3e",
        boxShadow: "0 20px 60px rgba(0,0,0,0.45)",
      }}
    >
      {Array.from({ length: franjas }, (_, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            display: "flex",
            left: 0,
            top: (alto / franjas) * i,
            width: ancho,
            height: alto / franjas + 1,
            background: i % 2 === 0 ? "#1d7a3e" : "#18703a",
          }}
        />
      ))}
      <Linea left={m} top={m} width={ancho - m * 2} height={alto - m * 2} radius={6} />
      <div style={{ position: "absolute", display: "flex", left: m, top: alto / 2 - 2, width: ancho - m * 2, height: 4, background: CAL }} />
      <Linea left={(ancho - circulo) / 2} top={(alto - circulo) / 2} width={circulo} height={circulo} radius={circulo} />
      <Linea left={(ancho - areaW) / 2} top={m} width={areaW} height={areaH} sinArriba />
      <Linea left={(ancho - chicaW) / 2} top={m} width={chicaW} height={chicaH} sinArriba />
      <Linea left={(ancho - areaW) / 2} top={alto - m - areaH} width={areaW} height={areaH} sinAbajo />
      <Linea left={(ancho - chicaW) / 2} top={alto - m - chicaH} width={chicaW} height={chicaH} sinAbajo />

      {/* Entre ellos, el nombre de cada equipo en la esquina de su arco. */}
      {equipos.length === 2 &&
        ([2, 1] as Equipo[]).map((e) => {
          const tam = Math.max(22, Math.round(ancho * 0.03));
          const nombre = recortar(equipos[e - 1].nombre, ancho * 0.3, tam, 2);
          return (
            <div
              key={e}
              style={{
                position: "absolute",
                display: "flex",
                left: m + 12,
                ...(e === 2 ? { top: m + 12 } : { bottom: m + 12 }),
                padding: `${Math.round(tam * 0.15)}px ${Math.round(tam * 0.5)}px`,
                borderRadius: tam,
                background: "rgba(8,9,12,0.78)",
                border: `2px solid ${equipos[e - 1].color}`,
                color: equipos[e - 1].color,
                fontSize: tam,
                letterSpacing: 2,
                textTransform: "uppercase",
              }}
            >
              {nombre}
            </div>
          );
        })}
      {ubicados.map(({ jugador, equipo }, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            display: "flex",
            left: Math.round(lugares[i].x - anchoFicha / 2),
            top: Math.round(lugares[i].y - radio),
          }}
        >
          <FichaJugador jugador={jugador} color={color(equipo)} foto={foto} />
        </div>
      ))}
    </div>
  );
  return dibujo;
}
