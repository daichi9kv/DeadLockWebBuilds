// ゲーム連携: ビルドコードの生成/読み込みと、公開ビルドIDの取得。
//
// ゲームのビルドコード形式は base64( zstd( protobuf HeroBuild ) ) です。
// 形式の仕様は公開MITプロジェクト「Deadlock Browser Build Maker」
// (github.com/JoniSmiff/Deadlock-Browser-Build-Maker) で確認し、自前実装しています。
// 圧縮は zstd の無圧縮 (raw block) フレームで書き、ゲーム側でそのまま読めます。
// 展開には fzstd を使います。
import { decompress } from "fzstd";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8");

// アビリティ取得順のステップ: 解放 -> 強化1 (1pt) -> 強化2 (2pt) -> 強化3 (5pt)
const ABILITY_STEPS = [
  { currencyType: 2, delta: -1 },
  { currencyType: 1, delta: -1 },
  { currencyType: 1, delta: -2 },
  { currencyType: 1, delta: -5 },
];

// ---------- protobuf 読み書き ----------
function readVarint(data, pos) {
  let value = 0n;
  let shift = 0n;
  let byte;
  do {
    if (pos.i >= data.length) throw new Error("データが途中で切れています");
    byte = data[pos.i++];
    value |= BigInt(byte & 0x7f) << shift;
    shift += 7n;
  } while (byte & 0x80);
  return value;
}

function readFields(data) {
  const pos = { i: 0 };
  const fields = [];
  while (pos.i < data.length) {
    const key = Number(readVarint(data, pos));
    const field = key >>> 3;
    const wire = key & 7;
    let value;
    if (wire === 0) {
      value = readVarint(data, pos);
    } else if (wire === 2) {
      const length = Number(readVarint(data, pos));
      if (pos.i + length > data.length) throw new Error("データが途中で切れています");
      value = data.subarray(pos.i, pos.i + length);
      pos.i += length;
    } else if (wire === 5) {
      value = data.subarray(pos.i, pos.i + 4);
      pos.i += 4;
    } else if (wire === 1) {
      value = data.subarray(pos.i, pos.i + 8);
      pos.i += 8;
    } else {
      throw new Error("対応していない形式です");
    }
    fields.push({ field, wire, value });
  }
  return fields;
}

class Writer {
  constructor() {
    this.bytes = [];
  }
  varint(value) {
    let v = BigInt.asUintN(64, BigInt(value));
    while (v > 0x7fn) {
      this.bytes.push(Number(v & 0x7fn) | 0x80);
      v >>= 7n;
    }
    this.bytes.push(Number(v));
    return this;
  }
  v(field, value) {
    return this.varint(field << 3).varint(value);
  }
  bytesField(field, bytes) {
    this.varint((field << 3) | 2).varint(bytes.length);
    for (const b of bytes) this.bytes.push(b);
    return this;
  }
  string(field, str) {
    return this.bytesField(field, textEncoder.encode(str || ""));
  }
  float(field, x) {
    this.varint((field << 3) | 5);
    const buf = new Uint8Array(4);
    new DataView(buf.buffer).setFloat32(0, x, true);
    for (const b of buf) this.bytes.push(b);
    return this;
  }
  toBytes() {
    return Uint8Array.from(this.bytes);
  }
}

