# 個人開発用 APM パッケージ集

[@microsoft/apm](https://github.com/microsoft/apm) で必要なカテゴリだけ導入できるパッケージ集です。リポジトリ直下の各カテゴリが独立したAPMパッケージです。

| パッケージ | 内容 |
| --- | --- |
| `audio-generation/elevenlabs-mcp` | ElevenLabs公式のMCPサーバー経由でゲーム用BGM・効果音を生成する `elevenlabs-audio` |
| `audio-generation/stable-audio-api` | Stable Audio 3.0 APIでゲーム用BGM・効果音を生成する `stable-audio-generation` |
| `development` | 共通の開発方針、実装レビュー担当、`issue-implementation` |
| `game-audio` | `gb-audio-to-pyxres`、`pyxel-bgm-player` |
| `image-generation/openai-compatible-api` | OpenAI互換のImages APIでゲーム用2Dアセット（スプライト・アイテム・アイコン・タイル）を生成・編集し、背景透過・ドット絵化・スプライトシート化まで行う `openai-compatible-imagegen` |
| `novelai` | `novelai-imagegen`、`novelai-variations`、`novelai-strip-sequence`、`novelai-gravure-book`、`novelai-content-level` |
| `novelai-gameassets` | NovelAIでゲームアセットを作る補助パッケージ。脱衣ゲーム（野球拳・脱衣麻雀・クイズ）の立ち絵・途中段階・カットイン・一枚絵を作る `novelai-strip-game`（`novelai` パッケージに依存） |
| `novelai-metadata` | 既存のNovelAI PNG画像から生成メタデータをJSONへ抽出する `novelai-metadata` |
| `static-adv-viewer` | ビルド不要・`file://` 対応の静的HTML/CSS/JSで汎用ADV画面・ビューアを構築する `static-adv-viewer` |
| `tetris` | `tetris-spec-interviewer` |

各スキルの参照資料・スクリプト・サンプルは、スキルと一緒に配布されます。

## インストール

[APM公式の手順](https://microsoft.github.io/apm/quickstart/)でCLIを導入し、利用するプロジェクトで必要なパッケージを指定します。以下のGitHub経由の例は、この変更をコミットして公開した後に使えます。次はCodex向けの例です。

```bash
apm install walnutsv6/1011conai-apm-project/tetris --target codex
apm install walnutsv6/1011conai-apm-project/game-audio --target codex
apm install walnutsv6/1011conai-apm-project/novelai-metadata --target codex
apm install walnutsv6/1011conai-apm-project/audio-generation/stable-audio-api --target codex
apm install walnutsv6/1011conai-apm-project/static-adv-viewer --target codex
apm install walnutsv6/1011conai-apm-project/image-generation/openai-compatible-api --target codex
```

カテゴリ内の1スキルだけが必要なら `--skill` で選べます。

```bash
apm install walnutsv6/1011conai-apm-project/game-audio --skill pyxel-bgm-player --target codex
apm install walnutsv6/1011conai-apm-project/novelai --skill novelai-imagegen --target codex
```

`novelai-variations`、`novelai-strip-sequence`、`novelai-gravure-book`、`novelai-content-level` は `novelai-imagegen` の手順とスクリプトを使います。これらを選ぶ場合は `novelai-imagegen` も導入してください。

`novelai-gameassets` は `novelai` パッケージの補助パッケージです。`apm.yml` で `novelai` に依存しているため、導入すると `novelai` も一緒に入ります。`novelai-strip-game` は `novelai-imagegen` のランナーと `novelai-strip-sequence` のスクリプトを呼び出し、性的描写のガイドラインも `novelai-imagegen` のものを使います。そのため、`novelai` 側を `--skill` で絞る場合も、この2つは必ず導入してください。inpaint方式の背景透過には、`uv` で `rembg` を実行します（初回はモデルをダウンロードします）。

```bash
apm install walnutsv6/1011conai-apm-project/novelai-gameassets --target claude
```

`novelai-metadata` は画像生成用の `novelai` パッケージとは独立しています。抽出スクリプトの実行には Python 3 と Pillow が必要です。PNGのalphaチャネルに埋め込まれたメタデータを優先し、見つからない場合はNovelAI由来のPNGテキストを読み取ります。

`audio-generation` 配下の各パッケージは生成サービスごとに独立しています。同梱スクリプトはPython標準ライブラリのみで動作し、OGG/WAV変換や音量確認にはFFmpegを使います。生成は有料のため、どちらのスキルも必ず見積もりを提示し、ユーザーの承認後にのみ生成します。

- `elevenlabs-mcp`: ElevenLabs公式のホスト版MCPサーバー（`https://api.elevenlabs.io/v1/mcp`）を使います。APMでの導入時にMCPサーバーも登録されるので、初回にOAuthでサインインしてください（Claude Codeは `/mcp`、Codexは `codex mcp login elevenlabs`）。APIキーは不要です。
- `stable-audio-api`: Stability AIのAPIを直接呼び出します。`STABILITY_API_KEY` 環境変数が必要です。

`image-generation/openai-compatible-api` は、OpenAI（gpt-image系）やLocalAIなど、`/v1/images/generations` と `/v1/images/edits` を持つOpenAI互換サーバーで使えます。APIキーは環境変数からのみ読み込みます（既定は `OPENAI_API_KEY`。`--api-key-env` で別の変数名を指定できます）。スキル内のファイルや `.env` には保存しません。接続先URLとモデルは、プロジェクト直下の `imagegen.config.json` に書きます（スキル同梱の `examples/imagegen.config.example.json` をコピーして使います）。このファイルにAPIキーは書かず、キーを入れた環境変数の名前を `api_key_env` に指定します。キーらしき項目を含む設定ファイルはエラーになります。優先順位は、コマンドライン > 設定ファイル > 環境変数（`OPENAI_BASE_URL` / `IMAGEGEN_MODEL`）> 既定値です。生成スクリプトはPython標準ライブラリのみで動作します。常にdry-runで内容を提示し、ユーザーの承認後に `--execute` を付けたときだけAPIを呼び出します。背景透過・ドット絵化・スプライトシートの作成と分割は、Pillowを使うローカル処理です（`uv run` で依存関係を自動導入します）。

NovelAIパッケージには、性的描写を含む画像の制作ガイドラインと、該当する依頼でそのガイドラインを参照するInstructionを含めています。ガイドラインは`novelai-imagegen`スキルの参照資料として配布されます。Codexの`AGENTS.md`へInstructionを反映する場合は、NovelAIパッケージを導入した利用プロジェクトで`apm compile --target codex`を実行します。

```bash
apm install walnutsv6/1011conai-apm-project/novelai --skill novelai-imagegen --skill novelai-variations --target codex
```

性的描写をどこまで許可するかは、利用プロジェクトごとに「表現レベル」として設定します。`novelai-content-level` スキルがユーザーにヒアリングし、結果をスキルの配置先（Claude Codeは `.claude/`、Codexは `.agents/`）の `novelai-content-level.json` に記録します。

| レベル | 許可する上限 |
| --- | --- |
| 1 | 乳房の露出まで。股間の露出（パンティーの脱衣）は不可 |
| 2 | 股間の露出まで。性器・陰毛の描写は不可（CERO基準。未設定時の既定値） |
| 3 | 股間の露出、および単独女性キャラクターの性器・陰毛の描写（EOCS基準。公開前のモザイク修正が前提） |

あわせて、愛液・白い液体の表現と、全裸（レベル1ではトップレス）の女性キャラクターへの抱擁・スキンシップ（股間への接触は除く）を許可するかを、レベルにかかわらずオプションとして記録します。レベル3では、抱擁・スキンシップの追加オプションとして、主観視点での双方全裸の抱擁と、その中での射精の示唆・事後表現を許可するかも記録します（いずれも女性キャラクター1人のみを描き、挿入を含む性行為は描きません）。登場キャラクターが全員成人で成人に見えることは、設定にかかわらず常に前提です。`novelai-imagegen` のランナーは、記録されたレベルとオプションを超えるプロンプトを拒否します。派生スキル（`novelai-gameassets` の `novelai-strip-game` を含む）も、同じ記録に従ってステージやカットを提案します。

```bash
apm install walnutsv6/1011conai-apm-project/novelai --skill novelai-imagegen --skill novelai-content-level --target claude
```

手元の未公開の変更を試す場合は、**このリポジトリの外**に利用プロジェクトを用意し、ローカルパスでカテゴリを指定します。例: `apm install /path/to/repo/tetris --target codex`。APMはスキルを `.agents/skills/` に配置します。

## 共通の開発方針

開発方針やレビュー担当が必要なときだけ `development` を追加します。

```bash
apm install walnutsv6/1011conai-apm-project/development --target codex
apm compile --target codex
```

全体に適用する指示は `development/.apm/instructions/` に置きます。対象を限定する指示にのみ `applyTo` を指定します。Claude Codeではインストール時に `.claude/rules/` へ配置されるため、重複を避ける目的で `CLAUDE.md` が生成されない場合があります。

APM v0.33.0でローカルパスから依存パッケージとして導入した検証では、指示ファイルが依存一覧に表示されても `apm compile` は `AGENTS.md` を生成しませんでした。その場合は、必要なパッケージの `.apm/instructions/*.instructions.md` を利用プロジェクトの `.apm/instructions/` にコピーし、再度 `apm compile --target codex` を実行してください。

パッケージを更新した場合は、利用プロジェクトで依存関係を更新してから再インストールしてください。
