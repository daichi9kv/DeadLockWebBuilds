import Link from "next/link";
import { notFound } from "next/navigation";
import { patchNotes, getPatchNote } from "../../../data/patch-notes.js";

export function generateStaticParams() {
  return patchNotes.map((note) => ({ slug: note.id }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const note = getPatchNote(slug);
  if (!note) return {};
  return { title: note.titleJa, description: note.summaryJa };
}

export default async function PatchNotePage({ params }) {
  const { slug } = await params;
  const note = getPatchNote(slug);
  if (!note) notFound();
  return (
    <article className="patch-card">
      <div className="patch-date">{note.date}</div>
      <h1>{note.titleJa}</h1>
      <p>{note.summaryJa}</p>
      {Object.entries(note.categories).map(([category, lines]) => (
        <section key={category} className="patch-cat">
          <h3>{category}</h3>
          <ul>
            {lines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
      {note.noteJa && <p className="muted">{note.noteJa}</p>}
      <p>
        原文 ({note.titleEn}):{" "}
        <a href={note.sourceUrl} target="_blank" rel="noreferrer">
          公式Steamアナウンス
        </a>
      </p>
      <p>
        <Link href="/patch-notes">← パッチノート一覧へ戻る</Link>
      </p>
    </article>
  );
}
