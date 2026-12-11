import type { Chord } from "./chord.ts";
import { classifyNote, type Classification } from "./classify.ts";
import type { Degree } from "./degree.ts";

export const frequencyToMidi = (frequency: number, a4 = 440): number =>
  69 + 12 * Math.log2(frequency / a4);

export type PitchJudgement = {
  /** Nearest MIDI note. */
  readonly midi: number;
  /** Deviation from the nearest note, in cents (-50..50). */
  readonly cents: number;
  readonly inTune: boolean;
  readonly detected: Classification;
  /** Landed on the target degree and in tune. */
  readonly hit: boolean;
};

export type PitchOptions = {
  readonly a4?: number;
  /** Max |cents| counted as in tune. */
  readonly centsTolerance?: number;
};

/** One degree, or several where any counts (e.g. b9 / 9 / #9). */
export type Target = Degree | readonly Degree[];

const targetIncludes = (target: Target, degree: Degree | null): boolean =>
  degree !== null && (typeof target === "string" ? target === degree : target.includes(degree));

export const judgePitch = (
  chord: Chord,
  target: Target,
  frequency: number,
  { a4 = 440, centsTolerance = 40 }: PitchOptions = {},
): PitchJudgement => {
  const exact = frequencyToMidi(frequency, a4);
  const midi = Math.round(exact);
  const cents = (exact - midi) * 100;
  const inTune = Math.abs(cents) <= centsTolerance;
  const detected = classifyNote(chord, midi);
  return { midi, cents, inTune, detected, hit: inTune && targetIncludes(target, detected.degree) };
};

export type TimingVerdict = "early" | "onTime" | "late";

export type TimingJudgement = {
  /** Onset minus beat after latency correction, in ms. Negative = early. */
  readonly offsetMs: number;
  readonly verdict: TimingVerdict;
};

export type TimingOptions = {
  /** Measured input latency in seconds, subtracted from the onset. */
  readonly latency?: number;
  /** Half-width of the on-time window in seconds. */
  readonly window?: number;
};

/** All times are on the same clock (AudioContext.currentTime), in seconds. */
export const judgeTiming = (
  onsetTime: number,
  beatTime: number,
  { latency = 0, window = 0.08 }: TimingOptions = {},
): TimingJudgement => {
  const offset = onsetTime - latency - beatTime;
  // Round to whole µs so float noise does not flip a boundary verdict.
  const offsetMs = Math.round(offset * 1e6) / 1e3;
  const windowMs = window * 1e3;
  const verdict: TimingVerdict =
    offsetMs < -windowMs ? "early" : offsetMs > windowMs ? "late" : "onTime";
  return { offsetMs, verdict };
};

export type Attempt = {
  readonly chord: Chord;
  readonly target: Target;
  readonly frequency: number;
  readonly onsetTime: number;
  readonly beatTime: number;
};

export type AttemptJudgement = {
  readonly pitch: PitchJudgement;
  readonly timing: TimingJudgement;
  readonly success: boolean;
};

export const judgeAttempt = (
  { chord, target, frequency, onsetTime, beatTime }: Attempt,
  options: PitchOptions & TimingOptions = {},
): AttemptJudgement => {
  const pitch = judgePitch(chord, target, frequency, options);
  const timing = judgeTiming(onsetTime, beatTime, options);
  return { pitch, timing, success: pitch.hit && timing.verdict === "onTime" };
};
