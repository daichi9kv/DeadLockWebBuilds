import { patchNotes } from "../data/patch-notes.js";

export default function sitemap() {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/patch-notes`, changeFrequency: "daily", priority: 0.8 },
    { url: `${base}/about`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}/privacy`, changeFrequency: "monthly", priority: 0.3 },
    ...patchNotes.map((note) => ({
      url: `${base}/patch-notes/${note.id}`,
      lastModified: note.date,
      changeFrequency: "monthly",
      priority: 0.6,
    })),
  ];
}
