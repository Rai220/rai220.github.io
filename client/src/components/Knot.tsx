import { useEffect, useRef, useState } from "react";
import { Rotate3D, RotateCcw } from "lucide-react";
import type { Language } from "../../../shared/portfolio";

const { sin, cos, PI } = Math;
const rings = 208,
  segments = 100;
type Point = [number, number, number];
function unit([x, y, z]: Point): Point {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

// Sweep a circular cross-section along the tangent of a trefoil.
function ring(i: number) {
  const t = (i * 2 * PI) / rings;
  const x = sin(t) + 2 * sin(2 * t),
    y = cos(t) - 2 * cos(2 * t),
    z = -sin(3 * t);
  const [a, b, c] = unit([
    cos(t) + 4 * cos(2 * t),
    -sin(t) + 4 * sin(2 * t),
    -3 * cos(3 * t),
  ]);
  const [u, v] = unit([b, -a, 0]);
  return Array.from({ length: segments }, (_, j): Point => {
    const theta = (2 * PI * j) / segments;
    const r = 0.84 * cos(theta),
      s = 0.84 * sin(theta);
    return [
      x + r * u - s * c * v,
      y + r * v + s * c * u,
      z + s * (a * v - b * u),
    ];
  });
}
// Only sample patch corners. Interpolate the fine grid inside each patch.
function createMesh(across: number, along: number) {
  const mesh = Array.from({ length: rings / along }, (_, i) =>
    ring(i * along).filter((_, j) => j % across === 0),
  );
  return { mesh, across, along };
}
const detailed = createMesh(2, 2);
const interactive = createMesh(4, 4);
function grid(
  ctx: CanvasRenderingContext2D,
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  count: number,
) {
  ctx.beginPath();
  for (let index = 0; index <= count; index++) {
    const t = index / count;
    ctx.moveTo(a[0] + t * (d[0] - a[0]), a[1] + t * (d[1] - a[1]));
    ctx.lineTo(b[0] + t * (c[0] - b[0]), b[1] + t * (c[1] - b[1]));
  }
  ctx.stroke();
}

function render(
  ctx: CanvasRenderingContext2D,
  angle: number,
  dragging: boolean,
) {
  const { mesh, across, along } = dragging ? interactive : detailed;
  const scale = ctx.canvas.width / 600;
  ctx.setTransform(scale, 0, 0, scale, 300 * scale, 250 * scale);
  ctx.clearRect(-300, -250, 600, 500);
  const pitch = 0.45 + sin(angle) * 0.42,
    roll = -0.4 + angle * 0.35;
  const points = mesh.map((row) =>
    row.map(([x, y, z]): Point => {
      const h = x * cos(angle) + z * sin(angle);
      const d = z * cos(angle) - x * sin(angle);
      const k = y * cos(pitch) + d * sin(pitch);
      return [
        74 * (h * cos(roll) - k * sin(roll)),
        74 * (k * cos(roll) + h * sin(roll)),
        d * cos(pitch) - y * sin(pitch),
      ];
    }),
  );
  const projected = points.flat();
  const xs = projected.map((p) => p[0]),
    ys = projected.map((p) => p[1]);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  const fit = Math.min(558 / (right - left), 480 / (bottom - top));
  ctx.scale(fit, fit);
  ctx.translate(-(left + right) / 2, -(top + bottom) / 2);
  const faces = [];
  for (let i = 0; i < points.length; i++) {
    const row = points[i],
      next = points[(i + 1) % points.length];
    for (let j = 0; j < row.length; j++) {
      const k = (j + 1) % row.length;
      const a = row[j],
        b = next[j],
        c = next[k],
        d = row[k];
      const area =
        (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      if (area > 0)
        faces.push({ a, b, c, d, depth: a[2] + b[2] + c[2] + d[2], area });
    }
  }
  faces.sort((a, b) => a.depth - b.depth);
  ctx.lineJoin = "round";
  for (const { a, b, c, d, area, depth } of faces) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.lineTo(d[0], d[1]);
    ctx.closePath();
    const shade = Math.min(
      1,
      Math.max(0, area / (36 * across * along) + 0.038 * depth),
    );
    ctx.fillStyle = ctx.strokeStyle =
      "rgb(255," + (95 + 145 * shade) + "," + (45 + 184 * shade) + ")";
    ctx.lineWidth = 0.8;
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = depth < -3 ? "#cc2909" : "#ff4415";
    ctx.lineWidth = 1.18;
    grid(ctx, a, b, c, d, across);
    ctx.lineWidth = 0.61;
    grid(ctx, a, d, c, b, along / 2);
  }
}

export function Knot({ lang }: { lang: Language }) {
  const [angle, setAngle] = useState(0);
  const [dragging, setDragging] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef(0);
  const en = lang === "en";
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const frame = requestAnimationFrame(() => {
      // Change resolution and repaint in one frame to avoid a blank canvas.
      const width = dragging ? 600 : 1200;
      if (ctx.canvas.width !== width) {
        ctx.canvas.width = width;
        ctx.canvas.height = dragging ? 500 : 1000;
      }
      render(ctx, angle, dragging);
    });
    return () => cancelAnimationFrame(frame);
  }, [angle, dragging]);
  return (
    <figure>
      <div className="diagram">
        <canvas
          ref={canvas}
          width="1200"
          height="1000"
          aria-label={en ? "Trefoil knot" : "Узел трилистник"}
          onPointerDown={(e) => {
            start.current = e.clientX - angle * 100;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onLostPointerCapture={() => setDragging(false)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              setDragging(true);
              setAngle((e.clientX - start.current) / 100);
            }
          }}
        />
      </div>
      <figcaption>
        <span>FIG. 01 &nbsp; / &nbsp; TREFOIL KNOT</span>
        <button
          onClick={() => setAngle((a) => a + 0.42)}
          aria-label={en ? "Rotate knot" : "Повернуть узел"}
        >
          <Rotate3D size={19} />
        </button>
        {angle !== 0 && (
          <button
            className="reset"
            onClick={() => setAngle(0)}
            aria-label={en ? "Reset rotation" : "Сбросить поворот"}
          >
            <RotateCcw size={16} />
          </button>
        )}
      </figcaption>
    </figure>
  );
}
