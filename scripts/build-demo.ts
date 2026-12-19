import {
  readFile,
  writeFile,
  readdir,
  mkdir,
  copyFile,
  cp,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { build, transform } from "esbuild";
import { page } from "../demo/page";

const root = "dist/public/demo";
await mkdir(root + "/en", { recursive: true });

// Reuse the two fonts already shipped by the main site. No third-party requests.
const fonts = await readdir("dist/public/assets");
const style = (await readFile("demo/style.css", "utf8")).replace(
  /__([a-z]+)__/g,
  (_, subset) => {
    const file = fonts.find(
      (f) =>
        f.startsWith("inter-" + subset + "-wght-normal-") &&
        f.endsWith(".woff2"),
    );
    if (!file) throw Error("Missing Inter subset " + subset);
    return "/assets/" + file;
  },
);

async function asset(code: string, ext: "css" | "js") {
  const hash = createHash("sha256").update(code).digest("hex").slice(0, 10);
  const name = `demo-${hash}.${ext}`;
  await writeFile(root + "/" + name, code);
  return name;
}
const bundled = await build({
  entryPoints: ["demo/scene.js"],
  bundle: true,
  minify: true,
  write: false,
  format: "iife",
  target: "es2020",
  charset: "utf8",
});
const js = await asset(bundled.outputFiles[0].text, "js");
const css = await asset(
  (await transform(style, { loader: "css", minify: true })).code,
  "css",
);
await copyFile("demo/mark.svg", root + "/mark.svg");
await cp("demo/assets", root + "/assets", { recursive: true });
for (const lang of ["ru", "en"] as const) {
  await writeFile(
    root + (lang === "ru" ? "/" : "/en/") + "index.html",
    page(lang, css, js),
  );
}
