# guidetone

コード進行に合わせてギターを弾き、**コードが変わる拍頭で狙ったdegreeに着地できたか**を判定する練習用SPA。

## 前提

- まず作者自身（ギタリスト）が毎日使う道具であること。誰かに売れるかどうかは二の次
- 最初の目的は「鳴っているコードの3度にすぐ着地する」反復練習を、手応えのある短いループにすること。そこから任意のdegree（7度、テンション）へ広げる
- LLMは後回し。判定などの決定的な処理はコードで書く。LLMを入れる場合も、計算済みの結果を言語化させる役割に限る（練習記録の傾向をコメントさせる、など）
- SPAのみ。バックエンドなし。設定は localStorage に保存。同期が必要になったら Void（VoidZero のデプロイ基盤）を検討する

## スタック

- **Vite+**（`vp` CLI）。dev / build / test / lint / fmt をまとめて扱う。ドキュメントは `node_modules/vite-plus/docs`
- **SolidJS 2.0**。1.x とは API が違う。書く前に `node_modules/solid-js/CHEATSHEET.md` の末尾「What changed from 1.x」を読むこと。特に以下は間違えやすい
  - `createEffect(compute, apply)` は2引数形式
  - コンポーネント本体やmemoの中でsignalに書き込まない（イベントハンドラか非同期コールバックの中で書く）
  - `onMount` ではなく `onSettled`。`classList` ではなく `class={{...}}` / 配列形式
  - `<For>` のコールバック引数の形は keyed かどうかで変わる
  - `aria-*` 属性には boolean ではなく `"true"` / `"false"` を渡す（型でエラーになる）
- TypeScript / tonal（音名のスペリング）/ pitchy（単音ピッチ検出）
- テストは Vitest。import は `vite-plus/test` から（lint ルールで強制されている）
- パッケージマネージャは pnpm

## コマンド

```sh
vp install
vp dev          # 開発サーバ
vp test         # ユニットテスト
vp check        # fmt + lint + 型チェック（vp check --fix で整形）
vp run build    # tsc -b && vp build
```

コミット前に `vp check` と `vp test` を通すこと。

## 構成

```
src/
  theory/    度数・コード辞書・判定ロジック（純粋関数）
  audio/     onset.ts: オンセット検出（純粋） / input.ts: マイク入力 + pitchy
  clock/     transport.ts: 拍・スロットの時刻計算（純粋） / metronome.ts: lookahead スケジューラと発音
  practice/  session.ts: 拍頭ごとの判定 / calibrate.ts: レイテンシ推定（どちらも純粋）
  engine.ts  Web Audio と純粋モジュールをつなぐ層。UI にはコールバックで結果を渡す
  App.tsx    UI
```

**原則：Web Audio に触る部分（input.ts / metronome.ts の発音部分 / engine.ts）と純粋なロジックを分ける。** ロジックは純粋関数で書き、TDD で固める。時刻はすべて `AudioContext.currentTime`（秒）を基準にそろえる。

## 決定事項

### 音楽理論（theory/）

- **度数の表記とピッチクラスを分ける。** `degree.ts` の `DEGREES` は、ラベル（`b9`, `#11`, `bb7` …）、半音数、tonal のインターバル名を持つ。同じ半音でも、`#11` と `b5` はコードの種類によって使い分ける
- **コード辞書** `chord-qualities.ts`：コードの種類ごとに chordTones / tensions / avoid を持つ。どこにも載っていない音は outside
  - 不変条件（テストあり）：1つのコードの種類の中で、同じピッチクラスの度数が2つあってはならない
  - 対応している種類：maj7, 6, 7, 7sus4, m7, m6, mM7, m7b5, dim7
  - v1 はコードの種類だけを見る。**機能（IIm7 か IIIm7 か、ドミナントの解決先がメジャーかマイナーか）による違いは未対応**
  - 作者に見直してもらう前提の暫定判断：m7 の 13 はテンション、b9 はアボイド、b13 は未掲載（= outside）。7 はオルタードテンションをすべて可
