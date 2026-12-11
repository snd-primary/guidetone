import { describe, expect, it } from "vite-plus/test";
import { QUALITIES, QUALITY_IDS, targetableDegrees } from "./chord-qualities.ts";
import { degreeSemitones } from "./degree.ts";

describe("QUALITIES dictionary invariants", () => {
  it.each(QUALITY_IDS)("%s: no two listed degrees share a pitch class", (id) => {
    const { chordTones, tensions, avoid } = QUALITIES[id];
    const all = [...chordTones, ...tensions, ...avoid];
    const semis = all.map(degreeSemitones);
    expect(new Set(semis).size).toBe(semis.length);
  });

  it.each(QUALITY_IDS)("%s: always contains the root as a chord tone", (id) => {
    expect(QUALITIES[id].chordTones).toContain("1");
  });

  it("aliases are unique across qualities", () => {
    const aliases = QUALITY_IDS.flatMap((id) => QUALITIES[id].aliases);
    expect(new Set(aliases).size).toBe(aliases.length);
  });
});

describe("targetableDegrees", () => {
  it("is chord tones + tensions, excluding avoid notes", () => {
    expect(targetableDegrees("maj7")).toEqual(["1", "3", "5", "7", "9", "#11", "13"]);
    expect(targetableDegrees("maj7")).not.toContain("11");
  });

  it("dominant offers altered tensions", () => {
    expect(targetableDegrees("7")).toEqual(expect.arrayContaining(["b9", "#9", "#11", "b13"]));
  });
});
