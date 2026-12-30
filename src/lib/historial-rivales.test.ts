import { describe, expect, it } from "vitest";
import {
  claveDeDesafio,
  claveDeNombre,
  historialRivales,
  sinPartido,
  type PartidoContraRival,
} from "./historial-rivales";
import type { DesafioVista } from "./desafios";

const partido = (id: string, fecha: string, rival: string, golesMios: number, golesRival: number): PartidoContraRival => ({
  id,
  fecha,
  rival,
  golesMios,
  golesRival,
});

const desafio = (
  rivalId: string | null,
  nombre: string,
  fecha: string,
  estado: DesafioVista["resultado_estado"],
  mios: number | null,
  suyos: number | null
) => ({
  id: `desafio-${fecha}`,
  fecha,
  partido_id: `partido-${fecha}`,
  rival_id: rivalId,
  rival_nombre: nombre,
  rival_logo_url: null,
  resultado_estado: estado,
  marcador_mios: mios,
  marcador_rival: suyos,
});

describe("claveDeNombre", () => {
  it("ignora mayúsculas, acentos, espacios y signos", () => {
    expect(claveDeNombre("Los Halcones")).toBe(claveDeNombre("  los  halcónes. "));
    expect(claveDeNombre("Los Halcones")).not.toBe(claveDeNombre("Los Halcones B"));
  });

  it("dos nombres sin letras ni números no se mezclan", () => {
    expect(claveDeNombre("🦅")).not.toBe(claveDeNombre("🔥"));
  });
});

describe("claveDeDesafio", () => {
  it("es el grupo, o el nombre si el grupo ya no existe", () => {
    expect(claveDeDesafio({ rival_id: "g1", rival_nombre: "Los Perros" })).toBe("grupo:g1");
    expect(claveDeDesafio({ rival_id: null, rival_nombre: "Los Perros" })).toBe(claveDeNombre("los perros"));
  });
});

describe("historialRivales", () => {
  it("agrupa los rivales escritos a mano y muestra el último nombre usado", () => {
    const [fila, ...otras] = historialRivales(
      [
        partido("1", "2026-10-01", "los halcones", 3, 1),
        partido("2", "2026-11-01", "Los Halcones", 2, 2),
        partido("3", "2026-10-15", "LOS HALCONES", 0, 4),
      ],
      []
    );
    expect(otras).toEqual([]);
    expect(fila).toMatchObject({
      nombre: "Los Halcones",
      esGrupo: false,
      ganados: 1,
      empatados: 1,
      perdidos: 1,
      sinVerificar: 0,
    });
    expect(fila.partidos.map((p) => p.partidoId)).toEqual(["2", "3", "1"]);
  });

  it("de los desafíos cuenta los cerrados: verificados y sin verificar", () => {
    const historial = historialRivales(
      [],
      [
        desafio("A", "A", "2026-10-01", "verificado", 3, 1),
        desafio("A", "A", "2026-10-02", "verificado", 2, 2),
        desafio("A", "A", "2026-10-03", "sin_verificar", 5, 4),
        desafio("B", "B", "2026-10-04", "verificado", 0, 1),
        desafio("B", "B", "2026-10-05", "en_discusion", 1, 0),
        desafio("C", "C", "2026-10-06", "sin_cargar", null, null),
      ]
    );
    expect(historial.map((f) => [f.nombre, f.ganados, f.empatados, f.perdidos, f.sinVerificar])).toEqual([
      ["A", 1, 1, 0, 1],
      ["B", 0, 0, 1, 0],
    ]);
  });

  it("un grupo de la app no se mezcla con un nombre igual escrito a mano", () => {
    const historial = historialRivales(
      [partido("1", "2026-10-01", "Los Perros", 1, 0)],
      [desafio("g1", "Los Perros", "2026-10-08", "verificado", 1, 0)]
    );
    expect(historial.map((f) => f.esGrupo)).toEqual([true, false]);
  });

  it("ordena por partidos jugados y después por el más reciente", () => {
    const historial = historialRivales(
      [
        partido("1", "2026-12-01", "Nuevo", 1, 0),
        partido("2", "2026-10-01", "Viejo", 1, 0),
        partido("3", "2026-09-01", "Clásico", 1, 0),
        partido("4", "2026-08-01", "Clásico", 1, 0),
      ],
      []
    );
    expect(historial.map((f) => f.nombre)).toEqual(["Clásico", "Nuevo", "Viejo"]);
  });
});

describe("sinPartido", () => {
  const [fila] = historialRivales(
    [partido("1", "2026-10-01", "Los Halcones", 3, 1), partido("2", "2026-11-01", "Los Halcones", 0, 1)],
    []
  );

  it("saca el partido y vuelve a contar", () => {
    expect(sinPartido(fila, "2")).toMatchObject({ ganados: 1, perdidos: 0, partidos: [{ partidoId: "1" }] });
  });

  it("null si era el único", () => {
    expect(sinPartido(sinPartido(fila, "2")!, "1")).toBeNull();
  });
});
