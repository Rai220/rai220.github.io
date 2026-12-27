import assert from "node:assert/strict";
import { Rail } from "../client/src/world/rail";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { decode, Decoder } from "../client/src/world/codec";
import { MAP, transfer, UNIT } from "../client/src/world/mosaic-format";
import { Pace } from "../client/src/world/pace";
import { CAMP, CRAG, FLAT, LAKE, PLAZA } from "../client/src/world/places";
import { B, scarfWidth, TAIL } from "../client/src/world/body";
import type { Cast } from "../client/src/world/cast";
import { add, apply, invert, mat4, smooth, type M4, type V3 } from "../client/src/world/math";
import { Robot } from "../client/src/world/robot";
import { Shape } from "../client/src/world/shape";
import { EYE } from "../client/src/world/summit/picture";
import { crown, FRIEZE, PANEL, SMALTS, within } from "../client/src/world/wall";
import { unpack } from "../client/src/world/summit/mesh";
import { counted, downloads, paper, portfolio, scores } from "../shared/portfolio";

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

test("Every early idea has a dated source and came before what proved it", () => {
  const day = (date: string) => Date.parse(date.split(".").reverse().join("-"));
  for (const lang of ["ru", "en"] as const)
    for (const { said, came } of portfolio[lang].forecasts) {
      for (const side of [said, came]) {
        if (!side) continue;
        assert.ok(side.text.trim());
        assert.equal(new URL(side.url).protocol, "https:");
        assert.ok(day(side.date) > 0, side.date);
      }
      if (came) assert.ok(day(said.date) < day(came.date), said.text);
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

const PAGES = ["/", "/en/", "/demo/", "/demo/en/"];
const asset = (path: string) => readFile(base + path);
const kib = (bytes: Buffer) => bytes.length / 1024;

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
    const cover = "/share-" + lang + ".jpg";
    assert.ok(html.includes("https://krestnikov.org" + cover));
    assert.ok(kib(await asset(cover)) < 300, "Messengers skip heavy covers");
    // Anchors that were shared before the redesign keep working.
    for (const id of [
      "about",
      "impact",
      "content",
      "services",
      "projects",
      "contact",
      "research",
      "media",
    ])
      assert.ok(html.includes('id="' + id + '"'), id);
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

test("Every page is complete before any script runs", async () => {
  for (const path of PAGES) {
    const html = await readFile(base + path + "index.html", "utf8");
    const catalog = portfolio[path.endsWith("/en/") ? "en" : "ru"];
    // Lines hold short words and names together with spaces and hyphens that do not break.
    const text = html.replaceAll("&quot;", '"').replaceAll("&amp;", "&").replaceAll("\u00a0", " ").replaceAll("\u2060", "");
    assert.ok(html.includes('href="mailto:'));
    for (const link of [paper.url, paper.review, paper.arxiv, paper.talk])
      assert.ok(html.includes('href="' + link + '"'), link);
    for (const item of [
      ...catalog.projects,
      ...catalog.articles,
      ...catalog.videos,
      ...catalog.posts,
    ]) {
      assert.ok(html.includes('href="' + item.url + '"'), item.url);
      assert.ok(text.includes(item.title), item.title);
    }
    assert.equal(html.match(/data-work="/g)?.length, catalog.projects.length);
    // The stacks of stones in the valley are built from these rows.
    assert.equal(html.match(/data-after="/g)?.length, scores.length);
    assert.ok(text.includes((Math.round(downloads.total / 1e5) / 10).toLocaleString(path.endsWith("/en/") ? "en" : "ru")));
    const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);
    assert.equal(ids.length, new Set(ids).size);
    for (const [, id] of html.matchAll(/(?:href="#|aria-controls=")([^"]+)"/g))
      assert.ok(ids.includes(id), id);
  }
});

test("The school story and campfire conversation work in both languages without scripts", async () => {
  for (const path of PAGES) {
    const html = (await readFile(base + path + "index.html", "utf8")).replaceAll("\u00a0", " ").replaceAll("\u2060", "");
    const grade = path.endsWith("/en/") ? "seventh grade" : "седьмом классе";
    const intro = html.match(/<div class="intro">[^]*?<div class="actions">/)?.[0];
    assert.ok(intro?.includes(grade));
    const camp = html.match(/<section id="about"[^]*?<\/section>/)?.[0] ?? "";
    assert.ok(camp.includes(grade));
    const answers = [...camp.matchAll(/<details><summary>([^]*?)<\/summary><p>([^]*?)<\/p><\/details>/g)];
    assert.equal(answers.length, 3);
    for (const [, question, answer] of answers) {
      assert.match(question, /\?$/);
      assert.match(answer, /<a href="https:\/\//);
    }
    assert.match(html, /id="coach"[^]*?2019–2021 · The Coach/);
    assert.ok(html.includes('href="https://habr.com/ru/specials/728404/"'));
  }
});

test("Local assets exist and the page stays light", async () => {
  const html = await readFile(base + "/index.html", "utf8");
  for (const [, file] of html.matchAll(
    /(?:href|src)="(\/[^"]+\.(?:svg|css|woff2|webp))"/g,
  ))
    assert.ok((await asset(file)).length > 0, file);
  const [, css] = html.match(/href="(\/assets\/[^"]+\.css)"/)!;
  const fonts = Array.from(
    (await asset(css)).toString().matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g),
    (match) => match[1],
  );
  assert.ok(fonts.length > 0);
  for (const font of fonts)
    assert.equal((await asset(font)).toString("ascii", 0, 4), "wOF2", font);

  const scripts = Array.from(
    html.matchAll(/<script[^>]+src="([^"]+)"/g),
    (m) => m[1],
  );
  assert.equal(scripts.length, 1);
  assert.ok(kib(await asset(scripts[0])) < 16, "The first script stays tiny");
  // The world loads after the first paint. All of it together must stay below 1.2 MB.
  const files = await readdir(base + "/assets");
  let total = 0;
  for (const file of files) total += kib(await asset("/assets/" + file));
  assert.ok(total < 1200, `Assets weigh ${Math.round(total)} KiB`);
});

test("The ascent starts at the lake and ends on the summit in both languages", async () => {
  const still = async (name: string) => {
    const data = await asset("/scenes/" + name + ".webp");
    assert.equal(data.toString("ascii", 8, 12), "WEBP", name);
    return kib(data);
  };
  for (const path of PAGES) {
    const html = await readFile(base + path + "index.html", "utf8");
    const poster = html.match(/<picture id="poster">[^]*?<\/picture>/)?.[0];
    assert.ok(poster?.includes('srcset="/scenes/lake-tall.webp"'));
    assert.ok(poster?.includes('src="/scenes/lake.webp"'));
    assert.ok(poster?.includes('fetchpriority="high"'));
    const journey = Array.from(html.matchAll(/class="(?:hero )?scene"[^>]*data-scene="([^"]+)"/g), m => m[1]);
    assert.deepEqual(journey, ["lake", "camp", "camp", "cinema", "monument", "dunes", "flat", "valley", "summit"]);
    const stops = ["about", "services", "best", "media", "projects", "research", "career", "contact"];
    const menu = html.match(/<nav id="nav">[^]*?<\/nav>/)?.[0] ?? "";
    assert.deepEqual(Array.from(menu.matchAll(/href="#([^"]+)"/g), m => m[1]), stops);
    let previous = -1;
    for (const id of [...stops.slice(0, -1), "cubic", "coach", "sdk", "gigachat4", "contact"]) {
      const here = html.indexOf('id="' + id + '"');
      assert.ok(here > previous, id + " is missing or out of order");
      previous = here;
    }
    assert.match(html, /<footer [^>]*id="contact" data-scene="summit">/);
    assert.ok(html.includes(path.endsWith("/en/") ? "Start the climb" : "Начать подъём"));
  }
  assert.ok(await still("lake") < 160);
  assert.ok(await still("lake-tall") < 130);
  for (const lang of ["ru", "en"]) {
    assert.ok(await still("summit-" + lang) < 160);
    assert.ok(await still("summit-" + lang + "-tall") < 100);
  }
  const names = ["valley", "salt", "mosaic", "cinema", "camp", ...portfolio.ru.projects.map(({ id }) => "project-" + id)];
  const sizes = await Promise.all(names.map(still));
  assert.ok(sizes.reduce((sum, size) => sum + size, 0) < 500);
});

test("The experiment shows the figures of the paper", async () => {
  // Table 1 of arXiv 2603.11749v4: share of probability on the correct completion.
  const source = await readFile("client/src/main.ts", "utf8");
  assert.match(source, /random: \[18\.6, 31\.6, 44\.1, 59(?:\.0)?\]/);
  assert.match(source, /coherent: \[43\.5, 45\.8, 46\.4, 48\.8\]/);
});

test("The shipped terrain decodes to the world the scenes were built for", async () => {
  const land = decode(await readFile("client/src/world/terrain.bin"), 512, 1024);
  const at = (x: number, z: number) =>
    land[Math.floor((256 - z) / 2) * 512 + Math.floor((x + 512) / 2)];
  assert.ok(Math.abs(at(FLAT[0], FLAT[2]) - FLAT[1]) < 0.05, "The flat is level");
  assert.ok(Math.abs(at(PLAZA[0], PLAZA[2]) - PLAZA[1]) < 0.1, "The plaza is level");
  assert.ok(at(LAKE[0], LAKE[2]) < LAKE[1] - 3, "The lake has a bed");
  assert.ok(at(CAMP[0], CAMP[2]) > LAKE[1] + 1, "The camp is dry");
});

test("The mosaic unpacks into tiles that lie on the wall", async () => {
  const { corners, smalt } = transfer(new Decoder(await readFile("client/src/world/mosaic.bin")));
  assert.ok(smalt.length > 9000 && smalt.length < 14000, smalt.length + " tiles");
  smalt.forEach((colour, i) => {
    const c = corners.subarray(i * 8, i * 8 + 8),
      u = (c[0] + c[2] + c[4] + c[6]) / 4 / UNIT + MAP.left,
      v = (c[1] + c[3] + c[5] + c[7]) / 4 / UNIT + MAP.foot;
    assert.ok(SMALTS[colour]);
    assert.ok(within(PANEL, u, v) || within(FRIEZE, u, v) || crown(u, v, 0.02), `Tile ${i} at ${u}, ${v}`);
  });
});

test("The best of the year is of one year, in order, and every video has a still for the cinema", async () => {
  const year = counted.slice(-4);
  for (const lang of ["ru", "en"] as const)
    for (const list of [portfolio[lang].videos, portfolio[lang].posts]) {
      list.forEach(({ views, date }, i) => {
        assert.equal(date.slice(-4), year);
        assert.ok(!i || views <= list[i - 1].views, "The most viewed comes first");
      });
    }
  for (const { url } of portfolio.ru.videos) {
    const still = await readFile("client/src/world/cinema/stills" + new URL(url).pathname + ".webp");
    assert.ok(still.length < 28000, url);
  }
});

test("Boots and staff of the wanderer rest on the shipped crag", async () => {
  const folder = "client/src/world/summit/",
    { origin, step, boots, staff } = JSON.parse(await readFile(folder + "crag.json", "utf8")),
    { grid, index } = unpack(await readFile(folder + "crag.bin"), 3);
  const corner = (i: number) => [0, 1, 2].map((k) => origin[k] + grid[i * 3 + k] * step);
  // Highest point of the rock above a place on the plan.
  const ground = (x: number, z: number) => {
    let top = -Infinity;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [corner(index[i]), corner(index[i + 1]), corner(index[i + 2])],
        d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]),
        u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
        v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
    }
    return top;
  };
  for (const [x, y, z] of [...boots, staff]) {
    const gap = y - ground(x, z);
    assert.ok(Math.abs(gap) < 0.015, `${(gap * 100).toFixed(1)} cm between him and the rock`);
  }
});

test("Both scarf edges clear the helmet through a summit greeting, a turn and a resize", async () => {
  // Capture exactly the transforms sent to the vertex shader. No WebGL context needed.
  const bones: M4[] = [],
    cast = {
      reserve: () => 0,
      add: () => ({ actors: new Float32Array(4) }),
      set: (index: number, m: M4) => (bones[index] = m.slice()),
    } as unknown as Cast,
    robot = new Robot(cast, new Shape(), null),
    rock = JSON.parse(await readFile("client/src/world/summit/crag.json", "utf8")),
    staff = add(CRAG, rock.staff),
    foot = (k: number) => ({ at: add(add(CRAG, rock.boots[k]), [0, 0.085, 0]), yaw: rock.boots[k][3], pitch: 0, down: 1 });
  let time = 0;
  for (let frame = 0; frame < 360; frame++) {
    const dt = frame === 0 ? 0 : frame % 3 === 0 ? 1 / 144 : 1 / 30;
    time += dt;
    const wave = frame % 180 < 85 ? 1 : 0,
      look = wave ? EYE : add(CRAG, [16 * Math.sin(time * 4), 1.88 + 7 * Math.cos(time * 5), -26]),
      shift = 0.006 * Math.sin(time * 0.43),
      wind: V3 = [-3.3 + 0.5 * Math.sin(time * 0.6), 0.23 + 0.24 * Math.sin(time * 0.9 + 1), -0.7];
    robot.solve({
      root: [CRAG[0] + 0.02 + shift, 0, CRAG[2] - 0.02], yaw: 0.24, feet: [foot(0), foot(1)],
      hips: 0.968, sway: 0.03 + shift, lean: 0.045, look, wave, scarf: frame >= 120 && frame < 280 ? 0.63 : 1,
      hands: [null, add(staff, [-0.03, 1.12, 0.04])], staff,
    }, wind, time, dt);

    const local = invert(mat4(), bones[B.Head]);
    for (const tail of [0, 1]) for (let i = 0; i < TAIL; i++) {
      const m = bones[B.Scarf + tail * TAIL + i],
        t = i / (TAIL - 1),
        half = scarfWidth(tail, t) / 2,
        // Enclose the range of creases in weave(), including the gathered part.
        fold = Math.hypot(m[4], m[5], m[6]) * (0.027 * (1 - smooth(0, 0.42, t)) + 0.102 * smooth(0, 0.3, t));
      for (const edge of [-half, 0, half]) for (const ripple of [-fold, fold]) {
        const [x, y, z] = apply(local, apply(m, [ripple, edge, 0]));
        assert.ok(Math.abs(x) > 0.182 || y < 0.034 || y > 0.315 || z < -0.14 || z > 0.184,
          `A scarf fold entered the head at frame ${frame}, tail ${tail}, point ${i}`);
      }
    }
  }
});

/** A display that shows a finished picture at its next beat, and a machine that needs `cost` milliseconds for one. */
function watch(hz: number, cost: (sharp: number, second: number) => number, seconds: number) {
  const pace = new Pace(2, 1.25, 0.55),
    tick = 1000 / hz,
    changes: { at: number; sharp: number }[] = [];
  let ready = 0,
    shown = 0,
    late = 0,
    pictures = 0;
  pace.idle(Array(20).fill(tick / 1000));
  while (shown < seconds * 1000) {
    ready = Math.max(ready, shown - tick) + cost(pace.sharp, shown / 1000);
    const at = Math.max(shown + tick, Math.ceil(ready / tick - 0.01) * tick);
    if (shown > 3000) {
      pictures++;
      if (at - shown > 17.5) late++;
    }
    if (pace.frame((at - shown) / 1000)) changes.push({ at: at / 1000, sharp: pace.sharp });
    shown = at;
  }
  return { changes, sharp: pace.sharp, late: late / pictures };
}

test("The sharpness finds its level within seconds and stays there", () => {
  for (const hz of [60, 120]) {
    const weak = watch(hz, (s) => 4 + 14 * s * s, 15);
    assert.ok(weak.late < 0.09, `${hz} Hz: ${Math.round(weak.late * 100)} % of the pictures come late`);
    assert.ok(weak.sharp > 0.85, `${hz} Hz: ${weak.sharp}`);
    const settled = weak.changes.filter(({ at }) => at > 3);
    assert.ok(settled.every(({ sharp }) => Math.abs(sharp / weak.sharp - 1) < 0.05), `${hz} Hz: it breathes`);
    assert.equal(watch(hz, (s) => 3 + 2 * s * s, 40).sharp, 2, "A strong machine gets everything");
  }
  // Something else sets the rhythm: fewer pixels would only blur the picture.
  assert.ok(watch(60, () => 30, 20).sharp >= 1.25);
  // One hiccup every other second is nobody's fault.
  let last = 0;
  const hiccups = watch(60, (_, t) => (t - last > 2 ? ((last = t), 80) : 6), 30);
  assert.ok(hiccups.changes.every(({ sharp }) => sharp > 1.25));
});

test("The guide and summit postcard open on demand and every thumbnail leads to its own sculpture", async () => {
  const map = await asset("/scenes/atlas.webp");
  assert.equal(map.toString("ascii", 8, 12), "WEBP");
  assert.ok(kib(map) < 260);
  for (const path of PAGES) {
    const html = await readFile(base + path + "index.html", "utf8");
    assert.match(html, /id="menu"[^>]*aria-haspopup="dialog"/);
    assert.match(html, /id="meter"[^>]*aria-haspopup="dialog"/);
    assert.match(html, /id="contact"[^]*?id="postcard"[^>]*aria-haspopup="dialog"/);
    assert.ok(!html.includes("atlas.webp"));
    const gallery = html.match(/class="strip"[^]*?<\/div>/)?.[0] ?? "";
    const ids = portfolio.ru.projects.map(project => "project-" + project.id);
    assert.deepEqual(Array.from(gallery.matchAll(/href="#([^"]+)"/g), m => m[1]), ids);
    let size = 0;
    for (const id of ids) {
      const src = "/scenes/" + id + "-small.webp";
      assert.ok(gallery.includes('src="' + src + '"'));
      const thumb = await asset(src);
      assert.equal(thumb.toString("ascii", 8, 12), "WEBP");
      size += kib(thumb);
    }
    assert.ok(size < 30);
  }
});

test("The camera crosses north along the shorter arc in either direction", () => {
  for (const [from, to] of [[289, 9], [9, 289]]) {
    const rail = new Rail(() => [from, to].map((yaw, i) => ({
      at: ["#bend", i], eye: [0, 0, 0], yaw, pitch: 0, fov: 45, mood: 2
    })));
    rail.measure(([, fraction]) => fraction);
    const [x, , z] = rail.at(.5).view.at;
    const angle = Math.atan2(x, -z) * 180 / Math.PI;
    assert.ok(Math.abs(angle + 31) < .001, String(angle));
  }
});
