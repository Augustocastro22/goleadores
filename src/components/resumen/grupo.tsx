"use client";

import ContadorAnimado from "@/components/ContadorAnimado";
import { fechaCorta, TITULO_PREMIO, type PremioResumen, type ResumenGrupo } from "@/lib/resumen";
import type { Tarjeta } from "./Historias";
import { alfa, C, foco } from "./paleta";
import { ANTON, Cara, d, Kicker, Rayos, SERIF } from "./piezas";
import s from "./resumen.module.css";

function Cuerpo({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative z-[1] flex h-full flex-col px-[7cqw] pb-[6cqh] pt-[10cqh] ${className}`}>{children}</div>
  );
}

/** Cuánto dura una tarjeta con una lista de premios: 5 s más 1,5 s por premio, y nunca menos de 7 s. */
function duracionLista(cantidad: number) {
  return Math.max(7000, 5000 + cantidad * 1500);
}

function nombres(p: PremioResumen) {
  return p.personas.map((x) => x.apodo).join(" y ");
}

function Escudo({ grupo, tam }: { grupo: ResumenGrupo["grupo"]; tam: number }) {
  if (grupo.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={grupo.logoUrl} alt={grupo.nombre} draggable={false} className="object-contain" style={{ width: `${tam}cqw`, height: `${tam}cqw` }} />;
  }
  return (
    <span
      className="flex items-center justify-center rounded-full"
      style={{ ...ANTON, width: `${tam}cqw`, height: `${tam}cqw`, fontSize: `${tam * 0.45}cqw`, background: C.verde, color: C.verdeTinta }}
    >
      {grupo.nombre[0]?.toUpperCase()}
    </span>
  );
}

/** Las caras de un premio (dos, encimadas, si es una dupla). `tam` en cqw. */
function Caras({ premio, tam, anillo }: { premio: PremioResumen; tam: number; anillo: string }) {
  return (
    <span className="flex shrink-0">
      {premio.personas.slice(0, 2).map((p, i) => (
        <Cara
          key={p.id}
          persona={p}
          className="block rounded-full"
          style={{
            width: `${tam}cqw`,
            height: `${tam}cqw`,
            marginLeft: i > 0 ? `-${tam * 0.35}cqw` : 0,
            boxShadow: `0 0 0 0.7cqw ${anillo}`,
          }}
        />
      ))}
    </span>
  );
}

/** Iconos de "los que menos". */
function IconoMenos({ clave, tam = 12 }: { clave: PremioResumen["clave"]; tam?: number }) {
  const estilo = { width: `${tam}cqw`, height: `${tam}cqw` };
  if (clave === "fantasma") {
    return (
      <svg viewBox="0 0 32 32" style={estilo} aria-hidden="true">
        <path d="M6 30V14a10 10 0 0 1 20 0v16l-3.3-2.6L19.3 30 16 27.4 12.7 30l-3.4-2.6Z" fill="#fff" stroke="#1a1a1a" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="12.5" cy="14" r="1.8" fill="#1a1a1a" />
        <circle cx="19.5" cy="14" r="1.8" fill="#1a1a1a" />
      </svg>
    );
  }
  if (clave === "sequia") {
    return (
      <svg viewBox="0 0 32 32" style={estilo} aria-hidden="true">
        <g stroke="#1a1a1a" strokeWidth="1.8" strokeLinecap="round">
          <path d="M16 2v4M16 26v4M2 16h4M26 16h4M6 6l2.8 2.8M23.2 23.2 26 26M6 26l2.8-2.8M23.2 8.8 26 6" />
        </g>
        <circle cx="16" cy="16" r="7" fill={C.oro} stroke="#1a1a1a" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" style={estilo} aria-hidden="true">
      <rect x="9" y="4" width="15" height="22" rx="2" fill={C.rojo} stroke="#1a1a1a" strokeWidth="1.8" transform="rotate(12 16 16)" />
    </svg>
  );
}

export function tarjetasGrupo(
  r: ResumenGrupo,
  {
    onCompartir,
    siguiente,
  }: {
    onCompartir?: () => void;
    /** Si tiene otro grupo con resumen: el botón del final lleva a ese. */
    siguiente?: { nombre: string; onVer: () => void };
  } = {}
): Tarjeta[] {
  const tarjetas: Tarjeta[] = [];

  // 1. Portada del grupo
  tarjetas.push({
    id: "g-portada",
    fondo: C.pasto,
    tinta: "clara",
    duracion: 6000,
    contenido: (
      <div className="absolute inset-0 overflow-hidden text-white">
        <Rayos color={alfa(C.verde, 0.13)} style={{ width: "180cqw", height: "180cqw", left: "-40cqw", top: "-25cqh" }} />
        <Cuerpo className="items-center text-center">
          <Kicker color={C.verde}>Temporada {r.anio}</Kicker>
          <div className={`${s.pop} mt-[6cqh] drop-shadow-[0_2cqw_6cqw_rgba(0,0,0,0.45)]`} style={d(200)}>
            <Escudo grupo={r.grupo} tam={48} />
          </div>
          <p className={`${s.entra} mt-[4cqh] uppercase`} style={d(500, { ...ANTON, fontSize: r.grupo.nombre.length > 12 ? "13cqw" : "17cqw", lineHeight: 0.9 })}>
            {r.grupo.nombre}
          </p>
          <p className={s.entra} style={d(650, { ...SERIF, fontSize: "8.5cqw", color: C.verde })}>
            el año del grupo, en números.
          </p>
          <div className="mt-auto grid w-full grid-cols-3 gap-[2.5cqw]">
            {[
              [r.partidos, "Partidos"],
              [r.goles, "Goles"],
              // Si solo juegan entre ellos, el grupo no gana ni pierde: se cuenta cuántos jugaron.
              r.externos > 0 ? [r.ganados, "Ganados"] : [r.jugadores, "Jugadores"],
            ].map(([n, et], i) => (
              <div
                key={et}
                className={`${s.pop} rounded-[3.5cqw] bg-white/[0.07] py-[3cqw] ring-1 ring-white/10 backdrop-blur-sm`}
                style={d(850 + i * 130)}
              >
                <p style={{ ...ANTON, fontSize: "12cqw", lineHeight: 1, color: C.verde }}>
                  <ContadorAnimado valor={n as number} />
                </p>
                <p className="font-mono font-semibold uppercase text-white/70" style={{ fontSize: "2.6cqw", letterSpacing: "0.14em" }}>
                  {et}
                </p>
              </div>
            ))}
          </div>
          {r.externos > 0 && (
            <p className={`${s.entra} mt-[2cqh] font-mono font-semibold uppercase text-white/60`} style={d(1300, { fontSize: "2.8cqw", letterSpacing: "0.16em" })}>
              {r.ganados} G · {r.empatados} E · {r.perdidos} P
              {r.externos < r.partidos && " contra otros"}
            </p>
          )}
        </Cuerpo>
      </div>
    ),
  });

  // 2. Partido del año: tablero de estadio
  if (r.partidoDelAnio) {
    const p = r.partidoDelAnio;
    tarjetas.push({
      id: "g-partido",
      fondo: C.negro,
      tinta: "clara",
      contenido: (
        <div className="absolute inset-0 overflow-hidden text-white">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "conic-gradient(from 160deg at 8% -5%, transparent 0deg, rgba(255,255,255,0.14) 8deg, transparent 22deg), conic-gradient(from 178deg at 92% -5%, transparent 0deg, rgba(255,255,255,0.14) 10deg, transparent 24deg)",
            }}
          />
          <Cuerpo>
            <Kicker color={C.oro}>El partido del año</Kicker>
            <div
              className={`${s.pop} mt-[13cqh] rounded-[4cqw] border-[0.8cqw] border-[#26272d] bg-[#0f1014] p-[4cqw] shadow-[0_0_0_0.5cqw_#000,0_30px_60px_-20px_rgba(0,0,0,0.9)]`}
              style={d(200)}
            >
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-[2cqw]">
                {[p.golesNosotros, null, p.golesRival].map((n, i) =>
                  n === null ? (
                    <span key="sep" style={{ ...ANTON, fontSize: "14cqw", color: C.oro, opacity: 0.6 }}>
                      :
                    </span>
                  ) : (
                    <div key={i} className="rounded-[2.5cqw] bg-black py-[2cqw] text-center">
                      <span
                        style={{
                          ...ANTON,
                          fontSize: "34cqw",
                          lineHeight: 1,
                          color: i === 0 ? C.oro : alfa(C.oro, 0.6),
                          textShadow: i === 0 ? `0 0 6cqw ${alfa(C.oro, 0.6)}` : "none",
                        }}
                      >
                        <ContadorAnimado valor={n} duracion={1200} />
                      </span>
                    </div>
                  )
                )}
              </div>
              <div className="mt-[2.5cqw] grid grid-cols-2 gap-[8cqw] font-mono font-semibold uppercase text-white/70" style={{ fontSize: "2.8cqw", letterSpacing: "0.12em" }}>
                <span className="truncate text-center">{p.nosotros}</span>
                <span className="truncate text-center">{p.rival}</span>
              </div>
            </div>
            <p className={`${s.entra} mt-[3cqh] text-center font-mono font-semibold uppercase text-white/60`} style={d(700, { fontSize: "3cqw", letterSpacing: "0.18em" })}>
              {fechaCorta(p.fecha)}
            </p>
            <p className={`${s.entra} mt-[5cqh] text-center`} style={d(900, { ...SERIF, fontSize: "12cqw", lineHeight: 0.95 })}>
              {p.motivo === "goleada" ? "La goleada del año." : "El partidazo del año."}
            </p>
          </Cuerpo>
        </div>
      ),
    });
  }

  // 3. Los que más
  if (r.losQueMas.length > 0) {
    tarjetas.push({
      id: "g-mas",
      fondo: C.carbon,
      tinta: "clara",
      // Una lista para leer: más tiempo cuantos más premios (4 premios, 11 s).
      duracion: duracionLista(r.losQueMas.length),
      contenido: (
        <div className="absolute inset-0 overflow-hidden text-white" style={{ backgroundImage: foco(C.oro, 0.14) }}>
          <svg
            className={`${s.flota} pointer-events-none absolute`}
            style={{ right: "-14cqw", bottom: "-6cqh", width: "78cqw", "--rot-flota": "-3deg" } as React.CSSProperties}
            viewBox="0 0 64 64"
            aria-hidden="true"
          >
            <path
              d="M20 6h24v14a12 12 0 0 1-24 0ZM20 10H10v4a10 10 0 0 0 10 10M44 10h10v4a10 10 0 0 1-10 10M32 32v12M22 56h20M26 44h12v12H26Z"
              fill="none"
              stroke={alfa(C.oro, 0.14)}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>
          <Cuerpo>
            <Kicker color={C.oro}>Los que más</Kicker>
            <p className={`${s.entra} mt-[1cqh] uppercase`} style={d(100, { ...ANTON, fontSize: "15cqw", lineHeight: 0.9 })}>
              Los premios
            </p>
            <div className="mt-[4cqh] flex flex-col gap-[2.6cqw]">
              {r.losQueMas.map((premio, i) => (
                <div
                  key={premio.clave}
                  className={`${s.entra} flex items-center gap-[3.5cqw] rounded-[4cqw] bg-white/[0.06] p-[3cqw] ring-1 ring-white/10 backdrop-blur-sm`}
                  style={d(350 + i * 220)}
                >
                  <Caras premio={premio} tam={16} anillo={C.oro} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono font-semibold uppercase" style={{ fontSize: "2.6cqw", letterSpacing: "0.14em", color: C.oro }}>
                      {TITULO_PREMIO[premio.clave]}
                    </p>
                    <p
                      className="truncate uppercase"
                      style={{ ...ANTON, fontSize: premio.personas.length > 1 ? "6.6cqw" : "8.5cqw", lineHeight: 1.05 }}
                    >
                      {nombres(premio)}
                    </p>
                    <p className="font-semibold text-white/60" style={{ fontSize: "3.4cqw" }}>
                      {premio.valor}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Cuerpo>
        </div>
      ),
    });
  }

  // 4. Los que menos (con cariño)
  if (r.losQueMenos.length > 0) {
    // Con uno o dos, cada uno es una figurita grande en el medio (una fila sola dejaba la tarjeta vacía).
    const pocos = r.losQueMenos.length <= 2;
    const tamCara = r.losQueMenos.length === 1 ? 30 : 20;
    tarjetas.push({
      id: "g-menos",
      fondo: C.noche,
      tinta: "clara",
      duracion: duracionLista(r.losQueMenos.length),
      contenido: (
        <div className="absolute inset-0 overflow-hidden text-white">
          <Cuerpo>
            <Kicker color={C.rojo}>Los que menos</Kicker>
            <p className={`${s.entra} mt-[1cqh] uppercase`} style={d(100, { ...ANTON, fontSize: "15cqw", lineHeight: 0.9 })}>
              Y también…
            </p>
            <div className={pocos ? "my-auto flex flex-col gap-[7cqw] px-[3cqw] py-[3cqh]" : "mt-[4cqh] flex flex-col gap-[3.5cqw]"}>
              {r.losQueMenos.map((premio, i) =>
                pocos ? (
                  <div
                    key={premio.clave}
                    className={`${s.pop} relative flex flex-col items-center rounded-[4cqw] px-[5cqw] pt-[6cqw] pb-[5cqw] text-center text-[#16181d] shadow-[0_20px_40px_-16px_rgba(0,0,0,0.85)]`}
                    style={d(350 + i * 300, {
                      background: C.blanco,
                      transform: `rotate(${i % 2 === 0 ? -2.5 : 2}deg)`,
                      "--rot-desde": i % 2 === 0 ? "-14deg" : "12deg",
                    } as React.CSSProperties)}
                  >
                    {/* El icono, como un sticker pegado en la esquina. */}
                    <span className="absolute -top-[5cqw] -right-[3cqw]" style={{ transform: "rotate(12deg)" }}>
                      <IconoMenos clave={premio.clave} tam={r.losQueMenos.length === 1 ? 17 : 13} />
                    </span>
                    <Caras premio={premio} tam={tamCara} anillo={C.blanco} />
                    <p
                      className="mt-[3.5cqw] font-mono font-semibold uppercase"
                      style={{ fontSize: "3cqw", letterSpacing: "0.16em", color: C.rojoTinta }}
                    >
                      {TITULO_PREMIO[premio.clave]}
                    </p>
                    <p
                      className="max-w-full truncate uppercase"
                      style={{
                        ...ANTON,
                        fontSize: premio.personas.length > 1 ? "8.5cqw" : r.losQueMenos.length === 1 ? "13cqw" : "10cqw",
                        lineHeight: 1.05,
                      }}
                    >
                      {nombres(premio)}
                    </p>
                    <p className="font-semibold text-black/55" style={{ fontSize: "4cqw" }}>
                      {premio.valor}
                    </p>
                  </div>
                ) : (
                <div
                  key={premio.clave}
                  className={`${s.pop} flex items-center gap-[3.5cqw] rounded-[3cqw] p-[3.2cqw] text-[#16181d] shadow-[0_16px_30px_-14px_rgba(0,0,0,0.8)]`}
                  style={d(350 + i * 260, {
                    background: C.blanco,
                    transform: `rotate(${i % 2 === 0 ? -2 : 1.6}deg)`,
                    "--rot-desde": i % 2 === 0 ? "-14deg" : "12deg",
                  } as React.CSSProperties)}
                >
                  <IconoMenos clave={premio.clave} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono font-semibold uppercase" style={{ fontSize: "2.6cqw", letterSpacing: "0.14em", color: C.rojoTinta }}>
                      {TITULO_PREMIO[premio.clave]}
                    </p>
                    <p className="truncate uppercase" style={{ ...ANTON, fontSize: "7.5cqw", lineHeight: 1.05 }}>
                      {nombres(premio)}
                    </p>
                    <p className="font-semibold text-black/55" style={{ fontSize: "3.4cqw" }}>
                      {premio.valor}
                    </p>
                  </div>
                  <Caras premio={premio} tam={12} anillo={C.blanco} />
                </div>
                )
              )}
            </div>
            <p className={`${s.entra} ${pocos ? "" : "mt-auto"}`} style={d(1300, { ...SERIF, fontSize: "11cqw", lineHeight: 1, color: C.rojo })}>
              Con cariño, eh.
            </p>
          </Cuerpo>
        </div>
      ),
    });
  }

  // 5. Cierre: el afiche de premios para mandar al grupo
  const todos = [...r.losQueMas, ...r.losQueMenos];
  tarjetas.push({
    id: "g-cierre",
    fondo: C.pasto,
    tinta: "clara",
    espera: true,
    contenido: (
      <div className="absolute inset-0 overflow-hidden text-white" style={{ backgroundImage: foco(C.verde, 0.16) }}>
        <Cuerpo className="items-center">
          <div
            className={`${s.pop} relative mt-[1cqh] w-full overflow-hidden shadow-[0_30px_60px_-20px_rgba(0,0,0,0.8)]`}
            style={d(100, { background: C.blanco, color: C.pasto, borderRadius: "4cqw", padding: "5cqw", "--rot-desde": "8deg" } as React.CSSProperties)}
          >
            <div className="flex items-center gap-[3cqw]">
              <Escudo grupo={r.grupo} tam={16} />
              <div className="min-w-0">
                <p className="font-mono font-semibold uppercase opacity-60" style={{ fontSize: "2.6cqw", letterSpacing: "0.16em" }}>
                  {r.grupo.nombre}
                </p>
                <p className="uppercase" style={{ ...ANTON, fontSize: "11cqw", lineHeight: 0.95 }}>
                  Premios {r.anio}
                </p>
              </div>
            </div>
            <div className="mt-[3.5cqw] border-y" style={{ borderColor: alfa(C.pasto, 0.15) }}>
              {todos.map((premio, i) => (
                <div
                  key={premio.clave}
                  className="flex items-center justify-between gap-[3cqw] py-[2.2cqw]"
                  style={i > 0 ? { borderTop: `1px solid ${alfa(C.pasto, 0.15)}` } : undefined}
                >
                  <span className="font-mono font-semibold uppercase opacity-65" style={{ fontSize: "2.6cqw", letterSpacing: "0.12em" }}>
                    {TITULO_PREMIO[premio.clave]}
                  </span>
                  <span className="truncate uppercase" style={{ ...ANTON, fontSize: "5.6cqw" }}>
                    {nombres(premio)}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-[3cqw] text-center font-mono font-semibold uppercase opacity-60" style={{ fontSize: "2.5cqw", letterSpacing: "0.16em" }}>
              {r.partidos} partidos · {r.goles} goles
              {r.externos > 0 && ` · ${r.ganados}G ${r.empatados}E ${r.perdidos}P`}
            </p>
          </div>
          <div className="mt-auto flex w-full flex-col gap-[2cqw]" data-interactivo>
            <button
              type="button"
              onClick={onCompartir}
              className={`${s.entra} w-full rounded-full font-bold active:scale-[0.98]`}
              style={d(600, { fontSize: "4.4cqw", padding: siguiente ? "3.2cqw" : "3.6cqw", background: C.verde, color: C.verdeTinta })}
            >
              Mandar al grupo
            </button>
            {siguiente && (
              <button
                type="button"
                onClick={siguiente.onVer}
                className={`${s.entra} w-full rounded-full border-[0.5cqw] border-white/30 font-bold active:scale-[0.98]`}
                style={d(750, { fontSize: "4.4cqw", padding: "2.8cqw" })}
              >
                Ver el {r.anio} de {siguiente.nombre} →
              </button>
            )}
          </div>
        </Cuerpo>
      </div>
    ),
  });

  return tarjetas;
}

/**
 * El pase entre un resumen y el del grupo que sigue: "Y ahora…" con el escudo.
 * Pasa sola y entra al del grupo, para que no se lo pierdan.
 */
export function tarjetaPase(r: ResumenGrupo): Tarjeta {
  return {
    id: `pase-${r.grupo.id}`,
    fondo: C.pasto,
    tinta: "clara",
    duracion: 3500,
    contenido: (
      <div className="absolute inset-0 overflow-hidden text-white" style={{ backgroundImage: foco(C.verde, 0.22) }}>
        <Rayos color={alfa(C.verde, 0.1)} style={{ width: "180cqw", height: "180cqw", left: "-40cqw", top: "-10cqh" }} />
        <Cuerpo className="items-center justify-center text-center">
          <p className={s.entra} style={d(100, { ...SERIF, fontSize: "11cqw", color: C.verde, lineHeight: 1 })}>
            Y ahora…
          </p>
          <div className={`${s.pop} mt-[4cqh] drop-shadow-[0_2cqw_6cqw_rgba(0,0,0,0.45)]`} style={d(350)}>
            <Escudo grupo={r.grupo} tam={44} />
          </div>
          <p
            className={`${s.entra} mt-[4cqh] uppercase`}
            style={d(600, { ...ANTON, fontSize: r.grupo.nombre.length > 12 ? "13cqw" : "17cqw", lineHeight: 0.9 })}
          >
            {r.grupo.nombre}
          </p>
          <p className={`${s.entra} mt-[1.5cqh] font-mono font-semibold uppercase text-white/70`} style={d(800, { fontSize: "3cqw", letterSpacing: "0.18em" })}>
            El {r.anio} del grupo
          </p>
          <p className={`${s.entra} absolute bottom-[7cqh] font-mono uppercase text-white/50`} style={d(1400, { fontSize: "2.8cqw", letterSpacing: "0.16em" })}>
            Tocá para seguir →
          </p>
        </Cuerpo>
      </div>
    ),
  };
}
