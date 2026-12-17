// ビルド共有URL: ビルド全体をURLの ?b= パラメータに詰める。
//
// ゲーム用コード (lib/build-code.js) はセクション名の変換 (friendlySectionName) や
// 16,000バイト制限があり共有用には不向きなので、専用のコンパクト形式を使う。
// 形式: ?b=1z.<base64url(deflate(JSON))>  (圧縮不可環境では ?b=1.<base64url(JSON)>)
// JSONは配列形式: [1, heroId, name, notes, abilityOrder, sections]
//   section = [title, description, optional(0/1), items, width?(%), height?(px)]  width/heightは後から追加 (旧リンクは無し=標準幅/自動高さ)
//   item = itemId | [itemId, imbueAbilitySlot]

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8");

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(text) {
  const cleaned = text.replace(/[^A-Za-z0-9_-]/g, "");
  const padded = cleaned.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function pipeThrough(bytes, stream) {
  const writer = stream.writable.getWriter();
  // 不正データ時は readable 側のエラーで拾う (write 側の reject は握りつぶす)
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  const chunks = [];
  const reader = stream.readable.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function toPayload(build) {
  return [
    1,
    build.heroId,
    build.name || "",
    build.notes || "",
    build.abilityOrder || [],
    (build.sections || []).map((section) => [
      section.title || "",
      section.description || "",
      section.optional ? 1 : 0,
      (section.items || []).map((entry) =>
        entry.imbueAbilitySlot ? [entry.itemId, entry.imbueAbilitySlot] : entry.itemId,
      ),
      // 幅・高さはサイト専用レイアウト。標準幅 (50) / 自動高さのときは省略してURLを短く保つ
      Number.isFinite(section.width) && Math.round(section.width) !== 50
        ? Math.min(100, Math.max(25, Math.round(section.width)))
        : null,
      Number.isFinite(section.height) && section.height > 0
        ? Math.min(900, Math.max(160, Math.round(section.height)))
        : null,
    ]),
  ];
}

function fromPayload(payload) {
  if (!Array.isArray(payload) || payload[0] !== 1) {
    throw new Error("対応していない共有URL形式です");
  }
  const [, heroId, name, notes, abilityOrder, sections] = payload;
  if (!heroId || !Array.isArray(sections)) {
    throw new Error("共有URLの内容が壊れています");
  }
  return {
    name: typeof name === "string" && name ? name : "無題のビルド",
    notes: typeof notes === "string" ? notes : "",
    heroId,
    abilityOrder: Array.isArray(abilityOrder)
      ? abilityOrder.filter((slot) => Number.isInteger(slot) && slot >= 1 && slot <= 4)
      : [],
    sections: sections.map((section, i) => {
      const [title, description, optional, items, width, height] = Array.isArray(section) ? section : [];
      return {
        id: `shared-${i}`,
        title: typeof title === "string" && title ? title : "セクション",
        description: typeof description === "string" ? description : "",
        optional: Boolean(optional),
        width: Number.isFinite(width) ? Math.min(100, Math.max(25, Math.round(width))) : 50,
        height: Number.isFinite(height) && height > 0 ? Math.min(900, Math.max(160, Math.round(height))) : null,
        items: (Array.isArray(items) ? items : [])
          .map((item) =>
            Array.isArray(item)
              ? { itemId: item[0], imbueAbilitySlot: item[1] || null }
              : { itemId: item, imbueAbilitySlot: null },
          )
          .filter((entry) => Number.isFinite(entry.itemId)),
      };
    }),
  };
}

export async function encodeShareParam(build) {
  const json = textEncoder.encode(JSON.stringify(toPayload(build)));
  if (typeof CompressionStream !== "undefined") {
    try {
      const compressed = await pipeThrough(json, new CompressionStream("deflate"));
      if (compressed.length < json.length) {
        return `1z.${bytesToBase64Url(compressed)}`;
      }
    } catch {
      // 圧縮に失敗したら無圧縮で出す
    }
  }
  return `1.${bytesToBase64Url(json)}`;
}

export async function decodeShareParam(param) {
  const text = (param || "").trim();
  const dot = text.indexOf(".");
  if (dot < 0) throw new Error("共有URLの形式が正しくありません");
  const version = text.slice(0, dot);
  const bytes = base64UrlToBytes(text.slice(dot + 1));
  let jsonBytes;
  if (version === "1z") {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("このブラウザでは共有URLを開けません");
    }
    jsonBytes = await pipeThrough(bytes, new DecompressionStream("deflate"));
  } else if (version === "1") {
    jsonBytes = bytes;
  } else {
    throw new Error("対応していない共有URL形式です");
  }
  return fromPayload(JSON.parse(textDecoder.decode(jsonBytes)));
}
