# Copilot Studio Digest — Design Document

Date: 2026-12-01  
Status: Approved

## 1. Intent & Why

Microsoft Copilot Studio はアップデートが速く、新機能（Microsoft Learn・公式ブログ）、具体的なエージェント構築事例（海外ブログ・Zenn・Qiita）、勉強会・講演会（connpass等）が複数のサイトや言語（英語・日本語）に分散している。

本プロジェクトは、**ユーザー本人専用**のモバイルアプリ（PWA）として、これらの情報を毎日自動で収集・日本語要約し、「スキマ時間にスマホからパッと最新動向を把握し、気になる勉強会はすぐGoogleカレンダーに登録できる」状態を作ることを目的とする。

特にユーザーが知りたい核心は次の2点：
- **何ができるようになったのか**（新機能・リリース情報）
- **どのようなエージェントを作ったのか**（ユースケース・実践事例）

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Microsoft Learn を必須情報源**として含め、公式の新機能・リリース情報を漏れなくキャッチアップできること。
- 英語記事を含む収集コンテンツを、AIで日本語のポイント要約（「何ができるようになったか」「どんなエージェント事例か」に焦点）にして一覧表示できること。
- 4カテゴリ（`新機能` / `エージェント事例` / `勉強会・イベント` / `ニュース`）で素早く絞り込めること。
- 勉強会・講演会などのイベントは開催日時を明確に表示し、気に入ったものを**1タップでGoogleカレンダーに登録**できること。
- スマホ（iPhone / Android 両対応）のホーム画面からネイティブアプリのように起動でき、取得済み要約をオフラインでも読めること。
- 運用コスト（ホスティング・定期実行・要約API）を実質 **0円** に抑えられること。

### Non-Goals
- 複数人向けアカウント機能・ログイン・クラウド同期（個人専用・端末内保存で完結する）。
- App Store / Google Play へのネイティブアプリ公開。
- プッシュ通知やホーム画面ウィジェットなどのOS固有ネイティブ機能。
- 全文スクレイピングによる元記事の転載（著作権・利用規約に配慮し、タイトル・メタデータ・要約・元記事リンクのみを扱う）。

### Anti-Goals（技術的に動いても失敗とみなす状態）
- 英語タイトルがそのまま並んでしまい、開かないと中身が分からない状態。
- 1つの情報源（RSSやHTML構造）が落ちただけで全体の更新が止まる設計。
- 過去の終了済みイベントが一覧の上位に残り続け、これから参加できる勉強会が埋もれる状態。
- APIキーなどの秘密情報がフロントエンドやリポジトリに露出する状態。

---

## 3. Constraints

- **利用者**: ユーザー本人1名のみ。
- **対象端末**: スマートフォン（iPhone / Android 両対応のモバイルファーストUI。PCブラウザでも閲覧可能）。
- **コスト**: GitHub Pages（公開リポジトリ＋公開URL、無料枠）＋ GitHub Actions（定時収集）＋ Gemini API 無料枠で、ランニングコスト 0円。
- **公開範囲**: GitHubリポジトリおよびGitHub Pages URLは公開（認証なし）で問題ない。個人情報・既読/ブックマークは端末内（`localStorage`）のみに留め、公開されるのは公開記事の要約データのみ。
- **必須情報源**: Microsoft Learn（Copilot Studio What's New / Release Notes）。
- **Googleカレンダー連携**: OAuth認証やGoogle Cloudプロジェクト設定を不要にし、Googleカレンダー公式テンプレートURL（`https://calendar.google.com/calendar/render?action=TEMPLATE&...`）で1タップ登録できること。
- **セキュリティ**: `GEMINI_API_KEY`（および任意の `CONNPASS_API_KEY`）は GitHub Actions Secrets / ローカル `.env` でのみ管理し、フロントエンドバンドルには一切含めない。

---

## 4. Approaches Considered

