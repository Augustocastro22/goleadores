import { describe, expect, it } from "vitest";
import { promedioGoles } from "./promedio";

describe("promedioGoles", () => {
  it("redondea a un decimal con coma", () => {
    expect(promedioGoles(18, 17)).toBe("1,1");
    expect(promedioGoles(12, 17)).toBe("0,7");
    expect(promedioGoles(5, 2)).toBe("2,5");
  });

  it("muestra el decimal aunque sea cero", () => {
    expect(promedioGoles(0, 7)).toBe("0,0");
    expect(promedioGoles(14, 7)).toBe("2,0");
  });

  it("sin partidos no hay promedio", () => {
    expect(promedioGoles(0, 0)).toBeNull();
    expect(promedioGoles(3, 0)).toBeNull();
  });
});
