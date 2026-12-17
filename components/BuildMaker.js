"use client";

import { useEffect, useMemo, useRef, useState} from "react";
import { buildStorage} from "../lib/storage.js";
import { encodeBuildCode, decodeBuildCode, fetchBuildById} from "../lib/build-code.js";
import { moveItemEntry, insertItemEntry, reorderSection} from "../lib/build-dnd.js";
import { trackEvent} from "../lib/analytics.js";
import { encodeShareParam, decodeShareParam} from "../lib/share-url.js";
import { aggregateStats, formatStatTotal} from "../lib/stat-totals.js";
import { planAddItem, replaceSlotEntry, upgradeMaterialNames} from "../lib/item-upgrade.js";

const SLOT_LABELS = { weapon: "Weapon", vitality: "Vitality", spirit: "Spirit"};
const PRICE_TIERS = [800, 1600, 3200, 6400];
// セクション幅 (%): 横に並べられるよう flex-wrap で流す。サイト専用メタデータで
// ゲーム用コードには含まれない (lib/build-code.js は未知フィールドを無視する)。
const WIDTH_PRESETS = [
{ label: "狭い", value: 33 },
{ label: "標準", value: 50 },
{ label: "広い", value: 66 },
{ label: "全幅", value: 100 },
];
const DEFAULT_SECTION_WIDTH = 50;
function clampSectionWidth(w) {
const n = Number(w);
if (!Number.isFinite(n)) return DEFAULT_SECTION_WIDTH;
return Math.min(100, Math.max(25, Math.round(n)));
}
// セクション高さ (px): null = 内容に合わせた自動高さ。右下端ドラッグで設定
function clampSectionHeight(h) {
const n = Number(h);
if (!Number.isFinite(n) || n <= 0) return null;
return Math.min(900, Math.max(160, Math.round(n)));
}

let sectionSeq = 0;
function newSection(title = "新しいセクション", optional = false) {
sectionSeq += 1;
return {
id: `section-${Date.now()}-${sectionSeq}`,
title,
description: "",
optional,
width: DEFAULT_SECTION_WIDTH,
height: null,
items: [],
};
}
function defaultSections() {
// 固定ID: サーバー/クライアントでIDがずれるとドラッグのドロップ判定が合わなくなる
return [
{ ...newSection("EARLY"), id: "section-early"},
{ ...newSection("MID"), id: "section-mid"},
{ ...newSection("LATE"), id: "section-late"},
{ ...newSection("OPTIONAL", true), id: "section-optional"},
];
}

