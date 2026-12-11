import { describe, expect, it } from "vite-plus/test";
import { parseChord, parseProgression, spellDegree } from "./chord.ts";

describe("parseChord", () => {
  it.each([
    ["Cmaj7", "C", 0, "maj7"],
    ["CΔ7", "C", 0, "maj7"],
    ["Bbmaj7", "Bb", 10, "maj7"],
    ["C7", "C", 0, "7"],
    ["Gm7", "G", 7, "m7"],
    ["F#m7b5", "F#", 6, "m7b5"],
    ["Aø7", "A", 9, "m7b5"],
    ["Ebdim7", "Eb", 3, "dim7"],
    ["D7sus4", "D", 2, "7sus4"],
    ["Cm6", "C", 0, "m6"],
    ["  Am7  ", "A", 9, "m7"],
  ] as const)("%s -> root %s, quality %s", (symbol, root, rootChroma, quality) => {
    expect(parseChord(symbol)).toMatchObject({ root, rootChroma, quality });
  });

  it.each(["", "H7", "Cadd9", "cm7", "C#b7"])("rejects %j", (symbol) => {
    expect(parseChord(symbol)).toBeNull();
  });
});

describe("spellDegree", () => {
  const chord = (s: string) => parseChord(s)!;

  it("spells by interval, not by pitch class", () => {
    expect(spellDegree(chord("Cdim7"), "bb7")).toBe("Bbb");
    expect(spellDegree(chord("C7"), "#9")).toBe("D#");
    expect(spellDegree(chord("C7"), "b13")).toBe("Ab");
  });

  it("guide tones of 枯葉's ii-V-I in Bb", () => {
    expect(spellDegree(chord("Cm7"), "b3")).toBe("Eb");
    expect(spellDegree(chord("F7"), "3")).toBe("A");
    expect(spellDegree(chord("F7"), "b7")).toBe("Eb");
    expect(spellDegree(chord("Bbmaj7"), "3")).toBe("D");
  });
});

describe("parseProgression", () => {
  it("accepts spaces, commas and bar lines", () => {
    const { chords, invalid } = parseProgression("| Cm7 | F7, Bbmaj7 |Ebmaj7|");
    expect(chords.map((c) => c.symbol)).toEqual(["Cm7", "F7", "Bbmaj7", "Ebmaj7"]);
    expect(invalid).toEqual([]);
  });

  it("collects unsupported symbols", () => {
    expect(parseProgression("Dm7 Gadd9 C69").invalid).toEqual(["Gadd9", "C69"]);
  });
});
