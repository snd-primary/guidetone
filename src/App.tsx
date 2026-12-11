import { createEffect, createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { Note } from "tonal";
import type { Frame } from "./audio/onset.ts";
import { startCalibration, startPractice, type Position } from "./engine.ts";
import type { SlotResult } from "./practice/session.ts";
import {
  classifyNote,
  DEGREE_NUMBERS,
  frequencyToMidi,
  parseProgression,
  resolveTarget,
  spellDegree,
  type Chord,
  type DegreeNumber,
} from "./theory/index.ts";

const PRESETS: Record<string, string> = {
  "枯葉 (A)": "Cm7 F7 Bbmaj7 Ebmaj7 Am7b5 D7 Gm6 Gm6",
  "ii–V–I (C)": "Dm7 G7 Cmaj7 Cmaj7",
  "マイナー ii–V–i (Am)": "Bm7b5 E7 Am6 Am6",
  "Blues in F": "F7 Bb7 F7 F7 Bb7 Bb7 F7 D7 Gm7 C7 F7 C7",
};

type Settings = {
  progression: string;
  target: DegreeNumber;
  bpm: number;
  beatsPerChord: number;
  latencyMs: number;
  centsTolerance: number;
  windowMs: number;
  bass: boolean;
  showAnswer: boolean;
};

const DEFAULTS: Settings = {
  progression: PRESETS["枯葉 (A)"],
  target: 3,
  bpm: 70,
  beatsPerChord: 4,
  latencyMs: 0,
  centsTolerance: 40,
  windowMs: 80,
  bass: true,
  showAnswer: false,
};

const STORAGE_KEY = "guidetone:settings";

const loadSettings = (): Settings => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
};

type Mode = "idle" | "starting" | "practice" | "calibrating";

const RESULT_HISTORY = 48;

const targetLabel = (chord: Chord, n: DegreeNumber) => {
  const degrees = resolveTarget(chord.quality, n);
  if (degrees.length === 0) return null;
  return degrees.map((d) => `${d} ${spellDegree(chord, d)}`).join(" / ");
};

