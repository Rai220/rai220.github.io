import type { World } from "./world";

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const all = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
const root = document.documentElement;
root.classList.add("js");
const english = root.lang === "en";
let world: World | null = null;
const poster = $<HTMLImageElement>("#poster img");
const checkPoster = () => root.classList.toggle("missing", !poster.naturalWidth);
if (poster.complete) checkPoster();
poster.onload = poster.onerror = checkPoster;

// Header: menu, language link that keeps the reader's place, current section.
const menu = $<HTMLButtonElement>("#menu"),
  language = $<HTMLAnchorElement>(".language");
const stops = all(".scene, .mark, .work");
/** The other language opens where the reader is, in this tab or in a new one. */
const follow = () => {
  const here = stops.filter((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return top < innerHeight / 2 && bottom > innerHeight / 2;
  });
  language.hash = here.pop()?.id ?? "";
};
for (const when of ["pointerdown", "click"]) language.addEventListener(when, follow);
// Load the illustrated guide only when it is opened. The ordinary links
// remain in the document, including when a deployment interrupts a request.
const meter = $<HTMLButtonElement>("#meter");
async function guide() {
  if (menu.getAttribute("aria-expanded") === "true") return;
  menu.setAttribute("aria-expanded", "true");
  try {
    const { atlas } = await import("./atlas");
    await atlas(links, english);
  } catch (error) {
    console.warn(error);
    root.classList.add("plain-nav");
    links[0].focus();
  } finally {
    menu.setAttribute("aria-expanded", "false");
  }
}
menu.onclick = meter.onclick = guide;

const card = $<HTMLButtonElement>("#postcard");
card.onclick = async () => {
  if (card.hasAttribute("aria-busy")) return;
  card.setAttribute("aria-busy", "true");
  try {
    const { postcard } = await import("./postcard");
    postcard(english);
  } catch (error) {
    console.warn(error);
    // A full-size still is also a souvenir when the editor cannot load.
    location.assign("/scenes/summit-" + (english ? "en" : "ru") + ".webp");
  } finally {
    card.removeAttribute("aria-busy");
  }
};

// The route profile rises from the waterline to the summit.
const scenes = all(".scene"),
  links = all<HTMLAnchorElement>("#nav a"),
  altitude = $("#meter b"),
  run = $<SVGPathElement>("#meter .run"),
  dot = $<SVGCircleElement>("#meter circle"),
  intro = $(".intro"),
  afield = all("#projects > .copy, .work"),
  picks = all(".strip a");
// Phones tint their status bar with the sky of the current place.
const theme = $<HTMLMetaElement>('meta[name="theme-color"]'),
  /** Sky at the upper edge of the picture, on wide and on upright screens. */
  SKY: Record<string, string> = {
    summit: "#1c5c68",
    valley: "#94cbd0",
    flat: "#a4d5e4",
    dunes: "#7a5570",
    monument: "#37305f",
    cinema: "#1f2850",
    camp: "#0c2239",
    lake: "#071429",
  },
  TALL: Record<string, string> = {
    summit: "#91938c",
    valley: "#b4cfd5",
    flat: "#dbe2e5",
    dunes: "#e2a49b",
    monument: "#7a416e",
    cinema: "#2c3560",
    camp: "#21323f",
    lake: "#172f48",
  };
