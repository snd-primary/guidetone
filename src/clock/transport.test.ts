import { describe, expect, it } from "vite-plus/test";
import { beatAt, beatTime, isDownbeat, slotAt, slotTime, type Transport } from "./transport.ts";

const t: Transport = { startTime: 10, bpm: 120, beatsPerChord: 4 };

describe("transport", () => {
  it("places beats and slots on the clock", () => {
    expect(beatTime(t, 0)).toBe(10);
    expect(beatTime(t, 3)).toBe(11.5);
    expect(beatTime(t, -2)).toBe(9); // count-in
    expect(slotTime(t, 2)).toBe(14);
  });

  it("finds the beat / slot containing a time", () => {
    expect(beatAt(t, 10)).toBe(0);
    expect(beatAt(t, 10.49)).toBe(0);
    expect(beatAt(t, 10.5)).toBe(1);
    expect(beatAt(t, 9.6)).toBe(-1);
    expect(slotAt(t, 9.6)).toBe(-1);
    expect(slotAt(t, 11.99)).toBe(0);
    expect(slotAt(t, 12)).toBe(1);
  });

  it("knows chord downbeats", () => {
    expect([0, 1, 4, 8, -4].map((b) => isDownbeat(t, b))).toEqual([true, false, true, true, false]);
  });
});
