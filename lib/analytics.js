// 計測イベントの送信口。
// ページビューは Vercel Web Analytics（app/layout.js の <Analytics />）が数える。
// ここでは「ビルドコードのコピー」などの操作イベントを Google Analytics 4 へ送る。
// NEXT_PUBLIC_GA_MEASUREMENT_ID が未設定なら何もしない（エラーにもならない）。

export function trackEvent(name, params = {}) {
  if (typeof window === "undefined") return;
  if (typeof window.gtag !== "function") return;
  window.gtag("event", name, params);
}
