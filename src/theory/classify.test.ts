import { describe, expect, it } from "vite-plus/test";
import { parseChord } from "./chord.ts";
import { classifyNote } from "./classify.ts";

const chord = (s: string) => parseChord(s)!;
// MIDI: C4 = 60
const C4 = 60;

describe("classifyNote", () => {
  it("classifies chord tones, tensions, avoid and outside", () => {
    const cmaj7 = chord("Cmaj7");
    expect(classifyNote(cmaj7, C4 + 4)).toEqual({ role: "chordTone", degree: "3", semitones: 4 });
    expect(classifyNote(cmaj7, C4 + 6)).toEqual({ role: "tension", degree: "#11", semitones: 6 });
    expect(classifyNote(cmaj7, C4 + 5)).toEqual({ role: "avoid", degree: "11", semitones: 5 });
    expect(classifyNote(cmaj7, C4 + 10)).toEqual({ role: "outside", degree: null, semitones: 10 });
  });

  it("is octave independent", () => {
    const g7 = chord("G7");
    // B is the 3rd of G7 in any octave
    for (const b of [47, 59, 71, 83]) {
      expect(classifyNote(g7, b).degree).toBe("3");
    }
  });

  it("same pitch class gets a different label depending on the quality", () => {
    // F# over C: #11 on Cmaj7, b5 on Cm7b5
    expect(classifyNote(chord("Cmaj7"), 66).degree).toBe("#11");
    expect(classifyNote(chord("Cm7b5"), 66).degree).toBe("b5");
    // Eb over C: #9 on C7, b3 on Cm7
    expect(classifyNote(chord("C7"), 63).degree).toBe("#9");
    expect(classifyNote(chord("Cm7"), 63).degree).toBe("b3");
  });

  it("works with non-C roots", () => {
    // D over Bbmaj7 = 3rd
    expect(classifyNote(chord("Bbmaj7"), 62)).toMatchObject({ role: "chordTone", degree: "3" });
  });
});
