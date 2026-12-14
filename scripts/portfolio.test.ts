import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { paper, portfolio } from "../shared/portfolio";

test("Russian and English catalogs point to the same resources", () => {
  for (const key of ["projects", "articles", "videos", "posts"] as const) {
    const ru = portfolio.ru[key];
    const en = portfolio.en[key];
    assert.deepEqual(
      ru.map((item) => item.url),
      en.map((item) => item.url),
    );
    assert.equal(new Set(ru.map((item) => item.id)).size, ru.length);
    for (const item of [...ru, ...en]) {
      assert.ok(item.title.trim());
      assert.equal(new URL(item.url).protocol, "https:");
    }
  }
});

test("GitHub Pages ships the same content as the Express API", async () => {
  for (const lang of ["ru", "en"] as const) {
    for (const [name, items] of Object.entries(portfolio[lang])) {
      const path =
        "dist/public/api/" + name + (lang === "en" ? ".en" : "") + ".json";
      assert.deepEqual(JSON.parse(await readFile(path, "utf8")), items);
    }
  }
});

test("Static HTML contains the research links and all navigation targets", async () => {
  const html = await readFile("dist/public/index.html", "utf8");
  for (const link of [paper.url, paper.review, paper.arxiv, paper.talk]) {
    assert.ok(html.includes('href="' + link + '"'), link);
  }
  assert.ok(html.includes(paper.title));
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
});
