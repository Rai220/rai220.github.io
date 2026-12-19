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

test("Demo is isolated, self-contained and usable before its script loads", async () => {
  const base = "dist/public";
  const home = await readFile(base + "/index.html", "utf8");
  assert.ok(!home.includes('"/demo/'));
  for (const path of ["/demo/", "/demo/en/"]) {
    const html = await readFile(base + path + "index.html", "utf8");
    assert.ok(html.includes('name="robots" content="noindex,nofollow"'));
    assert.ok(html.includes(paper.title));
    assert.ok(html.includes('href="' + paper.url + '"'));
    assert.ok(html.includes('src="/demo/assets/horizon.webp"'));
    assert.ok(html.includes('href="mailto:'));
    for (const { url } of portfolio.ru.projects)
      assert.ok(html.includes('href="' + url + '"'));
    const sources = Array.from(
      html.matchAll(/<script[^>]+src="([^"]+)"/g),
      (m) => m[1],
    );
    assert.equal(sources.length, 1);
    assert.match(sources[0], /^\/demo\/demo-[0-9a-f]+\.js$/);
    const script = await readFile(base + sources[0]);
    assert.ok(
      script.length < 10240,
      "Keep the native JS bundle under 10 KiB before compression",
    );
    for (const [, asset] of html.matchAll(
      /(?:href|src)="(\/demo\/[^"]+\.(?:svg|css|webp))"/g,
    )) {
      const contents = await readFile(base + asset);
      assert.ok(contents.length > 0, asset);
      if (asset.endsWith(".css")) {
        const fonts = Array.from(
          contents.toString().matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g),
          (match) => match[1],
        );
        assert.ok(fonts.length > 0);
        for (const font of fonts) {
          assert.ok(font.startsWith("/"), font);
          assert.equal(
            (await readFile(base + font)).toString("ascii", 0, 4),
            "wOF2",
            font,
          );
        }
      }
    }
    const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);
    assert.equal(ids.length, new Set(ids).size);
    for (const [, id] of html.matchAll(/(?:href="#|aria-controls=")([^"]+)"/g))
      assert.ok(ids.includes(id), id);
  }
});