// Ground elevations in metres. Connect the landmarks in the document, rather
// than tracking the camera, which also circles high above the exhibits.
const trail = [
  [".hero", 0, 0], ["#about", 0, 1], ["#services", 0.7, 2], ["#best", 0.2, 12],
  ["#media", 0.2, 25], ["#projects", 0, 31], ["#projects", 0.87, 32],
  ["#research", 0.08, 45], [".play", 0.56, 46], ["#edge", 0, 100],
  ["#cubic", 0.25, 125], ["#coach", 0.25, 126], ["#sdk", 0.25, 127], ["#gigachat4", 0.25, 130],
  ["#contact", 0, 135], ["#contact", 0.13, 151], ["#contact", 0.35, 189],
] as const;
const path = trail.map(([selector, part, height], i) => ({
  el: $(selector), part, height, at: 0, x: 2 + i * (156 / (trail.length - 1)), y: 41 - height / 5, distance: 0,
}));
const measureProfile = () => {
  let total = 0;
  path.forEach((p, i) => {
    const r = p.el.getBoundingClientRect(), prev = path[i - 1];
    p.at = r.top + scrollY + r.height * p.part;
    if (i) total += Math.hypot(p.x - prev.x, p.y - prev.y);
    p.distance = total;
  });
  const d = "M" + path.map((p) => [p.x, p.y].join()).join("L");
  for (const line of [run, $("#meter .track")]) line.setAttribute("d", d);
};
function ascend() {
  // A still page is shorter and can reach the end before the last flight marker.
  const position = scrollY + innerHeight >= root.scrollHeight - 1 ? path[path.length - 1].at : scrollY;
  let i = 1;
  while (i < path.length - 1 && path[i].at < position) i++;
  const a = path[Math.max(0, i-1)], b = path[i];
  const t = Math.max(0, Math.min(1, (position - a.at) / (b.at - a.at || 1)));
  const blend = (v: number, w: number) => v + (w - v) * t;
  dot.setAttribute("cx", String(blend(a.x, b.x)));
  dot.setAttribute("cy", String(blend(a.y, b.y)));
  run.style.strokeDasharray = blend(a.distance, b.distance) + " 300";
  altitude.textContent = Math.round(blend(a.height, b.height)).toString();
}
let pending = 0,
  before = scrollY;
function place() {
  pending = 0;
  if (Math.abs(scrollY - before) > 6) {
    root.classList.toggle("down", scrollY > before && scrollY > innerHeight * 0.4);
    before = scrollY;
  }
  root.classList.toggle("moved", scrollY > innerHeight * 0.3);
  ascend();
  const here = root.classList.contains("flat") ? 1 : Math.max(0, Math.min(1, 1.5 - (scrollY / innerHeight) * 5.5));
  intro.parentElement!.style.setProperty("--here", String(here));
  intro.style.pointerEvents = here ? "" : "none";
  // Words over the dunes are there while the picture keeps a calm place for them: in the shade at the bottom,
  // on wide screens beside the work. Before they would cross sails, stone or bright sand they are gone.
  const tall = innerWidth / innerHeight < 0.85,
    rest = innerHeight - parseFloat(getComputedStyle(afield[0]).paddingBottom);
  let currentWork = -1;
  afield.forEach((el, i) => {
    if (i) {
      const {top,bottom} = el.getBoundingClientRect();
      if (top <= innerHeight * .5 && bottom > innerHeight * .5) currentWork = i - 1;
    }
    const low = el.lastElementChild!.getBoundingClientRect().bottom,
      top = el.firstElementChild!.getBoundingClientRect().top,
      // The first of them is solid where a link leaves it, whatever the size of the window.
      here = !i ? 1 - (rest - low) / innerHeight / 0.12 : 9 * (tall ? top / innerHeight - 0.36 : 0.29 - Math.abs((top + low) / 2 / innerHeight - 0.38));
    el.style.setProperty("--here", Math.max(0, Math.min(1, here)).toFixed(2));
    // What cannot be seen must not catch a click that was meant for the picture.
    el.style.pointerEvents = here > 0.05 || !root.classList.contains("live") ? "" : "none";
  });
  picks.forEach((a, i) => {
    if (currentWork === i) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  });
  let current = scenes[0];
  for (const s of scenes) if (s.getBoundingClientRect().top < innerHeight * 0.45) current = s;
  const place = current.dataset.scene!,
    dark = /valley|flat/.test(place);
  document.body.dataset.tone = dark ? "dark" : "light";
  theme.content = (innerWidth / innerHeight < 0.85 ? TALL : SKY)[place];
  for (const el of [$("header"), $("#meter")]) el.dataset.scene = place;
  for (const a of links) {
    if (a.hash === "#" + current.id) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  }
}
const queue = () => (pending ||= requestAnimationFrame(place));
addEventListener("scroll", queue, { passive: true });
addEventListener("resize", queue);
new ResizeObserver(() => {
  measureProfile();
  queue();
}).observe(document.body);
measureProfile();
place();

// Headings arrive squeezed and stretch to full width. Their final lines are worked out
// first, so the text below never moves while they do.
const headings = all("h2"),
  calm = matchMedia("(prefers-reduced-motion: reduce)");
