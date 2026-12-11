import { createMemo, createSignal } from "solid-js";
import { parseChord, spellDegree, targetableDegrees, type Degree } from "./theory/index.ts";

// 枯葉 (Autumn Leaves) in Bb major/G minor, A section.
const PROGRESSION = ["Cm7", "F7", "Bbmaj7", "Ebmaj7", "Am7b5", "D7", "Gm6"];

function App() {
  const [symbol, setSymbol] = createSignal(PROGRESSION[0]);
  const [target, setTarget] = createSignal<Degree>("3");

  const chord = createMemo(() => parseChord(symbol()));
  const targets = createMemo(() => {
    const c = chord();
    return c ? targetableDegrees(c.quality) : [];
  });
  const note = createMemo(() => {
    const c = chord();
    return c && targets().includes(target()) ? spellDegree(c, target()) : null;
  });

  return (
    <main>
      <h1>guidetone</h1>
      <p>
        <label>
          chord{" "}
          <select value={symbol()} onChange={(e) => setSymbol(e.currentTarget.value)}>
            {PROGRESSION.map((s) => (
              <option value={s}>{s}</option>
            ))}
          </select>
        </label>{" "}
        <label>
          target{" "}
          <select value={target()} onChange={(e) => setTarget(e.currentTarget.value as Degree)}>
            {targets().map((d) => (
              <option value={d}>{d}</option>
            ))}
          </select>
        </label>
      </p>
      <p>{note() ? `→ ${note()}` : "この和音では狙えないdegreeです"}</p>
    </main>
  );
}

export default App;
