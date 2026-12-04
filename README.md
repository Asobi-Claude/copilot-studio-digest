# Copilot Studio Digest

Microsoft Copilot Studio の**新機能（何ができるようになったか）**・**エージェント事例（どんなエージェントを作ったか）**・**勉強会/イベント**・**ニュース**を毎日自動で収集し、Gemini API で日本語要約してスマホから快適に読める個人向け PWA アプリです。

## 主な機能
- **Microsoft Learn 必須収集**: What's New / Released Versions を自動で取得
- **AI動向タブ**: Anthropic（News / Engineering / Research）、OpenAI、Google DeepMind、Google AI Blog、Import AI、TLDR AI、ITmedia AI+ などから生成AIの最新動向を収集し、画面上部のタブで「Copilot Studio」と切り替えて読めます
- **幅広い情報源**: Microsoft Copilot Studio 公式ブログ、Zenn、Qiita、note、connpass、Google News（`collector/sources.json` で自由に編集可能）
- **日本語ポイント要約**: 英語記事も含め「何ができるようになったか」「作ったエージェント」を箇条書きで整理（APIキー未設定・エラー時は原文抜粋へ自動フォールバック）
- **1タップでGoogleカレンダー登録**: イベントカードの「Googleカレンダーに追加」ボタンから日時・URL入力済みの予定作成画面を起動（OAuth不要）
- **オフライン閲覧・アプリ化**: PWA（ホーム画面に追加）＋ Service Worker キャッシュで移動中も閲覧可能
- **端末内保存**: 既読・ブックマークはスマホの `localStorage` に保存（設定画面からJSONバックアップ可）

---

## GitHub Pages で無料運用するセットアップ手順（0円）

### 1. GitHub リポジトリを作成してプッシュ
1. GitHub で新しい **Public（公開）リポジトリ**（例: `copilot-studio-digest`）を作成します。
2. このプロジェクトをプッシュします：
   ```bash
   git remote add origin https://github.com/<あなたのユーザー名>/copilot-studio-digest.git
   git push -u origin main
   ```

### 2. GitHub Pages を有効化
1. リポジトリの **Settings** → **Pages** を開きます。
2. **Build and deployment** の **Source** を **`GitHub Actions`** に変更します。

### 3. Gemini API キーを登録（無料枠）
1. [Google AI Studio](https://aistudio.google.com/apikey) で無料APIキーを発行します。
2. リポジトリの **Settings** → **Secrets and variables** → **Actions** → **New repository secret** を開きます。
3. Name に `GEMINI_API_KEY`、Secret に取得したキーを入力して保存します。

### 4. 初回実行 & スマホのホーム画面に追加
1. リポジトリの **Actions** タブ → **Collect and Deploy Copilot Studio Digest** → **Run workflow** を押すと、数分で公開URL（`https://<ユーザー名>.github.io/copilot-studio-digest/`）にデプロイされます。以降は毎朝 7:00（JST）に自動更新されます。
2. スマホで公開URLを開き、ホーム画面に追加します：
   - **iPhone (Safari)**: 共有ボタン（□↑）→「ホーム画面に追加」
   - **Android (Chrome)**: 右上メニュー（⋮）→「ホーム画面に追加」または「アプリをインストール」

---

## 情報源のカスタマイズ（note著者やブログの追加）

`collector/sources.json` にエントリを追加するだけで収集対象を増やせます。  
たとえば、お気に入りの **note クリエイター** や **マガジン** の公式RSSを追加する場合：

```json
{
  "id": "note-favorite-author",
  "name": "note (お気に入り著者)",
  "type": "rss",
  "url": "https://note.com/<ユーザー名>/rss",
  "defaultCategory": "usecase",
  "keywords": ["Copilot Studio", "エージェント"],
  "enabled": true
}
```

---

### AI動向タブにソースを追加する

`"topic": "ai"` を付けると「AI動向」タブに表示されます。`maxItems` で1回の収集で取り込む件数（新しい順）を制限できます。
要約（Gemini）と保持件数はタブごとに上限（各20件/回・各200件）があるため、AI動向の記事がCopilot Studioの記事を押し出すことはありません。

```json
{
  "id": "openai-news",
  "name": "OpenAI News",
  "type": "rss",
  "url": "https://openai.com/news/rss.xml",
  "defaultCategory": "feature",
  "topic": "ai",
  "maxItems": 8,
  "enabled": true
}
```

> Anthropic は公式RSSを提供していないため、GitHub で公開されている非公式フィード（[Olshansk/rss-feeds](https://github.com/Olshansk/rss-feeds)）を使っています。

---

## ローカル開発コマンド

```bash
npm install
npm run collect   # 情報収集＆public/data/feed.json生成（.envにGEMINI_API_KEYを設定すると要約付き）
npm run dev       # ローカル開発サーバー起動
npm test          # ユニットテスト実行
npm run typecheck # TypeScript型チェック
npm run build     # PWA本番ビルド
```
