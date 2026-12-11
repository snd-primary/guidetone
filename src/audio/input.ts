import { PitchDetector } from "pitchy";
import {
  analyseTail,
  createOnsetDetector,
  type DetectorEvent,
  type Frame,
  type OnsetOptions,
} from "./onset.ts";

export type InputOptions = {
  readonly deviceId?: string;
  readonly onset?: OnsetOptions;
  /** Guitar range with some margin: low E ≈ 82 Hz, 24th fret high E ≈ 1319 Hz. */
  readonly minFrequency?: number;
  readonly maxFrequency?: number;
  /** Polling interval (ms). */
  readonly interval?: number;
};

export type AudioInput = {
  readonly stream: MediaStream;
  stop(): void;
};

const PITCH_SIZE = 2048;
const TAIL_SIZE = 1024;

/**
 * Open the mic and stream detector events. Times are on `ctx.currentTime`,
 * the same clock the metronome schedules on.
 *
 * v1 polls an AnalyserNode. Constant delay (analyser buffering, device
 * latency) is absorbed by latency calibration; an AudioWorklet would reduce
 * jitter if it turns out to matter.
 */
export const startInput = async (
  ctx: AudioContext,
  onEvent: (event: DetectorEvent) => void,
  onFrame?: (frame: Frame) => void,
  { deviceId, onset, minFrequency = 70, maxFrequency = 1400, interval = 10 }: InputOptions = {},
): Promise<AudioInput> => {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: deviceId ? { exact: deviceId } : undefined,
      // Voice processing destroys a guitar signal.
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = PITCH_SIZE;
  source.connect(analyser); // not to destination: no monitoring / feedback

  const buffer = new Float32Array(PITCH_SIZE);
  const pitch = PitchDetector.forFloat32Array(PITCH_SIZE);
  const detector = createOnsetDetector(onset);

  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buffer);
    const { level, attackSamplesAgo } = analyseTail(buffer, TAIL_SIZE);
    const [f, clarity] = pitch.findPitch(buffer, ctx.sampleRate);
    const frame: Frame = {
      time: ctx.currentTime - attackSamplesAgo / ctx.sampleRate,
      level,
      frequency: f >= minFrequency && f <= maxFrequency ? f : null,
      clarity,
    };
    onFrame?.(frame);
    for (const e of detector.push(frame)) onEvent(e);
  }, interval);

  return {
    stream,
    stop() {
      clearInterval(timer);
      source.disconnect();
      for (const t of stream.getTracks()) t.stop();
    },
  };
};
