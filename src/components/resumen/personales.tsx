"use client";

import { useEffect } from "react";
import ContadorAnimado from "@/components/ContadorAnimado";
import { lanzarConfetti } from "@/lib/confetti";
import { fechaCorta, numerosDelCierre, porcentaje, type ResumenPersonal } from "@/lib/resumen";
import type { Tarjeta } from "./Historias";
import { alfa, C, foco } from "./paleta";
import { ANTON, Cara, d, Figurita, Kicker, Pelota, Rayos, SERIF } from "./piezas";
import s from "./resumen.module.css";

/** Lo de adentro de cada tarjeta: debajo de las barras de progreso, con margen a los costados. */
function Cuerpo({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative z-[1] flex h-full flex-col px-[7cqw] pb-[6cqh] pt-[10cqh] ${className}`}>{children}</div>
  );
}

function ConfettiAlEntrar({ demora = 650 }: { demora?: number }) {
  useEffect(() => {
    const t = setTimeout(() => lanzarConfetti({ paleta: "oro", cantidad: 90 }), demora);
    return () => clearTimeout(t);
  }, [demora]);
  return null;
}

/** La frase según cuánto vino. */
function fraseAsistencia(pct: number) {
  if (pct >= 90) return "No faltaste nunca. O casi.";
  if (pct >= 70) return "Casi no faltaste.";
  if (pct >= 45) return "Presente cuando se pudo.";
  return "Te hiciste desear.";
}

export function tarjetasPersonales(
  r: ResumenPersonal,
  {
    grupoParaVer,
    onVerGrupo,
    onCompartir,
  }: {
    /** Si tiene un grupo con resumen: el botón del final lleva a ese. */
    grupoParaVer?: string;
    onVerGrupo?: () => void;
    onCompartir?: () => void;
  } = {}
): Tarjeta[] {
  const tarjetas: Tarjeta[] = [];
  const vino = r.presencias.filter(Boolean).length;
  const pctVino = porcentaje(vino, r.presencias.length);
  const pctGanados = porcentaje(r.ganados, r.partidos);

  // 1. Portada
  tarjetas.push({
    id: "portada",
    fondo: C.noche,
    tinta: "clara",
    duracion: 6000,
    contenido: (
      <div className="absolute inset-0 overflow-hidden text-white" style={{ backgroundImage: foco(C.verde, 0.2) }}>
        <span
          className={`${s.sube} pointer-events-none absolute select-none`}
          style={{
            ...ANTON,
            right: "-9cqw",
            top: "8cqh",
            fontSize: "64cqw",
            lineHeight: 0.8,
            writingMode: "vertical-rl",
            color: "transparent",
            WebkitTextStroke: `0.45cqw ${alfa(C.verde, 0.45)}`,
            ...d(100),
          }}
        >
          {r.anio}
        </span>
        <svg
          className={`${s.gira} pointer-events-none absolute`}
          style={{ left: "-6cqw", top: "16cqh", width: "70cqw", height: "70cqw" }}
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <circle cx="50" cy="50" r="48" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" strokeDasharray="3 3" />
        </svg>
        <Cuerpo>
          <Kicker color={C.verde}>Goleadores · temporada</Kicker>
          <Figurita
            persona={r.yo}
            ancho={50}
            rotacion={-7}
            banda={C.verde}
            tintaBanda={C.verdeTinta}
            detalle={String(r.anio)}
            className={`${s.pop} ml-[3cqw] mt-[6cqh]`}
            style={d(250)}
          />
          <div className="mt-auto">
            <p className={`${s.entra} uppercase`} style={d(600, { ...ANTON, fontSize: "20cqw", lineHeight: 0.88 })}>
              {r.yo.apodo},
            </p>
            <p className={s.entra} style={d(800, { ...SERIF, fontSize: "9.5cqw", lineHeight: 1, color: C.verde })}>
              este fue tu año en la cancha.
            </p>
            <p
              className={`${s.entra} mt-[3cqh] font-mono font-semibold uppercase`}
              style={d(1300, { fontSize: "3cqw", letterSpacing: "0.2em", opacity: 0.55 })}
            >
              Tocá para arrancar →
            </p>
          </div>
        </Cuerpo>
      </div>
    ),
  });

  // 2. Partidos jugados y presencias
  const tamPunto = r.presencias.length > 40 ? 4 : r.presencias.length > 24 ? 5.2 : 7;
  tarjetas.push({
    id: "partidos",
    fondo: C.pasto,
    tinta: "clara",
    contenido: (
      <div className="absolute inset-0 overflow-hidden text-white">
        <svg
          className="pointer-events-none absolute"
          style={{ left: "-35cqw", bottom: "-30cqw", width: "110cqw", height: "110cqw" }}
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.8" />
          <circle cx="50" cy="50" r="1.6" fill="rgba(255,255,255,0.14)" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.08)" strokeWidth="0.8" />
        </svg>
        <Cuerpo>
          <Kicker color={C.verde}>Partidos jugados</Kicker>
          <p className={`${s.pop} -ml-[1.5cqw] mt-[5cqh]`} style={d(150, { ...ANTON, fontSize: "62cqw", lineHeight: 0.82, color: C.verde })}>
            <ContadorAnimado valor={r.partidos} duracion={1100} />
          </p>
          <p className={`${s.entra} mt-[2cqh] font-semibold`} style={d(450, { fontSize: "4.8cqw" })}>
            Fuiste a {vino} de {r.presencias.length} partidos{r.grupos.length === 1 ? ` de ${r.grupos[0].nombre}` : ""}.
          </p>
          <div className="mt-[3cqh] flex flex-wrap" style={{ gap: `${tamPunto * 0.28}cqw` }}>
            {r.presencias.map((jugo, i) => (
              <span
                key={i}
                className={`${s.punto} rounded-full`}
                style={d(600 + i * 45, {
                  width: `${tamPunto}cqw`,
                  height: `${tamPunto}cqw`,
                  background: jugo ? C.verde : "transparent",
                  boxShadow: jugo ? `0 0 2.4cqw ${alfa(C.verde, 0.5)}` : "inset 0 0 0 0.45cqw rgba(255,255,255,0.22)",
                })}
              />
            ))}
          </div>
          <div className="mt-auto">
            <p className={s.entra} style={d(900 + r.presencias.length * 45, { ...SERIF, fontSize: "11cqw", lineHeight: 0.95 })}>
              {fraseAsistencia(pctVino)}
            </p>
            <p
              className={`${s.entra} mt-[1.5cqh] font-mono font-semibold uppercase`}
              style={d(1050 + r.presencias.length * 45, { fontSize: "3cqw", letterSpacing: "0.18em", color: C.verde })}
            >
              {pctVino}% de asistencia
            </p>
          </div>
        </Cuerpo>
      </div>
    ),
  });

  // 3. Goles
  const pelotas = Math.min(r.goles, 14);
  tarjetas.push({
    id: "goles",
    fondo: C.carbon,
    tinta: "clara",
    contenido: (
      <div className="absolute inset-0 overflow-hidden text-white" style={{ backgroundImage: foco(C.blanco, 0.12) }}>
        <div className="pointer-events-none absolute inset-x-0 bottom-0" style={{ height: "40cqh" }}>
          {Array.from({ length: pelotas }, (_, i) => {
            const fila = Math.floor(i / 6);
            const col = i % 6;
            return (
              <Pelota
                key={i}
                tam={13}
                color={C.carbon}
                fondo={C.blanco}
                className={`${s.cae} absolute`}
                style={d(350 + i * 130, {
                  left: `${4 + col * 15.5 + (fila % 2) * 7}cqw`,
                  bottom: `${fila * 11.5 - 2}cqw`,
                })}
              />
            );
          })}
        </div>
        <Cuerpo>
          <Kicker color={C.verde}>Goles</Kicker>
          <div className="mt-[5cqh] flex items-end gap-[3cqw]">
            <p className={`${s.pop} -ml-[1.5cqw]`} style={d(150, { ...ANTON, fontSize: "66cqw", lineHeight: 0.8 })}>
              <ContadorAnimado valor={r.goles} duracion={1200} />
            </p>
          </div>
          <p className={s.entra} style={d(500, { ...SERIF, fontSize: "10cqw", lineHeight: 1, color: "rgba(255,255,255,0.7)" })}>
            {r.goles === 0
              ? "Este año no se dio. El 2027 es tuyo."
              : r.goles === 1
                ? "grito en todo el año. Valió oro."
                : "gritos en todo el año."}
          </p>
          {r.mejorPartido && r.mejorPartido.goles > 1 && (
            <div
              className={`${s.pop} relative mt-[4cqh] self-start shadow-[0_14px_30px_-10px_rgba(0,0,0,0.6)]`}
              style={d(1000, {
                background: C.verde,
                color: C.verdeTinta,
                "--rot-desde": "10deg",
                transform: "rotate(3deg)",
                padding: "3cqw 5cqw 3cqw 7cqw",
                borderRadius: "2.5cqw",
              } as React.CSSProperties)}
            >
              <span
                className="absolute inset-y-[3cqw] left-[3.2cqw] border-l-[0.5cqw] border-dashed"
                style={{ borderColor: alfa(C.verdeTinta, 0.4) }}
                aria-hidden="true"
              />
              <p className="font-mono font-bold uppercase" style={{ fontSize: "2.8cqw", letterSpacing: "0.18em" }}>
                Tu mejor noche · {fechaCorta(r.mejorPartido.fecha)}
              </p>
              <p className="uppercase" style={{ ...ANTON, fontSize: "11cqw", lineHeight: 1 }}>
                {r.mejorPartido.goles} goles
              </p>
              <p className="font-semibold" style={{ fontSize: "4cqw" }}>
                vs {r.mejorPartido.rival}
              </p>
            </div>
          )}
        </Cuerpo>
      </div>
    ),
  });

  // 4. Resultados
  const maxRes = Math.max(r.ganados, r.empatados, r.perdidos, 1);
  const columnas = [
    { n: r.ganados, et: "Ganados", fondo: C.verde, tinta: C.verdeTinta },
    { n: r.empatados, et: "Empates", fondo: "rgba(255,255,255,0.88)", tinta: C.noche },
    { n: r.perdidos, et: "Perdidos", fondo: "rgba(255,255,255,0.12)", tinta: "#ffffff" },
  ];
  tarjetas.push({
    id: "resultados",
    fondo: C.noche,
    tinta: "clara",
    contenido: (
      <div
        className="absolute inset-0 overflow-hidden text-white"
        style={{
          backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.07) 1.3px, transparent 1.7px)",
          backgroundSize: "3.6cqw 3.6cqw",
        }}
      >
        <Cuerpo>
          <Kicker color={C.verde}>Resultados</Kicker>
          <p className={`${s.pop} -ml-[1cqw] mt-[4cqh]`} style={d(150, { ...ANTON, fontSize: "40cqw", lineHeight: 0.85, color: C.verde })}>
            <ContadorAnimado valor={pctGanados} duracion={1100} />%
          </p>
          <p className={s.entra} style={d(450, { ...SERIF, fontSize: "9.5cqw", lineHeight: 1 })}>
            de los partidos que jugaste, los ganaste.
          </p>
          <div className="mt-auto flex items-end gap-[3cqw]" style={{ height: "36cqh" }}>
            {columnas.map((c, i) => (
              <div key={c.et} className="flex h-full flex-1 flex-col justify-end">
                <div
                  className={`${s.barra} flex flex-col items-center justify-start rounded-t-[3cqw]`}
                  style={d(600 + i * 160, {
                    height: `${Math.max(14, (c.n / maxRes) * 100)}%`,
                    background: c.fondo,
                    color: c.tinta,
                    paddingTop: "2cqw",
                  })}
                >
                  <span style={{ ...ANTON, fontSize: "11cqw", lineHeight: 1 }}>{c.n}</span>
                </div>
                <span
                  className="mt-[1.2cqh] text-center font-mono font-semibold uppercase"
                  style={{ fontSize: "2.7cqw", letterSpacing: "0.12em" }}
                >
                  {c.et}
                </span>
              </div>
            ))}
          </div>
        </Cuerpo>
      </div>
    ),
  });

  // 5. MVP (solo si fue MVP alguna vez)
  if (r.mvp > 0) {
    tarjetas.push({
      id: "mvp",
      fondo: C.negro,
      tinta: "clara",
      contenido: (
        <div className="absolute inset-0 overflow-hidden text-white">
          <ConfettiAlEntrar />
          <Rayos color={alfa(C.oro, 0.2)} style={{ width: "170cqw", height: "170cqw", left: "-35cqw", top: "-8cqh" }} />
          <Cuerpo className="items-center text-center">
            <Kicker color={C.oro}>Mejor del partido</Kicker>
            <div className={`${s.pop} relative mt-[7cqh]`} style={d(200)}>
              <svg
                viewBox="0 0 64 40"
                className="absolute left-1/2 -translate-x-1/2"
                style={{ top: "-9cqw", width: "24cqw", transform: "translateX(-50%) rotate(-8deg)" }}
                aria-hidden="true"
              >
                <path d="M4 36 8 10l14 13L32 4l10 19 14-13 4 26Z" fill={C.oro} stroke={C.negro} strokeWidth="2" strokeLinejoin="round" />
              </svg>
              <Cara
                persona={r.yo}
                className="block rounded-full"
                style={{
                  width: "54cqw",
                  height: "54cqw",
                  boxShadow: `0 0 0 1.6cqw ${C.oro}, 0 0 12cqw ${alfa(C.oro, 0.45)}`,
                }}
                fondoInicial={C.oro}
                colorInicial={C.negro}
              />
              <span
                className={`${s.pop} absolute`}
                style={d(650, {
                  ...ANTON,
                  right: "-14cqw",
                  bottom: "-4cqw",
                  fontSize: "30cqw",
                  lineHeight: 1,
                  color: C.oro,
                  textShadow: `0 0.8cqw 0 ${C.negro}`,
                  "--rot-desde": "20deg",
                } as React.CSSProperties)}
              >
                ×{r.mvp}
              </span>
            </div>
            <div className="mt-auto">
              <p className={`${s.entra} uppercase`} style={d(900, { ...ANTON, fontSize: "10.5cqw", lineHeight: 0.95 })}>
                {r.mvp === 1 ? "Una vez el mejor" : `${r.mvp} veces el mejor`}
                <br />
                de la cancha
              </p>
              <p className={`${s.entra} mt-[1.5cqh]`} style={d(1100, { ...SERIF, fontSize: "8.5cqw", color: C.oro })}>
                {r.mvpMaximo
                  ? r.grupos.length > 1
                    ? `Nadie en ${r.mvpMaximo} tuvo más.`
                    : "Nadie en el grupo tuvo más."
                  : "Lo votaron tus compañeros."}
              </p>
            </div>
          </Cuerpo>
        </div>
      ),
    });
  }

  // 6. Socio
  if (r.socio) {
    const socio = r.socio;
    tarjetas.push({
      id: "socio",
      fondo: C.verde,
      tinta: "oscura",
      contenido: (
        <div className="absolute inset-0 overflow-hidden" style={{ color: C.verdeTinta }}>
          <span
            className={`${s.pop} pointer-events-none absolute select-none`}
            style={d(100, {
              ...ANTON,
              left: "50%",
              top: "12cqh",
              transform: "translateX(-50%)",
              fontSize: "105cqw",
              lineHeight: 1,
              color: alfa(C.verdeTinta, 0.1),
            })}
          >
            &amp;
          </span>
          <Cuerpo>
            <Kicker color={C.verdeTinta}>Tu socio</Kicker>
            <div className="relative mt-[5cqh]" style={{ height: "62cqw" }}>
              <Figurita
                persona={r.yo}
                ancho={42}
                rotacion={-9}
                banda={C.verdeTinta}
                tintaBanda={C.verde}
                className={`${s.desdeIzq} absolute left-0 top-[4cqw]`}
                style={d(200)}
              />
              <Figurita
                persona={socio.persona}
                ancho={42}
                rotacion={7}
                banda={C.verdeTinta}
                tintaBanda={C.verde}
                className={`${s.desdeDer} absolute right-0 top-0`}
                style={d(380)}
              />
            </div>
            <div className="mt-auto">
              <p className={`${s.entra} uppercase`} style={d(700, { ...ANTON, fontSize: "17cqw", lineHeight: 0.9 })}>
                {socio.persona.apodo}
              </p>
              <p className={`${s.entra} mt-[1cqh] font-semibold`} style={d(850, { fontSize: "4.8cqw" })}>
                {socio.juntos} partidos juntos · {socio.ganados} ganados
              </p>
              <p className={`${s.entra} mt-[1cqh]`} style={d(1000, { ...SERIF, fontSize: "10cqw", lineHeight: 1 })}>
                La dupla de tu año.
              </p>
            </div>
          </Cuerpo>
        </div>
      ),
    });
  }

  // 7. Racha (desde 3 seguidos)
  if (r.racha && r.racha.partidos >= 3) {
    const racha = r.racha;
    const bloques = Math.min(racha.partidos, 20);
    tarjetas.push({
      id: "racha",
      fondo: C.negro,
      tinta: "clara",
      contenido: (
        <div className={`${s.rayas} absolute inset-0 overflow-hidden text-white`}>
          <Cuerpo>
            <Kicker color={C.verde}>Tu racha</Kicker>
            <p className={`${s.pop} -ml-[1.5cqw] mt-[6cqh]`} style={d(150, { ...ANTON, fontSize: "70cqw", lineHeight: 0.8 })}>
              <ContadorAnimado valor={racha.partidos} duracion={900} />
            </p>
            <p className={`${s.entra} mt-[2cqh] uppercase`} style={d(400, { ...ANTON, fontSize: "11cqw", lineHeight: 0.95 })}>
              partidos seguidos
            </p>
            <p className={s.entra} style={d(550, { ...SERIF, fontSize: "9.5cqw", lineHeight: 1, color: C.verde })}>
              sin faltar ni una vez.
            </p>
            <div className="mt-auto">
              <div className="flex" style={{ gap: "1.4cqw" }}>
                {Array.from({ length: bloques }, (_, i) => (
                  <span
                    key={i}
                    className={`${s.mecha} flex-1 rounded-[1.2cqw]`}
                    style={d(700 + i * 110, { height: "8cqh", background: C.verde, boxShadow: `0 0 3cqw ${alfa(C.verde, 0.6)}` })}
                  />
                ))}
              </div>
              <p
                className={`${s.entra} mt-[2cqh] font-mono font-semibold uppercase`}
                style={d(800 + bloques * 110, { fontSize: "3cqw", letterSpacing: "0.18em", opacity: 0.6 })}
              >
                {fechaCorta(racha.desde)} → {fechaCorta(racha.hasta)}
              </p>
            </div>
          </Cuerpo>
        </div>
      ),
    });
  }

  // 8. Cancha y rival
  if (r.cancha || r.rival) {
    tarjetas.push({
      id: "cancha",
      fondo: C.pasto,
      tinta: "clara",
      contenido: (
        <div
          className="absolute inset-0 overflow-hidden text-white"
          style={{
            backgroundImage: `${foco(C.blanco, 0.1)}, repeating-linear-gradient(180deg, rgba(255,255,255,0.035) 0 9cqh, transparent 9cqh 18cqh)`,
          }}
        >
          <svg className="pointer-events-none absolute inset-[4cqw] h-[calc(100%-8cqw)] w-[calc(100%-8cqw)]" viewBox="0 0 100 160" preserveAspectRatio="none" aria-hidden="true">
            <g fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.6" vectorEffect="non-scaling-stroke">
              <rect x="1" y="1" width="98" height="158" />
              <line x1="1" y1="80" x2="99" y2="80" />
              <circle cx="50" cy="80" r="14" />
              <rect x="22" y="1" width="56" height="24" />
              <rect x="36" y="1" width="28" height="9" />
              <rect x="22" y="135" width="56" height="24" />
              <rect x="36" y="150" width="28" height="9" />
            </g>
          </svg>
          <Cuerpo>
            <Kicker color={C.verde}>{r.cancha ? "Tu cancha" : "Tu rival"}</Kicker>
            {r.cancha && (
              <div className="mt-[10cqh] flex flex-col items-center text-center">
                <svg viewBox="0 0 24 32" className={`${s.pop} ${s.flota}`} style={d(200, { width: "13cqw" })} aria-hidden="true">
                  <path d="M12 31C12 31 2 18.5 2 11a10 10 0 0 1 20 0c0 7.5-10 20-10 20Z" fill={C.verde} stroke={C.verdeTinta} strokeWidth="1.5" />
                  <circle cx="12" cy="11" r="4" fill={C.verdeTinta} />
                </svg>
                <div
                  className={`${s.pop} mt-[2cqh] px-[5cqw] py-[2cqw] shadow-[0_16px_34px_-12px_rgba(0,0,0,0.7)]`}
                  style={d(450, { background: C.blanco, color: C.pasto, transform: "rotate(-2deg)", borderRadius: "2cqw" })}
                >
                  <p className="uppercase" style={{ ...ANTON, fontSize: r.cancha.nombre.length > 14 ? "10cqw" : "14cqw", lineHeight: 1 }}>
                    {r.cancha.nombre}
                  </p>
                </div>
                <p className={`${s.entra} mt-[3cqh]`} style={d(700, { ...SERIF, fontSize: "9.5cqw", lineHeight: 1 })}>
                  {r.cancha.partidos === 1 ? "tu casa este año." : `${r.cancha.partidos} partidos ahí. Tu casa.`}
                </p>
              </div>
            )}
            {r.rival && (
              <div
                className={`${s.entra} mt-auto flex items-center gap-[3.5cqw] bg-black/55 p-[3.5cqw] ring-1 ring-white/10 backdrop-blur-sm`}
                style={d(950, { borderRadius: "4cqw" })}
              >
                <span
                  className="flex shrink-0 items-center justify-center rounded-full"
                  style={{ ...ANTON, width: "15cqw", height: "15cqw", fontSize: "6.5cqw", background: C.rojo }}
                >
                  VS
                </span>
                <div className="min-w-0">
                  <p className="font-mono font-semibold uppercase text-white/60" style={{ fontSize: "2.7cqw", letterSpacing: "0.16em" }}>
                    Tu rival de siempre
                  </p>
                  <p className="truncate uppercase" style={{ ...ANTON, fontSize: "8cqw", lineHeight: 1.05 }}>
                    {r.rival.nombre}
                  </p>
                  <p className="font-semibold text-white/80" style={{ fontSize: "3.6cqw" }}>
                    {r.rival.veces} veces cara a cara
                  </p>
                </div>
              </div>
            )}
          </Cuerpo>
        </div>
      ),
    });
  }

  // 9. Cierre: la carta para compartir
  const stats = numerosDelCierre(r);
  tarjetas.push({
    id: "cierre",
    fondo: C.negro,
    tinta: "clara",
    espera: true,
    contenido: (
      <div
        className="absolute inset-0 overflow-hidden text-white"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 38%, ${alfa(C.oro, 0.16)}, transparent 55%), repeating-linear-gradient(45deg, rgba(255,255,255,0.03) 0 1px, transparent 1px 3.2cqw)`,
        }}
      >
        <Cuerpo className="items-center">
          <Kicker color={C.oro}>Tu {r.anio}</Kicker>
          <div
            className={`${s.pop} relative mt-[2cqh] overflow-hidden shadow-[0_26px_50px_-18px_rgba(0,0,0,0.6)]`}
            style={d(150, {
              width: "70cqw",
              padding: "2.2cqw",
              borderRadius: "5cqw",
              background: "linear-gradient(140deg, #fbe39a 0%, #e2a530 35%, #fbe7a8 55%, #c98a1f 100%)",
              "--rot-desde": "-12deg",
            } as React.CSSProperties)}
          >
            <div className="relative overflow-hidden bg-[#121212] text-white" style={{ borderRadius: "3.4cqw", padding: "3.5cqw" }}>
              <div className="flex items-center justify-between">
                <span style={{ ...ANTON, fontSize: "8cqw", lineHeight: 1, color: C.oro }}>{r.anio}</span>
                {/* Uno o dos grupos, con el nombre (en dos renglones si no entra); más, cuántos. */}
                <span
                  className="line-clamp-2 text-right font-mono font-semibold uppercase text-white/60"
                  style={{ fontSize: "2.5cqw", letterSpacing: "0.14em", lineHeight: 1.35, maxWidth: "44cqw" }}
                >
                  {r.grupos.length > 2 ? `${r.grupos.length} grupos` : r.grupos.map((g) => g.nombre).join(" · ")}
                </span>
              </div>
              <Cara
                persona={r.yo}
                className="mt-[2.5cqw] block aspect-[5/4] w-full"
                style={{ borderRadius: "2.4cqw", boxShadow: `0 0 0 0.6cqw ${C.oro}` }}
                fondoInicial="#2a2a2a"
                colorInicial={C.oro}
              />
              <p className="mt-[2.5cqw] truncate text-center uppercase" style={{ ...ANTON, fontSize: "12cqw", lineHeight: 1 }}>
                {r.yo.apodo}
              </p>
              <div className="mt-[2.5cqw] grid grid-cols-3 border-t border-white/15 pt-[2.5cqw]" style={{ rowGap: "2.5cqw" }}>
                {stats.map(([et, valor]) => (
                  <div key={et} className="min-w-0 text-center">
                    <p className="truncate" style={{ ...ANTON, fontSize: "7.5cqw", lineHeight: 1, color: C.oro }}>
                      {valor}
                    </p>
                    <p className="font-mono font-semibold uppercase text-white/55" style={{ fontSize: "2.3cqw", letterSpacing: "0.12em" }}>
                      {et}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            <div className={s.holo} />
          </div>
          <div className="mt-auto flex w-full flex-col gap-[2cqw]" data-interactivo>
            <button
              type="button"
              onClick={onCompartir}
              className={`${s.entra} w-full rounded-full font-bold active:scale-[0.98]`}
              style={d(700, { fontSize: "4.4cqw", padding: "3.2cqw", background: C.verde, color: C.verdeTinta })}
            >
              Compartir mi {r.anio}
            </button>
            {grupoParaVer && (
              <button
                type="button"
                onClick={onVerGrupo}
                className={`${s.entra} w-full rounded-full border-[0.5cqw] border-white/30 font-bold active:scale-[0.98]`}
                style={d(850, { fontSize: "4.4cqw", padding: "2.8cqw" })}
              >
                Ver el {r.anio} de {grupoParaVer} →
              </button>
            )}
          </div>
        </Cuerpo>
      </div>
    ),
  });

  return tarjetas;
}
