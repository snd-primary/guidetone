/**
 * Onset + pitch tracking over analysis frames. Pure: no Web Audio here, so it
 * is driven by real frames in the browser and by synthetic frames in tests.
 */

export type Frame = {
  /** Time of the frame's attack estimate on the AudioContext clock (s). */
  readonly time: number;
  /** RMS of the most recent window. */
  readonly level: number;
  /** Detected fundamental (Hz), or null when no usable pitch. */
  readonly frequency: number | null;
  /** Pitch detector clarity, 0..1. */
  readonly clarity: number;
};

/** An attack, pitched or not (used for latency calibration with muted strings). */
export type OnsetEvent = { readonly type: "onset"; readonly time: number };

/** An attack whose pitch became readable shortly after. */
export type NoteEvent = {
  readonly type: "note";
  readonly onsetTime: number;
  readonly frequency: number;
  readonly clarity: number;
};

export type DetectorEvent = OnsetEvent | NoteEvent;

export type OnsetOptions = {
  /** Minimum level for an attack. */
  readonly threshold?: number;
  /** An attack is a level jump of at least this ratio over the previous frame. */
  readonly attackRatio?: number;
  /** Ignore re-triggers closer than this (s). */
  readonly minInterval?: number;
  /** How long after an attack to wait for a clear pitch (s). Pick transients are unpitched. */
  readonly pitchWindow?: number;
  readonly minClarity?: number;
};

export type OnsetDetector = {
  push(frame: Frame): DetectorEvent[];
  reset(): void;
};

export const createOnsetDetector = ({
  threshold = 0.02,
  attackRatio = 1.8,
  minInterval = 0.07,
  pitchWindow = 0.12,
  minClarity = 0.9,
}: OnsetOptions = {}): OnsetDetector => {
  let prevLevel = 0;
  let lastOnset = Number.NEGATIVE_INFINITY;
  let pending: number | null = null;

  return {
    push(frame) {
      const events: DetectorEvent[] = [];

      const isAttack =
        frame.level >= threshold &&
        frame.level >= prevLevel * attackRatio &&
        frame.time - lastOnset >= minInterval;
      prevLevel = frame.level;

      if (isAttack) {
        lastOnset = frame.time;
        pending = frame.time;
        events.push({ type: "onset", time: frame.time });
      }

      if (pending !== null) {
        if (frame.frequency !== null && frame.clarity >= minClarity) {
          events.push({
            type: "note",
            onsetTime: pending,
            frequency: frame.frequency,
            clarity: frame.clarity,
          });
          pending = null;
        } else if (frame.time - pending > pitchWindow) {
          pending = null;
        }
      }
      return events;
    },
    reset() {
      prevLevel = 0;
      lastOnset = Number.NEGATIVE_INFINITY;
      pending = null;
    },
  };
};

/**
 * Level of the most recent `window` samples, and how many samples before the
 * end of the buffer the attack in that window started (first sample reaching
 * half the window's peak). Used to place an onset more precisely than the
 * polling interval.
 */
export const analyseTail = (
  buffer: ArrayLike<number>,
  window: number,
): { level: number; attackSamplesAgo: number } => {
  const start = Math.max(0, buffer.length - window);
  let sum = 0;
  let peak = 0;
  for (let i = start; i < buffer.length; i++) {
    const v = buffer[i];
    sum += v * v;
    peak = Math.max(peak, Math.abs(v));
  }
  const n = buffer.length - start;
  let attack = start;
  for (let i = start; i < buffer.length; i++) {
    if (Math.abs(buffer[i]) >= peak / 2) {
      attack = i;
      break;
    }
  }
  return { level: n > 0 ? Math.sqrt(sum / n) : 0, attackSamplesAgo: buffer.length - attack };
};
