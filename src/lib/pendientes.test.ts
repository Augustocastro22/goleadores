import { describe, expect, it } from "vitest";
import { hayPendientes, type FilaPendiente } from "./pendientes";

// Viernes 11/12/2026, 15:00 en Argentina.
const AHORA = new Date("2026-12-11T18:00:00Z");

function fila(respuesta: FilaPendiente["respuesta"], partido: Partial<FilaPendiente["partido"]> = {}): FilaPendiente {
  return {
    respuesta,
    partido: {
      id: "p1",
      fecha: "2026-12-15",
      hora: "21:00",
      jugado: false,
      cancelado_en: null,
      con_votacion: true,
      votacion_cierra_en: null,
      ...partido,
    },
  };
}

describe("hayPendientes", () => {
  it("un partido que viene sin responder está pendiente", () => {
    expect(hayPendientes([fila("pendiente")], new Set(), AHORA)).toBe(true);
  });

  it("si ya respondió, o el partido pasó o se canceló, no", () => {
    expect(hayPendientes([fila("juega")], new Set(), AHORA)).toBe(false);
    expect(hayPendientes([fila("pendiente", { fecha: "2026-12-11", hora: "10:00" })], new Set(), AHORA)).toBe(false);
    expect(hayPendientes([fila("pendiente", { cancelado_en: "2026-12-10T12:00:00Z" })], new Set(), AHORA)).toBe(false);
  });

  it("con la votación abierta y sin votar, está pendiente", () => {
    const jugado = fila("juega", { jugado: true, fecha: "2026-12-10", votacion_cierra_en: "2026-12-12T12:00:00Z" });
    expect(hayPendientes([jugado], new Set(), AHORA)).toBe(true);
    expect(hayPendientes([jugado], new Set(["p1"]), AHORA)).toBe(false);
  });

  it("con la votación cerrada, sin votación o sin haber jugado, no", () => {
    const base = { jugado: true, fecha: "2026-12-08", votacion_cierra_en: "2026-12-12T12:00:00Z" };
    expect(hayPendientes([fila("juega", { ...base, votacion_cierra_en: "2026-12-10T12:00:00Z" })], new Set(), AHORA)).toBe(
      false
    );
    expect(hayPendientes([fila("juega", { ...base, con_votacion: false })], new Set(), AHORA)).toBe(false);
    expect(hayPendientes([fila("no_juega", base)], new Set(), AHORA)).toBe(false);
  });
});
