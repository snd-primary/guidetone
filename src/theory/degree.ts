/**
 * Degree labels relative to a chord root.
 *
 * A label is a *spelling* (what we call the note), kept separate from its
 * pitch class offset (`semitones`). `#11` and `b5` share 6 semitones but are
 * different degrees; which one applies is decided by the chord quality.
 *
 * `interval` is the tonal.js interval name, used to spell the actual note
 * (e.g. the bb7 of C is Bbb, not A).
 */
export const DEGREES = {
  "1": { semitones: 0, interval: "1P" },
  b9: { semitones: 1, interval: "2m" },
  "9": { semitones: 2, interval: "2M" },
  "#9": { semitones: 3, interval: "2A" },
  b3: { semitones: 3, interval: "3m" },
  "3": { semitones: 4, interval: "3M" },
  "4": { semitones: 5, interval: "4P" },
  "11": { semitones: 5, interval: "4P" },
  "#11": { semitones: 6, interval: "4A" },
  b5: { semitones: 6, interval: "5d" },
  "5": { semitones: 7, interval: "5P" },
  "#5": { semitones: 8, interval: "5A" },
  b13: { semitones: 8, interval: "6m" },
  "6": { semitones: 9, interval: "6M" },
  "13": { semitones: 9, interval: "6M" },
  bb7: { semitones: 9, interval: "7d" },
  b7: { semitones: 10, interval: "7m" },
  "7": { semitones: 11, interval: "7M" },
} as const satisfies Record<string, { semitones: number; interval: string }>;

export type Degree = keyof typeof DEGREES;

export const degreeSemitones = (degree: Degree): number => DEGREES[degree].semitones;
