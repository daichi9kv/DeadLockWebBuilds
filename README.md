# Deadlock JP ビルド作成＆パッチノート翻訳

Deadlock のビルドをブラウザで作成し、ゲーム内に貼り付けられる非公式ファンサイトです。
パッチノートの日本語訳ページも同梱しています。

- ビルド作成: ヒーロー選択、Weapon / Vitality / Spirit ショップ（価格帯・検索・アイテム画像・詳細表示）、
  カスタムセクション（追加/並べ替え/削除、タイトル・説明文、任意フラグ）、付与先アビリティ選択、
  アビリティ取得順、アクティブ1〜4表示、合計ソウル/スロット/カテゴリ投資ボーナス、スマホ対応
- ゲーム連携: サイトのビルドをゲーム用コードとしてコピー（ゲーム内で Paste Build）、
  公開ビルドIDからの読み込み、ゲームでコピーしたコードの貼り付け読み込み
- パッチノート: 公式Steamアナウンスの日本語訳（分類・変更前→変更後・出典リンク付き）
- 保存: アカウント不要でブラウザの localStorage に保存。Supabase を設定するとログイン保存に切替可能

技術構成: Next.js (JavaScript / App Router) + 素のCSS。TypeScript・Tailwind は使っていません。

## ローカル開発

必要なもの: Node.js 20 以上（開発時は v24 で確認）

```bash
npm install
npm run dev
# http://localhost:3000 を開く
```

ビルド確認:

```bash
npm run build
npm run start
```

