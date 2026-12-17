// アイテムのステータス合計。
// カタログの stats は「ラベル +値%」形式の文字列。ただし中には
// アクティブ/条件付き効果の数値 (符号なし) や敵へのデバフ (耐性低下など) も
// 混ざるため、常時有効な全体ステータスだけを許可リストで合算する。
// 除外: 符号なしの数値 (発動時・条件付き効果)、敵デバフのマイナス値、
//       投資ボーナスやアビリティ固有の数値 (継続時間・クールダウン等)。

const GROUPS = [
  {
    slot: "weapon",
    stats: [
      ["武器ダメージ", "%"],
      ["発射速度", "%"],
      ["最大弾数", "%"],
      ["弾速", "%"],
      ["弾薬ライフスティール", "%"],
      ["近接ダメージ", "%"],
      ["リロード時間", "%"],
    ],
  },
  {
    slot: "vitality",
    stats: [
      ["HP増加", ""],
      ["最大HP", "%"],
      ["非戦闘時リジェネ", ""],
      ["HPリジェネ", ""],
      ["弾薬耐性", "%"],
      ["スピリット耐性", "%"],
      ["移動速度", "%"],
      ["スタミナ", ""],
      ["スタミナ回復", "%"],
      ["ダッシュ距離", "%"],
      ["デバフ耐性", "%"],
      ["スロウ耐性", "%"],
      ["近接攻撃耐性", "%"],
      ["被回復量", "%"],
      ["与回復量", "%"],
    ],
  },
  {
    slot: "spirit",
    stats: [
      ["スピリットパワー", ""],
      ["スピリットパワー", "%"],
      ["アビリティ範囲", "%"],
      ["アビリティ継続時間", "%"],
      ["アビリティ クールダウン短縮", "%"],
      ["スピリットライフスティール", "%"],
    ],
  },
];

// マイナス値が「敵へのデバフ」を表すラベル (自分の合計には入れない)
const ENEMY_DEBUFF_LABELS = new Set([
  "弾薬耐性",
  "スピリット耐性",
  "被回復量",
  "ダッシュ距離",
  "スピリットパワー",
]);

const STAT_RE = /^(.*?)\s*([+-]\d+(?:\.\d+)?)(%)?$/;

export function aggregateStats(items) {
  const totals = new Map(); // `${label}|${unit}` -> value
  for (const item of items) {
    for (const line of item.stats || []) {
      const m = STAT_RE.exec(line);
      if (!m) continue;
      const [, label, raw, unit = ""] = m;
      const value = Number(raw);
      if (value < 0 && ENEMY_DEBUFF_LABELS.has(label)) continue;
      const key = `${label}|${unit}`;
      totals.set(key, (totals.get(key) || 0) + value);
    }
  }
  return GROUPS.map(({ slot, stats }) => ({
    slot,
    entries: stats
      .map(([label, unit]) => ({ label, unit, value: totals.get(`${label}|${unit}`) || 0 }))
      .filter((e) => e.value !== 0)
      .map((e) => ({ ...e, value: Math.round(e.value * 100) / 100 })),
  })).filter((g) => g.entries.length > 0);
}

export function formatStatTotal({ label, unit, value }) {
  const sign = value > 0 ? "+" : "";
  return `${label} ${sign}${value}${unit}`;
}
