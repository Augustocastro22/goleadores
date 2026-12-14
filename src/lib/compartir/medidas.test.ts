import { describe, expect, it } from "vitest";
import { ajustarTexto, anchoTexto, iniciales, partirEnLineas, recortar, tamQueEntra } from "./medidas";

describe("anchoTexto", () => {
  it("mide en mayúsculas y suma el espaciado entre letras", () => {
    expect(anchoTexto("davo", 100)).toBeCloseTo(anchoTexto("DAVO", 100));
    expect(anchoTexto("AB", 100, 10)).toBeCloseTo(anchoTexto("AB", 100) + 10);
  });

  it("crece con el tamaño", () => {
    expect(anchoTexto("Bover FC", 80)).toBeCloseTo(anchoTexto("Bover FC", 40) * 2);
  });
});

describe("tamQueEntra", () => {
  it("devuelve el máximo si entra y nunca baja del mínimo", () => {
    expect(tamQueEntra("Pato", 1000, 60, 20)).toBe(60);
    expect(tamQueEntra("Maximiliano Fernández Etcheverry", 50, 60, 20)).toBe(20);
  });

  it("el tamaño elegido entra en el ancho", () => {
    const tam = tamQueEntra("Tomás Pirulón", 300, 80, 10);
    expect(anchoTexto("Tomás Pirulón", tam)).toBeLessThanOrEqual(300);
  });
});

describe("partirEnLineas", () => {
  it("parte por palabras sin pasarse del ancho", () => {
    const lineas = partirEnLineas("Deportivo Los Halcones del Oeste", 300, 46);
    expect(lineas.length).toBeGreaterThan(1);
    for (const l of lineas) expect(anchoTexto(l, 46)).toBeLessThanOrEqual(300);
    expect(lineas.join(" ")).toBe("Deportivo Los Halcones del Oeste");
  });
});

describe("ajustarTexto", () => {
  it("prefiere achicar a cortar, y respeta el máximo de renglones", () => {
    const r = ajustarTexto("Deportivo Los Halcones del Oeste", { ancho: 300, max: 46, min: 28, maxLineas: 2 });
    expect(r.lineas.length).toBeLessThanOrEqual(2);
    expect(r.tam).toBeGreaterThanOrEqual(28);
    for (const l of r.lineas) expect(anchoTexto(l, r.tam)).toBeLessThanOrEqual(300);
  });

  it("si no entra ni en el mínimo, recorta el último renglón con …", () => {
    const r = ajustarTexto("Un nombre larguísimo que no entra de ninguna manera", { ancho: 120, max: 40, min: 30 });
    expect(r.tam).toBe(30);
    expect(r.lineas).toHaveLength(1);
    expect(r.lineas[0].endsWith("…")).toBe(true);
    expect(anchoTexto(r.lineas[0], 30)).toBeLessThanOrEqual(120);
  });

  it("con unRenglonHasta, deja en un renglón lo que entra sin achicarse demasiado", () => {
    const texto = "Gabriel Calvo";
    const ancho = anchoTexto(texto, 36) + 1;
    const sinPreferir = ajustarTexto(texto, { ancho, max: 40, min: 28, maxLineas: 2 });
    expect(sinPreferir.lineas).toHaveLength(2);
    const preferido = ajustarTexto(texto, { ancho, max: 40, min: 28, maxLineas: 2, unRenglonHasta: 32 });
    expect(preferido).toEqual({ tam: 36, lineas: [texto] });
  });
});

describe("recortar", () => {
  it("no toca lo que entra y recorta con … lo que no", () => {
    expect(recortar("Davo", 500, 40)).toBe("Davo");
    const corto = recortar("Maximiliano Fernández", 150, 40);
    expect(corto.endsWith("…")).toBe(true);
    expect(anchoTexto(corto, 40)).toBeLessThanOrEqual(150);
  });
});

describe("iniciales", () => {
  it("arma el escudo de un equipo sin logo", () => {
    expect(iniciales("Bover FC")).toBe("BF");
    expect(iniciales("Negros")).toBe("NE");
    expect(iniciales("Deportivo Los Halcones del Oeste")).toBe("DLH");
    expect(iniciales("  ")).toBe("?");
  });
});
