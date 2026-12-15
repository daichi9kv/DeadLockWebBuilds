// カタログ (ヒーロー/アイテム) の日次更新チェック。
// ページ側は revalidate=86400 で1日キャッシュするので、ここでは
// APIが生きているか・件数が妥当かを確認し、トップページのキャッシュを更新します。
import { revalidatePath } from "next/cache";
import { normalizeCatalog } from "../../../../lib/normalize-catalog.js";

function authorized(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(request) {
  if (!authorized(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const [heroes, items] = await Promise.all([
      fetch("https://api.deadlock-api.com/v1/assets/heroes", { cache: "no-store", signal: AbortSignal.timeout(20000) }).then((r) => r.json()),
      fetch("https://api.deadlock-api.com/v1/assets/items", { cache: "no-store", signal: AbortSignal.timeout(20000) }).then((r) => r.json()),
    ]);
    const catalog = normalizeCatalog(heroes, items);
    revalidatePath("/");
    return Response.json({
      ok: true,
      heroes: catalog.heroes.length,
      items: catalog.items.length,
      fetchedAt: catalog.fetchedAt,
    });
  } catch (error) {
    return Response.json({ ok: false, error: String(error) }, { status: 502 });
  }
}
