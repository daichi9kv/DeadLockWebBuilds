// Deadlock API からヒーロー/アイテム一覧を取得し、
// data/catalog-fallback.json (オフライン用スナップショット) を更新します。
// 使い方: npm run update-catalog
import { writeFile } from "node:fs/promises";
import { normalizeCatalog } from "../lib/normalize-catalog.js";

const API = "https://api.deadlock-api.com/v1/assets";

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

const [heroes, items] = await Promise.all([
  fetchJson(`${API}/heroes?language=japanese`),
  fetchJson(`${API}/items?language=japanese`),
]);
const catalog = normalizeCatalog(heroes, items);
await writeFile(
  new URL("../data/catalog-fallback.json", import.meta.url),
  JSON.stringify(catalog),
);
console.log(
  `catalog-fallback.json updated: heroes=${catalog.heroes.length} items=${catalog.items.length} at ${catalog.fetchedAt}`,
);
