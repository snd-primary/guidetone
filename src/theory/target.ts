import { QUALITIES, type QualityId } from "./chord-qualities.ts";
import type { Degree } from "./degree.ts";

/**
 * A degree *number* independent of quality: "3度" means 3 on a major chord and
 * b3 on a minor chord. This is what a drill targets across a progression.
 */
export const DEGREE_NUMBERS = [1, 3, 5, 7, 9, 11, 13] as const;
export type DegreeNumber = (typeof DEGREE_NUMBERS)[number];

/** "b9" -> 9, "bb7" -> 7, "#11" -> 11, "6" -> 6 */
export const degreeNumber = (degree: Degree): number => Number(degree.replace(/^[b#]+/, ""));

/**
 * Concrete degrees that satisfy a degree number on a quality.
 * - Usually one: 3 on m7 -> ["b3"].
 * - Several for altered tensions: 9 on 7 -> ["b9", "9", "#9"] (any counts).
 * - None when the quality has no such degree: 3 on 7sus4, 7 on m6.
 *
 * Chord tones win over tensions: 7 on dim7 is the chord tone bb7, not the
 * major-7th tension.
 */
export const resolveTarget = (quality: QualityId, n: DegreeNumber): Degree[] => {
  const { chordTones, tensions } = QUALITIES[quality];
  const match = (ds: readonly Degree[]) => ds.filter((d) => degreeNumber(d) === n);
  const tones = match(chordTones);
  return tones.length > 0 ? tones : match(tensions);
};
