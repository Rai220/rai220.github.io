import { select } from "./ui.js";

// The sky never participates in the animation loop. Draw it once per size.
const sky = select(".sky");
const stars = select(".sky canvas");
function paintSky() {
  const ratio = Math.min(devicePixelRatio, 2, 2880 / sky.clientWidth);
  const w = (stars.width = sky.clientWidth * ratio),
    h = (stars.height = sky.clientHeight * ratio),
    ctx = stars.getContext("2d");
  if (!ctx) return;
  let seed = 974651;
  function rand() {
    seed = Math.imul(seed, 16807);
    return (seed >>> 0) / 4294967296;
  }
  for (let i = 0; i < sky.clientWidth * sky.clientHeight * 0.0016; i++) {
    const x = w * rand(),
      y = h * rand(),
      sz = rand() ** 8;
    ctx.fillStyle = i % 2 ? "#ffdcc1" : "#e5efff";
    ctx.globalAlpha =
      (0.14 + 0.34 * sz + rand() * 0.45) * (0.45 + (0.55 * x) / w);
    ctx.beginPath();
    ctx.arc(x, y, (0.24 + 0.81 * sz) * ratio, 0, 7);
    ctx.fill();
    if (sz > 0.987 && x > w * 0.41) {
      const r = ratio * (2 + rand() * 4);
      ctx.globalAlpha = 0.18;
      ctx.fillRect(x - r, y, r * 2, 1);
      ctx.fillRect(x, y - r, 1, 2 * r);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2);
      g.addColorStop(0, "#ffd6b9");
      g.addColorStop(1, "#e78d5500");
      ctx.fillStyle = g;
      ctx.fillRect(x - 2 * r, y - 2 * r, 4 * r, 4 * r);
    }
  }
}
if (window.ResizeObserver) new ResizeObserver(paintSky).observe(sky);
