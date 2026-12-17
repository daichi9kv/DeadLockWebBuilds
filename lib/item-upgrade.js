// アイテムのアップグレード (素材アイテムの置換) 判定。
//
// Deadlock では上位アイテムを買うと素材アイテムが消費され、
// そのスロットが上位アイテムに置き換わる。サイトでも同じ挙動にする。
// 素材関係はカタログの item.components (素材アイテムIDの配列) から辿る。
// 例: エクストラスタミナ -> スタミナマスタリー
//     エクストラスピリット -> グレータースピリット -> バウンドレススピリット
//     ロングレンジ + ハイスピードラウンド -> シャープシューター (素材2つ)

// item の素材を再帰的に辿った全ID (直接の素材 + その素材 ...)。
export function ancestorIds(item, itemsById) {
  const result = new Set();
  const queue = [...(item?.components || [])];
  while (queue.length) {
    const id = queue.shift();
    if (result.has(id)) continue;
    result.add(id);
    const component = itemsById.get(id);
    if (component) queue.push(...(component.components || []));
  }
  return result;
}

// 必須 (任意でない) セクションの entry をスロット順に並べたもの。
function countedLocations(sections) {
  const locations = [];
  sections.forEach((section, sectionIndex) => {
    if (section.optional) return;
    section.items.forEach((entry, itemIndex) => {
      locations.push({ section, sectionIndex, entry, itemIndex });
    });
  });
  return locations;
}

// item を追加するときの結果を計算する (sections は変更しない)。
// 戻り値: { action, sections, replacedNames, blockedByName }
//   action: "add" (通常追加) / "upgrade" (素材を置換) /
//           "duplicate" (既にある) / "blocked" (上位アイテムが既にある)
// insertIndex を渡すと通常追加の挿入位置になる (ショップからのドラッグ用)。
// アップグレード時は素材の位置で置換するので insertIndex は使わない。
export function planAddItem(sections, item, itemsById, { targetSectionId, insertIndex = null } = {}) {
  const exists = sections.some((s) => s.items.some((e) => e.itemId === item.id));
  if (exists) return { action: "duplicate", sections, replacedNames: [], blockedByName: null };

  const target = sections.find((s) => s.id === targetSectionId);
  if (!target) return { action: "duplicate", sections, replacedNames: [], blockedByName: null };

  // 任意セクションへの追加は「候補として並べる」用途なので、
  // 必須スロットの素材を消費したり、上位アイテムと競合したりしない。
  if (!target.optional) {
    const ancestors = ancestorIds(item, itemsById);
    const counted = countedLocations(sections);

    // 素材が必須スロットにある場合は、その位置でアップグレードに置換する。
    // 素材が複数ある場合 (素材2つのアイテム等) は最初の位置に置き、
    // 残りの素材は消費されたものとして取り除く。
    const materialLocations = counted.filter(({ entry }) => ancestors.has(entry.itemId));
    if (materialLocations.length) {
      const first = materialLocations[0];
      const consumedIds = new Set(materialLocations.map(({ entry }) => entry.itemId));
      const replacedNames = materialLocations.map(
        ({ entry }) => itemsById.get(entry.itemId)?.name || "",
      );
      const next = sections.map((section, sectionIndex) => {
        if (section.optional) return section;
        const items = [];
        section.items.forEach((entry, itemIndex) => {
          if (sectionIndex === first.sectionIndex && itemIndex === first.itemIndex) {
            items.push({
              itemId: item.id,
              imbueAbilitySlot: item.imbue ? entry.imbueAbilitySlot ?? null : null,
            });
          } else if (!consumedIds.has(entry.itemId)) {
            items.push(entry);
          }
        });
        return { ...section, items };
      });
      return { action: "upgrade", sections: next, replacedNames, blockedByName: null };
    }

    // 逆に、このアイテムを素材とする上位アイテムが既にある場合は追加しない
    // (ゲーム内でも同じ系統のアイテムは共存できない)。
    const upgraded = counted.find(({ entry }) => {
      const existing = itemsById.get(entry.itemId);
      return existing && ancestorIds(existing, itemsById).has(item.id);
    });
    if (upgraded) {
      return {
        action: "blocked",
        sections,
        replacedNames: [],
        blockedByName: itemsById.get(upgraded.entry.itemId)?.name || "",
      };
    }
  }

  const next = sections.map((section) => {
    if (section.id !== targetSectionId) return section;
    const items = [...section.items];
    const index =
      insertIndex === null
        ? items.length
        : Math.max(0, Math.min(items.length, insertIndex));
    items.splice(index, 0, { itemId: item.id, imbueAbilitySlot: null });
    return { ...section, items };
  });
  return { action: "add", sections: next, replacedNames: [], blockedByName: null };
}

// item を今追加したらアップグレードになるか (ショップ表示用)。
// 素材が必須スロットにある場合に素材名の配列を返す。
export function upgradeMaterialNames(sections, item, itemsById) {
  if (!item?.components?.length) return [];
  const ancestors = ancestorIds(item, itemsById);
  return countedLocations(sections)
    .filter(({ entry }) => ancestors.has(entry.itemId))
    .map(({ entry }) => itemsById.get(entry.itemId)?.name || "");
}

// スロット満杯時に、指定スロット (必須セクション順の index) のアイテムを
// 新しいアイテムと入れ替える。位置・セクションはそのまま。
export function replaceSlotEntry(sections, slotIndex, item) {
  const locations = countedLocations(sections);
  const target = locations[slotIndex];
  if (!target) return sections;
  return sections.map((section, sectionIndex) => {
    if (sectionIndex !== target.sectionIndex) return section;
    const items = [...section.items];
    items[target.itemIndex] = { itemId: item.id, imbueAbilitySlot: null };
    return { ...section, items };
  });
}
