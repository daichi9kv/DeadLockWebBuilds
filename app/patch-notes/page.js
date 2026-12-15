import Link from "next/link";
import { patchNotes } from "../../data/patch-notes.js";

export const metadata = {
  title: "パッチノート日本語訳",
  description: "Deadlock公式パッチノートの日本語訳一覧。ヒーロー/アイテム変更を分類して掲載。",
};

export default function PatchNotesPage() {
  return (
    <>
      <h1>パッチノート日本語訳</h1>
      <p className="muted">
        公式Steamアナウンスを日本語に翻訳して掲載しています。ヒーロー名・アイテム名・アビリティ名はゲーム内表記のままです。
      </p>
      <div className="patch-list">
        {patchNotes.map((note) => (
          <article key={note.id} className="patch-card">
            <div className="patch-date">{note.date}</div>
            <h2>
              <Link href={`/patch-notes/${note.id}`}>{note.titleJa}</Link>
            </h2>
            <p>{note.summaryJa}</p>
            <p className="muted">
              原文: {note.titleEn} /{" "}
              <a href={note.sourceUrl} target="_blank" rel="noreferrer">
                公式Steamアナウンス
              </a>
            </p>
          </article>
        ))}
      </div>
    </>
  );
}