| アプローチ | 概要 | トレードオフ |
|---|---|---|
| **1. PWA ＋ GitHub Actions 自動収集（採用）** | Vite + React のPWAを GitHub Pages で配信。GitHub Actions が毎日定時で収集・Gemini要約し、`feed.json` を更新・再デプロイ。既読・保存は端末内保存。 | iOS/Android両対応・維持費0円・メンテ最小。端末間の既読同期やOSネイティブ通知は非対応。 |
| 2. PWA ＋ クラウドDB（Supabase / Cloudflare Workers） | フロントはPWA、データと既読状態をクラウドDBに保存。オンデマンド更新やPC/スマホ同期が可能。 | 外部クラウドのアカウント管理・設定が増え、個人用途には構成が重い。 |
| 3. ネイティブモバイルアプリ（React Native / Expo） | Expo で iOS/Android ネイティブアプリを構築。 | iPhone常駐に Apple Developer Program（年額\$99）または7日ごとの再署名が必要で、個人運用の負担が大きい。 |

**選定理由**: ユーザーは個人専用で気軽に毎日使い続けることを重視しており、コスト0円・ストア申請不要・メンテ最小の **アプローチ1** を採用した。

---

## 5. System Architecture & Behavior

### 5.1 全体構成
```text
[情報源]
  ├─ Microsoft Learn (HTML解析: What's New / Versioning)  ※必須
  ├─ Microsoft Copilot Studio Blog / Tech Community (RSS)
  ├─ Zenn / Qiita / note (RSS/Atom)
  ├─ connpass (Atomフィード + 任意でAPI v2)
  └─ Google News RSS (Copilot Studio 検索クエリ)
          │
          ▼  (GitHub Actions: 毎日1回 定時実行 + 手動実行 workflow_dispatch)
[Collector & Summarizer (Node.js / TypeScript)]
  ├─ 各ソースを並列取得（個別失敗時は他ソースを継続）
  ├─ 正規化・URLベース重複排除・既存キャッシュ再利用（既要約アイテムは再課金しない）
  ├─ Gemini API で日本語要約・カテゴリ判定・構造化ポイント抽出
  │   - 新機能: 「何ができるようになったか」
  │   - エージェント事例: 「どんなエージェントを作ったか」
  │   - イベント: 開催日時・場所/オンラインの抽出
  └─ public/data/feed.json を生成
          │
          ▼  (GitHub Pages へ自動ビルド＆デプロイ)
[Mobile PWA (Vite + React + TypeScript + vite-plugin-pwa)]
  ├─ Service Worker でアプリ本体と feed.json をキャッシュ（オフライン閲覧対応）
  ├─ localStorage で既読・ブックマークを管理（エクスポート/インポートは任意）
  └─ イベント詳細から Google Calendar テンプレートURLで1タップ登録
```

### 5.2 情報源設定（`collector/sources.json`）
情報源はコードにハードコードせず、JSON設定ファイルで管理して後から簡単に追加・無効化できるようにする。

初期設定に含めるソース（`[提案・こちらで決定]`）：
1. **Microsoft Learn — What's New in Copilot Studio**（必須・HTMLパーサー）
   - `https://learn.microsoft.com/en-us/microsoft-copilot-studio/whats-new`
2. **Microsoft Learn — Released Versions**（必須・HTMLパーサー）
   - `https://learn.microsoft.com/en-us/microsoft-copilot-studio/publication/versioning`
3. **Microsoft Copilot Studio Blog (Tech Community)**（RSS）
   - `https://techcommunity.microsoft.com/t5/s/gxcuf89792/plugins/custom/microsoft/o365/custom-blog-rss?board=CopilotStudioBlog`
4. **Zenn（Copilot Studio関連トピック）**（RSS）
   - `https://zenn.dev/topics/copilotstudio/feed`
5. **Qiita（Copilot Studio関連タグ）**（Atom）
   - `https://qiita.com/tags/copilotstudio/feed.atom`
6. **note（Copilot Studio関連の記事・事例）**（RSS）
   - note公式はハッシュタグ単位のRSSがないため、広範囲の自動発見には **Google News RSS（`site:note.com "Copilot Studio"`）** を利用。
   - 加えて、お気に入りの著者やマガジンがあれば公式RSS（`https://note.com/<ユーザー名>/rss` 等）を `sources.json` にそのまま追加可能。
