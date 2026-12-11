# guidetone

コード進行に合わせて、狙ったdegree（3度・7度・テンションなど）に着地できたかを判定するギター練習用SPA。

## Stack

- [Vite+](https://viteplus.dev) (`vp`) / SolidJS / TypeScript
- [tonal](https://github.com/tonaljs/tonal)（音名のスペリング）
- [pitchy](https://github.com/ianprime0509/pitchy)（単音ピッチ検出、予定）

## Structure

```
src/
  theory/   度数・コード辞書・判定ロジック（純粋関数、テストはここに集中）
  audio/    マイク入力とピッチ検出（予定）
  clock/    Web Audio時計基準のメトロノーム／拍スケジューリング（予定）
  ui/       SolidJS（予定）
```

### theory

- `degree.ts` — degreeラベル（`b9`, `#11`, `bb7` …）と半音数・tonalのインターバル名。表記とピッチクラスを分けて持つ
- `chord-qualities.ts` — コードの種類ごとの chordTones / tensions / avoid の辞書。`targetableDegrees()` は chordTones + tensions
- `chord.ts` — コードシンボルのパースと、degreeの音名スペリング
- `classify.ts` — 鳴った音がそのコードの何度か（chordTone / tension / avoid / outside）
- `judge.ts` — 音程（セント許容）とタイミング（レイテンシ補正・判定窓）の判定

v1の辞書はコードの種類だけを見ている。機能（IIm7かIIIm7か、ドミナントの解決先がメジャーかマイナーか）による可用テンションの違いは未対応。

## Commands

```sh
vp install
vp dev
vp test
vp check
```
