import Link from "next/link";

export const metadata = {
  title: "プライバシーポリシー",
  description:
    "Deadlock JP におけるアクセス解析、ブラウザ保存データ、外部リンクの扱いについて。",
};

export default function PrivacyPage() {
  return (
    <article className="patch-card">
      <h1>プライバシーポリシー</h1>
      <p className="muted">最終更新: 2026年12月16日</p>

      <h2>アクセス解析</h2>
      <p>
        本サイトは、利用状況の把握と改善のためにアクセス解析を利用しています。
        収集するのは閲覧ページ、参照元、端末やブラウザの種類などの統計情報で、
        個人を特定する目的では利用しません。
      </p>
      <ul>
        <li>
          <strong>Vercel Web Analytics</strong>:
          Cookieを使わずにページビューなどの統計を集計します。
        </li>
        <li>
          <strong>Google Analytics 4</strong>（有効化した場合）:
          Cookie等を使って閲覧状況や「ビルドコードのコピー」などの操作回数を集計します。
          Googleによるデータの扱いは
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noreferrer"
          >
            Google プライバシーポリシー
          </a>
          をご確認ください。ブラウザの設定でCookieを無効にすることもできます。
        </li>
      </ul>

      <h2>ブラウザに保存されるデータ</h2>
      <p>
        作成したビルドは、お使いのブラウザの localStorage
        に保存されます。このデータが本サイトのサーバーへ送信されることはありません。
        ブラウザのサイトデータを削除すると、保存したビルドも消えます。
      </p>

      <h2>外部リンク・外部サービス</h2>
      <p>
        本サイトは Deadlock API からヒーロー／アイテムデータを取得し、
        公式Steamアナウンス等へのリンクを含みます。
        リンク先での情報の扱いは、各サービスのポリシーに従います。
      </p>

      <h2>問い合わせ</h2>
      <p>
        本ポリシーに関する連絡は
        <Link href="/about">このサイトについて</Link>
        に記載の窓口からお願いします。内容は必要に応じて改定し、このページでお知らせします。
      </p>
    </article>
  );
}
