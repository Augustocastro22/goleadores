import { describe, expect, it } from "vitest";
import { anioParaAvisar } from "./resumen-aviso";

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