- **狙えるdegree** `targetableDegrees(quality)` = chordTones + tensions。アボイドは狙えない
- **度数番号による指定** `target.ts`：練習では「3度」のような番号で選び、コードごとに具体的な度数に解決する
  - m7 → b3、7 → 3。ドミナントの 9 は b9 / 9 / #9 のどれに着地しても成功
  - 同じ番号ならコードトーンを優先する（dim7 の 7 → bb7。メジャー7度のテンションではない）
  - maj7 の 11 は #11 に解決する（ナチュラルの11がアボイドで、オルタードが使えるため）
  - 該当がなければ空（7sus4 の 3度、6 / m6 の 7度）→ そのスロットは skip
- コードシンボルのパース：ルート（A–G、#/b）＋辞書の aliases に載っているサフィックス。それ以外は未対応として弾く

### 判定（theory/judge.ts, practice/session.ts）

- 判定するのはコードが変わる拍頭だけ。その前後の到達範囲（半拍と300msのうち短いほう）の中で、**一番近い音を1つ**選ぶ
- 音程：最も近い半音から ±40 cent 以内（デフォルト）
- タイミング：レイテンシ補正後に ±80 ms 以内（デフォルト）
- 成功 = 音程も合っていて、タイミングも窓内
- 結果は judged / missed（音がなかった）/ skipped（狙う度数がない）の3種類
- スロットを確定するのは、`拍頭 + レイテンシ + 到達範囲 + 150ms（ピッチが読めるまでの待ち）` を過ぎてから

### 音声入力（audio/）

- getUserMedia では echoCancellation / noiseSuppression / autoGainControl を**すべてオフにする**（ギター信号が壊れるため）
- AnalyserNode（2048サンプル）を 10ms ごとに読む。ピッチは pitchy で検出し、clarity 0.9 以上のものだけを使う
- オンセット：直近1024サンプルの RMS が閾値を超え、かつ前フレームの1.8倍以上に跳ねたとき。70ms 以内の再トリガーは無視する。立ち上がり位置はバッファ内のサンプル位置から補正する
- ピック直後の過渡部分はピッチが読めないので、オンセットから120ms以内に最初に読めたピッチを、そのオンセットの音とする
- ミュートした弦の音は onset イベントとしてだけ出す（レイテンシ測定用）
- 既知の制約：ポーリングなので数ms〜十数msの揺れがある。気になったら AudioWorklet に移す

### 発音とレイテンシ（clock/, practice/calibrate.ts, engine.ts）

- メトロノームは lookahead 方式（25ms ごとに、120ms 先までの拍を AudioContext の時刻で予約する）
- カウントインは1コード分の拍数。コード頭のクリックはアクセント付き
- ベースのルート音は E1–D#2 に置き、ギターの入力下限（78Hz、低音E 82Hz の少し下）より低くしている。それでもスピーカーの音はマイクに回り込むので、ヘッドホン前提
- **レイテンシ = 往復遅延**（クリックが耳に届くまで + マイクに入ってから検出されるまで）。測定では 90bpm のクリックに合わせてミュート弦を12回弾き、オフセットの中央値をとる。各打鍵は直前のクリックに対応づけ（-80ms〜+400ms の範囲）、4回未満なら失敗にする
- UI の現在位置表示は `currentTime - outputLatency` を基準にする（予約した時刻ではなく、実際に聞こえている位置）

## テスト

- 純粋モジュール（theory / audio/onset / clock/transport / practice）はユニットテストで固める。新しいロジックもテストから書く
- ブラウザでの E2E 確認は、ヘッドレス Chrome の疑似マイク入力で行う（Python Playwright を使用、スクリプトはリポジトリ未収録）
  - Chrome のフラグ：`--use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav> --autoplay-policy=no-user-gesture-required`
  - 合成した撥弦音の WAV（16bit モノラル）を流して、度数判定とレイテンシ補正を確認した。疑似デバイスとビートの位相は毎回ランダムなので、タイミングは「一定のずれをレイテンシ欄に入れたら ◎ になるか」で確認する
- **実機（ギター＋オーディオインターフェース）ではまだ確認していない**

## 今後の候補（未着手）

- 実機での調整（オンセット閾値、clarity、レイテンシ測定がうまく通るか）
- 必要なら AudioWorklet への移行
- ポジション制限（例：5フレット周辺だけで弾く）
- 3→7 のガイドトーンをつなぐ練習
- 練習記録を残して、どのコードで反応が遅いかを可視化する
- 機能を考慮したテンションの扱い
- LLM による傾向コメント（記録が溜まってから）
- 和音（ポリフォニック）は対象外
