/**
 * Beat/slot arithmetic on the AudioContext clock. Pure.
 *
 * A "slot" is one chord of the progression; it starts on a downbeat and lasts
 * `beatsPerChord` beats. Beat 0 is the first chord's downbeat; count-in beats
 * are negative.
 */
export type Transport = {
  /** AudioContext time of beat 0 (s). */
  readonly startTime: number;
  readonly bpm: number;
  readonly beatsPerChord: number;
};

export const secondsPerBeat = (bpm: number): number => 60 / bpm;

export const beatTime = ({ startTime, bpm }: Transport, beat: number): number =>
  startTime + beat * secondsPerBeat(bpm);

export const slotTime = (t: Transport, slot: number): number => beatTime(t, slot * t.beatsPerChord);

/** Beat containing `time` (floor). Negative during count-in. */
export const beatAt = (t: Transport, time: number): number =>
  Math.floor((time - t.startTime) / secondsPerBeat(t.bpm) + 1e-9);

/** Slot containing `time`, or -1 during count-in. */
export const slotAt = (t: Transport, time: number): number => {
  const beat = beatAt(t, time);
  return beat < 0 ? -1 : Math.floor(beat / t.beatsPerChord);
};

/** Whether `beat` is a chord downbeat. */
export const isDownbeat = (t: Transport, beat: number): boolean =>
  beat >= 0 && beat % t.beatsPerChord === 0;
