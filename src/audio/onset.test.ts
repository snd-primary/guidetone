import { describe, expect, it } from "vite-plus/test";
import { analyseTail, createOnsetDetector, type DetectorEvent, type Frame } from "./onset.ts";

const FRAME = 0.016;
const silent = (t: number): Frame => ({ time: t, level: 0.002, frequency: null, clarity: 0 });
const transient = (t: number): Frame => ({ time: t, level: 0.3, frequency: null, clarity: 0.4 });
const tone = (t: number, level: number, frequency = 220): Frame => ({
  time: t,
  level,
  frequency,
  clarity: 0.97,
});

const run = (frames: Frame[]) => {
  const d = createOnsetDetector();
  return frames.flatMap((f) => d.push(f));
};
const notes = (events: DetectorEvent[]) => events.filter((e) => e.type === "note");
const onsets = (events: DetectorEvent[]) => events.filter((e) => e.type === "onset");

describe("createOnsetDetector", () => {
  it("emits an onset and then a note once the pitch is clear", () => {
    const events = run([silent(0), silent(FRAME), transient(2 * FRAME), tone(3 * FRAME, 0.25)]);
    expect(events).toEqual([
      { type: "onset", time: 2 * FRAME },
      { type: "note", onsetTime: 2 * FRAME, frequency: 220, clarity: 0.97 },
    ]);
  });

  it("does not re-trigger while a note sustains and decays", () => {
    const frames = [silent(0), tone(FRAME, 0.3)];
    for (let i = 2; i < 40; i++) frames.push(tone(i * FRAME, 0.3 * 0.95 ** i));
    expect(onsets(run(frames))).toHaveLength(1);
  });

  it("detects a re-pick over a decaying note", () => {
    const frames = [silent(0), tone(FRAME, 0.3)];
    for (let i = 2; i < 20; i++) frames.push(tone(i * FRAME, 0.3 * 0.85 ** i));
    frames.push(tone(20 * FRAME, 0.3, 330));
    const n = notes(run(frames));
    expect(n.map((e) => e.frequency)).toEqual([220, 330]);
  });

  it("ignores attacks below the threshold", () => {
    expect(run([silent(0), tone(FRAME, 0.01)])).toEqual([]);
  });

  it("suppresses re-triggers inside minInterval", () => {
    const events = run([silent(0), tone(FRAME, 0.1), tone(2 * FRAME, 0.25), tone(3 * FRAME, 0.6)]);
    expect(onsets(events)).toHaveLength(1);
  });

  it("reports an unpitched onset (muted strings) without a note", () => {
    const frames = [silent(0), transient(FRAME)];
    for (let i = 2; i < 15; i++) frames.push(silent(i * FRAME));
    const events = run(frames);
    expect(onsets(events)).toHaveLength(1);
    expect(notes(events)).toHaveLength(0);
  });
});

describe("analyseTail", () => {
  it("measures the tail level and where the attack starts", () => {
    const buf = new Float32Array(1024);
    for (let i = 1000; i < 1024; i++) buf[i] = 0.5;
    const { level, attackSamplesAgo } = analyseTail(buf, 256);
    expect(attackSamplesAgo).toBe(24);
    expect(level).toBeCloseTo(Math.sqrt((24 * 0.25) / 256));
  });

  it("is zero on silence", () => {
    expect(analyseTail(new Float32Array(512), 256).level).toBe(0);
  });
});
