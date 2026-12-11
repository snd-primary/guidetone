import { beatAt, beatTime, type Transport } from "../clock/transport.ts";

export type LatencyEstimate = {
  /** Median of onset minus nearest click (s). Round trip: speaker/headphones + mic. */
  readonly latency: number;
  /** Median absolute deviation (s): how steady the taps were. */
  readonly spread: number;
  readonly samples: number;
};

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Estimate round-trip latency from attacks played on clicks.
 * Each onset is matched to the latest click at or before it (within `maxLatency`),
 * since the player hears a click late and the mic reports the attack late.
 */
export const estimateLatency = (
  onsets: readonly number[],
  transport: Transport,
  { minSamples = 4, maxLatency = 0.4, earliest = -0.08 } = {},
): LatencyEstimate | null => {
  const offsets: number[] = [];
  for (const time of onsets) {
    const prev = beatTime(transport, beatAt(transport, time));
    const next = beatTime(transport, beatAt(transport, time) + 1);
    // Slightly early attacks belong to the next click.
    const offset = time - next >= earliest ? time - next : time - prev;
    if (offset >= earliest && offset <= maxLatency) offsets.push(offset);
  }
  if (offsets.length < minSamples) return null;
  const latency = median(offsets);
  return {
    latency,
    spread: median(offsets.map((o) => Math.abs(o - latency))),
    samples: offsets.length,
  };
};
