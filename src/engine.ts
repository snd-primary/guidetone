import { startInput, type AudioInput } from "./audio/input.ts";
import type { Frame, NoteEvent } from "./audio/onset.ts";
import { scheduleBass, scheduleClick, startMetronome } from "./clock/metronome.ts";
import { beatAt, isDownbeat, secondsPerBeat, slotAt, type Transport } from "./clock/transport.ts";
import { estimateLatency, type LatencyEstimate } from "./practice/calibrate.ts";
import { createSession, type SlotResult } from "./practice/session.ts";
import type { Chord, DegreeNumber } from "./theory/index.ts";

/**
 * Imperative glue between Web Audio and the pure modules. The UI only sees
 * callbacks; everything time-critical stays on the AudioContext clock.
 */

let shared: AudioContext | null = null;

const audioContext = async (): Promise<AudioContext> => {
  shared ??= new AudioContext({ latencyHint: "interactive" });
  if (shared.state !== "running") await shared.resume();
  return shared;
};

/** Bass sits below the guitar (E1–D#2) so its pitch is never read as a played note. */
const bassMidi = (chord: Chord) => 28 + ((chord.rootChroma - 4 + 12) % 12);
const GUITAR_MIN_HZ = 78; // above D#2 (77.8 Hz), below low E (82.4 Hz)

export type Position = { readonly beat: number; readonly slot: number };

export type PracticeConfig = {
  readonly progression: readonly Chord[];
  readonly bpm: number;
  readonly beatsPerChord: number;
  readonly target: DegreeNumber;
  readonly latency: number;
  readonly centsTolerance: number;
  readonly timingWindow: number;
  readonly bass: boolean;
  readonly countIn?: number;
};

export type PracticeHandlers = {
  readonly onFrame?: (frame: Frame) => void;
  readonly onNote?: (note: NoteEvent) => void;
  readonly onResults?: (results: SlotResult[]) => void;
  readonly onPosition?: (position: Position) => void;
};

const watchPosition = (
  ctx: AudioContext,
  transport: Transport,
  onPosition: ((p: Position) => void) | undefined,
) => {
  let last = Number.NaN;
  return setInterval(() => {
    // Follow what the player hears, not what has been scheduled.
    const heard = ctx.currentTime - (ctx.outputLatency || 0);
    const beat = beatAt(transport, heard);
    if (beat !== last) {
      last = beat;
      onPosition?.({ beat, slot: slotAt(transport, heard) });
    }
  }, 15);
};

export const startPractice = async (
  config: PracticeConfig,
  handlers: PracticeHandlers,
): Promise<() => void> => {
  const ctx = await audioContext();
  const countIn = config.countIn ?? config.beatsPerChord;
  const spb = secondsPerBeat(config.bpm);
  const transport: Transport = {
    startTime: ctx.currentTime + 0.3 + countIn * spb,
    bpm: config.bpm,
    beatsPerChord: config.beatsPerChord,
  };
  const session = createSession({
    progression: config.progression,
    transport,
    target: config.target,
    options: {
      latency: config.latency,
      centsTolerance: config.centsTolerance,
      window: config.timingWindow,
    },
  });

  const input: AudioInput = await startInput(
    ctx,
    (e) => {
      if (e.type !== "note") return;
      session.addNote(e);
      handlers.onNote?.(e);
    },
    handlers.onFrame,
    { minFrequency: GUITAR_MIN_HZ },
  );

  const metronome = startMetronome(
    ctx,
    transport,
    (beat, time) => {
      const down = isDownbeat(transport, beat);
      scheduleClick(ctx, time, { accent: down || beat === -countIn });
      if (config.bass && down) {
        const chord = config.progression[(beat / config.beatsPerChord) % config.progression.length];
        scheduleBass(ctx, time, bassMidi(chord), config.beatsPerChord * spb);
      }
    },
    { firstBeat: -countIn },
  );

  const judging = setInterval(() => {
    const results = session.tick(ctx.currentTime);
    if (results.length > 0) handlers.onResults?.(results);
  }, 50);
  const position = watchPosition(ctx, transport, handlers.onPosition);

  return () => {
    metronome.stop();
    input.stop();
    clearInterval(judging);
    clearInterval(position);
  };
};

export type CalibrationHandlers = {
  readonly onOnset?: (count: number) => void;
  readonly onPosition?: (position: Position) => void;
  readonly onDone: (estimate: LatencyEstimate | null) => void;
};

/** Play `clicks` clicks; the player hits muted strings on each. */
export const startCalibration = async (
  handlers: CalibrationHandlers,
  { bpm = 90, clicks = 12, countIn = 4 } = {},
): Promise<() => void> => {
  const ctx = await audioContext();
  const spb = secondsPerBeat(bpm);
  const transport: Transport = {
    startTime: ctx.currentTime + 0.3 + countIn * spb,
    bpm,
    beatsPerChord: 4,
  };
  const onsets: number[] = [];

  const input = await startInput(
    ctx,
    (e) => {
      if (e.type !== "onset" || e.time < transport.startTime - 0.1) return;
      onsets.push(e.time);
      handlers.onOnset?.(onsets.length);
    },
    undefined,
    { minFrequency: GUITAR_MIN_HZ },
  );
  const metronome = startMetronome(
    ctx,
    transport,
    (beat, time) => {
      if (beat < clicks) scheduleClick(ctx, time, { accent: beat < 0 ? beat === -countIn : true });
    },
    { firstBeat: -countIn },
  );
  const position = watchPosition(ctx, transport, handlers.onPosition);

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    metronome.stop();
    input.stop();
    clearInterval(position);
    clearTimeout(done);
  };
  const done = setTimeout(
    () => {
      stop();
      handlers.onDone(estimateLatency(onsets, transport));
    },
    (transport.startTime + clicks * spb + 0.5 - ctx.currentTime) * 1000,
  );
  return stop;
};
