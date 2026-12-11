# guidetone

コード進行に合わせて、狙ったdegree（3度・7度・テンションなど）に着地できたかを判定するギター練習用SPA。

## Stack

- [Vite+](https://viteplus.dev) (`vp`) / SolidJS / TypeScript
- [tonal](https://github.com/tonaljs/tonal)（音名のスペリング）
- [pitchy](https://github.com/ianprime0509/pitchy)（単音ピッチ検出）

## Structure

```
src/
  theory/   度数・コード辞書・判定ロジック（純粋関数、テストはここに集中）
  audio/    オンセット検出（純粋）とマイク入力＋pitchy
  clock/    拍・スロットの時刻計算（純粋）と lookahead メトロノーム
  practice/ スロットごとの判定セッションとレイテンシ推定（純粋）
  engine.ts Web Audio と純粋モジュールの接着
  App.tsx   SolidJS UI
```

### theory

- `degree.ts` — degreeラベル（`b9`, `#11`, `bb7` …）と半音数・tonalのインターバル名。表記とピッチクラスを分けて持つ
- `chord-qualities.ts` — コードの種類ごとの chordTones / tensions / avoid の辞書。`targetableDegrees()` は chordTones + tensions
- `chord.ts` — コードシンボルのパースと、degreeの音名スペリング
- `classify.ts` — 鳴った音がそのコードの何度か（chordTone / tension / avoid / outside）
- `judge.ts` — 音程（セント許容）とタイミング（レイテンシ補正・判定窓）の判定
- `target.ts` — 「3度」のような度数番号を、コードごとの具体的なdegreeに解決（m7なら b3、7なら 3。ドミナントの9は b9/9/#9 のどれでも可。同じ番号ならコードトーン優先）

### 練習の流れ

- コードが変わる拍頭ごとに、その前後（最大で半拍・300ms）で一番近い音を1つ選んで判定する
- 音程は ±40 cent、タイミングは ±80 ms（レイテンシ補正後）で成功
- そのコードに狙うdegreeがない場合（7sus4 の3度、m6 の7度など）は skip
- レイテンシは「測定」でクリックに合わせてミュート弦を12回弾くと、往復遅延の中央値を設定する
- ベースは E1–D#2 に置き、ギターの音域（低音E 82Hz〜）と重ならないようにしている。それでもスピーカーの音はマイクに回り込むのでヘッドホン推奨

### 既知の制約

- AnalyserNode をポーリングしているので、検出時刻に数ms〜十数msの揺れがある。一定のずれはレイテンシ測定で吸収される。気になるようなら AudioWorklet に移す
- 和音は扱わない（単音のみ）

v1の辞書はコードの種類だけを見ている。機能（IIm7かIIIm7か、ドミナントの解決先がメジャーかマイナーか）による可用テンションの違いは未対応。

## Commands

```sh
vp install
vp dev
vp test
vp check
```
