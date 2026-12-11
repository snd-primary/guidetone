import { QUALITIES } from "./chord-qualities.ts";
import type { Chord } from "./chord.ts";
import { degreeSemitones, type Degree } from "./degree.ts";

export type NoteRole = "chordTone" | "tension" | "avoid" | "outside";

export type Classification =
  | {
      readonly role: "chordTone" | "tension" | "avoid";
      readonly degree: Degree;
      readonly semitones: number;
    }
  | { readonly role: "outside"; readonly degree: null; readonly semitones: number };

const mod12 = (n: number): number => ((n % 12) + 12) % 12;

/** Classify an (integer) MIDI note against a chord, octave-independent. */
export const classifyNote = (chord: Chord, midi: number): Classification => {
  const semitones = mod12(Math.round(midi) - chord.rootChroma);
  const def = QUALITIES[chord.quality];
  const groups = [
    ["chordTone", def.chordTones],
    ["tension", def.tensions],
    ["avoid", def.avoid],
  ] as const;
  for (const [role, degrees] of groups) {
    const degree = degrees.find((d) => degreeSemitones(d) === semitones);
    if (degree !== undefined) return { role, degree, semitones };
  }
  return { role: "outside", degree: null, semitones };
};