function App() {
  const initial = loadSettings();
  const [progressionText, setProgressionText] = createSignal(initial.progression);
  const [target, setTarget] = createSignal<DegreeNumber>(initial.target);
  const [bpm, setBpm] = createSignal(initial.bpm);
  const [beatsPerChord, setBeatsPerChord] = createSignal(initial.beatsPerChord);
  const [latencyMs, setLatencyMs] = createSignal(initial.latencyMs);
  const [centsTolerance, setCentsTolerance] = createSignal(initial.centsTolerance);
  const [windowMs, setWindowMs] = createSignal(initial.windowMs);
  const [bass, setBass] = createSignal(initial.bass);
  const [showAnswer, setShowAnswer] = createSignal(initial.showAnswer);

  const [mode, setMode] = createSignal<Mode>("idle");
  const [error, setError] = createSignal<string | null>(null);
  const [position, setPosition] = createSignal<Position | null>(null);
  const [frame, setFrame] = createSignal<Frame | null>(null);
  const [results, setResults] = createSignal<SlotResult[]>([]);
  const [calibration, setCalibration] = createSignal<string | null>(null);

  let stop: (() => void) | null = null;

  createEffect(
    () =>
      ({
        progression: progressionText(),
        target: target(),
        bpm: bpm(),
        beatsPerChord: beatsPerChord(),
        latencyMs: latencyMs(),
        centsTolerance: centsTolerance(),
        windowMs: windowMs(),
        bass: bass(),
        showAnswer: showAnswer(),
      }) satisfies Settings,
    (settings) => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      } catch {
        // storage unavailable: settings just won't persist
      }
    },
  );

  onSettled(() => () => stop?.());

  const parsed = createMemo(() => parseProgression(progressionText()));
  const chords = createMemo(() => parsed().chords);
  const running = createMemo(() => mode() !== "idle");

  const currentChord = createMemo(() => {
    const p = position();
    const list = chords();
    if (list.length === 0) return null;
    // During count-in, show the first chord.
    const slot = p && p.slot >= 0 ? p.slot : 0;
    return list[slot % list.length];
  });
  const nextChord = createMemo(() => {
    const p = position();
    const list = chords();
    if (list.length === 0) return null;
    const slot = p && p.slot >= 0 ? p.slot + 1 : 1;
    return list[slot % list.length];
  });
  const beatInBar = createMemo(() => {
    const p = position();
    if (!p) return null;
    return p.beat < 0 ? p.beat : p.beat % beatsPerChord();
  });

  const live = createMemo(() => {
    const f = frame();
    const chord = currentChord();
    if (!f || f.frequency === null || f.clarity < 0.9 || !chord) return null;
    const exact = frequencyToMidi(f.frequency);
    const midi = Math.round(exact);
    const c = classifyNote(chord, midi);
    const name = c.degree ? spellDegree(chord, c.degree) : Note.pitchClass(Note.fromMidi(midi));
    return { name, octave: Math.floor(midi / 12) - 1, cents: (exact - midi) * 100, c };
  });

  const stats = createMemo(() => {
    const judged = results().filter((r) => r.status !== "skipped");
    const hits = judged.filter((r) => r.status === "judged" && r.judgement.success).length;
    const offsets = judged.flatMap((r) =>
      r.status === "judged" && r.judgement.pitch.hit ? [r.judgement.timing.offsetMs] : [],
    );
    const meanAbs =
      offsets.length > 0 ? offsets.reduce((a, o) => a + Math.abs(o), 0) / offsets.length : null;
    const mean = offsets.length > 0 ? offsets.reduce((a, o) => a + o, 0) / offsets.length : null;
    return { attempts: judged.length, hits, meanAbs, mean };
  });

  // Frames arrive every ~10 ms; the UI doesn't need more than ~30 fps.
  let lastFrameUpdate = 0;
  const onFrame = (f: Frame) => {
    const now = performance.now();
    if (now - lastFrameUpdate < 33) return;
    lastFrameUpdate = now;
    setFrame(f);
  };

  const halt = () => {
    stop?.();
    stop = null;
    setMode("idle");
    setPosition(null);
  };

  const start = async () => {
    if (chords().length === 0) return;
    setError(null);
    setResults([]);
    setMode("starting");
    try {
      stop = await startPractice(
        {
          progression: chords(),
          bpm: bpm(),
          beatsPerChord: beatsPerChord(),
          target: target(),
          latency: latencyMs() / 1000,
          centsTolerance: centsTolerance(),
          timingWindow: windowMs() / 1000,
          bass: bass(),
        },
        {
          onFrame,
          onPosition: setPosition,
          onResults: (rs) => setResults((prev) => [...prev, ...rs].slice(-RESULT_HISTORY)),
        },
      );
      setMode("practice");
    } catch (e) {
      halt();
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const calibrate = async () => {
    setError(null);
    setCalibration("クリックに合わせてミュートした弦を12回弾いてください");
    setMode("starting");
    try {
      stop = await startCalibration({
        onPosition: setPosition,
        onOnset: (n) => setCalibration(`検出 ${n} 回`),
        onDone: (est) => {
          stop = null;
          setMode("idle");
          setPosition(null);
          if (!est) {
            setCalibration("検出が足りませんでした。入力レベルを確認してもう一度。");
            return;
          }
          setLatencyMs(Math.round(est.latency * 1000));
          setCalibration(
            `レイテンシ ${Math.round(est.latency * 1000)} ms（ばらつき ±${Math.round(
              est.spread * 1000,
            )} ms、${est.samples} 回）`,
          );
        },
      });
      setMode("calibrating");
    } catch (e) {
      halt();
      setCalibration(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <main>
      <header>
        <h1>guidetone</h1>
        <p class="lead">コードが変わる拍頭で、狙ったdegreeに着地する。</p>
      </header>

      <section class="settings" aria-disabled={running() ? "true" : "false"}>
        <div class="field wide">
          <label for="progression">進行</label>
          <div class="row">
            <select
              aria-label="プリセット"
              disabled={running()}
              onChange={(e) => {
                const preset = PRESETS[e.currentTarget.value];
                if (preset) setProgressionText(preset);
                e.currentTarget.value = "";
              }}
            >
              <option value="">プリセット…</option>
              <For each={Object.keys(PRESETS)}>
                {(name) => <option value={name}>{name}</option>}
              </For>
            </select>
            <input
              id="progression"
              value={progressionText()}
              disabled={running()}
              onChange={(e) => setProgressionText(e.currentTarget.value)}
            />
          </div>
          <Show when={parsed().invalid.length > 0}>
            <p class="warn">未対応のコード: {parsed().invalid.join(", ")}</p>
          </Show>
        </div>

        <div class="field">
          <span class="label">狙うdegree</span>
          <div class="segmented" role="radiogroup">
            <For each={DEGREE_NUMBERS}>
              {(n) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={target() === n ? "true" : "false"}
                  class={{ active: target() === n }}
                  disabled={running()}
                  onClick={() => setTarget(n)}
                >
                  {n}
                </button>
              )}
            </For>
          </div>
        </div>

        <div class="field">
          <label for="bpm">テンポ {bpm()} bpm</label>
          <input
            id="bpm"
            type="range"
            min="40"
            max="200"
            value={bpm()}
            disabled={running()}
            onInput={(e) => setBpm(Number(e.currentTarget.value))}
          />
        </div>

        <div class="field">
          <label for="beats">1コードの拍数</label>
          <select
            id="beats"
            value={String(beatsPerChord())}
            disabled={running()}
            onChange={(e) => setBeatsPerChord(Number(e.currentTarget.value))}
          >
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="4">4</option>
          </select>
        </div>

        <div class="field">
          <span class="label">レイテンシ</span>
          <div class="row">
            <input
              type="number"
              class="narrow"
              aria-label="レイテンシ (ms)"
              value={latencyMs()}
              disabled={running()}
              onChange={(e) => setLatencyMs(Number(e.currentTarget.value) || 0)}
            />
            <span>ms</span>
            <button type="button" disabled={running()} onClick={calibrate}>
              測定
            </button>
          </div>
          <Show when={calibration()}>{(msg) => <p class="hint">{msg()}</p>}</Show>
        </div>

        <details class="field wide">
          <summary>判定の詳細</summary>
          <div class="row">
            <label>
              音程 ±
              <input
                type="number"
                class="narrow"
                value={centsTolerance()}
                disabled={running()}
                onChange={(e) => setCentsTolerance(Number(e.currentTarget.value) || 40)}
              />
              cent
            </label>
            <label>
              タイミング ±
              <input
                type="number"
                class="narrow"
                value={windowMs()}
                disabled={running()}
                onChange={(e) => setWindowMs(Number(e.currentTarget.value) || 80)}
              />
              ms
            </label>
          </div>
        </details>

        <div class="field wide row">
          <label>
            <input
              type="checkbox"
              checked={bass()}
              disabled={running()}
              onChange={(e) => setBass(e.currentTarget.checked)}
            />
            ベースでルートを鳴らす
          </label>
          <label>
            <input
              type="checkbox"
              checked={showAnswer()}
              onChange={(e) => setShowAnswer(e.currentTarget.checked)}
            />
            答えを表示
          </label>
        </div>
      </section>

      <section class="stage">
        <div class="beats" aria-hidden="true">
          <For each={Array.from({ length: beatsPerChord() }, (_, i) => i)}>
            {(i) => <span class={{ on: beatInBar() === i, down: i === 0 }} />}
          </For>
        </div>
        <Show when={beatInBar() !== null && (beatInBar() ?? 0) < 0}>
          <p class="countin">{-(beatInBar() ?? 0)}</p>
        </Show>
        <Show when={currentChord()} fallback={<p class="chord">—</p>}>
          {(chord) => (
            <>
              <p class="chord" data-testid="chord">
                {chord().symbol}
              </p>
              <p class="target">
                {target()}度
                <Show when={showAnswer()}>
                  {" → "}
                  {targetLabel(chord(), target()) ?? "なし（判定しない）"}
                </Show>
              </p>
            </>
          )}
        </Show>
        <Show when={nextChord()}>{(c) => <p class="next">next: {c().symbol}</p>}</Show>

        <div class="controls">
          <Show
            when={running()}
            fallback={
              <button
                type="button"
                class="primary"
                disabled={chords().length === 0}
                onClick={start}
              >
                スタート
              </button>
            }
          >
            <button type="button" class="primary" onClick={halt}>
              ストップ
            </button>
          </Show>
        </div>
        <Show when={error()}>{(e) => <p class="warn">{e()}</p>}</Show>
        <p class="hint">ヘッドホン推奨（スピーカーの音をマイクが拾うと誤判定します）</p>
      </section>

      <section class="live" data-testid="live">
        <div class="meter" aria-hidden="true">
          <span style={{ width: `${Math.min(100, (frame()?.level ?? 0) * 400)}%` }} />
        </div>
        <Show when={live()} fallback={<p class="note muted">—</p>}>
          {(l) => (
            <p class="note">
              <span class="name">
                {l().name}
                <sub>{l().octave}</sub>
              </span>
              <span class={["degree", l().c.role]}>{l().c.degree ?? "outside"}</span>
              <span class="cents">
                {l().cents >= 0 ? "+" : ""}
                {Math.round(l().cents)}¢
              </span>
            </p>
          )}
        </Show>
      </section>

      <section class="results">
        <p class="summary" data-testid="summary">
          {stats().hits} / {stats().attempts} 成功
          <Show when={stats().meanAbs !== null}>
            {" ・ "}ずれ平均 {Math.round(stats().meanAbs ?? 0)} ms（
            {(stats().mean ?? 0) >= 0 ? "遅れ気味" : "走り気味"}）
          </Show>
        </p>
        <ol class="strip">
          <For each={results()}>
            {(r) => (
              <li
                class={[
                  r.status,
                  {
                    success: r.status === "judged" && r.judgement.success,
                    wrongNote: r.status === "judged" && !r.judgement.pitch.hit,
                  },
                ]}
                title={
                  r.status === "judged"
                    ? `${r.judgement.timing.offsetMs.toFixed(0)} ms, ${Math.round(r.judgement.pitch.cents)}¢`
                    : r.status
                }
              >
                <span class="sym">{r.slot.chord.symbol}</span>
                <span class="deg">
                  {r.status === "judged"
                    ? (r.judgement.pitch.detected.degree ?? "×")
                    : r.status === "missed"
                      ? "—"
                      : "skip"}
                </span>
                <Show when={r.status === "judged" ? r.judgement.timing : null}>
                  {(t) => (
                    <span class="off">
                      {t().verdict === "onTime"
                        ? "◎"
                        : `${t().offsetMs > 0 ? "+" : ""}${Math.round(t().offsetMs)}`}
                    </span>
                  )}
                </Show>
              </li>
            )}
          </For>
        </ol>
      </section>
    </main>
  );
}

export default App;
