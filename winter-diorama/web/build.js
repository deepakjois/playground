// Builds Winter-Diorama.html: one standalone page with the viewer, the scene,
// Three.js and its licence, and the startup image all inlined.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "Winter-Diorama.html");
const license = readFileSync(
  join(dirname(createRequire(import.meta.url).resolve("three")), "../LICENSE"),
  "utf8",
);
const cover =
  "data:image/webp;base64," +
  readFileSync(join(here, "cover.webp")).toString("base64");
const result = await build({
  entryPoints: [join(here, "viewer.js")],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  legalComments: "inline",
});
const html = readFileSync(join(here, "index.html"), "utf8")
  .replace("COVER_WEBP", cover)
  .replace(
    "/*INLINE*/",
    () =>
      "/*" +
      license +
      "*/\n" +
      result.outputFiles[0].text.replaceAll("</script", "<\\/script"),
  );
writeFileSync(out, html);
console.log(`Wrote ${out}`);
