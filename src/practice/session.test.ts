import { describe, expect, it } from "vite-plus/test";
import type { NoteEvent } from "../audio/onset.ts";
import type { Transport } from "../clock/transport.ts";
import { parseChord, type Chord } from "../theory/index.ts";
import { estimateLatency } from "./calibrate.ts";
import { createSession, planSlot } from "./session.ts";

const chords = (...s: string[]) => s.map((x) => parseChord(x)!) as Chord[];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const note = (onsetTime: number, midi: number): NoteEvent => ({
  type: "note",
  onsetTime,
  frequency: hz(midi),
  clarity: 0.95,
});

// 120 bpm, 4 beats per chord -> a chord every 2 s, starting at t = 10
const transport: Transport = { startTime: 10, bpm: 120, beatsPerChord: 4 };
const progression = chords("Cm7", "F7", "Bbmaj7", "D7sus4");

describe("planSlot", () => {
  it("cycles the progression and resolves the drill's degree per chord", () => {
    const cfg = { progression, transport, target: 3 as const };
    expect(planSlot(cfg, 0)).toMatchObject({ targets: ["b3"], beatTime: 10 });
    expect(planSlot(cfg, 1)).toMatchObject({ targets: ["3"], beatTime: 12 });
    expect(planSlot(cfg, 3).targets).toEqual([]); // sus4 has no 3rd
    expect(planSlot(cfg, 4)).toMatchObject({ chord: { symbol: "Cm7" }, beatTime: 18 });
  });
});

describe("createSession", () => {
  it("judges each downbeat, then skipped / missed", () => {
    const s = createSession({ progression, transport, target: 3 });
    s.addNote(note(10.02, 63)); // Eb on Cm7 -> b3 hit
    s.addNote(note(12.03, 65)); // F on F7 -> root, wrong
    expect(s.tick(10.1)).toEqual([]); // still within the window
    const r = s.tick(16.5);
    expect(r.map((x) => x.status)).toEqual(["judged", "judged", "missed", "skipped"]);
    const [a, b] = r;
    expect(a.status === "judged" && a.judgement.success).toBe(true);
    expect(b.status === "judged" && b.judgement.pitch.detected.degree).toBe("1");
  });

  it("applies latency to both attribution and timing", () => {
    const s = createSession({
      progression,
      transport,
      target: 3,
      options: { latency: 0.15 },
    });
    s.addNote(note(10.16, 63)); // heard/played 160 ms after the click -> 10 ms after correction
    const [r] = s.tick(11);
    expect(r.status).toBe("judged");
    if (r.status === "judged") {
      expect(r.judgement.timing.verdict).toBe("onTime");
      expect(r.judgement.timing.offsetMs).toBeCloseTo(10);
    }
  });

  it("picks the note closest to the downbeat", () => {
    const s = createSession({ progression, transport, target: 3 });
    s.addNote(note(9.85, 60)); // C, early
    s.addNote(note(10.01, 63)); // Eb, on time
    s.addNote(note(10.2, 67)); // G, late
    const [r] = s.tick(11);
    expect(r.status === "judged" && r.note.onsetTime).toBe(10.01);
  });

  it("reports early / late notes within reach", () => {
    const s = createSession({ progression, transport, target: 3 });
    s.addNote(note(10.2, 63));
    const [r] = s.tick(11);
    expect(r.status === "judged" && r.judgement.timing.verdict).toBe("late");
    expect(r.status === "judged" && r.judgement.success).toBe(false);
  });
});

describe("estimateLatency", () => {
  const t: Transport = { startTime: 0, bpm: 90, beatsPerChord: 4 };
  const spb = 60 / 90;

  it("takes the median offset after each click", () => {
    const offs = [0.11, 0.12, 0.13, 0.12, 0.3, 0.12];
    const est = estimateLatency(
      offs.map((o, i) => i * spb + o),
      t,
    );
    expect(est?.latency).toBeCloseTo(0.12);
    expect(est?.samples).toBe(6);
  });

  it("attributes slightly early taps to the upcoming click", () => {
    const est = estimateLatency([spb - 0.02, 2 * spb - 0.01, 3 * spb + 0.01, 4 * spb], t);
    expect(est?.latency).toBeCloseTo(-0.005);
  });

  it("needs enough samples", () => {
    expect(estimateLatency([0.1, spb + 0.1], t)).toBeNull();
  });
});
