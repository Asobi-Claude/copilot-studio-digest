# Copilot Studio Digest：AI動向タブ追加の引き継ぎメモ

作成日: 2026-12-04
対象リポジトリ: `copilot-studio-digest`（Vite + React + PWA / collector は Node + tsx / GitHub Actions で毎朝7:00 JSTに収集→GitHub Pagesへデプロイ）

---

## 1. 経緯と目的

- Copilot Studio のニュースに加えて、**Anthropic の公式ブログなど生成AI全体の最新動向**も追いたい。
- 別アプリにはせず、既存の **Copilot Studio Digest に統合**する。
- 見せ方は **画面上部のタブで「Copilot Studio」と「AI動向」を切り替える**方式に決定（ユーザー選択）。

### 検討した情報源（AI動向）

| 区分 | 情報源 | 備考 |
|---|---|---|
| Anthropic公式 | News / Engineering / Research | 公式RSSなし → 非公式フィードを利用（後述） |
| 他社公式 | OpenAI News、Google DeepMind Blog、Google AI Blog | |
| 英語ニュースレター | TLDR AI、Import AI（Jack Clark） | Ben's Bites も候補だったが未追加 |
| 日本語メディア | ITmedia AI+、Google News（Anthropic・Claude） | |

---

## 2. 実装済みの内容（2026-12-04 時点、未コミット）

テスト30件・型チェック・ビルドはすべて成功。スマホ幅（390px）で表示確認済み。

### データ構造
- `src/types/feed.ts`
  - `FeedTopic = "copilot" | "ai"` を追加。
  - `FeedItem.topic?: FeedTopic` を追加（**未設定の旧データは "copilot" 扱い**）。
  - ヘルパー `getItemTopic(item)` を追加。
- `collector/types.ts`
  - `SourceConfig` に `topic?`（既定 copilot）と `maxItems?`（1回の収集で取り込む最大件数・新しい順）を追加。
  - `RawItem` に `topic?` を追加。

### 収集（collector）
- `collector/sources.json`：既存ソースに `"topic": "copilot"` を付与し、AI動向ソースを10件追加（`"topic": "ai"`, `maxItems` 3〜10）。
- `collector/index.ts`
  - 取得後に topic を付与し、`maxItems` で件数を制限。
  - **Gemini要約の上限をタブごとに分離**（各20件/回）。
  - **保持件数の上限もタブごとに分離**（各200件・90日）。AI動向の記事がCopilot Studioの記事を押し出さない。
- `collector/summarize.ts`
  - AI動向用プロンプト `buildAiTrendPrompt` を追加（読者＝社内AI活用推進者。カテゴリ基準: feature=新モデル・公式発表 / usecase=技術ブログ・研究 / event=イベント / news=業界ニュース）。
  - `defaultHighlightLabel(category, topic)` をタブ対応に（AIでは「何が発表されたか」「技術・研究のポイント」など）。

### 画面（src）
- `src/components/TopicTabs.tsx`（新規）：「Copilot Studio ／ AI動向」の切り替えタブ（件数バッジ付き）。
- `src/App.tsx`：選択タブで記事を絞り込み。タブ切り替え時はカテゴリを「すべて」に戻し先頭へスクロール。
- `src/lib/storage.ts`：最後に開いたタブを localStorage に保存（`loadSelectedTopic` / `saveSelectedTopic`）。
- `src/components/CategoryTabs.tsx`：タブごとにカテゴリ名を切り替え（AI: すべて／新モデル・発表／技術・研究／ニュース／イベント）。保存済み画面では汎用名。
- `src/components/FeedList.tsx`：AI動向用のセクション見出し（新モデル・公式発表／技術ブログ・研究／イベント・カンファレンス／業界ニュース）。
- `src/components/Header.tsx`：検索プレースホルダを「キーワードで検索」に。

### その他
- `public/data/feed.json`：AI動向のサンプル記事を2件追加（id が `seed` 始まりなので本番収集時に破棄される）。
- テスト追加：`tests/collector/pipeline.test.ts`（topic付与・maxItems・AIプロンプト使用）、`tests/shared/types.test.ts`（両タブのseed存在・topic未設定の扱い）。
- `README.md`：AI動向タブの説明とソース追加方法を追記。

---

## 3. 確認状況・注意点

- **Anthropic のフィードは非公式**：`https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_{news,engineering,research}.xml`。取得・パースできることは確認済み（News 291件、Engineering 30件）。ただし第三者のリポジトリなので、将来止まる可能性あり。
  - これらのフィードは本文抜粋が短いため、既存の `fetchLeadTextIfShort` が anthropic.com 本体を取りに行く。
- **他の9ソースは未検証**（作業環境のネットワーク制限で到達できなかった）。URLは一般的なもの。失敗しても他ソースには影響せず、設定画面の「ソースの状態」にエラー表示される。
- ローカルの `vite preview` でヘッダーのアイコン画像が表示されなかった（AI動向タブ追加前からの事象と思われる。`vite.config.ts` の base 設定とパスの関係を要確認）。

---

## 4. 次にやること（Antigravity へのお願い）

### 4-1. 【最優先】英語記事の日本語化
**要望**：Anthropic など英語記事のタイトル・要点を日本語で読みたい。

**現状**
- `GEMINI_API_KEY` がある場合、Gemini が `titleJa`（日本語タイトル）と日本語の要点を生成するので、要約された記事は日本語になる。
- しかし次の場合は英語のまま「原文抜粋」として表示される：
  1. タブごとの要約上限（20件/回）を超えた記事（次回以降の収集で順次要約される）
  2. APIキー未設定・Geminiエラー時（`buildFallbackSummary`）
  3. サンプル記事（seed）

**対応案**
1. 両方のプロンプト（`buildPrompt` / `buildAiTrendPrompt`）に「元が英語ならタイトル・要点は必ず日本語に翻訳する」と明記する。
2. 要約上限を超えた英語記事向けに、**タイトルと抜粋だけをまとめて翻訳する軽量なバッチ呼び出し**を追加する（例：10件ずつ1回のGemini呼び出しで翻訳）。成功時は `summarized: false` のまま `titleJa` と `summaryBullets` を日本語化し、「原文抜粋」ではなく「簡易翻訳」などのラベルにする。
3. 英語記事の判定は簡易でよい（例：タイトルに日本語文字（ひらがな・カタカナ・漢字）が含まれないもの）。
4. 画面：AI動向の記事は `titleJa` の下に原題（`title`）を小さく表示すると、原文との対応がわかって便利（任意）。
5. Gemini無料枠を意識し、1回の実行での総呼び出し回数とレート（現在1.2秒間隔）に注意する。
6. テスト：翻訳バッチの成功・失敗（フォールバック）を `tests/collector/` に追加する。

### 4-2. 動作確認とデプロイ
1. `npm test` / `npm run typecheck` / `npm run build` を実行。
2. 変更をコミットして GitHub にプッシュ。
3. Actions の「Collect and Deploy Copilot Studio Digest」を手動実行し、設定画面の「ソースの状態」で全ソースの成否を確認。失敗したソースは URL を修正するか `enabled: false` にする。

### 4-3. 余裕があれば
- Ben's Bites など他のニュースレターの追加。
- 保存済み画面でもタブ（Copilot Studio / AI動向）で絞り込めるようにする。
- アプリ名・ヘッダーの表記を、AI動向を含む内容に合わせて見直すか検討する（現状は「Copilot Studio Digest」のまま）。
