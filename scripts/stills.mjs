/**
 * Regenerate the opening posters and no-WebGL illustrations with npm run dev running.
 * With Playwright and its Chromium installed, run node scripts/stills.mjs.
 * The demo route shares the page, omits analytics and exposes the fixed clock.
 */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const folder = "client/public/scenes";
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
// Render beyond the edges of the reference compositions in summit/picture.ts.
// The crop in style.css then follows the live lens at different aspect ratios.
async function poster(lang, tall) {
  const [width, height, sharp] = tall ? [640, 1070, 1.65] : [2020, 1500, 1];
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "no-preference" });
  const route = lang === "en" ? "/demo/en/" : "/demo/";
  await page.goto(`http://localhost:5000${route}?t=4.8&sharp=${sharp}`);
  await page.waitForSelector("html.live", { timeout: 75000 });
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
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await page.goto("http://localhost:5000/demo/?t=6&sharp=1.5");
  await page.waitForSelector("html.live", { timeout: 75000 });
  await page.evaluate(() => document.fonts.ready);
  const projects = await page.locator(".work").evaluateAll((items) => items.map((el) => el.id));
  // As in rail.ts, the fraction is where the middle of the frame crosses the element.
  const shots = [
    ["valley", "#gigachat4", 0.5],
    ["salt", "#research .copy", 0.35],
    ...projects.map((id) => [id, "#" + id, 0.5]),
    ["mosaic", "#media .copy", 0.14],
    ["cinema", "#best .copy", 0.06],
    ["camp", "#services", 0.4],
    ["lake", "#contact", 0.43],
  ];
  const frames = [];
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
      return shot.toDataURL("image/webp", project ? 0.7 : 0.74);
    }, { name, selector, fraction });
    frames.push([name, Buffer.from(url.split(",")[1], "base64")]);
  }
  await page.close();
  for (const lang of ["ru", "en"]) {
    for (const tall of [false, true]) frames.push(await poster(lang, tall));
  }
  // Writing a public asset may reload the dev server. Take every shot first.
  for (const [name, bytes] of frames) await writeFile(folder + "/" + name + ".webp", bytes);
} finally {
  await browser.close();
}