function compress(h: HTMLElement) {
  // Spaces that do not break stay inside their word.
  const text = h.textContent!.trim().replace(/[ \n]+/g, " "),
    range = document.createRange(),
    lines: string[] = [];
  h.textContent = text;
  h.classList.add("seen");
  h.style.transition = "none";
  let top = NaN;
  for (const { 0: word, index } of text.matchAll(/[^ ]+/g)) {
    range.setStart(h.firstChild!, index);
    range.setEnd(h.firstChild!, index + word.length);
    const y = range.getBoundingClientRect().top;
    if (Math.abs(y - top) < 4) lines[lines.length - 1] += " " + word;
    else lines.push(word);
    top = y;
  }
  h.replaceChildren(
    ...lines.flatMap((line, i) => {
      const span = document.createElement("span");
      span.className = "line";
      span.textContent = line;
      return i ? [" ", span] : [span];
    }),
  );
  h.classList.remove("seen");
  void h.offsetWidth;
  h.style.transition = "";
}
const seen = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries)
      if (isIntersecting) {
        target.classList.add("seen");
        seen.unobserve(target);
        // Back to plain text once it has arrived, so it can wrap freely again.
        setTimeout(() => (target.textContent = target.textContent), 1300);
      }
  },
  { rootMargin: "0px 0px -12% 0px" },
);
if (calm.matches) for (const h of headings) h.classList.add("seen");
else
  document.fonts.ready.then(() => {
    for (const h of headings) {
      if (h.getBoundingClientRect().top > 0) compress(h);
      seen.observe(h);
    }
  });
let width = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === width || calm.matches) return;
  width = innerWidth;
  for (const h of headings) if (!h.classList.contains("seen")) compress(h);
});

// Table 1 of the paper: share of probability on the correct answer, per cent.
const TABLE = { random: [18.6, 31.6, 44.1, 59.0], coherent: [43.5, 45.8, 46.4, 48.8] };
const SIZES = ["3.5M", "12M", "26M", "86M"];
type Errors = keyof typeof TABLE;
let errors: Errors = "random",
  shown = 59;
const slider = $<HTMLInputElement>(".size input"),
  share = $<HTMLOutputElement>("#share"),
  { rivals, verdicts } = JSON.parse($("#findings").textContent!) as { rivals: Record<Errors, string>; verdicts: Record<"most" | "less" | "even", string> };
function experiment() {
  const size = slider.valueAsNumber,
    to = TABLE[errors][size],
    from = shown,
    began = performance.now();
  slider.setAttribute("aria-valuetext", english ? SIZES[size] : SIZES[size].replace(".", ","));
  for (const b of all(".errors button")) b.setAttribute("aria-pressed", String(b.dataset.errors === errors));
  $("#who").textContent = rivals[errors];
  $("#right").textContent = String(Math.round(to));
  $("#wrong").textContent = String(100 - Math.round(to));
  $("#verdict").textContent = verdicts[errors === "coherent" ? "even" : to > 50 ? "most" : "less"];
  world?.experiment(errors, size, to);
  const count = (now: number) => {
    const t = calm.matches ? 1 : Math.min(1, Math.max(0, (now - began) / 900)),
      v = from + (to - from) * (1 - (1 - t) ** 3);
    if (TABLE[errors][slider.valueAsNumber] !== to) return;
    shown = v;
    share.textContent = english ? v.toFixed(1) + "%" : v.toFixed(1).replace(".", ",") + "%";
    if (t < 1) requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
}
for (const b of all<HTMLButtonElement>(".errors button"))
  b.onclick = () => {
    errors = b.dataset.errors as Errors;
    experiment();
  };
slider.oninput = experiment;

// Pointing at a project stirs the work that stands for it.
all<HTMLElement>(".work").forEach((el, i) => {
  el.addEventListener("pointerenter", () => world?.hover(i));
  el.addEventListener("focusin", () => world?.hover(i));
});
// The mosaic shows a sign for the row the reader points at, and its own picture when he points at none.
const signed = all<HTMLElement>("[data-sign]"),
  screen = (row?: HTMLElement | null) => world?.screen(row?.textContent ?? "", row?.dataset.sign ?? "");
for (const row of signed) {
  row.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && screen(row));
  row.addEventListener("focusin", () => screen(row));
}
for (const list of all(".list, .pairs")) {
  list.addEventListener("pointerleave", () => screen());
  list.addEventListener("focusout", () => screen());
}
// The cinema shows the best of the year one after another, or whatever the reader points at.
const hits = all<HTMLAnchorElement>(".hit");
let playing: HTMLElement | undefined,
  held = false,
  since = 0;
