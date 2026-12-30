import { describe, expect, it } from "vitest";
import { insigniaDeRivales } from "./insignia-rivales";

describe("insigniaDeRivales", () => {
  it.each([
    [0, null, 1, 1],
    [1, 1, 3, 2],
    [2, 1, 3, 1],
    [3, 3, 5, 2],
    [9, 5, 10, 1],
    [10, 10, null, 0],
    [14, 10, null, 0],
  ])("con %i rivales", (sumados, ganada, siguiente, faltan) => {
    expect(insigniaDeRivales(sumados)).toEqual({ ganada, siguiente, faltan });
  });
});