// ---------- zstd 無圧縮フレーム ----------
function zstdRawFrame(payload) {
  const n = payload.length;
  if (n > 120000) throw new Error("ビルドが大きすぎます。説明文やアイテムを減らしてください。");
  let head;
  if (n <= 255) head = [0x20, n];
  else if (n <= 65791) head = [0x60, (n - 256) & 255, (n - 256) >> 8];
  else head = [0xa0, n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  const blockHeader = (n << 3) | 1; // 最終ブロック + raw
  const out = new Uint8Array(4 + head.length + 3 + n);
  out.set([0x28, 0xb5, 0x2f, 0xfd], 0);
  out.set(head, 4);
  out.set(
    [blockHeader & 255, (blockHeader >> 8) & 255, (blockHeader >> 16) & 255],
    4 + head.length,
  );
  out.set(payload, 7 + head.length);
  return out;
}

function bytesToBase64(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}
function base64ToBytes(text) {
  const cleaned = text.replace(/[^A-Za-z0-9+/=_-]/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(cleaned);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

// ---------- サイトのビルド <-> ゲーム形式 ----------
function fitWidth(count) {
  return 12 + 81.75 * Math.min(Math.max(count, 1), 13);
}
function fitHeight(count) {
  const rows = Math.ceil(count / 13);
  return rows > 1 ? 178.5 + 112.125 * (rows - 1) : 178.5;
}

export function encodeBuildCode(build, catalog) {
  const hero = catalog.heroes.find((h) => h.id === build.heroId);
  if (!hero) throw new Error("ヒーローが選択されていません");

  const details = new Writer();
  for (const section of build.sections || []) {
    const category = new Writer();
    for (const entry of section.items || []) {
      const mod = new Writer().v(1, entry.itemId);
      const imbueAbility =
        entry.imbueAbilitySlot && hero.abilities[entry.imbueAbilitySlot - 1];
      if (imbueAbility?.id) {
        mod.string(2, "").v(4, 0).v(5, imbueAbility.id);
      }
      category.bytesField(1, mod.toBytes());
    }
    category
      .string(2, section.title || "Category")
      .string(3, section.description || "")
      .float(4, fitWidth(section.items?.length || 0))
      .float(5, fitHeight(section.items?.length || 0));
    if (section.optional) category.v(6, 1);
    details.bytesField(1, category.toBytes());
  }

  if (build.abilityOrder?.length) {
    const order = new Writer();
    const counts = new Map();
    for (const slot of build.abilityOrder) {
      const ability = hero.abilities[slot - 1];
      if (!ability?.id) continue;
      const count = counts.get(slot) || 0;
      if (count >= ABILITY_STEPS.length) continue;
      counts.set(slot, count + 1);
      const step = ABILITY_STEPS[count];
      order.bytesField(
        1,
        new Writer().v(1, ability.id).v(2, step.currencyType).v(3, step.delta).toBytes(),
      );
    }
    details.bytesField(2, order.toBytes());
  }

  const payload = new Writer()
    .v(1, 1) // buildId (新規)
    .v(2, hero.id)
    .string(5, build.name || "Untitled build")
    .string(6, build.notes || "")
    .v(7, 0)
    .v(8, 0)
    .bytesField(10, details.toBytes())
    .toBytes();

  // 2026-10-06以降、ゲームは16000バイト超のビルドメッセージを公開できない
  if (payload.length > 16000) {
    throw new Error(
      `ビルドが大きすぎます (${payload.length.toLocaleString()} / 16,000 バイト)。説明文やメモを短くしてください。`,
    );
  }
  return bytesToBase64(zstdRawFrame(payload));
}

function friendlySectionName(name) {
  return (name || "セクション")
    .replace(/^#Citadel_HeroBuilds_/, "")
    .replace(/^#/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ");
}

function toSiteBuild(raw, catalog) {
  const hero = catalog.heroes.find((h) => h.id === raw.heroId);
  if (!hero) throw new Error("このコードのヒーローが見つかりませんでした");
  const knownItemIds = new Set(catalog.items.map((i) => i.id));
  const abilitySlotById = new Map(hero.abilities.map((a) => [a.id, a.slot]));

  return {
    name: (raw.name || "無題のビルド").replace(/^(\s*copy of\s*)+/i, "") || "無題のビルド",
    notes: raw.description || "",
    heroId: hero.id,
    sections: (raw.categories || []).map((category, i) => ({
      id: `imported-${Date.now()}-${i}`,
      title: friendlySectionName(category.name),
      description: category.description || "",
      optional: Boolean(category.optional),
      items: (category.items || [])
        .filter((item) => knownItemIds.has(item.itemId))
        .map((item) => ({
          itemId: item.itemId,
          imbueAbilitySlot: item.imbueAbilityId
            ? abilitySlotById.get(item.imbueAbilityId) || null
            : null,
        })),
    })),
    abilityOrder: (raw.abilitySteps || [])
      .map((step) => abilitySlotById.get(step.abilityId))
      .filter(Boolean),
  };
}

export function decodeBuildCode(code, catalog) {
  const rawBytes = base64ToBytes((code || "").trim());
  if (
    rawBytes.length < 8 ||
    rawBytes[0] !== 0x28 || rawBytes[1] !== 0xb5 || rawBytes[2] !== 0x2f || rawBytes[3] !== 0xfd
  ) {
    throw new Error("Deadlockのビルドコードではないようです");
  }
  const payload = decompress(rawBytes);
  const raw = { heroId: 0, name: "", description: "", categories: [], abilitySteps: [] };

  for (const field of readFields(payload)) {
    if (field.field === 2 && field.wire === 0) raw.heroId = Number(field.value);
    else if (field.field === 5 && field.wire === 2) raw.name = textDecoder.decode(field.value);
    else if (field.field === 6 && field.wire === 2) raw.description = textDecoder.decode(field.value);
    else if (field.field === 10 && field.wire === 2) {
      for (const detail of readFields(field.value)) {
        if (detail.field === 1 && detail.wire === 2) {
          const category = { name: "", description: "", optional: false, items: [] };
          for (const part of readFields(detail.value)) {
            if (part.field === 1 && part.wire === 2) {
              const item = { itemId: 0, imbueAbilityId: 0 };
              for (const mod of readFields(part.value)) {
                if (mod.field === 1 && mod.wire === 0) item.itemId = Number(mod.value);
                else if (mod.field === 5 && mod.wire === 0) item.imbueAbilityId = Number(mod.value);
              }
              category.items.push(item);
            } else if (part.field === 2 && part.wire === 2) {
              category.name = textDecoder.decode(part.value);
            } else if (part.field === 3 && part.wire === 2) {
              category.description = textDecoder.decode(part.value);
            } else if (part.field === 6 && part.wire === 0) {
              category.optional = part.value !== 0n;
            }
          }
          raw.categories.push(category);
        } else if (detail.field === 2 && detail.wire === 2) {
          for (const stepField of readFields(detail.value)) {
            if (stepField.field !== 1 || stepField.wire !== 2) continue;
            const step = { abilityId: 0 };
            for (const part of readFields(stepField.value)) {
              if (part.field === 1) step.abilityId = Number(part.value);
            }
            raw.abilitySteps.push(step);
          }
        }
      }
    }
  }
  if (!raw.heroId) throw new Error("このコードにはヒーロー情報がありません");
  return toSiteBuild(raw, catalog);
}

// ---------- 公開ビルドIDから取得 (Deadlock API) ----------
export async function fetchBuildById(buildId, catalog) {
  if (!/^\d+$/.test(String(buildId))) {
    throw new Error("ビルドIDは数字で入力してください");
  }
  const res = await fetch(
    `https://api.deadlock-api.com/v1/builds?build_id=${buildId}&only_latest=true`,
  );
  if (!res.ok) throw new Error(`ビルドの取得に失敗しました (HTTP ${res.status})`);
  const json = await res.json();
  const heroBuild = Array.isArray(json) ? json[0]?.hero_build : json?.hero_build;
  if (!heroBuild) {
    throw new Error(
      "そのIDの公開ビルドが見つかりませんでした。未公開ビルドはIDでは読み込めません (コード貼り付けを使ってください)。",
    );
  }
  const details = heroBuild.details || {};
  return toSiteBuild(
    {
      heroId: heroBuild.hero_id,
      name: heroBuild.name,
      description: heroBuild.description,
      categories: (details.mod_categories || []).map((category) => ({
        name: category.name,
        description: category.description,
        optional: category.optional,
        items: (category.mods || []).map((mod) => ({
          itemId: mod.ability_id,
          imbueAbilityId: mod.imbue_target_ability_id || 0,
        })),
      })),
      // API の currency_changes は解放時に2件 (currency_type 2 と 1) 出るので1件にまとめる
      abilitySteps: (details.ability_order?.currency_changes || [])
        .filter((change, i, all) => {
          const prev = all[i - 1];
          return !(
            prev &&
            prev.ability_id === change.ability_id &&
            prev.currency_type === 2 &&
            change.currency_type === 1
          );
        })
        .map((change) => ({ abilityId: change.ability_id })),
    },
    catalog,
  );
}
