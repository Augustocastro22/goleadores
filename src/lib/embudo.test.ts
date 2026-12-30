import { describe, expect, it } from "vitest";
import { avanzar, esCuentaNueva, esRobot, leerMarca, origenDe, resumirEmbudo } from "./embudo";

const CHROME = "Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36";
const INSTAGRAM = CHROME + " Instagram 355.0.0.0 Android";
const HOY = "2026-12-27";
const llegada = (extra = {}) => ({ userAgent: CHROME, hostPropio: "goleadores.ar", ...extra });

describe("origenDe", () => {
  it("los anuncios se separan por dónde salieron", () => {
    const de = (fuente: string) => origenDe(llegada({ busqueda: `?utm_source=${fuente}&utm_medium=anuncio` }), null);
    expect(de("ig")).toBe("anuncio_instagram");
    expect(de("fb")).toBe("anuncio_facebook");
    expect(de("an")).toBe("anuncio_otros");
  });

  it("el link de la bio de Instagram no es un anuncio", () => {
    expect(origenDe(llegada({ busqueda: "?utm_source=ig&utm_medium=social&utm_content=link_in_bio" }), null)).toBe("instagram");
  });

  it("sin utm mira la página anterior, y si no, el navegador", () => {
    expect(origenDe(llegada({ referencia: "https://l.instagram.com/" }), null)).toBe("instagram");
    expect(origenDe(llegada({ referencia: "https://www.google.com/" }), null)).toBe("google");
    expect(origenDe(llegada({ referencia: "https://www.google.com.ar/" }), null)).toBe("google");
    expect(origenDe(llegada({ referencia: "https://notigoogle.com/" }), null)).toBe("otro");
    expect(origenDe(llegada({ userAgent: INSTAGRAM }), null)).toBe("instagram");
    expect(origenDe(llegada(), null)).toBe("directo");
  });

  it("ni la propia página ni la vuelta de Google cambian el origen", () => {
    const marca = leerMarca(`whatsapp.${HOY}.visita`);
    expect(origenDe(llegada({ referencia: "https://goleadores.ar/" }), marca)).toBe("whatsapp");
    expect(origenDe(llegada({ referencia: "https://accounts.google.com/" }), marca)).toBe("whatsapp");
  });

  it("lo del anuncio se mantiene aunque vuelva por otro lado", () => {
    const marca = leerMarca("anuncio_instagram.2026-12-25.visita");
    expect(origenDe(llegada({ userAgent: INSTAGRAM }), marca)).toBe("anuncio_instagram");
    expect(origenDe(llegada({ referencia: "https://www.google.com/" }), marca)).toBe("anuncio_instagram");
  });

  it("el invitado de un grupo cuenta como invitación", () => {
    expect(origenDe(llegada({ next: "/unirse/abc" }), leerMarca(`anuncio_instagram.${HOY}.visita`))).toBe("invitacion");
    expect(origenDe(llegada({ next: "/partidos" }), null)).toBe("directo");
  });

  it("el que llega por el link de un rival va aparte, y sigue siéndolo si crea la cuenta después", () => {
    expect(origenDe(llegada({ next: "/rival/abc", referencia: "https://wa.me/" }), null)).toBe("rival");
    expect(origenDe(llegada(), leerMarca(`rival.${HOY}.visita`))).toBe("rival");
  });
});

describe("avanzar", () => {
  it("cuenta cada paso una vez por día", () => {
    const anuncio = llegada({ busqueda: "?utm_source=ig&utm_medium=anuncio" });
    const a = avanzar(undefined, "visita", anuncio, HOY);
    expect(a).toEqual({ origen: "anuncio_instagram", contar: true, cookie: `anuncio_instagram.${HOY}.visita` });
    expect(avanzar(a.cookie, "visita", anuncio, HOY).contar).toBe(false);
    const b = avanzar(a.cookie, "registro", llegada(), HOY);
    expect(b).toEqual({ origen: "anuncio_instagram", contar: true, cookie: `anuncio_instagram.${HOY}.visita-registro` });
    expect(avanzar(b.cookie, "visita", llegada(), "2026-12-28").contar).toBe(true);
  });

  it("una cookie inventada se ignora", () => {
    expect(leerMarca("cualquiera.2026-12-27.visita")).toBeNull();
    expect(leerMarca("toString.2026-12-27.visita")).toBeNull();
    expect(leerMarca("instagram.ayer.visita")).toBeNull();
    expect(leerMarca(undefined)).toBeNull();
  });
});

describe("esCuentaNueva", () => {
  const ahora = new Date("2026-12-27T15:00:30Z");
  it("distingue la recién creada de la que ya existía", () => {
    expect(esCuentaNueva("2026-12-27T15:00:00Z", ahora)).toBe(true);
    expect(esCuentaNueva("2026-12-20T15:00:00Z", ahora)).toBe(false);
    expect(esCuentaNueva(undefined, ahora)).toBe(false);
  });
});

it("esRobot", () => {
  expect(esRobot("facebookexternalhit/1.1")).toBe(true);
  expect(esRobot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
  expect(esRobot("")).toBe(true);
  expect(esRobot(INSTAGRAM)).toBe(false);
});

it("resumirEmbudo suma los días y ordena por visitas", () => {
  const { total, origenes } = resumirEmbudo([
    { dia: "2026-12-26", origen: "invitacion", paso: "cuenta", cantidad: 3 },
    { dia: "2026-12-26", origen: "anuncio_instagram", paso: "visita", cantidad: 10 },
    { dia: "2026-12-27", origen: "anuncio_instagram", paso: "visita", cantidad: 5 },
    { dia: "2026-12-27", origen: "anuncio_instagram", paso: "registro", cantidad: 2 },
  ]);
  expect(total).toEqual({ visita: 15, registro: 2, cuenta: 3 });
  expect(origenes.map((o) => [o.label, o.visita, o.registro, o.cuenta])).toEqual([
    ["Anuncio en Instagram", 15, 2, 0],
    ["Invitación de un grupo", 0, 0, 3],
  ]);
});