ヒーロー/アイテム一覧は [Deadlock API](https://deadlock-api.com)（コミュニティ運営）から取得し、
1日キャッシュします。取得できない場合は同梱スナップショット
`data/catalog-fallback.json` を使うので、オフラインでもビルドできます。
スナップショットの更新:

```bash
npm run update-catalog
```

## GitHub へプッシュ

1. GitHub で新しいリポジトリを作成（例: `deadlock-jp-site`）。README等の初期ファイルは追加しない。
2. このフォルダで:

```bash
git init
git add .
git commit -m "Initial commit: Deadlock JP build maker"
git branch -M main
git remote add origin https://github.com/<ユーザー名>/deadlock-jp-site.git
git push -u origin main
```

`.env` 系は `.gitignore` 済みです。秘密鍵をコミットしないでください。

## Vercel へデプロイ

1. [Vercel](https://vercel.com) に GitHub アカウントでログインし、「Add New… → Project」。
2. 上のリポジトリを Import。Framework Preset は Next.js が自動検出されます。設定はそのままで Deploy。
3. デプロイ後、Project Settings → Environment Variables に以下を設定して再デプロイ:
   - `NEXT_PUBLIC_SITE_URL` = 発行されたURL（例: `https://deadlock-jp-site.vercel.app`）
   - （任意）Supabase・cron 用の変数（下記）
4. 以後は GitHub の `main` に push するたびに自動デプロイされます。

`vercel.json` に日次 cron を2つ定義しています（パッチノート新着検知、カタログ更新チェック）。
Vercel の無料プランでも日次 cron は使えます。cron を認証するため、
環境変数 `CRON_SECRET` にランダムな文字列を設定してください
（Vercel は cron 実行時に `Authorization: Bearer <CRON_SECRET>` を付けます）。

## 環境変数

`.env.example` を参照。ローカルでは `.env.local` に書きます。

| 変数 | 用途 | 必須 |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | OGタグ / sitemap の基準URL | 推奨 |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase プロジェクトURL | 任意 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon キー（公開可） | 任意 |
| `CRON_SECRET` | cron エンドポイントの認証 | 本番では推奨 |
| `SUPABASE_SERVICE_ROLE_KEY` | cron が翻訳待ちキューへ書く用（秘密） | 任意 |

## Supabase セットアップ（任意）

未設定でもサイトは動きます（ビルド保存は各ブラウザの localStorage）。
アカウント保存・共有を有効にする場合:

1. [Supabase](https://supabase.com) でプロジェクトを作成。
2. ダッシュボードの SQL Editor に `supabase/schema.sql` を貼り付けて実行
   （`profiles` / `builds` テーブルと Row Level Security、`patch_note_queue` を作成）。
3. Project Settings → API から URL と anon キーを取得し、Vercel の環境変数に設定。
4. cron のキュー書き込みも使うなら service_role キーを `SUPABASE_SERVICE_ROLE_KEY` に設定
   （サーバー専用。絶対に公開しない）。

保存アダプタ（`lib/storage.js`）は、Supabase 設定済み＋ログイン済みのときだけ
Supabase に保存し、それ以外は localStorage にフォールバックします。
ログインUI（メール/Steam等）は未実装で、今後の追加項目です。

## パッチノート翻訳の更新

自動翻訳はしていません（翻訳にはAIキーや人の確認が必要なため）。運用は次の流れです。

1. Vercel Cron が1日1回 `/api/cron/patch-notes` を実行し、Steam公式ニュースAPI
   （`ISteamNews/GetNewsForApp`, appid=1422450）で新着アナウンスを検知します。
2. Supabase 設定済みなら `patch_note_queue` に `pending` で記録されます。
   未設定の場合はレスポンスJSONに新着一覧が返るだけです。
3. 原文を確認して翻訳し、`data/patch-notes.js` の先頭に1件追加します
   （既存エントリの形式に合わせ、分類は 一般/ヒーロー/アイテム/バグ修正/イベント、
   数値は「変更前 → 変更後」、出典URLと日付を必ず入れる）。
4. GitHub に push すると自動デプロイされ、翻訳が公開されます。
   キューの該当行は `status='translated'` に更新してください。

将来的にAI翻訳APIのキーを用意すれば、cron で下書き翻訳まで自動化できます。

## 独自ドメイン（後から）

1. ドメインを取得（例: Cloudflare Registrar）。
2. Vercel の Project Settings → Domains にドメインを追加し、表示されるDNSレコードを設定。
3. `NEXT_PUBLIC_SITE_URL` を新しいドメインに変更して再デプロイ。

## ゲーム連携について

- サイト → ゲーム: 「ゲーム用コードをコピー」で生成されるコードを、ゲーム内で
  Build Browser → Create new Build → Paste Build で貼り付けます。
  セクション（任意フラグ・説明含む）・アイテム・付与先・アビリティ取得順・ビルド名とメモが移ります。
- ゲーム → サイト: 公開ビルドはビルドIDで読み込めます（Deadlock API 経由）。
  未公開ビルドは、ゲームの編集画面でコピーしたコードを貼り付けて読み込んでください。
- サイトから公式ビルドIDを発行したり、Steamアカウントへ直接保存したりはできません。
  公開IDが付くのはゲーム内で Publish した後です。
- ビルドコード形式（base64 + zstd + protobuf）の仕様確認には、公開MITプロジェクト
  [Deadlock Browser Build Maker](https://github.com/JoniSmiff/Deadlock-Browser-Build-Maker)
  を参照しました。実装は自前です。

## 注意・免責

本サイトは非公式のファンサイトです。Valve Corporation および Deadlock とは関係ありません。
Deadlock および関連する名称・画像は Valve Corporation の商標・著作物です。
ヒーロー/アイテムデータと画像はコミュニティ運営の Deadlock API 経由で取得しています。
ゲームは開発中のため、仕様変更で連携機能が使えなくなる可能性があります。

## アクセス解析・Search Console（フェーズ0）

- **Vercel Web Analytics**: コード側は導入済み。Vercel ダッシュボードで
  プロジェクト → Analytics タブ → Enable を押すとページビュー計測が始まります
  （Hobby プランは月5万イベントまで無料、カスタムイベントは対象外）。
- **Google Analytics 4**（任意）: GA4 プロパティを作成し、測定ID（`G-...`）を
  Vercel の環境変数 `NEXT_PUBLIC_GA_MEASUREMENT_ID` に設定して再デプロイすると、
  ページビューに加えて `copy_game_code` / `copy_build_text` / `save_build` /
  `import_build` の操作イベントを計測します。
- **Google Search Console**: URLプレフィックスでサイトURLを登録し、
  HTMLタグ確認のトークンを `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` に設定して
  再デプロイ後、Search Console 側で確認ボタンを押します。
  sitemap は `/sitemap.xml` を送信してください。
