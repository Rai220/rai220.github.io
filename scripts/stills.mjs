/**
 * Regenerate the opening posters and no-WebGL illustrations with npm run dev running.
 * With Playwright and its Chromium installed, run node scripts/stills.mjs.
 * The demo route shares the page, omits analytics and exposes the fixed clock.
 */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const folder = process.env.SCENES_DIR || "client/public/scenes";
const base = process.env.SITE_URL || "http://localhost:5000";
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--enable-unsafe-swiftshader"] });
// Render beyond the edges of the reference compositions in summit/picture.ts.
// The crop in stills.css then follows the live lens at different aspect ratios.
async function poster(lang, tall) {
  const [width, height, sharp] = tall ? [640, 1070, 1.65] : [2020, 1500, 1];
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "no-preference" });
  const route = lang === "en" ? "/demo/en/" : "/demo/";
  await page.goto(`${base}${route}?t=4.8&sharp=${sharp}#contact`);
  await page.waitForSelector("html.live", { timeout: 75000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const src = await page.evaluate((tall) => {
    const { engine, play } = window.world;
    engine.before.push((view) => {
      const x = innerWidth / 2 + (tall ? -1 : 200);
      const y = tall ? 300 : 395 + (innerHeight - 900) * 0.4;
      view.fov = 2 * Math.atan(innerHeight / (2 * (tall ? 840 : 1250))) * 180 / Math.PI;
      view.shift = [2 * x / innerWidth - 1, 1 - 2 * y / innerHeight];
    });
    play(1 / 60);
    return engine.canvas.toDataURL("image/webp", 0.83);
  }, tall);
  await page.close();
  return [`summit-${lang}${tall ? "-tall" : ""}`, Buffer.from(src.split(",")[1], "base64")];
}
// The waterline and the head of the climber stay at the same relative heights.
// The titles are HTML, so a single view serves both languages.
async function lake(tall) {
  const [width, height, sharp] = tall ? [460, 900, 2] : [1728, 972, 1];
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "no-preference" });
  await page.goto(`${base}/demo/?t=5.2&sharp=${sharp}`);
  await page.waitForSelector("html.live", { timeout: 75000 });
  const src = await page.evaluate(() => {
    const { play, engine } = window.world;
    play(1 / 60);
    return engine.canvas.toDataURL("image/webp", 0.84);
  });
  await page.close();
  return [tall ? "lake-tall" : "lake", Buffer.from(src.split(",")[1], "base64")];
}

// Messengers use a wider crop than the postcard. Render the live greeting
// at double resolution so the scarf's fringe survives the JPEG conversion.
async function share(lang) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "no-preference" });
  const route = lang === "en" ? "/demo/en/" : "/demo/";
  await page.goto(`${base}${route}?t=4.8&sharp=2#contact`);
  await page.waitForSelector("html.live", { timeout: 75000 });
  const src = await page.evaluate(() => {
    const { engine, play } = window.world;
    engine.before.push(() => { engine.veil[0] = 0; });
    play(1 / 60);
    const shot = document.createElement("canvas");
    shot.width = 1200;
    shot.height = 630;
    const ctx = shot.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(engine.canvas, 0, 0, shot.width, shot.height);
    return shot.toDataURL("image/jpeg", 0.92);
  });
  await page.close();
  return [`share-${lang}.jpg`, Buffer.from(src.split(",")[1], "base64")];
}
try {
  const frames = [await lake(false), await lake(true)];
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await page.goto(base + "/demo/?t=6&sharp=1.5");
  await page.waitForSelector("html.live", { timeout: 75000 });
  await page.evaluate(() => document.fonts.ready);
  const projects = await page.locator(".work").evaluateAll((items) => items.map((el) => el.id));
  // As in rail.ts, the fraction is where the middle of the frame crosses the element.
  const shots = [
    ["camp", "#services", 0.4],
    ["cinema", "#best .copy", 0.36],
    ["mosaic", "#media .copy", 0.24],
    ...projects.map((id) => [id, "#" + id, 0.5]),
    ["salt", "#research .copy", 0.35],
    ["valley", "#gigachat4", 0.5],
  ];
  for (const [name, selector, fraction] of shots) {
    const url = await page.evaluate(async ({ name, selector, fraction }) => {
      const { top, height } = document.querySelector(selector).getBoundingClientRect();
      scrollBy({ top: top + fraction * height - innerHeight / 2, behavior: "instant" });
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      // Sample the canvas in the drawing frame, before the browser discards its buffer.
      window.world.play(1 / 30, 6);
      const source = document.querySelector("#world canvas");
      const shot = document.createElement("canvas");
      // The sculptures occupy the right of the frame in the gallery.
      const project = name.startsWith("project-");
      shot.width = project ? 768 : 1360;
      shot.height = project ? 600 : 850;
      const ctx = shot.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      const width = source.height * shot.width / shot.height;
      ctx.drawImage(source, source.width - width, 0, width, source.height, 0, 0, shot.width, shot.height);
      const full = shot.toDataURL("image/webp", project ? 0.7 : 0.74);
      if (!project) return { full };
      // The project index only needs a small print of each sculpture.
      shot.width = 144;
      shot.height = 112;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, source.width - width, 0, width, source.height, 0, 0, shot.width, shot.height);
      return { full, thumb: shot.toDataURL("image/webp", 0.78) };
    }, { name, selector, fraction });
    frames.push([name, Buffer.from(url.full.split(",")[1], "base64")]);
    if (url.thumb) frames.push([`${name}-small`, Buffer.from(url.thumb.split(",")[1], "base64")]);
  }
  await page.close();
  const covers = [];
  for (const lang of ["ru", "en"]) {
    for (const tall of [false, true]) frames.push(await poster(lang, tall));
    covers.push(await share(lang));
  }
  // Writing a public asset may reload the dev server. Take every shot first.
  for (const [name, bytes] of frames) await writeFile(folder + "/" + name + ".webp", bytes);
  for (const [name, bytes] of covers) await writeFile(join(dirname(folder), name), bytes);
} finally {
  await browser.close();
}
