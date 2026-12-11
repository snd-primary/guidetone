import type { Degree } from "./degree.ts";

/**
 * Chord quality dictionary.
 *
 * For each quality:
 * - chordTones: the notes that define the chord
 * - tensions:   available tensions (safe to land on)
 * - avoid:      scale notes that clash with a chord tone (classified, but not targetable)
 *
 * Any pitch class not listed is "outside".
 *
 * v1 looks at the quality only. Context-dependent availability (e.g. IIm7 vs
 * IIIm7, or a dominant resolving to major vs minor) is not modelled yet.
 *
 * Invariant (tested): within one quality, no two listed degrees share a pitch
 * class, so classification is unambiguous.
 */
export type QualityDef = {
  readonly name: string;
  /** Suffixes accepted after the root in a chord symbol. First one is canonical. */
  readonly aliases: readonly string[];
  readonly chordTones: readonly Degree[];
  readonly tensions: readonly Degree[];
  readonly avoid: readonly Degree[];
};

export const QUALITIES = {
  maj7: {
    name: "major 7th",
    aliases: ["maj7", "M7", "Δ7", "Δ"],
    chordTones: ["1", "3", "5", "7"],
    tensions: ["9", "#11", "13"],
    avoid: ["11"],
  },
  "6": {
    name: "major 6th",
    aliases: ["6"],
    chordTones: ["1", "3", "5", "6"],
    tensions: ["9", "#11"],
    avoid: ["11"],
  },
  "7": {
    name: "dominant 7th",
    aliases: ["7"],
    chordTones: ["1", "3", "5", "b7"],
    tensions: ["b9", "9", "#9", "#11", "b13", "13"],
    avoid: ["11"],
  },
  "7sus4": {
    name: "dominant 7th sus4",
    aliases: ["7sus4", "7sus"],
    chordTones: ["1", "4", "5", "b7"],
    tensions: ["9", "13"],
    avoid: ["3"],
  },
  m7: {
    name: "minor 7th",
    aliases: ["m7", "-7", "min7"],
    chordTones: ["1", "b3", "5", "b7"],
    tensions: ["9", "11", "13"],
    avoid: ["b9"],
  },
  m6: {
    name: "minor 6th",
    aliases: ["m6", "-6"],
    chordTones: ["1", "b3", "5", "6"],
    tensions: ["9", "11"],
    avoid: [],
  },
  mM7: {
    name: "minor major 7th",
    aliases: ["mM7", "m(maj7)", "mmaj7", "-Δ7"],
    chordTones: ["1", "b3", "5", "7"],
    tensions: ["9", "11", "13"],
    avoid: [],
  },
  m7b5: {
    name: "half-diminished",
    aliases: ["m7b5", "ø7", "ø", "-7b5"],
    chordTones: ["1", "b3", "b5", "b7"],
    tensions: ["9", "11", "b13"],
    avoid: ["b9"],
  },
  dim7: {
    name: "diminished 7th",
    aliases: ["dim7", "o7", "°7"],
    chordTones: ["1", "b3", "b5", "bb7"],
    tensions: ["9", "11", "b13", "7"],
    avoid: [],
  },
} as const satisfies Record<string, QualityDef>;

export type QualityId = keyof typeof QUALITIES;

export const QUALITY_IDS = Object.keys(QUALITIES) as QualityId[];

/** Degrees a player may choose as a landing target: chord tones + available tensions. */
export const targetableDegrees = (quality: QualityId): Degree[] => [
  ...QUALITIES[quality].chordTones,
  ...QUALITIES[quality].tensions,
];