function film(row: HTMLElement) {
  since = performance.now();
  if (row === playing) return;
  playing?.classList.remove("on");
  (playing = row).classList.add("on");
  const [views, title, note] = [...row.children].map((el) => el.textContent!);
  world?.film({ still: row.dataset.still!, title, note: views + ", " + note, order: [...row.closest("ol")!.children].indexOf(row.parentElement!) });
}
/** Most of it can be read right now. */
const visible = (el: Element) => {
  const { top, bottom } = el.getBoundingClientRect(),
    middle = (top + bottom) / 2 / innerHeight;
  return middle > 0.1 && middle < 0.92;
};
for (const row of hits) {
  const hold = (e: Event) => {
    if ((e as PointerEvent).pointerType === "touch") return;
    held = true;
    film(row);
  };
  row.addEventListener("pointerenter", hold);
  row.addEventListener("focusin", hold);
  for (const end of ["pointerleave", "focusout"]) row.addEventListener(end, () => (held = false));
}
// Fingers cannot hover: there the picture belongs to the row that passes through the middle of the text.
// On upright screens it fills the upper half, so words fade out before they would cross it.
const touch = matchMedia("(hover: none)"),
  upright = matchMedia("(max-aspect-ratio: 17/20)"),
  /** Words, and the height at which they leave the picture: in the cinema before they would cross the wanderer. */
  words = all(":is(#media, #best) .copy > :not(.list, .pairs, .hits), #media .row, .hit").map((el) => ({ el, limit: el.matches(".hit") ? 0.58 : el.closest("#best") ? 0.5 : 0.46 }));
let reading: HTMLElement | undefined,
  looked = 0;
const middle = (rows: HTMLElement[]) => {
  const line = innerHeight * 0.7;
  return rows.find((r) => {
    const { top, bottom } = r.getBoundingClientRect();
    return top < line && bottom >= line;
  });
};
function look() {
  looked = 0;
  if (touch.matches) {
    const row = middle(signed),
      hit = middle(hits);
    if (row !== reading) screen((reading = row));
    if (hit) film(hit);
  }
  if (!upright.matches) return;
  const middles = words.map(({ el }) => el.getBoundingClientRect()).map((b) => b.top + b.height / 2);
  words.forEach(({ el, limit }, i) => el.classList.toggle("under", middles[i] < innerHeight * limit));
}
const glance = () => (looked ||= requestAnimationFrame(look));
addEventListener("scroll", glance, { passive: true });
addEventListener("resize", glance);
// Without a hand on the list the show goes on by itself, through the rows that can be seen.
setInterval(() => {
  if (!world || document.hidden || held || touch.matches || performance.now() - since < 5200) return;
  const rows = hits.filter(visible);
  if (rows.length && (!calm.matches || !playing)) film(rows[(rows.indexOf(playing as HTMLAnchorElement) + 1) % rows.length]);
}, 400);
all<HTMLElement>(".formats li").forEach((el, i) => {
  el.addEventListener("pointerenter", () => world?.tent(i));
  el.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") world?.tent(-1);
  });
});
document.addEventListener("click", (e) => {
  const on = e.target as Element;
  if (on.closest("a, button, input, label, details, dialog:not(#flight)") || getSelection()?.toString()) return;
  world?.poke((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / $("#world").clientHeight) * 2);
});

// Sound is the reader's choice. It is remembered for this visit as a wish, shown as a dot on the
// button; a page never starts to play by itself.
const sound = $<HTMLButtonElement>("#sound");
function hear(on: boolean, again = false) {
  sound.setAttribute("aria-pressed", String(on));
  sound.toggleAttribute("data-wanted", again);
  sound.title = sound.dataset[on ? "on" : again ? "again" : "off"]!;
}
const wish = (on?: boolean) => {
  try {
    if (on !== undefined) sessionStorage.setItem("sound", on ? "wanted" : "");
    return sessionStorage.getItem("sound") === "wanted";
  } catch {
    return false;
  }
};
hear(false, wish());
sound.onclick = () => {
  const on = sound.getAttribute("aria-pressed") !== "true";
  hear(on);
  wish(on);
  world?.sound(on).catch(() => hear(false));
};

