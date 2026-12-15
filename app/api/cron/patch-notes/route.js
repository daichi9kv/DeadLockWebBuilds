// Vercel Cron (vercel.json) から1日1回呼ばれる想定。
// Steam公式ニュースAPIで新着アナウンスを検知し、翻訳待ちとして記録します。
// 自動翻訳はしません (AIキーが必要なため)。検知したものは
// Supabase の patch_note_queue に pending で入り、翻訳後に data/patch-notes.js へ
// 追加してデプロイする運用です。手順は README.md 参照。
import { patchNotes } from "../../../../data/patch-notes.js";

const STEAM_NEWS_URL =
  "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=1422450&count=10&maxlength=0&feeds=steam_community_announcements";

function authorized(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(request) {
  if (!authorized(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  let json;
  try {
    const res = await fetch(STEAM_NEWS_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      return Response.json({ error: `steam news HTTP ${res.status}` }, { status: 502 });
    }
    json = await res.json();
  } catch (error) {
    return Response.json({ error: `steam news fetch failed: ${error.message}` }, { status: 502 });
  }
  const items = json?.appnews?.newsitems || [];

  const knownUrls = new Set(patchNotes.map((p) => p.sourceUrl));
  const latestDate = patchNotes[0]?.date || "1970-01-01";
  const fresh = items
    .map((item) => ({
      gid: String(item.gid),
      title: item.title,
      url: item.url,
      publishedAt: new Date(item.date * 1000).toISOString(),
    }))
    .filter((item) => !knownUrls.has(item.url) && item.publishedAt.slice(0, 10) > latestDate);

  let queued = 0;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (fresh.length && supabaseUrl && serviceKey) {
    const insert = await fetch(`${supabaseUrl}/rest/v1/patch_note_queue`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates",
      },
      body: JSON.stringify(
        fresh.map((item) => ({
          gid: item.gid,
          title: item.title,
          url: item.url,
          published_at: item.publishedAt,
        })),
      ),
    });
    if (insert.ok) queued = fresh.length;
  }

  return Response.json({
    checked: items.length,
    newAnnouncements: fresh,
    queuedForTranslation: queued,
    note:
      fresh.length && !queued
        ? "Supabase未設定のため記録のみ返却。翻訳して data/patch-notes.js に追加してください。"
        : undefined,
  });
}
