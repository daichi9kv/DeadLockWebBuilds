import Link from "next/link";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Deadlock JP ビルド作成＆パッチノート翻訳",
    template: "%s | Deadlock JP",
  },
  description:
    "Deadlockのビルドをブラウザで作成してゲーム内に貼り付けられる非公式ファンサイト。パッチノートの日本語訳も掲載。",
  openGraph: {
    title: "Deadlock JP ビルド作成＆パッチノート翻訳",
    description:
      "Deadlockのビルド作成・ゲーム連携コード・パッチノート日本語訳の非公式ファンサイト。",
    type: "website",
    locale: "ja_JP",
    images: [{ url: "/og.png", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="ja">
      <body>
        <header className="site-header">
          <Link href="/" className="site-logo">
            Deadlock <span>JP</span>
          </Link>
          <nav className="site-nav">
            <Link href="/">ビルド作成</Link>
            <Link href="/patch-notes">パッチノート</Link>
          </nav>
        </header>
        <main className="site-main">{children}</main>
        <footer className="site-footer">
          <p>
            本サイトは非公式のファンサイトです。Valve Corporation および Deadlock
            とは関係ありません。Deadlock および関連する名称・画像は Valve
            Corporation の商標・著作物です。
          </p>
          <p>
            ヒーロー/アイテムデータ:{" "}
            <a href="https://deadlock-api.com" target="_blank" rel="noreferrer">
              Deadlock API
            </a>{" "}
            (コミュニティ運営)
          </p>
        </footer>
      </body>
    </html>
  );
}