// A regular mail link stays available even when the clipboard is unavailable.
const copy = $<HTMLButtonElement>("#copy");
let notice = 0;
copy.title = copy.getAttribute("aria-label")!;
copy.onclick = async () => {
  const address = $(".email"), status = $(".address [role=status]");
  try {
    await navigator.clipboard.writeText(address.textContent!);
    status.textContent = copy.dataset.copied!;
  } catch {
    getSelection()?.selectAllChildren(address);
    status.textContent = copy.dataset.selected!;
  }
  clearTimeout(notice);
  notice = window.setTimeout(() => status.textContent = "", 2200);
};

const watch = $<HTMLButtonElement>("#watch");
watch.onclick = async () => {
  watch.disabled = true;
  try {
    const { flight } = await import("./flight");
    watch.disabled = false;
    flight(() => world, sound, english);
  } catch (err) {
    watch.disabled = false;
    console.warn(err);
    location.hash = "about";
  }
};

/** What is being read: the words nearest to the middle of the window, how far down in them it is, and how far from them. */
type Mark = { el: Element; part: number; off: number };
let mark: Mark | undefined,
  shape = "",
  noted = 0;
// The sections are measured in windows, so any new size of the window changes the length of the page.
// An address bar that slides away does not.
const outline = () => innerWidth + ":" + scenes[0].offsetHeight;
function remember() {
  const middle = innerHeight / 2;
  shape = outline();
  mark = undefined;
  // The top of the page is the top of the page in any window.
  if (scrollY < innerHeight * 0.3) return;
  let best = Infinity;
  // The experiment and the projects belong to their stretch of the way, not to words that stand still in the window.
  for (const el of all("main :is(.play, .work, h2, h3, p, li), footer h2")) {
    const { top, height } = el.getBoundingClientRect(),
      part = Math.min(1, Math.max(0, (middle - top) / height)),
      off = (top + height * part - middle) / innerHeight;
    if (height && Math.abs(off) < best) {
      best = Math.abs(off);
      mark = { el, part, off };
    }
  }
}
function resume() {
  if (!mark) return;
  const { top, height } = mark.el.getBoundingClientRect();
  if (height) scrollBy({ top: top + height * mark.part - innerHeight * (0.5 + mark.off), behavior: "instant" });
}
addEventListener(
  "scroll",
  () => {
    clearTimeout(noted);
    noted = window.setTimeout(() => shape === outline() && remember(), 120);
  },
  { passive: true },
);
addEventListener("resize", () => {
  if (shape === outline()) return;
  resume();
  shape = outline();
});
/**
 * The page is shorter without the world. Whatever is being read stays where it is while the shape changes,
 * and whoever has just followed a link arrives where it leads.
 */
function hold(change: () => void) {
  const goal = location.hash ? document.getElementById(location.hash.slice(1)) : null,
    arrived = goal && Math.abs(goal.getBoundingClientRect().top - parseFloat(getComputedStyle(goal).scrollMarginTop)) < 2;
  remember();
  change();
  queue();
  glance();
  if (arrived) goal.scrollIntoView({ behavior: "instant" });
  else resume();
  remember();
}
/** Without the world the page is a page like any other. */
function flatten(why: unknown, again = false) {
  if (root.classList.contains("flat")) return;
  console.warn(why);
  world = null;
  hear(false, wish());
  hold(() => {
    root.classList.remove("live", "white");
    root.classList.add("flat");
  });
  // Phones take the graphics from tabs in the background, computers after sleep. The next visit to the tab brings
  // the world back, unless the page is so young that this has probably just been tried.
  if (!again || performance.now() < 45000) return;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    // The browser remembers the position, and it has to fit the page that is about to come.
    hold(() => root.classList.remove("flat"));
    location.reload();
  });
}

// The document is complete without the world, so the world waits for the first paint.
async function launch() {
  try {
    const canvas = $<HTMLCanvasElement>("#world canvas");
    // Check before importing the renderer or unpacking the terrain on unsupported devices.
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, stencil: true, powerPreference: "high-performance" });
    if (!gl) {
      flatten("WebGL2 unavailable");
      return;
    }
    const { start } = await import("./world");
    world = await start(canvas, gl, flatten);
    hold(() => root.classList.add("live"));
    experiment();
    // The pointer may be resting on a row already.
    const first = playing ?? hits[0];
    playing = undefined;
    film(first);
  } catch (error) {
    flatten(error);
  }
}
requestAnimationFrame(() => setTimeout(launch, 0));

// A link to the illustrated index opens it above the lake.
function routeLink() {
  if (location.hash === "#route" && !document.querySelector("dialog[open]")) void guide();
}
addEventListener("hashchange", routeLink);
routeLink();
