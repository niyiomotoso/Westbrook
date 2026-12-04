// Test-only: builds the standard design gallery page through the SAME legacy transforms (gap -> margin, inset, dvh)
// so it can be compared pixel-for-pixel with the normal /player/gallery in current Chrome.
// usage: node build-gallery.mjs <repo>
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const repo = path.resolve(process.argv[2]);
const entry = path.join(repo, "src", "legacy", "__gallery-entry.tmp.tsx");
fs.writeFileSync(
  entry,
  `import { createRoot } from "react-dom/client";
import GalleryPage from "../../app/player/gallery/page";
createRoot(document.getElementById("root")!).render(<GalleryPage />);
`,
);
try {
  const { buildLegacy } = await import(pathToFileURL(path.join(repo, "scripts", "build-legacy.mjs")).href);
  const out = await buildLegacy(entry);
  const dir = path.join(import.meta.dirname, "out");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "gallery.js"), out.js);
  fs.writeFileSync(path.join(dir, "gallery.css"), out.css);
  console.log("gallery legacy bundle", out.js.length, "bytes js", out.css.length, "bytes css");
} finally {
  fs.rmSync(entry, { force: true });
}
