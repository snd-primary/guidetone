import { beatAt, beatTime, type Transport } from "./transport.ts";

export type Metronome = { stop(): void };

/**
 * Lookahead scheduler ("A Tale of Two Clocks"): a coarse JS timer schedules
 * every beat that falls within the next `lookahead` seconds, at its exact
 * AudioContext time. `onBeat` does the actual scheduling (clicks, bass…).
 */
export const startMetronome = (
  ctx: BaseAudioContext,
  transport: Transport,
  onBeat: (beat: number, time: number) => void,
  { firstBeat = 0, lookahead = 0.12, interval = 25 } = {},
): Metronome => {
  let next = Math.max(firstBeat, beatAt(transport, ctx.currentTime) + 1);
  const tick = () => {
    while (beatTime(transport, next) < ctx.currentTime + lookahead) {
      onBeat(next, beatTime(transport, next));
      next++;
    }
  };
  tick();
  const timer = setInterval(tick, interval);
  return { stop: () => clearInterval(timer) };
};

export const scheduleClick = (
  ctx: BaseAudioContext,
  time: number,
  { accent = false, gain = 0.4 } = {},
): void => {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.value = accent ? 1760 : 1175;
  env.gain.setValueAtTime(0, time);
  env.gain.linearRampToValueAtTime(accent ? gain : gain * 0.6, time + 0.001);
  env.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
  osc.connect(env).connect(ctx.destination);
  osc.start(time);
  osc.stop(time + 0.05);
};

/** Sustained bass note so the harmony can be heard without giving away the target. */
export const scheduleBass = (
  ctx: BaseAudioContext,
  time: number,
  midi: number,
  duration: number,
  { gain = 0.25 } = {},
): void => {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  env.gain.setValueAtTime(0, time);
  env.gain.linearRampToValueAtTime(gain, time + 0.01);
  env.gain.setTargetAtTime(gain * 0.5, time + 0.01, 0.3);
  env.gain.setTargetAtTime(0, time + duration - 0.05, 0.02);
  osc.connect(env).connect(ctx.destination);
  osc.start(time);
  osc.stop(time + duration + 0.1);
};
