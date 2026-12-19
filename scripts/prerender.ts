import { readFile, writeFile, mkdir } from "node:fs/promises";
import { build } from "esbuild";
import { page } from "../client/page";

const root = "dist/public";
const shell = await readFile(root + "/index.html", "utf8");
const { outputFiles } = await build({
  entryPoints: ["client/src/analytics.ts"],
  minify: true,
  format: "iife",
  target: "es2020",
  write: false,
});

for (const path of ["/", "/en/", "/demo/", "/demo/en/"]) {
  await mkdir(root + path, { recursive: true });
  await writeFile(
    root + path + "index.html",
    page(shell, path, outputFiles[0].text),
  );
}
