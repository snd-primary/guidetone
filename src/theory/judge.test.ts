import { describe, expect, it } from "vite-plus/test";
import { parseChord } from "./chord.ts";
import { frequencyToMidi, judgeAttempt, judgePitch, judgeTiming } from "./judge.ts";

const chord = (s: string) => parseChord(s)!;
const midiToFrequency = (midi: number, cents = 0) => 440 * 2 ** ((midi - 69 + cents / 100) / 12);

describe("frequencyToMidi", () => {
  it("maps A4 to 69 and respects a custom reference", () => {
    expect(frequencyToMidi(440)).toBeCloseTo(69);
    expect(frequencyToMidi(442, 442)).toBeCloseTo(69);
    expect(frequencyToMidi(261.6256)).toBeCloseTo(60, 3);
  });
});

describe("judgePitch", () => {
  const f7 = chord("F7");

  it("hits when landing on the target degree", () => {
    // A3 (57) is the 3rd of F7
    const r = judgePitch(f7, "3", midiToFrequency(57));
    expect(r).toMatchObject({ midi: 57, inTune: true, hit: true });
    expect(r.detected.degree).toBe("3");
  });

  it("misses on another degree but still reports what was played", () => {
    const r = judgePitch(f7, "3", midiToFrequency(63)); // Eb = b7
    expect(r.hit).toBe(false);
    expect(r.detected).toMatchObject({ role: "chordTone", degree: "b7" });
  });

  it("can target tensions", () => {
    expect(judgePitch(f7, "b9", midiToFrequency(66)).hit).toBe(true); // Gb
  });

  it("rejects out-of-tune notes beyond the tolerance", () => {
    const sharp = judgePitch(f7, "3", midiToFrequency(57, 45));
    expect(sharp.midi).toBe(57);
    expect(sharp.cents).toBeCloseTo(45);
    expect(sharp.inTune).toBe(false);
    expect(sharp.hit).toBe(false);
    expect(judgePitch(f7, "3", midiToFrequency(57, 45), { centsTolerance: 50 }).hit).toBe(true);
  });
});

describe("judgeTiming", () => {
  it("is on time within the window", () => {
    expect(judgeTiming(10.05, 10)).toEqual({ offsetMs: 50, verdict: "onTime" });
    expect(judgeTiming(9.92, 10).verdict).toBe("onTime");
  });

  it("is early / late outside the window", () => {
    expect(judgeTiming(9.9, 10).verdict).toBe("early");
    expect(judgeTiming(10.1, 10).verdict).toBe("late");
  });

  it("subtracts input latency before judging", () => {
    expect(judgeTiming(10.12, 10).verdict).toBe("late");
    expect(judgeTiming(10.12, 10, { latency: 0.06 })).toEqual({ offsetMs: 60, verdict: "onTime" });
  });
});

describe("judgeAttempt", () => {
  it("succeeds only when pitch and timing both pass", () => {
    const base = { chord: chord("Bbmaj7"), target: "3" as const, beatTime: 4 };
    expect(judgeAttempt({ ...base, frequency: midiToFrequency(62), onsetTime: 4.02 }).success).toBe(
      true,
    );
    expect(judgeAttempt({ ...base, frequency: midiToFrequency(62), onsetTime: 4.2 }).success).toBe(
      false,
    );
    expect(judgeAttempt({ ...base, frequency: midiToFrequency(65), onsetTime: 4.02 }).success).toBe(
      false,
    );
  });
});

describe("judgePitch with several acceptable degrees", () => {
  it("accepts any of them", () => {
    const c7 = chord("C7");
    const nines = ["b9", "9", "#9"] as const;
    expect(judgePitch(c7, nines, midiToFrequency(61)).hit).toBe(true); // Db
    expect(judgePitch(c7, nines, midiToFrequency(63)).hit).toBe(true); // D#
    expect(judgePitch(c7, nines, midiToFrequency(64)).hit).toBe(false); // E = 3
  });
});