export default function BuildMaker({ catalog}) {
const heroes = catalog.heroes;
const itemsById = useMemo(
() => new Map(catalog.items.map((i) => [i.id, i])),
[catalog.items],
);

const [heroId, setHeroId] = useState(heroes[0]?.id);
const hero = heroes.find((h) => h.id === heroId) || heroes[0];
const [buildId, setBuildId] = useState(null);
const [name, setName] = useState("無題のビルド");
const [notes, setNotes] = useState("");
const [sections, setSections] = useState(defaultSections);
const [abilityOrder, setAbilityOrder] = useState([]);
const [targetSectionId, setTargetSectionId] = useState(null);
const [shopSlot, setShopSlot] = useState("weapon");
const [search, setSearch] = useState("");
const [selectedItemId, setSelectedItemId] = useState(null);
const [detailOpen, setDetailOpen] = useState(true); // アイテム詳細パネル (PC: セクション右 / スマホ: 下部シート)
const [shopOpen, setShopOpen] = useState(false); // ショップポップアップの開閉 (PC/スマホ共通)
const [isMobile, setIsMobile] = useState(false);
const [shopWin, setShopWin] = useState(null); // PC: {x,y,w,h} 位置とサイズ
const [shopNotice, setShopNotice] = useState("");
const [pendingReplaceId, setPendingReplaceId] = useState(null); // スロット満杯時に入れ替え待ちのアイテムID
const [savedBuilds, setSavedBuilds] = useState([]);
const [message, setMessage] = useState("");
const [error, setError] = useState("");
const [gameCode, setGameCode] = useState("");
const [importId, setImportId] = useState("");
const [importCode, setImportCode] = useState("");
const [busy, setBusy] = useState(false);
const [heroOpen, setHeroOpen] = useState(false);
const [gameOpen, setGameOpen] = useState(false);
const [drag, setDrag] = useState(null);
const dragRef = useRef(null);
const suppressClickRef = useRef(0);
const buildScrollRef = useRef(null);
const buildPanelRef = useRef(null);
const shopScrollRef = useRef(null);
const autoScrollRafRef = useRef(null);
const shopNoticeTimerRef = useRef(null);
const shopWinRef = useRef(null);
const winDragRef = useRef(null);
const sectionsGridRef = useRef(null);
const sectionsRef = useRef(sections);
sectionsRef.current = sections;
const widthDragRef = useRef(null);

const targetSection =
sections.find((s) => s.id === targetSectionId) || sections[0];

// ---- PCショップウィンドウ (移動/リサイズ/位置記憶) ----
function defaultShopWin() {
const w = Math.min(580, Math.max(360, window.innerWidth * 0.42));
const h = Math.min(780, Math.max(420, window.innerHeight - 110));
return { x: Math.max(8, window.innerWidth - w - 24), y: 84, w, h };
}
function clampShopWin(win) {
const w = Math.min(Math.max(340, win.w), window.innerWidth - 16);
const h = Math.min(Math.max(380, win.h), window.innerHeight - 16);
return {
w, h,
x: Math.min(Math.max(0, win.x), Math.max(0, window.innerWidth - w)),
y: Math.min(Math.max(0, win.y), Math.max(0, window.innerHeight - h)),
};
}
function applyShopWin(win, save = false) {
const clamped = clampShopWin(win);
shopWinRef.current = clamped;
setShopWin(clamped);
if (save) {
try { localStorage.setItem("deadlock-shop-window", JSON.stringify(clamped)); } catch {}
}
}
function openShop() {
if (window.innerWidth > 860 && !shopWinRef.current) applyShopWin(defaultShopWin());
setShopOpen(true);
}
function resetShopWin() { applyShopWin(defaultShopWin(), true); }
function startWindowDrag(e, mode) {
if (window.innerWidth <= 860) return;
if (e.pointerType === "mouse" && e.button !== 0) return;
if (e.target.closest("button")) return;
const win = shopWinRef.current || defaultShopWin();
winDragRef.current = { mode, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, orig: { ...win } };
e.preventDefault();
}
useEffect(() => {
const mq = window.matchMedia("(max-width: 860px)");
const update = () => setIsMobile(mq.matches);
update();
mq.addEventListener?.("change", update);
try {
const savedDetail = localStorage.getItem("deadlock-detail-open");
if (savedDetail !== null) setDetailOpen(savedDetail === "1");
const saved = JSON.parse(localStorage.getItem("deadlock-shop-window") || "null");
if (saved && [saved.x, saved.y, saved.w, saved.h].every(Number.isFinite)) applyShopWin(saved);
} catch {}
function onMove(e) {
const d = winDragRef.current;
if (!d || e.pointerId !== d.pointerId) return;
const dx = e.clientX - d.startX;
const dy = e.clientY - d.startY;
const o = d.orig;
let next = { ...o };
if (d.mode === "move") next = { ...o, x: o.x + dx, y: o.y + dy };
else {
if (d.mode.includes("e")) next.w = o.w + dx;
if (d.mode.includes("s")) next.h = o.h + dy;
if (d.mode.includes("w")) { next.x = o.x + dx; next.w = o.w - dx; }
if (d.mode.includes("n")) { next.y = o.y + dy; next.h = o.h - dy; }
}
applyShopWin(next);
e.preventDefault();
}
function onUp(e) {
const d = winDragRef.current;
if (!d || e.pointerId !== d.pointerId) return;
winDragRef.current = null;
if (shopWinRef.current) applyShopWin(shopWinRef.current, true);
}
function onResize() { if (shopWinRef.current) applyShopWin(shopWinRef.current); }
window.addEventListener("pointermove", onMove, { passive: false });
window.addEventListener("pointerup", onUp);
window.addEventListener("pointercancel", onUp);
window.addEventListener("resize", onResize);
return () => {
mq.removeEventListener?.("change", update);
window.removeEventListener("pointermove", onMove);
window.removeEventListener("pointerup", onUp);
window.removeEventListener("pointercancel", onUp);
window.removeEventListener("resize", onResize);
};
// eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

useEffect(() => {
buildStorage.list().then(setSavedBuilds).catch(() => {});
// 共有URL (?b=) で開かれたらビルドを読み込み、パラメータはアドレスバーから消す
// (リロードで編集内容が上書きされないように)
const param = new URLSearchParams(window.location.search).get("b");
if (param) {
decodeShareParam(param)
.then((data) => {
loadBuildData(data, null);
setMessage("共有URLからビルドを読み込みました (未保存のコピーです)。保存ボタンでサイトに保存できます。");
trackEvent("import_build", { method: "share_url" });
})
.catch(() => {
setError("共有URLを読み込めませんでした。URLが途中で切れていないか確認してください。");
})
.finally(() => {
window.history.replaceState(null, "", window.location.pathname);
});
}
// eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

// ---- 集計 (任意セクションは数えない) ----
const counted = useMemo(() => {
const entries = [];
for (const section of sections) {
if (section.optional) continue;
for (const entry of section.items) {
const item = itemsById.get(entry.itemId);
if (item) entries.push({ entry, item, section});
}
}
return entries;
}, [sections, itemsById]);

const totalSouls = counted.reduce((sum, { item}) => sum + item.cost, 0);
const statTotals = useMemo(
() => aggregateStats(counted.map(({ item}) => item)),
[counted],
);
const activeEntries = counted.filter(({ item}) => item.active);
const activeLabelByItemId = new Map(
activeEntries.map(({ item}, i) => [item.id, `アクティブ${i + 1}`]),
);

function investmentFor(slot) {
const spent = counted
.filter(({ item}) => item.slot === slot)
.reduce((sum, { item}) => sum + item.cost, 0);
const rows = catalog.investment?.[slot] || [];
let bonus = 0;
let next = null;
for (const row of rows) {
if (spent >= row.threshold) bonus = row.bonus;
else { next = row; break;}
}
return { spent, bonus, next};
}

const inBuildIds = useMemo(() => {
const set = new Set();
for (const section of sections) for (const e of section.items) set.add(e.itemId);
return set;
}, [sections]);

function findEntry(itemId) {
for (const section of sections) {
const entry = section.items.find((e) => e.itemId === itemId);
if (entry) return { section, entry};
}
return null;
}

// ---- 操作 ----
function showShopNotice(text) {
setShopNotice(text);
if (shopNoticeTimerRef.current) clearTimeout(shopNoticeTimerRef.current);
shopNoticeTimerRef.current = setTimeout(() => setShopNotice(""), 2600);
}
// アイテム追加。素材がスロットにある場合はアップグレードとして置換し、
// スロット満杯 (12/12) の通常追加は入れ替えるスロットの選択待ちにする。
// 戻り値: planAddItem の action、または "pending-replace"。
function tryAddItem(item, targetSectionId, insertIndex = null) {
const current = sectionsRef.current;
const result = planAddItem(current, item, itemsById, { targetSectionId, insertIndex });
if (result.action === "duplicate") return result.action;
if (result.action === "blocked") {
showShopNotice(`${item.name}は${result.blockedByName}にアップグレード済みです`);
return result.action;
}
const target = current.find((sec) => sec.id === targetSectionId);
const countedCount = current.reduce((n, sec) => n + (sec.optional ? 0 : sec.items.length), 0);
if (result.action === "add" && target && !target.optional && countedCount >= 12) {
setPendingReplaceId(item.id);
showShopNotice(`スロット満杯: ${item.name}と入れ替えるスロットを選んでください`);
if (window.innerWidth <= 860) setShopOpen(false); // スマホはスロットが見えるよう閉じる
return "pending-replace";
}
setSections(result.sections);
if (result.action === "upgrade") {
showShopNotice(`⬆ ${result.replacedNames.join("・")}を${item.name}にアップグレード`);
} else {
showShopNotice(`✓ ${item.name}を追加`);
}
return result.action;
}
// 詳細表示: ホバーは開いているときだけ更新し、クリック/購入は開いて固定する
function hoverItemDetail(item) {
if (!detailOpen || dragRef.current?.active) return;
setSelectedItemId(item.id);
}
function pinItemDetail(item) {
setSelectedItemId(item.id);
setDetailOpen(true);
try { localStorage.setItem("deadlock-detail-open", "1"); } catch {}
}
function toggleDetailOpen() {
setDetailOpen((prev) => {
try { localStorage.setItem("deadlock-detail-open", prev ? "0" : "1"); } catch {}
return !prev;
});
}
function closeDetail() {
setDetailOpen(false);
try { localStorage.setItem("deadlock-detail-open", "0"); } catch {}
}
function addItem(item) {
pinItemDetail(item);
if (!targetSection) return;
tryAddItem(item, targetSection.id);
}
// スロット満杯時の入れ替え: 選んだスロットのアイテムを新しいアイテムに替える
function chooseReplaceSlot(slotIndex) {
const item = itemsById.get(pendingReplaceId);
if (!item) { setPendingReplaceId(null); return; }
const replaced = counted[slotIndex]?.item;
setSections((prev) => replaceSlotEntry(prev, slotIndex, item));
setPendingReplaceId(null);
pinItemDetail(item);
showShopNotice(`✓ ${replaced ? replaced.name + "を" : ""}${item.name}に入れ替えました`);
}

function removeItem(itemId) {
setSections((prev) =>
prev.map((s) => ({...s, items: s.items.filter((e) => e.itemId!== itemId)})),
);
}

function setImbue(itemId, slot) {
setSections((prev) =>
prev.map((s) => ({
...s,
items: s.items.map((e) =>
e.itemId === itemId? {...e, imbueAbilitySlot: slot}: e,
),
})),
);
}

function updateSection(id, patch) {
setSections((prev) => prev.map((s) => (s.id === id? {...s,...patch}: s)));
}
function moveSection(id, dir) {
setSections((prev) => {
const index = prev.findIndex((s) => s.id === id);
const next = index + dir;
if (index < 0 || next < 0 || next >= prev.length) return prev;
const copy = [...prev];
[copy[index], copy[next]] = [copy[next], copy[index]];
return copy;
});
}
function moveItem(sectionId, itemId, dir) {
setSections((prev) =>
prev.map((s) => {
if (s.id!== sectionId) return s;
const index = s.items.findIndex((e) => e.itemId === itemId);
const next = index + dir;
if (index < 0 || next < 0 || next >= s.items.length) return s;
const items = [...s.items];
[items[index], items[next]] = [items[next], items[index]];
return {...s, items};
}),
);
}


// ---- セクション大きさのドラッグ変更 (PC: 右下端を掴んで幅+高さ) ----
function startSectionResize(e, section, cardEl) {
if (window.innerWidth <= 860) return;
if (e.pointerType === "mouse" && e.button !== 0) return;
const grid = sectionsGridRef.current;
if (!grid) return;
widthDragRef.current = {
pointerId: e.pointerId,
sectionId: section.id,
startX: e.clientX,
startY: e.clientY,
startWidth: clampSectionWidth(section.width),
startHeight: cardEl ? cardEl.getBoundingClientRect().height : clampSectionHeight(section.height) || 240,
gridWidth: grid.getBoundingClientRect().width,
};
e.preventDefault();
e.stopPropagation();
}
useEffect(() => {
function onMove(e) {
const d = widthDragRef.current;
if (!d || e.pointerId !== d.pointerId) return;
const nextWidth = clampSectionWidth(d.startWidth + ((e.clientX - d.startX) / d.gridWidth) * 100);
const nextHeight = clampSectionHeight(d.startHeight + (e.clientY - d.startY));
setSections((prev) => prev.map((sec) => (sec.id === d.sectionId && (sec.width !== nextWidth || sec.height !== nextHeight) ? { ...sec, width: nextWidth, height: nextHeight } : sec)));
e.preventDefault();
}
function onUp(e) {
if (widthDragRef.current && e.pointerId === widthDragRef.current.pointerId) widthDragRef.current = null;
}
window.addEventListener("pointermove", onMove, { passive: false });
window.addEventListener("pointerup", onUp);
window.addEventListener("pointercancel", onUp);
return () => {
window.removeEventListener("pointermove", onMove);
window.removeEventListener("pointerup", onUp);
window.removeEventListener("pointercancel", onUp);
};
}, []);

// ---- ドラッグ&ドロップ (Pointer Events: マウス/タッチ両対応) ----
function hitTestDrop(x, y, d) {
const el = document.elementFromPoint(x, y);
if (!el) return null;
if (d.type === "section") {
const card = el.closest("[data-section-card]");
if (!card) {
// セクション群の余白 (右側/下側) へ落としたら末尾へ
if (el.closest(".sections-grid")) return { kind: "section", index: sections.length, hoverIndex: sections.length - 1, side: "after" };
return null;
}
const rect = card.getBoundingClientRect();
const hoverIndex = Number(card.dataset.sectionIndex);
// 横並び配置: 上下端付近は前/後ろ、中央帯は左右半分で「横に置く」判定
let after;
if (y < rect.top + rect.height * 0.22) after = false;
else if (y > rect.bottom - rect.height * 0.22) after = true;
else after = x > rect.left + rect.width / 2;
return { kind: "section", index: hoverIndex + (after ? 1 : 0), hoverIndex, side: after ? "after" : "before" };
}
const itemsBox = el.closest("[data-section-items]");
const card = el.closest("[data-section-card]");
const sectionId = itemsBox?.dataset.sectionItems || card?.dataset.sectionCard;
if (!sectionId) return null;
const tiles = document.querySelectorAll(`[data-section-items="${sectionId}"] [data-item-tile]`);
let index = tiles.length;
for (let i = 0; i < tiles.length; i++) {
const r = tiles[i].getBoundingClientRect();
if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) { index = i; break;}
}
return { kind: "item", sectionId, index};
}

function autoScrollStep() {
const d = dragRef.current;
if (!d?.active) { autoScrollRafRef.current = null; return;}
let scrolled = false;
for (const ref of [buildPanelRef, buildScrollRef, shopScrollRef]) {
const box = ref.current;
if (!box) continue;
// スマホではビルド欄全体、PCでは内部領域がスクロールする。実際にスクロール可能な箱だけ動かす
const oy = getComputedStyle(box).overflowY;
if (oy !== "auto" && oy !== "scroll") continue;
const r = box.getBoundingClientRect();
if (d.x < r.left || d.x > r.right) continue;
const edge = 56;
if (d.y < r.top + edge && box.scrollTop > 0) { box.scrollTop -= 10; scrolled = true;}
else if (d.y > r.bottom - edge && box.scrollTop < box.scrollHeight - box.clientHeight) { box.scrollTop += 10; scrolled = true;}
}
if (scrolled) {
d.drop = hitTestDrop(d.x, d.y, d);
setDrag({ ...d});
}
autoScrollRafRef.current = requestAnimationFrame(autoScrollStep);
}

function startDrag(e, payload) {
if (e.pointerType === "mouse" && e.button !== 0) return;
// タッチはグリップ (⠿) からのみ開始し、通常のスクロール/タップを邪魔しない
if (e.pointerType === "touch" && !e.target.closest(".drag-handle")) return;
// スマホのショップはポップアップ表示のため、ドラッグ追加はせずタップ追加に寄せる
if (e.pointerType === "touch" && payload.type === "shop" && window.innerWidth <= 860) return;
dragRef.current = {
...payload,
pointerId: e.pointerId,
startX: e.clientX, startY: e.clientY,
x: e.clientX, y: e.clientY,
active: false, drop: null,
};
}

useEffect(() => {
function onMove(e) {
const d = dragRef.current;
if (!d || e.pointerId !== d.pointerId) return;
d.x = e.clientX; d.y = e.clientY;
if (!d.active) {
const threshold = e.pointerType === "touch" ? 4 : 6;
if (Math.hypot(d.x - d.startX, d.y - d.startY) < threshold) return;
d.active = true;
if (!autoScrollRafRef.current) autoScrollRafRef.current = requestAnimationFrame(autoScrollStep);
}
e.preventDefault();
d.drop = hitTestDrop(d.x, d.y, d);
setDrag({ ...d});
}
function finish(e, apply) {
const d = dragRef.current;
if (!d || e.pointerId !== d.pointerId) return;
dragRef.current = null;
if (autoScrollRafRef.current) cancelAnimationFrame(autoScrollRafRef.current);
autoScrollRafRef.current = null;
setDrag(null);
if (!d.active) return;
suppressClickRef.current = Date.now() + 300;
if (apply) d.drop = hitTestDrop(e.clientX, e.clientY, d) || d.drop;
if (!apply || !d.drop) return;
if (d.type === "section" && d.drop.kind === "section") {
setSections((prev) => reorderSection(prev, d.sectionId, d.drop.index));
} else if (d.drop.kind === "item") {
if (d.type === "item") {
setSections((prev) => moveItemEntry(prev, d.itemId, d.drop.sectionId, d.drop.index));
} else if (d.type === "shop") {
const item = itemsById.get(d.itemId);
if (item) pinItemDetail(item);
setTargetSectionId(d.drop.sectionId);
if (item) {
const action = tryAddItem(item, d.drop.sectionId, d.drop.index);
// 既にビルドにあるアイテムのドラッグは従来通り移動として扱う
if (action === "duplicate") {
setSections((prev) => insertItemEntry(prev, { itemId: d.itemId, imbueAbilitySlot: null}, d.drop.sectionId, d.drop.index));
}
}
}
}
}
const onUp = (e) => finish(e, true);
const onCancel = (e) => finish(e, false);
window.addEventListener("pointermove", onMove, { passive: false});
window.addEventListener("pointerup", onUp);
window.addEventListener("pointercancel", onCancel);
return () => {
window.removeEventListener("pointermove", onMove);
window.removeEventListener("pointerup", onUp);
window.removeEventListener("pointercancel", onCancel);
};
// eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

useEffect(() => {
if (!shopOpen) return;
function onKey(e) { if (e.key === "Escape") setShopOpen(false); }
window.addEventListener("keydown", onKey);
const prevOverflow = document.documentElement.style.overflow;
if (window.innerWidth <= 860) document.documentElement.style.overflow = "hidden";
return () => {
window.removeEventListener("keydown", onKey);
document.documentElement.style.overflow = prevOverflow;
};
}, [shopOpen]);

function clickSuppressed() {
return Date.now() < suppressClickRef.current;
}

function currentBuildData() {
return { name, notes, heroId, sections, abilityOrder};
}
function loadBuildData(data, id = null) {
setBuildId(id);
setName(data.name || "無題のビルド");
setNotes(data.notes || "");
if (data.heroId) setHeroId(data.heroId);
setSections(
(data.sections?.length? data.sections: defaultSections()).map((s) => ({
...newSection(s.title || "セクション", Boolean(s.optional)),
...s,
width: clampSectionWidth(s.width),
height: clampSectionHeight(s.height),
items: s.items || [],
})),
);
setAbilityOrder(data.abilityOrder || []);
setTargetSectionId(null);
setSelectedItemId(null);
}

async function saveBuild() {
setError("");
const saved = await buildStorage.save({
id: buildId,
name,
heroId,
data: currentBuildData(),
});
setBuildId(saved.id);
setSavedBuilds(await buildStorage.list());
setMessage(`「${name}」を保存しました。`);
trackEvent("save_build", { hero: hero?.name });
}

async function deleteSaved(id) {
await buildStorage.remove(id);
setSavedBuilds(await buildStorage.list());
if (id === buildId) setBuildId(null);
}

function buildText() {
const lines = [` ${hero?.name || ""}`];
for (const section of sections) {
lines.push(`\n■ ${section.title}${section.optional? " (任意)": ""}`);
if (section.description) lines.push(section.description);
for (const entry of section.items) {
const item = itemsById.get(entry.itemId);
if (!item) continue;
const imbue =
entry.imbueAbilitySlot && hero
? ` → ${hero.abilities[entry.imbueAbilitySlot - 1]?.name}`
: "";
const active = activeLabelByItemId.get(item.id);
lines.push(
`- ${item.name} ($${item.cost.toLocaleString()})${active? ` [${active}]`: ""}${imbue}`,
);
}
}
if (abilityOrder.length && hero) {
lines.push(
`\nアビリティ取得順: ${abilityOrder
.map((slot) => hero.abilities[slot - 1]?.name)
.join(" → ")}`,
);
}
lines.push(`\n合計 ${totalSouls.toLocaleString()} souls / ${counted.length} スロット`);
if (notes) lines.push(`\n${notes}`);
return lines.join("\n");
}

async function copyText(text, okMessage, eventName) {
try {
await navigator.clipboard.writeText(text);
if (eventName) trackEvent(eventName, { hero: hero?.name });
setMessage(okMessage);
setError("");
} catch {
setError("コピーできませんでした。テキストを選択して手動でコピーしてください。");
}
}

async function copyShareUrl() {
try {
const param = await encodeShareParam(currentBuildData());
const url = `${window.location.origin}${window.location.pathname}?b=${param}`;
await copyText(url, "共有URLをコピーしました。貼るだけでこのビルドを開けます。", "copy_share_url");
} catch {
setError("共有URLを作れませんでした。");
}
}

// ---- ゲーム連携 ----
function generateGameCode() {
setError("");
try {
const code = encodeBuildCode(currentBuildData(), catalog);
setGameCode(code);
return code;
} catch (e) {
setError(`ゲーム用コードを生成できませんでした: ${e.message}`);
return "";
}
}
async function copyGameCode() {
const code = gameCode || generateGameCode();
if (code) {
await copyText(
code,
"ゲーム用コードをコピーしました。ゲーム内で Build Browser → Create new Build → Paste Build で貼り付けてください。",
"copy_game_code",
);
}
}
async function importById() {
setBusy(true);
setError("");
try {
const data = await fetchBuildById(importId.trim(), catalog);
loadBuildData(data, null);
setMessage("ビルドを読み込みました (未保存のコピーです)。保存ボタンでサイトに保存できます。");
trackEvent("import_build", { method: "id" });
} catch (e) {
setError(e.message);
} finally {
setBusy(false);
}
}
function importByCode() {
setError("");
try {
const data = decodeBuildCode(importCode.trim(), catalog);
loadBuildData(data, null);
setMessage("コードからビルドを読み込みました (未保存のコピーです)。");
trackEvent("import_build", { method: "code" });
} catch (e) {
setError(`コードを読み込めませんでした: ${e.message}`);
}
}

const selectedItem = selectedItemId? itemsById.get(selectedItemId): null;
const selectedEntry = selectedItem? findEntry(selectedItem.id): null;
const shopItems = catalog.items.filter(
(i) =>
i.slot === shopSlot &&
(!search ||
i.name.toLowerCase().includes(search.toLowerCase()) ||
i.className?.toLowerCase().includes(search.toLowerCase())),
);

const detailPanel = selectedItem ? (

<div className="detail-panel detail-card">
<div className="detail-head">
<button className="detail-close" aria-label="詳細を閉じる" onClick={closeDetail}>×</button>
{selectedItem.image && <img src={selectedItem.image} alt="" />}
<div>
<h3>{selectedItem.name}</h3>
<div className="muted">
{SLOT_LABELS[selectedItem.slot]} / ${selectedItem.cost.toLocaleString()}
{selectedItem.active && activeLabelByItemId.get(selectedItem.id)
? ` / ${activeLabelByItemId.get(selectedItem.id)}`
: selectedItem.active
? " / アクティブ"
: ""}
{selectedItem.imbue? " / 付与": ""}
</div>
</div>
</div>
{selectedItem.description && <p>{selectedItem.description}</p>}
{selectedItem.stats?.length > 0 && (
<ul className="detail-stats">
{selectedItem.stats.map((line) => (
<li key={line}>{line}</li>
))}
</ul>
)}
{selectedItem.active && selectedItem.cooldown && (
<p>
<strong>ACTIVE</strong> クールダウン {selectedItem.cooldown}秒
</p>
)}
{selectedItem.imbue && selectedEntry && hero && (
<div>
<div>付与先アビリティ:</div>
<div className="imbue-row">
{hero.abilities.map((ability) => (
<button
key={ability.slot}
className={`imbue-btn ${selectedEntry.entry.imbueAbilitySlot === ability.slot? "selected": ""}`}
onClick={() => setImbue(selectedItem.id, ability.slot)}
>
{ability.image && <img src={ability.image} alt="" />}
{ability.slot}. {ability.name}
{selectedEntry.entry.imbueAbilitySlot === ability.slot? " ✓": ""}
</button>
))}
</div>
</div>
)}
<div className="row" style={{ display: "flex", gap: 8, marginTop: 10}}>
{selectedEntry? (
<button className="btn btn-danger" onClick={() => removeItem(selectedItem.id)}>
ビルドから外す
</button>
): (
<button className="btn btn-primary" onClick={() => addItem(selectedItem)}>
{upgradeMaterialNames(sections, selectedItem, itemsById).length > 0 && !targetSection?.optional
? `${upgradeMaterialNames(sections, selectedItem, itemsById).join("・")}をアップグレード`
: counted.length >= 12 && !targetSection?.optional
? "入れ替えるスロットを選んで追加"
: `「${targetSection?.title}」に追加`}
</button>
)}
</div>
</div>
) : (
<div className="detail-panel detail-card detail-empty">
<button className="detail-close" aria-label="詳細を閉じる" onClick={closeDetail}>×</button>
<h3>アイテム詳細</h3>
<p className="muted">アイテムにカーソルを合わせるか、クリックすると詳細が表示されます。</p>
</div>
);

return (
<div className="builder-app">
<div className="builder-top">
<h1>ビルド作成</h1>
<div className="hero-menu">
<button className="btn hero-current" onClick={() => setHeroOpen(!heroOpen)} aria-expanded={heroOpen}>
{hero?.image && <img src={hero.image} alt="" />}
<span>{hero?.name}</span>
<span aria-hidden="true">▾</span>
</button>
{heroOpen && (
<div className="hero-picker" aria-label="ヒーロー選択">
{heroes.map((h) => (
<button
key={h.id}
className={`hero-chip ${h.id === heroId? "selected": ""}`}
onClick={() => { setHeroId(h.id); setHeroOpen(false);}}
title={h.name}
>
{h.image && <img src={h.image} alt="" loading="lazy" />}
<span>{h.name}</span>
</button>
))}
</div>
)}
</div>
<input
type="text"
value={name}
onChange={(e) => setName(e.target.value)}
aria-label="ビルド名"
/>
<button className="btn btn-primary" onClick={saveBuild}>保存</button>
<button
className="btn"
onClick={() => loadBuildData({ name: "無題のビルド", heroId, sections: defaultSections(), abilityOrder: []})}
>
新規
</button>
<button className="btn" onClick={() => copyText(buildText(), "ビルドのテキストをコピーしました。", "copy_build_text")}>
テキストコピー
</button>
<button className="btn" onClick={copyShareUrl}>
共有URLをコピー
</button>
<button className="btn" onClick={() => setGameOpen(!gameOpen)} aria-expanded={gameOpen}>
ゲーム連携
</button>
<button className="btn btn-primary shop-open-btn" onClick={() => (shopOpen ? setShopOpen(false) : openShop())} aria-haspopup="dialog" aria-expanded={shopOpen}>
{shopOpen ? "ショップを閉じる" : "ショップを開く"}
</button>
<button className="btn detail-toggle-btn" onClick={toggleDetailOpen} aria-expanded={detailOpen}>
{detailOpen ? "詳細を閉じる" : "詳細を開く"}
</button>
</div>
{(message || error) && (
<div className="builder-toast">
{message && <p className="notice">{message}</p>}
{error && <p className="error-text">{error}</p>}
<button className="btn btn-small" onClick={() => { setMessage(""); setError("");}}>閉じる</button>
</div>
)}

{gameOpen && (
<section className="panel game-panel">
<div className="overlay-head">
<h2>ゲーム連携</h2>
<button className="btn btn-small" onClick={() => setGameOpen(false)}>閉じる</button>
</div>
<p className="muted">
サイトのビルドをゲーム用コードとしてコピーし、ゲーム内で Build Browser →
Create new Build → Paste Build で貼り付けられます。逆に、公開ビルドのIDや、
ゲームの編集画面でコピーしたコードから読み込むこともできます。
</p>
<div className="row">
<button className="btn btn-primary" onClick={copyGameCode}>
ゲーム用コードをコピー
</button>
<button className="btn" onClick={generateGameCode}>コードを表示</button>
</div>
{gameCode && <textarea readOnly value={gameCode} aria-label="ゲーム用コード" />}
<div className="row">
<input
type="text"
inputMode="numeric"
placeholder="公開ビルドID (例: 646735)"
value={importId}
onChange={(e) => setImportId(e.target.value)}
/>
<button className="btn" onClick={importById} disabled={busy ||!importId.trim()}>
IDから読み込む
</button>
</div>
<textarea
placeholder="ゲームでコピーしたビルドコードを貼り付け"
value={importCode}
onChange={(e) => setImportCode(e.target.value)}
/>
<div className="row">
<button className="btn" onClick={importByCode} disabled={!importCode.trim()}>
コードから読み込む
</button>
</div>
</section>
)}

<div className="builder-grid">
{/* ビルド側 */}
<section className="panel build-panel" ref={buildPanelRef}>
<div className="build-layout">
<aside className="build-sidebar">
<h2>{hero?.name} のビルド <span className="dnd-hint">⠿ ドラッグで並べ替え・横配置 / 右下端ドラッグで大きさ変更</span></h2>
<div className="summary-bar">
<span>合計 {totalSouls.toLocaleString()} souls</span>
<span className={counted.length > 12? "slot-over-text": ""}>
使用中 {counted.length} / 12{counted.length > 12? ` (超過 ${counted.length - 12})`: ""}
</span>
<span className={activeEntries.length > 4? "slot-over-text": ""}>
アクティブ {activeEntries.length} / 4
</span>
<span>追加先: {targetSection?.title}</span>
</div>
{pendingReplaceId && itemsById.get(pendingReplaceId) && (
<div className="replace-banner" role="status">
<span>スロット満杯。「{itemsById.get(pendingReplaceId).name}」と入れ替えるスロットを選んでください</span>
<button className="btn btn-small" onClick={() => setPendingReplaceId(null)}>キャンセル</button>
</div>
)}
<div className="slot-pips" aria-label={`スロット使用中 ${counted.length} / 12`}>
<div className="slot-grid">
{[0, 2, 4, 6, 8, 10, 1, 3, 5, 7, 9, 11].map((i) => {
const used = counted[i];
const selectable = Boolean(pendingReplaceId && used);
return (
<button
type="button"
key={i}
disabled={!used}
onMouseEnter={() => { if (used) hoverItemDetail(used.item); }}
onFocus={() => { if (used) hoverItemDetail(used.item); }}
onClick={() => { if (selectable) chooseReplaceSlot(i); else if (used) pinItemDetail(used.item); }}
className={`slot-pip ${used? `filled ${used.item.slot}`: ""} ${counted.length > 12? "over": ""} ${selectable? "replace-selectable": ""}`}
title={selectable? `${i + 1}. ${used.item.name} と入れ替える`: used? `${i + 1}. ${used.item.name}`: `${i + 1}. 空きスロット`}
aria-label={selectable? `スロット${i + 1} ${used.item.name} と入れ替える`: undefined}
>
{used?.item.image? <img src={used.item.image} alt="" />: i + 1}
</button>
);
})}
</div>
<span className="active-pips" aria-label={`アクティブ使用中 ${activeEntries.length} / 4`}>
{Array.from({ length: 4}, (_, i) => (
<span key={i} className={`active-pip ${i < activeEntries.length? "filled": ""} ${activeEntries.length > 4? "over": ""}`}>
{i + 1}
</span>
))}
</span>
{counted.length > 12 && (
<span className="slot-pips-label">⚠ 12スロット超過 ({counted.length - 12}個多い)</span>
)}
</div>
<div className="investment">
{Object.keys(SLOT_LABELS).map((slot) => {
const inv = investmentFor(slot);
const max = 28800;
return (
<div key={slot} className="investment-row">
<span>{SLOT_LABELS[slot]}</span>
<div className="investment-track">
<div
className={`investment-fill ${slot}`}
style={{ width: `${Math.min(100, (inv.spent / max) * 100)}%`}}
/>
</div>
<span>
{inv.spent.toLocaleString()} (+{inv.bonus}
{slot === "weapon"? "%": ""})
{inv.spent >= 4800? " ・4.8k到達": inv.next? ` ・次 ${inv.next.threshold.toLocaleString()}`: ""}
</span>
</div>
);
})}
</div>

<details className="stat-totals" open>
<summary>ステータス合計（ゲーム内の逓減計算・任意セクション・条件付き効果・投資ボーナスは含まない）</summary>
{statTotals.length === 0? (
<p className="stat-totals-empty">アイテムを入れると合計が表示されます</p>
): statTotals.map((group) => (
<div key={group.slot} className="stat-totals-row">
<span className={`stat-totals-slot ${group.slot}`}>{SLOT_LABELS[group.slot]}</span>
<span className="stat-totals-chips">
{group.entries.map((entry) => (
<span key={`${entry.label}|${entry.unit}`} className={`stat-chip ${entry.value < 0? "negative": ""}`}>
{formatStatTotal(entry)}
</span>
))}
</span>
</div>
))}
</details>

<h3 className="ability-heading">アビリティ取得順<br />(Ability Point Order)</h3>
<div className="ability-rows">
{hero?.abilities.map((ability) => {
// ゲーム内表示: 1行最大4ポイント。ラベルは段階表示 ◆ / ◆1 / ◆2 / ◆5。
// 横位置は全体の取得順 (早いほど左)。
const tierLabels = ["", "1", "2", "5"];
const occurrences = abilityOrder
.map((slot, i) => (slot === ability.slot ? i + 1 : null))
.filter((step) => step !== null)
.slice(0, 4);
const isMax = occurrences.length >= 4;
return (
<button
key={ability.slot}
className={`ability-row-btn${isMax ? " ability-row-max" : ""}`}
onClick={() => {
if (abilityOrder.filter((slot) => slot === ability.slot).length >= 4) {
setShopNotice(`${ability.name}は最大4ポイントです`);
if (shopNoticeTimerRef.current) clearTimeout(shopNoticeTimerRef.current);
shopNoticeTimerRef.current = setTimeout(() => setShopNotice(""), 2600);
return;
}
setAbilityOrder((prev) => [...prev, ability.slot]);
}}
title={ability.name}
aria-label={isMax ? `${ability.name} は最大4ポイントです` : `${ability.name} を取得順に追加`}
>
<span className="ability-row-icon">
{ability.image && <img src={ability.image} alt="" />}
</span>
<span className="ability-tooltip" aria-hidden="true">{ability.slot}. {ability.name}</span>
<span className="ability-track" aria-hidden="true">
{occurrences.map((step, occurrenceIndex) => (
<span
key={step}
className="ability-marker"
style={{ left: `${((step - 0.5) / Math.max(abilityOrder.length, 1)) * 100}%` }}
>
◆{tierLabels[occurrenceIndex]}
</span>
))}
</span>
</button>
);
})}
</div>
<div className="row ability-actions">
<button className="btn btn-small" onClick={() => setAbilityOrder((prev) => prev.slice(0, -1))}>
1つ戻す
</button>
<button className="btn btn-small" onClick={() => setAbilityOrder([])}>クリア</button>
{abilityOrder.length === 0 && <span className="muted">アビリティを押して順番に追加</span>}
</div>

</aside>
<div className="build-main build-scroll" ref={buildScrollRef}>
<div className="sections-grid" ref={sectionsGridRef}>
{sections.map((section, sectionIndex) => (
<div
key={section.id}
className="section-slot"
style={{ "--section-width": `${clampSectionWidth(section.width)}%`, ...(clampSectionHeight(section.height) ? { "--section-height": `${clampSectionHeight(section.height)}px` } : {}) }}
>
{drag?.active && drag.type === "section" && drag.drop?.kind === "section" && drag.drop.hoverIndex === sectionIndex && (
<div className={`section-drop-line ${drag.drop.side}`} />
)}
<div
data-section-card={section.id}
data-section-index={sectionIndex}
className={`section-card ${targetSection?.id === section.id? "add-target": ""} ${drag?.active && drag.type !== "section" && drag.drop?.sectionId === section.id? "drop-target": ""} ${drag?.active && drag.type === "section" && drag.sectionId === section.id? "dragging-source": ""}`}
>
<div className="section-head">
<span
className="drag-handle"
title="ドラッグでセクションを並べ替え"
onPointerDown={(e) => startDrag(e, { type: "section", sectionId: section.id, label: section.title})}
>⠿</span>
<input
type="text"
value={section.title}
onChange={(e) => updateSection(section.id, { title: e.target.value})}
aria-label="セクション名"
/>
<span className="badge badge-count">{section.items.length}個{section.optional? " (数えない)": ""}</span>
{section.optional && <span className="badge badge-optional">任意 OPTIONAL</span>}
<button className="btn btn-small" onClick={() => setTargetSectionId(section.id)}>
追加先
</button>
<button
className="btn btn-small"
onClick={() => updateSection(section.id, { optional:!section.optional})}
>
{section.optional? "必須にする": "任意にする"}
</button>
<button className="btn btn-small section-move-btn" onClick={() => moveSection(section.id, -1)}>↑</button>
<button className="btn btn-small section-move-btn" onClick={() => moveSection(section.id, 1)}>↓</button>
<button
className="btn btn-small btn-danger"
onClick={() => setSections((prev) => prev.filter((s) => s.id!== section.id))}
>
削除
</button>
<span className="section-width-ctl" role="group" aria-label="セクションの幅">
<span className="section-width-label">幅</span>
{WIDTH_PRESETS.map((preset) => (
<button
key={preset.value}
className={`btn btn-small ${clampSectionWidth(section.width) === preset.value ? "width-selected" : ""}`}
onClick={() => updateSection(section.id, { width: preset.value })}
title={`幅を${preset.label} (${preset.value}%) にする`}
>
{preset.label}
</button>
))}
<span className="section-width-value">{clampSectionWidth(section.width)}%</span>
</span>
</div>
<textarea
className="section-desc"
rows={1}
placeholder="セクションの説明テキスト (任意)"
value={section.description}
onChange={(e) => updateSection(section.id, { description: e.target.value})}
/>
<div className="section-items" data-section-items={section.id}>
{section.items.map((entry, itemIndex) => {
const item = itemsById.get(entry.itemId);
if (!item) return null;
return (
<span key={entry.itemId} className="tile-wrap">
{drag?.active && drag.type !== "section" && drag.drop?.sectionId === section.id && drag.drop.index === itemIndex && (
<span className="item-drop-line" />
)}
<div
data-item-tile={item.id}
className={`item-tile ${selectedItemId === item.id? "selected": ""} ${drag?.active && drag.itemId === item.id? "dragging-source": ""}`}
onMouseEnter={() => hoverItemDetail(item)}
onFocus={() => hoverItemDetail(item)}
tabIndex={0}
onClick={() => { if (!clickSuppressed()) pinItemDetail(item); }}
onPointerDown={(e) => {
if (e.target.closest("button")) return;
startDrag(e, { type: "item", itemId: item.id, label: item.name, image: item.image});
}}
>
<span className="drag-handle tile-grip" title="ドラッグで移動">⠿</span>
<button
className="tile-remove"
aria-label={`${item.name} を外す`}
onClick={(e) => { e.stopPropagation(); removeItem(item.id);}}
>
×
</button>
{item.image && <img src={item.image} alt="" loading="lazy" />}
<span className="tile-name">{item.name}</span>
<span className="tile-sub">${item.cost.toLocaleString()}</span>
{activeLabelByItemId.get(item.id) && (
<span className="badge badge-active">{activeLabelByItemId.get(item.id)}</span>
)}
{entry.imbueAbilitySlot && hero && (
<span className="tile-sub">
→ {entry.imbueAbilitySlot}. {hero.abilities[entry.imbueAbilitySlot - 1]?.name}
</span>
)}
</div>
</span>
);
})}
{drag?.active && drag.type !== "section" && drag.drop?.sectionId === section.id && drag.drop.index >= section.items.length && (
<span className="item-drop-line" />
)}
{section.items.length === 0 && (
<span
className={`section-empty-drop ${drag?.active && drag.type !== "section" && drag.drop?.sectionId === section.id? "drop-over": ""}`}
onClick={() => { setTargetSectionId(section.id); openShop(); }}
>
{drag?.active && drag.type !== "section"? "ここにドロップで追加": "ショップからアイテムを追加（ここへドロップでも追加）"}
</span>
)}
</div>
<span
className="section-resize-handle"
title="ドラッグでセクションの大きさを変更（ダブルクリックで初期化）"
onPointerDown={(e) => startSectionResize(e, section, e.currentTarget.closest("[data-section-card]"))}
onDoubleClick={() => updateSection(section.id, { width: DEFAULT_SECTION_WIDTH, height: null })}
aria-hidden="true"
/>
</div>
</div>
))}
</div>
<button
className="btn"
onClick={() => {
const section = newSection();
setSections((prev) => [...prev, section]);
setTargetSectionId(section.id);
}}
>
＋ セクションを追加
</button>

<h3>ビルドメモ</h3>
<textarea
className="section-desc"
rows={3}
value={notes}
onChange={(e) => setNotes(e.target.value)}
placeholder="立ち回りや購入タイミングのメモ"
/>

<h3>保存済みビルド</h3>
<div className="saved-list">
{savedBuilds.map((saved) => (
<div key={saved.id} className="saved-row">
<span>
{saved.name}{" "}
<span className="muted">
({heroes.find((h) => h.id === saved.heroId)?.name || ""})
</span>
</span>
<span>
<button className="btn btn-small" onClick={() => loadBuildData(saved.data, saved.id)}>
読み込む
</button>{" "}
<button className="btn btn-small btn-danger" onClick={() => deleteSaved(saved.id)}>
削除
</button>
</span>
</div>
))}
{savedBuilds.length === 0 && (
<span className="muted">まだ保存されたビルドはありません (このブラウザに保存されます)</span>
)}
</div>
</div>
{!isMobile && detailOpen && (
<aside className="detail-column" aria-label="アイテム詳細">
{detailPanel}
</aside>
)}
</div>
</section>

{/* ショップ側 (スマホではポップアップ表示) */}
{shopOpen && (
<div className="shop-backdrop" onClick={() => setShopOpen(false)} aria-hidden="true" />
)}
<section
className={`panel shop-panel ${shopOpen? "shop-open": ""}`}
role={shopOpen? "dialog": undefined}
aria-modal={shopOpen && isMobile? true: undefined}
aria-label="ショップ"
style={!isMobile && shopWin ? { left: shopWin.x, top: shopWin.y, width: shopWin.w, height: shopWin.h } : undefined}
>
<div
className="shop-head shop-titlebar"
onPointerDown={(e) => startWindowDrag(e, "move")}
onDoubleClick={() => { if (!isMobile) resetShopWin(); }}
title={isMobile ? undefined : "ドラッグで移動 / ダブルクリックで位置・サイズを初期化"}
>
<h2>ショップ</h2>
<span className="shop-target">追加先: {targetSection?.title}</span>
{!isMobile && (
<button className="shop-reset" aria-label="ショップの位置とサイズを初期化" title="位置・サイズを初期化" onClick={resetShopWin}>↺</button>
)}
<button className="shop-close" aria-label="ショップを閉じる" onClick={() => setShopOpen(false)}>✕</button>
</div>
<div className="shop-tabs">
{Object.keys(SLOT_LABELS).map((slot) => (
<button
key={slot}
className={`shop-tab ${slot} ${shopSlot === slot? "selected": ""}`}
onClick={() => setShopSlot(slot)}
>
{SLOT_LABELS[slot]}
</button>
))}
</div>
<input
className="shop-search"
type="search"
placeholder="アイテム検索"
value={search}
onChange={(e) => setSearch(e.target.value)}
/>
<div className="shop-scroll" ref={shopScrollRef}>
{PRICE_TIERS.map((tier) => {
const tierItems = shopItems.filter((i) => i.cost === tier);
if (!tierItems.length) return null;
return (
<div key={tier} className="price-tier">
<h3>${tier.toLocaleString()}</h3>
<div className="shop-grid">
{tierItems.map((item) => (
<button
key={item.id}
className={`shop-item ${inBuildIds.has(item.id)? "in-build": ""} ${selectedItemId === item.id? "selected": ""} ${drag?.active && drag.type === "shop" && drag.itemId === item.id? "dragging-source": ""}`}
onMouseEnter={() => hoverItemDetail(item)}
onFocus={() => hoverItemDetail(item)}
onClick={() => { if (!clickSuppressed()) addItem(item);}}
onPointerDown={(e) => startDrag(e, { type: "shop", itemId: item.id, label: item.name, image: item.image})}
title={`${item.name} (ドラッグでセクションへ追加)`}
>
<span className="drag-handle shop-grip" title="ドラッグでセクションへ追加">⠿</span>
{inBuildIds.has(item.id) && <span className="check">✓</span>}
{item.image && <img src={item.image} alt="" loading="lazy" />}
<span>{item.name}</span>
{item.imbue && <span className="tile-sub">・付与</span>}
{!inBuildIds.has(item.id) && upgradeMaterialNames(sections, item, itemsById).length > 0 && (
<span className="tile-sub upgrade-badge">⬆ アップグレード</span>
)}
</button>
))}
</div>
</div>
);
})}
<p className="muted">
カタログ取得元: {catalog.source === "deadlock-api"? "Deadlock API": "同梱スナップショット"}
{catalog.fetchedAt? ` (${catalog.fetchedAt.slice(0, 10)})`: ""}
</p>
</div>
<div className="shop-foot">
<span>{totalSouls.toLocaleString()} souls・{counted.length}/12・アクティブ{activeEntries.length}/4</span>
<button className="btn btn-primary" onClick={() => setShopOpen(false)}>ビルドに戻る</button>
</div>
{!isMobile && shopOpen && ["n","s","e","w","ne","nw","se","sw"].map((dir) => (
<span
key={dir}
className={`shop-resize shop-resize-${dir}`}
onPointerDown={(e) => startWindowDrag(e, dir)}
aria-hidden="true"
/>
))}
</section>
</div>
{isMobile && detailOpen && selectedItem && (
<div className="detail-mobile-sheet" role="dialog" aria-label="アイテム詳細">
{detailPanel}
</div>
)}

{shopNotice && <div className="shop-notice" role="status">{shopNotice}</div>}
<div className="mobile-switch">
<div className="mobile-summary">
<strong>{totalSouls.toLocaleString()} souls</strong>
<span>{counted.length}/12・アクティブ{activeEntries.length}/4</span>
<span>追加先: {targetSection?.title}</span>
</div>
<button
className="mobile-shop-btn"
onClick={openShop}
aria-haspopup="dialog"
>
ショップを開く
</button>
</div>
{drag?.active && (
<div
className="drag-ghost"
style={{ transform: `translate(${drag.x + 14}px, ${drag.y + 14}px)`}}
>
{drag.image && <img src={drag.image} alt="" draggable={false} />}
<span>{drag.label}</span>
</div>
)}
</div>
);
}
