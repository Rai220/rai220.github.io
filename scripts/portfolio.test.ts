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

const base = "dist/public";

test("The two public pages have their own URL, language, metadata and share card", async () => {
  for (const lang of ["ru", "en"] as const) {
    const path = lang === "ru" ? "/" : "/en/";
    const html = await readFile(base + path + "index.html", "utf8");
    assert.ok(html.includes(`<html lang="${lang}">`));
    assert.ok(
      html.includes(`rel="canonical" href="https://krestnikov.org${path}"`),
    );
    assert.ok(!html.includes("noindex"));
    assert.ok(!html.includes('"/demo/'));
    assert.ok(html.includes("G-RY8EJ63KRL"));
    assert.ok(html.includes('type="application/ld+json"'));
    const cover = "/horizon-" + lang + ".jpg";
    assert.ok(html.includes("https://krestnikov.org" + cover));
    assert.ok((await readFile(base + cover)).length > 0);
    for (const id of [
      "impact",
      "content",
      "services",
      "projects",
      "contact",
      "research",
    ])
      assert.ok(html.includes('id="' + id + '"'), id);
    for (const link of [paper.url, paper.review, paper.arxiv, paper.talk]) {
      assert.ok(html.includes('href="' + link + '"'), link);
    }
    const preview = await readFile(
      base + "/demo" + path + "index.html",
      "utf8",
    );
    assert.ok(preview.includes('name="robots" content="noindex,nofollow"'));
    assert.ok(!preview.includes("googletagmanager"));
    assert.ok(
      preview.includes(`rel="canonical" href="https://krestnikov.org${path}"`),
    );
    assert.equal(
      preview.split("<body")[1].replaceAll('href="/demo/', 'href="/'),
      html.split("<body")[1],
    );
  }
});

test("All portfolio URLs serve the native scene and working static links", async () => {
  for (const path of ["/", "/en/", "/demo/", "/demo/en/"]) {
    const html = await readFile(base + path + "index.html", "utf8");
    assert.ok(html.includes(paper.title));
    assert.ok(html.includes('src="/assets/horizon.webp"'));
    assert.ok(html.includes('href="mailto:'));
    for (const { url } of portfolio.ru.projects)
      assert.ok(html.includes('href="' + url + '"'));
    const sources = Array.from(
      html.matchAll(/<script[^>]+src="([^"]+)"/g),
      (m) => m[1],
    );
    assert.equal(sources.length, 1);
    assert.match(sources[0], /^\/assets\/index-[\w-]+\.js$/);
    const script = await readFile(base + sources[0]);
    assert.ok(
      script.length < 10240,
      "Keep the native JS bundle under 10 KiB before compression",
    );
    for (const [, asset] of html.matchAll(
      /(?:href|src)="(\/[^"]+\.(?:svg|css|webp))"/g,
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
