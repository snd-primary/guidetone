import type { NoteEvent } from "../audio/onset.ts";
import { secondsPerBeat, slotTime, type Transport } from "../clock/transport.ts";
import {
  judgeAttempt,
  resolveTarget,
  type AttemptJudgement,
  type Chord,
  type Degree,
  type DegreeNumber,
  type PitchOptions,
  type TimingOptions,
} from "../theory/index.ts";

export type SlotPlan = {
  readonly index: number;
  readonly chord: Chord;
  /** Acceptable degrees for the drill's degree number; empty = nothing to aim at. */
  readonly targets: readonly Degree[];
  readonly beatTime: number;
};

export type SlotResult =
  | { readonly status: "skipped"; readonly slot: SlotPlan }
  | { readonly status: "missed"; readonly slot: SlotPlan }
  | {
      readonly status: "judged";
      readonly slot: SlotPlan;
      readonly note: NoteEvent;
      readonly judgement: AttemptJudgement;
    };

export type SessionConfig = {
  readonly progression: readonly Chord[];
  readonly transport: Transport;
  readonly target: DegreeNumber;
  readonly options?: PitchOptions &
    TimingOptions & {
      /** How far from the downbeat (s) a note may be and still be attributed to it. */
      readonly reach?: number;
      /** Extra wait before finalizing, covering the detector's pitch window (s). */
      readonly settle?: number;
    };
};

export const planSlot = (
  { progression, transport, target }: SessionConfig,
  index: number,
): SlotPlan => {
  const chord = progression[index % progression.length];
  return {
    index,
    chord,
    targets: resolveTarget(chord.quality, target),
    beatTime: slotTime(transport, index),
  };
};

/**
 * Judges the downbeat of each slot against the notes played around it.
 * Pure: feed notes with `addNote`, advance with `tick(now)`.
 */
export const createSession = (config: SessionConfig) => {
  const { transport, options = {} } = config;
  const latency = options.latency ?? 0;
  const reach = options.reach ?? Math.min(0.3, secondsPerBeat(transport.bpm) / 2);
  const settle = options.settle ?? 0.15;

  let notes: NoteEvent[] = [];
  let nextSlot = 0;

  const finalize = (slot: SlotPlan): SlotResult => {
    if (slot.targets.length === 0) return { status: "skipped", slot };
    let best: NoteEvent | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const n of notes) {
      const dist = Math.abs(n.onsetTime - latency - slot.beatTime);
      if (dist <= reach && dist < bestDist) {
        best = n;
        bestDist = dist;
      }
    }
    if (best === null) return { status: "missed", slot };
    const judgement = judgeAttempt(
      {
        chord: slot.chord,
        target: slot.targets,
        frequency: best.frequency,
        onsetTime: best.onsetTime,
        beatTime: slot.beatTime,
      },
      options,
    );
    return { status: "judged", slot, note: best, judgement };
  };

  return {
    plan: (index: number) => planSlot(config, index),
    addNote(note: NoteEvent) {
      notes.push(note);
    },
    /** Finalize every slot whose window has fully passed. */
    tick(now: number): SlotResult[] {
      const results: SlotResult[] = [];
      for (;;) {
        const slot = planSlot(config, nextSlot);
        if (now < slot.beatTime + latency + reach + settle) break;
        results.push(finalize(slot));
        nextSlot++;
      }
      if (results.length > 0) {
        const horizon = slotTime(transport, nextSlot) - reach + latency;
        notes = notes.filter((n) => n.onsetTime >= horizon);
      }
      return results;
    },
  };
};

export type Session = ReturnType<typeof createSession>;
