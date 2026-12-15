// public/og.png is stored as base64 text (og.png.b64) so the repository
// stays text-only; decode it before dev/build.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "public", "og.png.b64");
const dest = join(root, "public", "og.png");
if (existsSync(src)) {
  writeFileSync(dest, Buffer.from(readFileSync(src, "utf8"), "base64"));
  console.log("decoded public/og.png");
}
