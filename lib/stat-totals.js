// アイテムのステータス合計。
// カタログの stats は「ラベル +値%」形式の文字列。ただし中には
// アクティブ/条件付き効果の数値 (符号なし) や敵へのデバフ (耐性低下など) も
// 混ざるため、常時有効な全体ステータスだけを許可リストで合算する。
// 除外: 符号なしの数値 (発動時・条件付き効果)、敵デバフのマイナス値、
//       投資ボーナスやアビリティ固有の数値 (継続時間・クールダウン等)。
//
// 合算方式はゲーム内仕様 (Deadlock Wiki のショップ計算) に合わせる:
// - "mul" 逓減乗算: 合計 = 1 - Π(1 - 値/100)。耐性・ライフスティール・
//   クールダウン短縮・範囲・継続時間・デバフ耐性・スタミナ回復。
//   マイナス値 (ペナルティ) は乗算の後に加算する。
// - "add" 単純加算: 武器ダメージ・発射速度・最大弾数・弾速・近接ダメージ・
//   リロード時間・HP/リジェネ固定値・最大HP%・移動速度・スタミナ・
//   ダッシュ距離・スロウ耐性・被/与回復量。
// - スピリットパワー: 固定値合計 × Π(1 + %/100) を1つにまとめて表示
//   (%ソース同士も乗算)。最大HP%はヒーロー基礎HPに掛かり固定HPは後加算
//   のため、HP増加と最大HP%は統合せず別々に表示する。
// - 近接攻撃耐性: ゲーム内では弾薬耐性の合計に近接分が乗るため、
//   弾薬耐性と近接攻撃耐性の全ソースで逓減乗算した値を表示する。

const GROUPS = [
  {
    slot: "weapon",
    stats: [
      ["武器ダメージ", "%", "add"],
      ["発射速度", "%", "add"],
      ["最大弾数", "%", "add"],
      ["弾速", "%", "add"],
      ["弾薬ライフスティール", "%", "mul"],
      ["近接ダメージ", "%", "add"],
      ["リロード時間", "%", "add"],
    ],
  },
  {
    slot: "vitality",
    stats: [
      ["HP増加", "", "add"],
      ["最大HP", "%", "add"],
      ["非戦闘時リジェネ", "", "add"],
      ["HPリジェネ", "", "add"],
      ["弾薬耐性", "%", "mul"],
      ["スピリット耐性", "%", "mul"],
      ["移動速度", "%", "add"],
      ["スタミナ", "", "add"],
      ["スタミナ回復", "%", "mul"],
      ["ダッシュ距離", "%", "add"],
      ["デバフ耐性", "%", "mul"],
      ["スロウ耐性", "%", "add"],
      ["近接攻撃耐性", "%", "mul"],
      ["被回復量", "%", "add"],
      ["与回復量", "%", "add"],
    ],
  },
  {
    slot: "spirit",
    stats: [
      ["スピリットパワー", "", "add"],
      ["スピリットパワー", "%", "add"],
      ["アビリティ範囲", "%", "mul"],
      ["アビリティ継続時間", "%", "mul"],
      ["アビリティ クールダウン短縮", "%", "mul"],
      ["スピリットライフスティール", "%", "mul"],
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

function combine(values, mode) {
  if (mode !== "mul") return values.reduce((sum, v) => sum + v, 0);
  let remaining = 1;
  let negative = 0;
  for (const v of values) {
    if (v >= 0) remaining *= 1 - v / 100;
    else negative += v;
  }
  return (1 - remaining) * 100 + negative;
}

export function aggregateStats(items) {
  const sources = new Map(); // `${label}|${unit}` -> number[]
  for (const item of items) {
    for (const line of item.stats || []) {
      const m = STAT_RE.exec(line);
      if (!m) continue;
      const [, label, raw, unit = ""] = m;
      const value = Number(raw);
      if (value < 0 && ENEMY_DEBUFF_LABELS.has(label)) continue;
      const key = `${label}|${unit}`;
      if (!sources.has(key)) sources.set(key, []);
      sources.get(key).push(value);
    }
  }
  const get = (label, unit) => sources.get(`${label}|${unit}`) || [];

  return GROUPS.map(({ slot, stats }) => {
    let entries = stats.map(([label, unit, mode]) => {
      // 近接攻撃耐性は弾薬耐性ソースも含めて計算する
      const values =
        label === "近接攻撃耐性"
          ? [...get("弾薬耐性", "%"), ...get(label, unit)]
          : get(label, unit);
      const hasOwn = get(label, unit).length > 0;
      return {
        label,
        unit,
        value: hasOwn ? combine(values, mode) : 0,
      };
    });

    if (slot === "spirit") {
      // スピリットパワー固定値と%は 固定値合計 × Π(1 + %/100) に統合
      const flat = entries.find((e) => e.label === "スピリットパワー" && e.unit === "");
      const pct = entries.find((e) => e.label === "スピリットパワー" && e.unit === "%");
      if (flat && pct && flat.value !== 0 && pct.value !== 0) {
        const factor = get("スピリットパワー", "%").reduce(
          (f, v) => f * (1 + v / 100),
          1,
        );
        flat.value = flat.value * factor;
        entries = entries.filter((e) => e !== pct);
      }
    }

    return {
      slot,
      entries: entries
        .filter((e) => e.value !== 0)
        .map((e) => ({ ...e, value: Math.round(e.value * 100) / 100 })),
    };
  }).filter((g) => g.entries.length > 0);
}

export function formatStatTotal({ label, unit, value }) {
  const sign = value > 0 ? "+" : "";
  return `${label} ${sign}${value}${unit}`;
}
