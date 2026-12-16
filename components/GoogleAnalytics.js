"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// Google Analytics 4。測定ID（NEXT_PUBLIC_GA_MEASUREMENT_ID）が
// 設定されているときだけ読み込む。未設定なら何も表示・送信しない。
const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

export default function GoogleAnalytics() {
  const pathname = usePathname();
  const firstPage = useRef(true);

  useEffect(() => {
    if (!measurementId || typeof window.gtag !== "function") return;
    // 初回ページビューは gtag('config') 側で送るので、2回目以降だけ手動送信
    if (firstPage.current) {
      firstPage.current = false;
      return;
    }
    window.gtag("event", "page_view", { page_path: pathname });
  }, [pathname]);

  if (!measurementId) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = gtag;
          gtag('js', new Date());
          gtag('config', '${measurementId}');
        `}
      </Script>
    </>
  );
}