7. **connpass（勉強会・イベント）**（Atom + キーワードフィルタ / 任意で `CONNPASS_API_KEY` があればAPI v2検索）
   - `https://connpass.com/explore/ja.atom` および Power Platform系コミュニティフィード（例: `https://jppug.connpass.com/ja.atom`）
8. **Google News RSS（ニュース・講演会補完）**（RSS）
   - `"Copilot Studio"`（日本語・英語クエリ）

### 5.3 要約・分類パイプラインの挙動
- **増分処理とキャッシュ取得（`[提案・こちらで決定]`）**:
  - `main` ブランチに自動コミットを増やさないため、デプロイは `actions/deploy-pages`（GitHub Actions の Pages アーティファクト方式）で行う。
  - 定期実行時は、現在公開中の GitHub Pages の `feed.json` URL から前回データを取得してキャッシュとして利用する（初回実行や404時は空キャッシュから安全にコールドスタート）。
  - 既存キャッシュに一致する記事ID（正規化URLのハッシュ）かつ `summarized: true` のアイテムは Gemini API を再呼び出しせず再利用し、API使用量と実行時間を抑える。
- **要約用テキストの取得ポリシー（`[提案・こちらで決定]`）**:
  - 原則として RSS / Atom フィードに含まれる本文・概要（および Microsoft Learn のHTMLセクション本文）を使って要約する。
  - Google News RSS など概要が極端に短い（例: 200文字未満）ソースに限り、要約精度確保のためメモリ上で一時的に元ページを取得して冒頭テキストを抽出してよい（タイムアウト短め・失敗時はタイトル＋概要へ即フォールバック）。取得した全文は一切保存・再配信しない。
- **Gemini 出力フォーマット（構造化JSON）**:
  - `titleJa`: 日本語タイトル（元が日本語ならそのまま、英語なら自然な日本語訳）
  - `category`: `"feature"`（新機能） | `"usecase"`（エージェント事例） | `"event"`（勉強会・イベント） | `"news"`（ニュース）
  - `highlightLabel`: カテゴリに応じた見出し（例: `"何ができるようになったか"` / `"作ったエージェント"` / `"イベント概要"` / `"ポイント"`）
  - `summaryBullets`: 日本語の要点 2〜3箇条書き
  - `tags`: 関連キーワード（最大3個、例: `自律エージェント`, `Teams連携`, `MCP`）
  - `eventInfo`（イベントのみ）: `startAt`（ISO 8601）, `endAt`（ISO 8601、不明時は開始+1時間）, `location`（オンライン/会場名）
- **フォールバック（`[提案・こちらで決定]`）**:
  - `GEMINI_API_KEY` 未設定時（ローカル開発・テスト時）やAPIレート制限・一時エラー時は、元タイトルと冒頭抜粋をそのまま使い、`summarized: false` フラグ付きで保存する（ビルドを落とさない）。
- **保持期間（`[提案・こちらで決定]`）**:
  - `feed.json` は直近90日分または最大200件を保持し、ファイル肥大化を防ぐ。

### 5.4 データスキーマ（`public/data/feed.json`）
```json
{
  "generatedAt": "2026-12-01T21:00:00+09:00",
  "sourceStatus": [
    { "id": "ms-learn-whats-new", "name": "Microsoft Learn What's New", "ok": true, "count": 12 }
  ],
  "items": [
    {
      "id": "sha256-prefix",
      "title": "Original Title",
      "titleJa": "自律エージェントの〇〇トリガー対応",
      "url": "https://learn.microsoft.com/...",
      "sourceId": "ms-learn-whats-new",
      "sourceName": "Microsoft Learn",
      "category": "feature",
      "publishedAt": "2026-12-01T09:00:00Z",
      "highlightLabel": "何ができるようになったか",
      "summaryBullets": [
        "△△イベントをきっかけに自律エージェントを自動起動できるようになった",
        "承認フローなしで定型処理まで完結可能"
      ],
      "tags": ["自律エージェント", "トリガー"],
      "summarized": true,
      "event": null
    }
  ]
}
```
`category === "event"` の場合、`event` オブジェクトに `{ startAt, endAt, location }` を格納する。

