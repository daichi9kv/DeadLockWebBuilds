// Deadlock API の生データを、サイトで使う形に整える共通処理。
// サーバー側の取得 (lib/catalog.js) と、フォールバック更新スクリプト
// (scripts/update-catalog.mjs) の両方から使います。

function stripHtml(text) {
  if (!text) return "";
  return String(text)
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatStat(prop) {
  if (!prop || !prop.label) return null;
  const value = Number(prop.value);
  if (!Number.isFinite(value) || value === 0) return null;
  if (prop.disable_value !== undefined && String(prop.value) === String(prop.disable_value)) {
    // 無効値と同じでも、ラベル付きで意味があるものは残す (例: クールダウン)
    if (prop.label !== "Cooldown" && prop.label !== "クールダウン") return null;
  }
  const sign = prop.prefix && prop.prefix.includes("sign") && value > 0 ? "+" : "";
  const postfix = prop.postfix && !prop.postfix.includes("{") ? prop.postfix : "";
  return `${prop.label} ${sign}${prop.value}${postfix}`;
}

function extractStats(item) {
  const seen = new Set();
  const stats = [];
  const push = (key) => {
    if (!key || seen.has(key)) return;
    seen.add(key);
    const line = formatStat(item.properties?.[key]);
    if (line) stats.push(line);
  };
  for (const section of item.tooltip_sections || []) {
    for (const attr of section.section_attributes || []) {
      (attr.elevated_properties || []).forEach(push);
      (attr.important_properties || []).forEach(push);
      (attr.properties || []).forEach(push);
    }
  }
  return stats.slice(0, 8);
}

export function normalizeCatalog(rawHeroes, rawItems, fetchedAt = new Date().toISOString()) {
  const byClass = new Map(rawItems.map((i) => [i.class_name, i]));
  // アップグレード素材 (component_items は class_name の配列) をIDに変換する。
  // 例: スタミナマスタリー の素材は エクストラスタミナ。
  const shopableIdsByClass = new Map(
    rawItems
      .filter((i) => i.type === "upgrade" && i.shopable)
      .map((i) => [i.class_name, i.id]),
  );

  const heroes = rawHeroes
    .filter((h) => h.player_selectable && !h.disabled)
    .map((h) => ({
      id: h.id,
      className: h.class_name,
      name: h.name,
      image: h.images?.icon_image_small_webp || h.images?.icon_image_small || null,
      card: h.images?.icon_hero_card_webp || h.images?.icon_hero_card || null,
      abilities: [1, 2, 3, 4].map((n) => {
        const className = h.items?.[`signature${n}`];
        const ability = className ? byClass.get(className) : null;
        return {
          slot: n,
          id: ability?.id ?? null,
          className: className ?? null,
          name: ability?.name || `Ability ${n}`,
          image: ability?.image_webp || ability?.image || null,
        };
      }),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const items = rawItems
    .filter((i) => i.type === "upgrade" && i.shopable)
    .map((i) => {
      const desc = i.description || {};
      const locStrings = [];
      for (const section of i.tooltip_sections || []) {
        for (const attr of section.section_attributes || []) {
          if (attr.loc_string) locStrings.push(attr.loc_string);
        }
      }
      const seenText = new Set();
      const text = [desc.desc, desc.passive, desc.active, ...locStrings]
        .map(stripHtml)
        .filter((t) => t && !seenText.has(t) && seenText.add(t))
        .join(" ");
      const cooldown = Number(i.properties?.AbilityCooldown?.value || 0);
      return {
        id: i.id,
        className: i.class_name,
        name: i.name,
        slot: i.item_slot_type, // weapon | vitality | spirit
        tier: i.item_tier,
        cost: i.cost,
        image: i.shop_image_webp || i.image_webp || i.shop_image || i.image || null,
        active: Boolean(i.is_active_item),
        activation: i.activation || "passive",
        imbue:
          Boolean(i.imbue) ||
          Object.keys(i.properties || {}).some((k) => /imbue/i.test(k)),
        cooldown: cooldown > 0 ? cooldown : null,
        components: (i.component_items || [])
          .map((className) => shopableIdsByClass.get(className))
          .filter((id) => id !== undefined),
        description: text,
        stats: extractStats(i),
      };
    })
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));

  // カテゴリ投資ボーナスは全ヒーロー共通 (API の cost_bonuses)
  const sample = rawHeroes.find((h) => h.player_selectable && h.cost_bonuses);
  const investment = {};
  for (const [slot, rows] of Object.entries(sample?.cost_bonuses || {})) {
    investment[slot] = rows.map((r) => ({ threshold: r.gold_threshold, bonus: r.bonus }));
  }

  return { fetchedAt, heroes, items, investment };
}
