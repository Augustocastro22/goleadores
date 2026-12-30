import { describe, expect, it } from "vitest";
import { conocidoPorNombre, conocidosPorNombre, filtrarRivales, sugerenciasDeRival, type RivalConocido } from "@/lib/rivales-conocidos";

const perros: RivalConocido = { id: "p", nombre: "Los Perros", logoUrl: null, otrosNombres: ["Los Halcones"] };
const leones: RivalConocido = { id: "l", nombre: "Leones FC", logoUrl: null, otrosNombres: [] };

describe("sugerenciasDeRival", () => {
  it("van primero los grupos y no se repiten los nombres a mano que ya son un grupo", () => {
    const lista = sugerenciasDeRival([perros, leones], ["los halcones", "Titanes", "TITANES ", "leones fc", " "]);
    expect(lista.map((s) => [s.nombre, s.grupo?.id ?? null])).toEqual([
      ["Los Perros", "p"],
      ["Leones FC", "l"],
      ["Titanes", null],
    ]);
  });
});

describe("filtrarRivales", () => {
  const lista = sugerenciasDeRival([perros, leones], ["Titánes"]);
  it("sin escribir nada van todos", () => expect(filtrarRivales(lista, " ")).toHaveLength(3));
  it("encuentra por el nombre que tenían antes", () =>
    expect(filtrarRivales(lista, "halcon").map((s) => s.nombre)).toEqual(["Los Perros"]));
  it("no le importan los acentos ni las mayúsculas", () =>
    expect(filtrarRivales(lista, "TITANES").map((s) => s.nombre)).toEqual(["Titánes"]));
  it("lo que no está no devuelve nada", () => expect(filtrarRivales(lista, "zorros")).toEqual([]));
});

describe("conocidoPorNombre", () => {
  it("por el nombre del grupo o por el anterior", () => {
    expect(conocidoPorNombre([perros, leones], "los perros")?.id).toBe("p");
    expect(conocidoPorNombre([perros, leones], "Los halcones")?.id).toBe("p");
    expect(conocidoPorNombre([perros, leones], "Otros")).toBeNull();
  });
  it("si dos grupos estaban escritos igual, no adivina", () => {
    const zorros = { ...leones, id: "z", nombre: "Zorros", otrosNombres: ["Los Halcones"] };
    expect(conocidoPorNombre([perros, zorros], "Los Halcones")).toBeNull();
    expect(conocidosPorNombre([perros, zorros], "Los Halcones").map((c) => c.id)).toEqual(["p", "z"]);
  });
  it("el que se llama así va antes que el que tenían escrito así", () => {
    const halcones = { ...leones, id: "h", nombre: "Los Halcones" };
    expect(conocidosPorNombre([perros, halcones], "los halcones").map((c) => c.id)).toEqual(["h"]);
  });
});
