import Link from "next/link";

export const metadata = {
  title: "このサイトについて（非公式ファンサイト）",
  description:
    "Deadlock JP は個人運営の非公式ファンサイトです。Valve Corporation とは関係ありません。運営・データ出典・問い合わせ先について。",
};

export default function AboutPage() {
  return (
    <article className="patch-card">
      <h1>このサイトについて</h1>

      <h2>非公式ファンサイトです</h2>
      <p>
        Deadlock JP は、Deadlock
        のビルド作成とパッチノートの日本語訳を目的とした、個人運営の
        <strong>非公式ファンサイト</strong>です。
        Valve Corporation および Deadlock の公式とは関係がなく、承認・提携も受けていません。
      </p>
      <p>
        Deadlock および関連するヒーロー名・アイテム名・画像などの名称と素材は、
        Valve Corporation の商標・著作物です。本サイトでは、ゲーム内容を説明し、
        ビルドを組み立てるために必要な範囲でこれらを表示しています。
        ゲーム素材そのものの販売や配布は行っていません。
      </p>

      <h2>データの出典</h2>
      <ul>
        <li>
          ヒーロー／アイテムデータ:{" "}
          <a href="https://deadlock-api.com" target="_blank" rel="noreferrer">
            Deadlock API
          </a>
          （コミュニティ運営）
        </li>
        <li>パッチノート: 公式Steamアナウンスを日本語に翻訳し、出典リンクを各記事に付けています。</li>
      </ul>
      <p>
        Deadlock は開発中のゲームのため、数値や仕様は頻繁に変わります。
        本サイトの情報が最新でない場合があります。正確な内容は公式アナウンスをご確認ください。
      </p>

      <h2>問い合わせ・権利に関する連絡</h2>
      <p>
        不具合の報告、掲載内容の修正・削除のご要請は、
        <a
          href="https://github.com/daichi9kv/DeadLockWebBuilds/issues"
          target="_blank"
          rel="noreferrer"
        >
          GitHub リポジトリの Issues
        </a>
        からご連絡ください。権利者からの削除要請には速やかに対応します。
      </p>

      <p>
        アクセス解析や保存データの扱いは
        <Link href="/privacy">プライバシーポリシー</Link>
        をご覧ください。
      </p>
    </article>
  );
}
