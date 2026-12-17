# Scenario Data Schema (Split JS + Lazy Loading)

静的 HTML（`file://`）環境で CORS 制限を回避しつつ、大規模プロジェクトでも初期ロードを軽量に保つため、シナリオデータを **マニフェスト（`data/manifest.js`）** と **チャプター単位の分割ファイル（`data/*.js`）** に分離する。

## 1. Manifest File (`data/manifest.js`)

HTML から最初に読み込む軽量ファイル。シーン・チャプターの一覧と各チャプターの JS ファイルパスのみを持つ。

```js
window.ADV_MANIFEST = [
  {
    id: "scene_01",
    name: "第1話 プロローグ",
    chapters: [
      { id: "ch_01", title: "導入会話", file: "./data/scene_01_ch_01.js" },
      { id: "ch_02", title: "場面転換後", file: "./data/scene_01_ch_02.js" }
    ]
  }
];
```

| フィールド | 型 | 説明 |
| :--- | :--- | :--- |
| `id` | `string \| number` | シーン識別子 |
| `name` | `string` | シーン選択ドロップダウンの表示名 |
| `chapters` | `ChapterMeta[]` | シーン内のチャプターメタデータ配列 |
| `chapters[].id` | `string` | チャプター識別子 |
| `chapters[].title` | `string` | チャプター選択ドロップダウンの表示名 |
| `chapters[].file` | `string` | チャプターステップを定義した `.js` ファイルの相対パス |

## 2. Split Chapter File (`data/<scene>_<chapter>.js`)

各チャプターの実ステップデータを保持し、`window.ADV_REGISTER_CHAPTER(sceneId, chapterId, steps)` で登録する。
この形式にしておくと、動的 `<script>` による遅延ロードにも、HTML への静的 `<script>` 直書きにも対応できる。

```js
window.ADV_REGISTER_CHAPTER("scene_01", "ch_01", [
  {
    type: "msg",
    bg: "bg_room",
    speaker: "キャラクター名",
    lines: ["こんにちは。"],
    layers: []
  }
]);
```

> **Tip（運用ワークフロー）**: 大規模プロジェクトでは編集用データを純粋な `.json` として管理し、簡単な変換スクリプトで `window.ADV_REGISTER_CHAPTER("...", "...", <JSON>);` にラップして `data/*.js` へ出力すると、JSON スキーマ検証・差分管理と `file://` 動作を両立できる。

## 3. Step Types

### `msg`（通常会話・立ち絵表示）

```js
{
  type: "msg",
  bg: "bg_room",                // 背景画像キー
  speaker: "キャラクター名",      // 任意: 話者名（不要なら省略可）
  lines: [                      // 表示するセリフ行（改行結合される）
    "こんにちは。",
    "今日はいい天気ですね。"
  ],
  voice: "voice_001",           // 任意: ボイスファイルキー
  cgImage: "cg_01_full",        // 任意: このセリフ中から大判画像ビューアで閲覧可能な画像
  layers: [                     // 描画順（奥→手前）のレイヤー配列
    {
      img: "chara_base",
      x: 400,
      y: 40
    },
    {
      img: "chara_eyes_sheet",  // 横並びスプライトシートの例
      x: 520,
      y: 120,
      cells: 3,                 // 横分割セル数（1または省略時は静止画）
      frame: 10,                // 1コマあたりの論理フレーム数（60fps基準）
      loop: true,               // ループ再生するか
      pattern: [1, 1, 1, 2, 3, 2] // 1始まりのセル番号シーケンス
    }
  ]
}
```

### `transition`（フェーズ駆動の汎用演出）

複数の演出フェーズを順番に再生し、終了後（またはスキップ時）に自動で次のステップへ進む。

```js
{
  type: "transition",
  label: "場面転換演出",
  bg: "bg_room",
  phases: [
    { kind: "fade_in", color: "#ffffff", dur: 45 },
    {
      kind: "cutin",
      img: "cutin_01",
      sx: 320, sy: 80,          // 開始座標
      ex: 0,   ey: 0,           // 終了座標
      startScale: 0.85,         // 任意: 開始スケール（デフォルト 0.8）
      dur: 90
    },
    {
      kind: "scroll",
      img: "cg_01_full",
      sx: 0, sy: -1200,         // スクロール開始位置
      ex: 0, ey: -100,          // スクロール終了位置
      dur: 150
    },
    { kind: "fade_out", color: "#ffffff", dur: 35 }
  ]
}
```

| `kind` | 説明 | 主なパラメータ |
| :--- | :--- | :--- |
| `fade_in` | 指定色で画面を覆うフェードイン | `color`, `dur` |
| `fade_out` | 指定色から元画面へ戻るフェードアウト | `color`, `dur` |
| `cutin` | イージング移動＋拡大＋フェードイン／アウトするカットイン | `img`, `sx`, `sy`, `ex`, `ey`, `startScale`, `bgColor`, `dur` |
| `scroll` | 大判画像をパン／スクロール表示 | `img`, `sx`, `sy`, `ex`, `ey`, `bgColor`, `dur` |

### `image_viewer`（単独の大判画像／CG 閲覧ステップ）

ステップ自体を自由スクロール・ズーム可能な大判画像ビューアとして開く。閉じる操作で次ステップへ進む。

```js
{
  type: "image_viewer",
  bg: "bg_room",
  img: "cg_01_full"
}
```

## Asset Path Convention

アセットの配置ルールはプロジェクトに応じて `app.js` 冒頭のパス解決関数（`resolveBg`, `resolveImg`, `resolveVoice`）のみを差し替えることで吸収する。データ側には拡張子やディレクトリをハードコードしない設計にしておくと保守しやすい。
