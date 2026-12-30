import { describe, expect, it } from "vitest";
import { recordatorioAlAdmin } from "./mensajes-rival";
import { tocaRecordarAlRival } from "./recordatorio-rival";

const HOY = "2026-12-29";

describe("tocaRecordarAlRival", () => {
  it("cargado ayer (en Argentina) y jugado hace poco: sí", () => {
    // Las 23:30 del 28 en Argentina ya son el 29 en UTC.
    expect(tocaRecordarAlRival({ fecha: "2026-12-28", resultado_cargado_en: "2026-12-29T02:30:00Z" }, HOY)).toBe(true);
    expect(tocaRecordarAlRival({ fecha: "2026-12-25", resultado_cargado_en: "2026-12-28T15:00:00Z" }, HOY)).toBe(true);
  });

  it("cargado hoy o hace dos días: no", () => {
    expect(tocaRecordarAlRival({ fecha: "2026-12-28", resultado_cargado_en: "2026-12-29T12:00:00Z" }, HOY)).toBe(false);
    expect(tocaRecordarAlRival({ fecha: "2026-12-27", resultado_cargado_en: "2026-12-27T23:00:00Z" }, HOY)).toBe(false);
  });

  it("uno viejo cargado ayer, o sin la fecha de carga: no", () => {
    expect(tocaRecordarAlRival({ fecha: "2026-12-20", resultado_cargado_en: "2026-12-28T15:00:00Z" }, HOY)).toBe(false);
    expect(tocaRecordarAlRival({ fecha: "2026-12-28", resultado_cargado_en: null }, HOY)).toBe(false);
  });
});

describe("recordatorioAlAdmin", () => {
  it("dice qué gana según cómo salió", () => {
    expect(recordatorioAlAdmin("Los Halcones", { mios: 5, suyos: 3 })).toEqual({
      title: "Que Los Halcones confirme el 5 a 3",
      body: "Todavía no le mandaste el resultado. Cuando lo confirman, queda verificado para los dos.",
    });
    expect(recordatorioAlAdmin("Los Halcones", { mios: 2, suyos: 3 }).title).toBe("Pediles la revancha a Los Halcones");
    expect(recordatorioAlAdmin("Los Halcones", { mios: 2, suyos: 2 }).title).toBe("Hay que desempatar con Los Halcones");
  });
});
