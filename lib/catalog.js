// サーバー側でカタログ (ヒーロー/アイテム) を取得します。
// Deadlock API から取得し、Next.js のキャッシュで1日保持 (revalidate)。
// 取得に失敗したら同梱スナップショット data/catalog-fallback.json を使います。
import fallback from "../data/catalog-fallback.json";
import { normalizeCatalog } from "./normalize-catalog.js";

const API = "https://api.deadlock-api.com/v1/assets";
export const CATALOG_REVALIDATE_SECONDS = 60 * 60 * 24; // 1日

export async function getCatalog() {
  try {
    const [heroesRes, itemsRes] = await Promise.all([
      fetch(`${API}/heroes?language=japanese`, { next: { revalidate: CATALOG_REVALIDATE_SECONDS }, signal: AbortSignal.timeout(20000) }),
      fetch(`${API}/items?language=japanese`, { next: { revalidate: CATALOG_REVALIDATE_SECONDS }, signal: AbortSignal.timeout(20000) }),
    ]);
    if (!heroesRes.ok || !itemsRes.ok) throw new Error("catalog fetch failed");
    const [heroes, items] = await Promise.all([heroesRes.json(), itemsRes.json()]);
    const catalog = normalizeCatalog(heroes, items);
    if (catalog.heroes.length < 10 || catalog.items.length < 50) {
      throw new Error("catalog looks incomplete");
    }
    return { ...catalog, source: "deadlock-api" };
  } catch {
    return { ...fallback, source: "fallback-snapshot" };
  }
}