### 5.5 モバイルPWA画面・UX
画面下部のタブナビゲーションで3画面を切り替える（片手操作しやすいモバイル設計）：
1. **フィード画面（メイン）**
   - 上部：アプリタイトル、最終更新日時、検索バー（タイトル・要約・タグの即時検索）、未読のみ絞り込みトグル。
   - カテゴリチップ：`すべて` / `新機能` / `エージェント事例` / `イベント` / `ニュース`。
   - 並び順：通常カテゴリは公開日時の新しい順。`イベント` タブでは**これから開催されるイベントを開催日時が近い順**に先頭表示し、終了済みイベントは折りたたみセクション（またはグレーアウトで末尾）に分離する。
   - 各カード：カテゴリバッジ、ソース名、日付、日本語タイトル、`highlightLabel`＋要点箇条書き、ブックマーク（☆/★）、既読切替、「元記事を開く」ボタン。
   - イベントカード限定：**「Googleカレンダーに追加」ボタン**。タップすると以下フォーマットのURLを新規タブ/アプリで開く：
     `https://calendar.google.com/calendar/render?action=TEMPLATE&text=<タイトル>&dates=<YYYYMMDDTHHMMSSZ>/<YYYYMMDDTHHMMSSZ>&details=<要約＋元記事URL>&location=<場所>`
     （日時が日付のみ／時刻不明の場合は終日イベント形式 `YYYYMMDD/YYYYMMDD` にフォールバック）
2. **保存済み画面（ブックマーク）**
   - ★を付けた記事・イベントの一覧。カテゴリ絞り込み・ブックマーク解除・Googleカレンダー追加が可能。
3. **設定・ステータス画面**
   - 最終自動更新日時と各情報源の取得ステータス（`sourceStatus`）表示。
   - 既読の一括クリア、ブックマークのJSONエクスポート/インポート（機種変更時のバックアップ用、`[提案・こちらで決定]`）。
   - PWA「ホーム画面に追加」の簡易手順ガイド。

### 5.6 オフライン対応
- `vite-plugin-pwa`（Workbox）により、アプリシェル（HTML/JS/CSS/アイコン）をプリキャッシュ。
- `feed.json` は `NetworkFirst` 戦略（オンライン時は最新を取得、オフライン時は直前のキャッシュを即表示）でキャッシュ。

---

## 6. Decisions Made by Agent（ユーザー確認用）

会話で明示されなかった以下は、個人用・0円運用の目的に沿ってこちらで決定した：
1. **収集スケジュール**: 毎日1回（日本時間 朝7:00 = UTC 22:00）に GitHub Actions で自動収集＋手動実行ボタン対応。
2. **Microsoft Learn 以外の初期ソース**: Microsoft Tech Community公式ブログ、Zenn、Qiita、note、connpass（Atom）、Google News RSS を初期セットとし、`sources.json` で編集可能にする。
3. **要約失敗時のフォールバック**: Gemini APIエラーやキー未設定時は元タイトル＋冒頭抜粋で表示し、更新全体を止めない。
4. **データ保持上限**: 直近90日 / 最大200件。
5. **バックアップ手段**: 端末内保存（localStorage）に加え、設定画面にブックマークのJSONエクスポート/インポートを用意する。
6. **デプロイとキャッシュ方式**: `main` ブランチを自動コミットで汚さないため、`actions/deploy-pages` で配信し、前回の `feed.json` は公開URLから読み込んで差分要約する。
7. **記事本文の扱い**: RSS/Atom内の概要を基本とし、概要が極端に短い記事のみメモリ上で一時的に冒頭テキストを取得して要約に使う（全文の保存・転載はしない）。

---

## 7. Left to the Builder

以下は実装計画・実装担当（builder）の裁量に任せる：
- 具体的なCSSフレームワーク／スタイリング手法（Tailwind CSS 等）、カラーパレット、タイポグラフィ、ライト/ダークモード対応の細部。
- Reactコンポーネント分割、カスタムフック設計、状態管理の内部実装。
- RSS/Atom・HTMLパーサーや Gemini SDK の具体的なパッケージ選定（ただしセキュリティルールに従い、外部HTMLの未サニタイズ描画や `shell=True` 等を避けること）。
- 単体テスト・ビルド検証の具体的な構成。
