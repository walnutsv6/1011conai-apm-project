---
name: static-adv-viewer
description: >-
  Build a standalone static HTML/CSS/JS adventure (ADV) or visual novel screen
  and scene viewer with zero build tools and file:// compatibility. Use this
  skill when the user asks to create a static web-based ADV screen, dialogue
  viewer, visual novel player, or CG/still image viewer using plain HTML, CSS,
  and vanilla JavaScript.
---

# Static ADV Screen & Viewer Builder

ビルドツール・フレームワーク・ローカルサーバーを必要とせず、`index.html` を直接ブラウザで開くだけ（`file://` プロトコル対応）で動作する、汎用的な ADV（アドベンチャー／ビジュアルノベル）画面の構築手順をまとめたスキルです。

## Architecture Overview

- **完全静的構成（No Build / `file://` 対応）**:
  - `fetch()` による JSON 読み込みは `file://` 環境で CORS エラーになるため、`<script>` タグ経由でデータを読み込む方式を採用する。
  - 大規模化しても初期ロードが重くならないよう、**軽量なマニフェスト（`data/manifest.js`）＋チャプター単位の分割 JS ファイル**とし、必要なチャプターだけを動的 `<script>` 生成で遅延ロード（Lazy Load）する。
  - 外部ライブラリに依存しない Vanilla JS + HTML5 `<canvas>` + DOM オーバーレイ構成を採用する。
- **Canvas + DOM ハイブリッド描画**:
  - **Canvas**: 背景、立ち絵・差分レイヤー、スプライトアニメーション、トランジション演出、フェード、大判画像（ズーム／パン）を 60fps 固定タイムステップで描画する。
  - **DOM**: ツールバー、メッセージウィンドウ（タイプライターテキスト表示）、大判画像ビューア操作バーなどの UI を重ねる。
- **固定論理解像度 + CSS スケーリング**:
  - ステージコンテナ（`#stage-container`）を基準解像度（例: `1280x720`）で固定設計し、`window.resize` 時に `transform: scale(...)` でビューポートに収まるよう等倍以下で自動縮小する。座標計算がすべて基準解像度ベースで完結する。

## Directory Structure

生成する静的ページの標準構成:

```text
<output_dir>/
├── index.html                  # ツールバー・Canvas・メッセージ枠・大判ビューア UI
├── style.css                   # 固定解像度ステージ・UI レイアウト
├── app.js                      # ADV 再生エンジン本体（動的チャプター読込対応）
├── data/
│   ├── manifest.js             # シーン・チャプター一覧と分割ファイルパス定義
│   ├── scene_01_ch_01.js       # チャプター単位のシナリオデータ（遅延ロード対象）
│   └── scene_01_ch_02.js
└── assets/                     # 任意構成（背景・立ち絵・音声・大判画像など）
```

## Implementation Workflow

### 1. 要件と基準解像度を決める
- 基準解像度（デフォルト: `1280x720`）とアセット配置パス（背景・立ち絵・音声など）を決定する。
- 必要な機能（基本ADV会話、フェーズ駆動トランジション演出、大判画像／CGビューア）を確認する。

### 2. 分割シナリオデータ形式を定義する (`data/manifest.js` + `data/*.js`)
- `data/manifest.js` にシーン／チャプター一覧と各チャプターの `.js` ファイルパスを定義する（`window.ADV_MANIFEST`）。
- 各チャプターファイルは `window.ADV_REGISTER_CHAPTER(sceneId, chapterId, steps)` を呼び出してステップ配列を登録する。
- ステップ種別は `msg`（会話・立ち絵表示）、`transition`（フェーズ駆動の演出）、`image_viewer`（単独の大判画像閲覧）を基本とする。
- 詳細なスキーマと記述例は [references/data-schema.md](./references/data-schema.md) を参照する。

### 3. HTML / CSS の土台を作成する (`index.html`, `style.css`)
- 上部ツールバー（シーン／チャプター切替、前後送り、演出スキップ、枠非表示、ボイス ON/OFF・音量・再生）と、中央の `#viewport-wrap > #stage-container` を配置する。
- `#stage-container` 内に `#game-canvas`、`#msg-window`、`#trans-badge`、`#image-viewer` を重ねる。
- HTML では `data/manifest.js` と `app.js` のみを読み込み、各チャプター `.js` は再生時に動的ロードする。
- ベーステンプレートは [examples/index.html](./examples/index.html) および [examples/style.css](./examples/style.css) を流用・調整する。

### 4. ADV 再生エンジンを実装する (`app.js`)
以下のコア機構を組み込む（詳細設計は [references/architecture.md](./references/architecture.md)、リファレンス実装は [examples/app.js](./examples/app.js) を参照）:

1. **チャプター分割ロードとキャッシュ**: `window.ADV_REGISTER_CHAPTER` を公開し、未読込チャプターは動的 `<script>` タグで遅延ロードしてメモリにキャッシュする。
2. **アセットキャッシュとプリロード**: `Map` による `Image` インスタンスのキャッシュと、ステップ読込時の先読み。
3. **60fps 固定タイムステップループ**: `requestAnimationFrame` の経過時間 `dt` をアキュムレータで `1000 / 60` ms 単位に刻み、高リフレッシュレート環境でもアニメーション・タイプライター速度を一定に保つ。
4. **レイヤー＆スプライトアニメーション描画**: 静止画レイヤーと、横並びセル分割されたスプライトシート（`cells`, `frame`, `loop`, `pattern`）の統一描画。
5. **タイプライター表示と操作体系**:
   - クリック / `Enter` / `Space` / `→`: タイプライター途中なら即時全文表示、完了後なら次ステップへ進む。
   - `←`: 前ステップへ戻る。
   - 右クリック / `H`: メッセージ枠の表示／非表示切替（非表示時の左クリックはまず枠を復帰）。
   - `M`: ボイスミュート切替、`R`: 現在セリフのボイス再生。
6. **汎用トランジション＆黒フェード**:
   - チャプター切替時の黒フェード（`fadeTo` / `transitionWithBlackFade`）。
   - `phases` 配列を順次消化するフェーズ駆動トランジション（フェードイン・カットイン移動・縦スクロール等）と即時スキップ。
7. **大判画像／CG ビューア**:
   - 全体表示・等倍（100%）・拡大（150%）プリセット、マウスホイール（縦スクロール／`Shift` 横スクロール／`Ctrl` ズーム）、ドラッグ移動、矢印／WASD 移動、境界クランプ処理。
   - ステージ縮小率（`baseWidth / rect.width`）を考慮したドラッグ移動量補正。

## Verification Checklist

作成後、以下を確認する:
1. `index.html` を直接ブラウザで開いた際（`file://`）にコンソールエラーや CORS エラーが出ないこと。
2. 別チャプターへ切り替えた際に対象の分割 `.js` ファイルが動的に読み込まれ、2回目以降はキャッシュから即座に表示されること。
3. ウィンドウサイズを変更してもステージが画面内に収まり、アスペクト比が崩れないこと。
4. セリフ送り（クリック／キー）、戻る、メッセージ枠非表示（右クリック／`H`）、ボイス再生／ミュートが期待通り動作すること。
5. トランジション演出の自動進行およびクリック／ボタンでのスキップが動作し、次のステップへ正常に遷移すること。
6. 大判画像ビューアでズーム・ドラッグ・ホイール・境界クランプが機能し、`Esc`／右クリック／閉じるボタンで元の状態へ戻れること。
