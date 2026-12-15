// ドラッグ&ドロップ用の純粋関数。
// toIndex は「移動前の表示順での挿入位置」(0..length) を受け取り、
// 同じリスト内移動のときは取り除いた分を内部で補正する。

function clampIndex(index, length) {
  return Math.max(0, Math.min(length, index));
}

// アイテム entry (付与先など含む) を別セクション/別位置へ移動。複製しない。
export function moveItemEntry(sections, itemId, toSectionId, toIndex) {
  let entry = null;
  let fromSectionId = null;
  let fromIndex = -1;
  for (const section of sections) {
    const i = section.items.findIndex((e) => e.itemId === itemId);
    if (i >= 0) {
      entry = section.items[i];
      fromSectionId = section.id;
      fromIndex = i;
      break;
    }
  }
  if (!entry) return sections;
  if (!sections.some((s) => s.id === toSectionId)) return sections;

  let insertIndex = toIndex;
  if (fromSectionId === toSectionId && fromIndex < insertIndex) insertIndex -= 1;

  return sections.map((section) => {
    let items = section.items.filter((e) => e.itemId !== itemId);
    if (section.id === toSectionId) {
      items = [...items];
      items.splice(clampIndex(insertIndex, items.length), 0, entry);
    }
    return items === section.items ? section : { ...section, items };
  });
}

// ショップからの追加。既にビルドにある場合は移動として扱う (複製しない)。
export function insertItemEntry(sections, entry, toSectionId, toIndex) {
  const exists = sections.some((s) => s.items.some((e) => e.itemId === entry.itemId));
  if (exists) return moveItemEntry(sections, entry.itemId, toSectionId, toIndex);
  if (!sections.some((s) => s.id === toSectionId)) return sections;
  return sections.map((section) => {
    if (section.id !== toSectionId) return section;
    const items = [...section.items];
    items.splice(clampIndex(toIndex, items.length), 0, entry);
    return { ...section, items };
  });
}

// セクション自体の並べ替え。
export function reorderSection(sections, sectionId, toIndex) {
  const fromIndex = sections.findIndex((s) => s.id === sectionId);
  if (fromIndex < 0) return sections;
  let insertIndex = toIndex;
  if (fromIndex < insertIndex) insertIndex -= 1;
  const copy = [...sections];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(clampIndex(insertIndex, copy.length), 0, moved);
  return copy;
}
