import { describe, expect, it } from "vite-plus/test";
import { degreeNumber, resolveTarget } from "./target.ts";

describe("degreeNumber", () => {
  it.each([
    ["1", 1],
    ["b3", 3],
    ["bb7", 7],
    ["#11", 11],
    ["b13", 13],
    ["6", 6],
  ] as const)("%s -> %i", (d, n) => {
    expect(degreeNumber(d)).toBe(n);
  });
});

describe("resolveTarget", () => {
  it("resolves the 3rd per quality (枯葉: Cm7 -> b3, F7 -> 3)", () => {
    expect(resolveTarget("m7", 3)).toEqual(["b3"]);
    expect(resolveTarget("7", 3)).toEqual(["3"]);
    expect(resolveTarget("m7b5", 3)).toEqual(["b3"]);
  });

  it("resolves the 7th per quality", () => {
    expect(resolveTarget("maj7", 7)).toEqual(["7"]);
    expect(resolveTarget("7", 7)).toEqual(["b7"]);
    expect(resolveTarget("dim7", 7)).toEqual(["bb7"]);
  });

  it("returns every altered option for dominant tensions", () => {
    expect(resolveTarget("7", 9)).toEqual(["b9", "9", "#9"]);
    expect(resolveTarget("7", 13)).toEqual(["b13", "13"]);
  });

  it("returns nothing when the quality lacks the degree", () => {
    expect(resolveTarget("7sus4", 3)).toEqual([]);
    expect(resolveTarget("m6", 7)).toEqual([]);
    expect(resolveTarget("6", 7)).toEqual([]);
  });

  it("an avoided natural tension resolves to its available alteration", () => {
    expect(resolveTarget("maj7", 11)).toEqual(["#11"]); // 11 is avoid, #11 is available
  });

  it("chord tones win over tensions with the same number", () => {
    expect(resolveTarget("dim7", 7)).toEqual(["bb7"]);
  });
});
