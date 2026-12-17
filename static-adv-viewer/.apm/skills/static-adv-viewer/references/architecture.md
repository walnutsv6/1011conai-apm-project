# Architecture & Implementation Patterns

## 1. Split JS Data & Dynamic `<script>` Lazy Loading (`file://` Safe)

`file://` プロトコルでは `fetch()` が CORS でブロックされるが、`<script>` タグの動的生成であればローカルの分割 `.js` ファイルを問題なくオンデマンド読み込みできる。

```js
const chapterCache = new Map();       // key: `${sceneId}::${chapterId}` -> steps[]
const pendingLoads = new Map();       // key -> Promise<steps[]>

window.ADV_REGISTER_CHAPTER = (sceneId, chapterId, steps) => {
  chapterCache.set(`${sceneId}::${chapterId}`, steps || []);
};

function loadChapterSteps(sceneMeta, chapterMeta) {
  const key = `${sceneMeta.id}::${chapterMeta.id}`;
  if (chapterCache.has(key)) return Promise.resolve(chapterCache.get(key));
  if (pendingLoads.has(key)) return pendingLoads.get(key);

  const promise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = chapterMeta.file;
    script.onload = () => {
      pendingLoads.delete(key);
      resolve(chapterCache.get(key) || []);
    };
    script.onerror = () => {
      pendingLoads.delete(key);
      reject(new Error(`Failed to load chapter script: ${chapterMeta.file}`));
    };
    document.head.appendChild(script);
  });

  pendingLoads.set(key, promise);
  return promise;
}
```

- **二重読込の防止**: `pendingLoads` で同一チャプターの同時リクエストを束ね、完了後は `chapterCache` から即時返却する。
- **競合状態（Race Condition）対策**: ユーザーがドロップダウンを素早く切り替えた場合に古い読込結果が上書きしないよう、遷移リクエストごとにインクリメントするトークン（`loadToken`）で最新リクエストのみ反映する。

## 2. Fixed Logical Resolution & Responsive Scaling

ADV 画面では立ち絵や差分パーツのピクセル座標合わせが重要なため、内部座標を基準解像度（例: `1280x720`）に固定し、CSS `transform: scale()` で画面にフィットさせる。

```js
const BASE_WIDTH = 1280;
const BASE_HEIGHT = 720;

function resizeStage() {
  const wrap = document.getElementById("viewport-wrap");
  const scale = Math.min(
    (wrap.clientWidth - 16) / BASE_WIDTH,
    (wrap.clientHeight - 16) / BASE_HEIGHT,
    1 // 拡大によるぼやけを防ぎたい場合は 1 を上限にする（拡大許可なら省略）
  );
  stageContainer.style.transform = `scale(${scale})`;
}
```

- Canvas の `width` / `height` 属性も `BASE_WIDTH` / `BASE_HEIGHT` に固定する。
- DOM 要素（`#msg-window` 等）も `#stage-container` 内に `position: absolute` でピクセル配置することで、Canvas と同じ比率で一括スケーリングされる。

## 3. Fixed Timestep Game Loop (60fps)

120Hz や 144Hz モニターでもアニメーション・タイプライター・トランジションの速度が変わらないよう、固定タイムステップ（`1000 / 60` ms）のアキュムレータ方式を使う。

```js
const STEP_MS = 1000 / 60;
let lastTimestamp = null;
let accumulator = 0;

function tick(timestamp) {
  if (lastTimestamp === null) lastTimestamp = timestamp;
  const dt = Math.min(100, timestamp - lastTimestamp); // タブ非アクティブ復帰時のスパイク抑制
  lastTimestamp = timestamp;
  accumulator += dt;

  while (accumulator >= STEP_MS) {
    stepLogic();
    accumulator -= STEP_MS;
  }

  render();
  requestAnimationFrame(tick);
}
```

## 4. Sprite Sheet Animation & Layering

レイヤーは奥から手前へ順に描画する。`cells > 1` の場合は横並びスプライトシートとして扱い、`stepStartFrame` からの経過フレームで表示セルを決定する。

