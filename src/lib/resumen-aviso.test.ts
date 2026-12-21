import { describe, expect, it } from "vitest";
import { anioParaAvisar, anioParaRecordar, aQuienesRecordar } from "./resumen-aviso";

describe("cuándo se manda la notificación del resumen", () => {
  it("el día de salida y, si el cron falló, los dos días siguientes", () => {
    const salida = "2026-12-23";
    expect(anioParaAvisar("2026-12-22", salida)).toBeNull();
    expect(anioParaAvisar("2026-12-23", salida)).toBe(2026);
    expect(anioParaAvisar("2026-12-25", salida)).toBe(2026);
    expect(anioParaAvisar("2026-12-26", salida)).toBeNull();
    expect(anioParaAvisar("2027-01-10", salida)).toBeNull();
  });

  it("sin día de salida definido no se manda", () => {
    expect(anioParaAvisar("2026-12-23", null)).toBeNull();
  });
});

describe("el recordatorio", () => {
  it("a los dos días de la salida y, si el cron falló, al día siguiente", () => {
    const salida = "2026-12-21";
    expect(anioParaRecordar("2026-12-21", salida)).toBeNull();
    expect(anioParaRecordar("2026-12-22", salida)).toBeNull();
    expect(anioParaRecordar("2026-12-23", salida)).toBe(2026);
    expect(anioParaRecordar("2026-12-24", salida)).toBe(2026);
    expect(anioParaRecordar("2026-12-25", salida)).toBeNull();
    expect(anioParaRecordar("2027-01-10", salida)).toBeNull();
  });

  it("sin día de salida definido no se manda", () => {
    expect(anioParaRecordar("2026-12-23", null)).toBeNull();
  });

  it("solo a los que jugaron y no entraron a la app desde que salió, una vez cada uno", () => {
    // Las visitas vienen una por día: el que entró dos días aparece dos veces.
    expect(aQuienesRecordar(["ana", "beto", "caro", "dani", "ana"], ["beto", "beto", "dani", "otro"])).toEqual(["ana", "caro"]);
    expect(aQuienesRecordar(["ana"], [])).toEqual(["ana"]);
    expect(aQuienesRecordar([], ["ana"])).toEqual([]);
  });
});
