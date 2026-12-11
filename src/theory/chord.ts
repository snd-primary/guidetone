import { Note } from "tonal";
import { QUALITIES, QUALITY_IDS, type QualityId } from "./chord-qualities.ts";
import { DEGREES, type Degree } from "./degree.ts";

export type Chord = {
  readonly symbol: string;
  /** Root as written, e.g. "Bb" (spelling preserved). */
  readonly root: string;
  /** Root pitch class, 0 = C. */
  readonly rootChroma: number;
  readonly quality: QualityId;
};

const ALIAS_TO_QUALITY: ReadonlyMap<string, QualityId> = new Map(
  QUALITY_IDS.flatMap((id) => QUALITIES[id].aliases.map((alias) => [alias, id] as const)),
);

const SYMBOL_PATTERN = /^([A-G](?:#|b)?)(.*)$/;

/** Parse a chord symbol like "Gm7", "C7", "Bbmaj7", "F#m7b5". Returns null if unsupported. */
export const parseChord = (symbol: string): Chord | null => {
  const match = SYMBOL_PATTERN.exec(symbol.trim());
  if (!match) return null;
  const [, root, suffix] = match;
  const quality = ALIAS_TO_QUALITY.get(suffix);
  if (quality === undefined) return null;
  return { symbol: symbol.trim(), root, rootChroma: Note.chroma(root), quality };
};

/** Spell the note for a degree of a chord, e.g. (Cdim7, "bb7") -> "Bbb". */
export const spellDegree = (chord: Chord, degree: Degree): string =>
  Note.transpose(chord.root, DEGREES[degree].interval);

/** Parse a progression written as symbols separated by spaces, commas or bars. */
export const parseProgression = (text: string): { chords: Chord[]; invalid: string[] } => {
  const chords: Chord[] = [];
  const invalid: string[] = [];
  for (const token of text.split(/[\s,|]+/).filter(Boolean)) {
    const chord = parseChord(token);
    if (chord) chords.push(chord);
    else invalid.push(token);
  }
  return { chords, invalid };
};