```js
const elapsed = frameCount - stepStartFrame;
for (const layer of step.layers || []) {
  const im = getPic(layer.img);
  if (!im.complete || !im.naturalWidth) continue;

  const cells = layer.cells || 1;
  if (cells > 1) {
    const pat = layer.pattern && layer.pattern.length ? layer.pattern : [1];
    const fpf = Math.max(1, layer.frame || 10);
    let idx = Math.floor(elapsed / fpf);
    idx = layer.loop ? idx % pat.length : Math.min(idx, pat.length - 1);
    const cell = pat[idx] || 1;
    const cw = im.naturalWidth / cells;
    const ch = im.naturalHeight;
    ctx.drawImage(im, (cell - 1) * cw, 0, cw, ch, Math.round(layer.x), Math.round(layer.y), cw, ch);
  } else {
    ctx.drawImage(im, Math.round(layer.x), Math.round(layer.y));
  }
}
```

## 5. Typewriter Text & Message Window UX

- `stepLogic()` で数フレームおき（例: `frameCount % 2 === 0`）に `shownChars` をインクリメントする。
- HTML エスケープ関数を通したうえで `innerHTML` に反映する（特定記号の色付けなどを行いたい場合も安全に拡張できる）。
- **クリック／次へ操作の優先順位**:
  1. メッセージ枠が一時非表示（`hideMsgWindow === true`）なら、まず枠を再表示して終了（誤送りを防ぐ）。
  2. トランジション再生中なら、演出をスキップして次ステップへ。
  3. タイプライター途中（`shownChars < fullText.length`）なら、全文を即時表示して終了。
  4. 上記以外なら次のステップへ進む。チャプター末尾なら黒フェードを挟んで次チャプターを遅延ロードして遷移する。

## 6. Audio (Voice) Playback & Autoplay Policy

- ステップ切替時に前の音声を必ず `pause()` + `currentTime = 0` で停止し、音声の重複再生を防ぐ。
- `audio.play().catch(() => {})` でブラウザの自動再生ポリシーによる例外を握りつぶし、最初のクリック以降の再生を妨げない。

## 7. Black Fade & Phase-Driven Transitions

- **黒フェード**: `blackFade = { active, alpha, target, speed, onDone }` を管理し、描画ループの最後に `rgba(0,0,0,alpha)` を全面に重ねる。`transitionWithBlackFade(midAction)` は暗転完了コールバック内で状態切替を行い、直後に明転を開始する。
- **フェーズ駆動トランジション**: `transState = { bg, phases, phaseIdx, t }` を持ち、`stepLogic()` で `t++` し、`t >= phase.dur` で次フェーズへ進める。全フェーズ完了またはスキップ時に `finishTransitionAndNext()` を呼ぶ。

## 8. Large Image / CG Free-Scroll Viewer

- **ズーム中心の維持**: 拡大・縮小時に現在のビューポート中心（`BASE_WIDTH / 2`, `BASE_HEIGHT / 2`）が指している画像座標を算出し、新スケールで同じ点が中心に来るよう `offsetX` / `offsetY` を再計算する。
- **境界クランプ (`clampOffsets`)**:
  - 画像表示幅がステージ幅以下なら中央寄せ: `(BASE_WIDTH - iw) * 0.5`
  - ステージ幅より大きければ `[BASE_WIDTH - iw, 0]` の範囲にクランプ（高さも同様）。
- **ドラッグ量のスケーリング補正**:
  - `#stage-container` が CSS `scale()` で縮小されている場合、マウス移動量（画面ピクセル）を論理ピクセルに変換する必要がある:
    ```js
    const rect = stageContainer.getBoundingClientRect();
    const scaleRatio = BASE_WIDTH / rect.width;
    offsetX = origOffsetX + (e.clientX - dragStartX) * scaleRatio;
    offsetY = origOffsetY + (e.clientY - dragStartY) * scaleRatio;
    ```
- **イベント伝播の遮断**: ビューア要素および操作バーの `click` イベントで `e.stopPropagation()` を呼び、背後の `#stage-container` のステップ送りイベントが誤発火しないようにする。
- **2つの起動モード**:
  - `isStandaloneStep = false`: 会話ステップの途中から任意で開いた場合。閉じると元の会話に戻る。
  - `isStandaloneStep = true`: `image_viewer` ステップとして開いた場合。閉じると次のステップへ進む。
