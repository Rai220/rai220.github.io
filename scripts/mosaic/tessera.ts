// The setter's bench. Labelled shapes go in. For every shape we measure the distance to its border,
// trace evenly spaced guide lines through that field and cut tesserae along them, so the rows of
// tiles flow with the contours the way a mosaicist lays them.

/** Flat list x, y, x, y ... in metres, y up. */
export type Path = number[];
export type Point = [x: number, y: number, corner?: 1];

export interface Region {
  /** Regions of one group are one body: they swell together. */
  group: string;
  name: string;
  /** Height of a row, joint included. */
  h: number;
  /** A single course of tiles along a path. */
  line?: boolean;
  /** Length of a tile relative to the height of its row, and how much it varies. */
  len?: number;
  jitter?: number;
  /** So many rows follow the border before the rest follows the guide. */
  courses?: number | ((x: number, y: number) => number);
  /** Count those rows from the border of the group instead. */
  shared?: boolean;
  /** Guide: circles around a point, or offsets of a path. Without one every row follows the border. */
  polar?: [number, number];
  along?: Path;
  /** Distance from the guide where the first and the last row meet the edge; whole rows fit between. */
  rows?: [from: number, to?: number];
  /** Adjust the row height so that whole rows fill the shape, or the usual stroke of a letter. */
  fit?: "whole" | "stroke";
}
export interface Shape {
  id: number;
  contours?: Path[];
  line?: Path;
  closed?: boolean;
}
/** A tile before the joint is cut: corners in pixels of the drawing board. */
export interface Tile {
  region: number;
  row: number;
  /** 0 single course, 1 along a border, 2 along a guide, 3 a chip that fills a gap. */
  kind: number;
  c: number[];
}
export interface Board {
  x0: number;
  y0: number;
  /** Pixels per metre. */
  scale: number;
  w: number;
  h: number;
}

const { abs, acos, atan2, ceil, cos, floor, hypot, max, min, PI, round, sign, sin, sqrt } = Math;

export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth curve through points; a point written [x, y, 1] is a hard corner. */
export function curve(points: Point[], closed: boolean, step = 0.05): Path {
  const n = points.length,
    out: Path = [],
    at = (i: number) => points[(i + n) % n];
  const dir = (a: Point, b: Point): [number, number] => {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      l = hypot(x, y) || 1;
    return [x / l, y / l];
  };
  const tangent = (i: number) => (at(i)[2] || (!closed && (i <= 0 || i >= n - 1)) ? null : dir(at(i - 1), at(i + 1)));
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i),
      b = at(i + 1),
      length = hypot(b[0] - a[0], b[1] - a[1]),
      chord = dir(a, b);
    let ta = tangent(i),
      tb = tangent(i + 1);
    if (!ta && !tb) {
      out.push(a[0], a[1]);
      continue;
    }
    const mirror = (t: [number, number]): [number, number] => {
      const d = 2 * (chord[0] * t[0] + chord[1] * t[1]);
      return [d * chord[0] - t[0], d * chord[1] - t[1]];
    };
    ta ??= mirror(tb!);
    tb ??= mirror(ta);
    const m = max(3, ceil(length / step));
    for (let k = 0; k < m; k++) {
      const t = k / m,
        t2 = t * t,
        t3 = t2 * t,
        h0 = 2 * t3 - 3 * t2 + 1,
        h1 = (t3 - 2 * t2 + t) * length,
        h2 = -2 * t3 + 3 * t2,
        h3 = (t3 - t2) * length;
      out.push(h0 * a[0] + h1 * ta[0] + h2 * b[0] + h3 * tb[0], h0 * a[1] + h1 * ta[1] + h2 * b[1] + h3 * tb[1]);
    }
  }
  if (!closed) out.push(points[n - 1][0], points[n - 1][1]);
  return out;
}
export function ellipse(cx: number, cy: number, rx: number, ry = rx, turn = 0): Path {
  const n = max(12, ceil((2 * PI * max(rx, ry)) / 0.06)),
    out: Path = [];
  for (let i = 0; i < n; i++) {
    const a = (2 * PI * i) / n,
      x = rx * cos(a),
      y = ry * sin(a);
    out.push(cx + x * cos(turn) - y * sin(turn), cy + x * sin(turn) + y * cos(turn));
  }
  return out;
}
/** Shifts an open path sideways; left is positive. */
export function offset(p: Path, d: number): Path {
  const n = p.length / 2,
    out: Path = [];
  for (let i = 0; i < n; i++) {
    const a = max(0, i - 1),
      b = min(n - 1, i + 1),
      x = p[b * 2] - p[a * 2],
      y = p[b * 2 + 1] - p[a * 2 + 1],
      l = hypot(x, y) || 1;
    out.push(p[i * 2] - (y / l) * d, p[i * 2 + 1] + (x / l) * d);
  }
  return out;
}
/** Ribbon between two offsets of an open path. */
export function band(p: Path, d0: number, d1: number): Path {
  const out = offset(p, d0),
    far = offset(p, d1);
  for (let i = far.length - 2; i >= 0; i -= 2) out.push(far[i], far[i + 1]);
  return out;
}

/** Even-odd scanline fill; contours in pixels, integers are pixel centres. */
function fill(map: Uint8Array, w: number, h: number, contours: ArrayLike<number>[], id: number) {
  let lo = 1e9,
    hi = -1e9;
  for (const c of contours)
    for (let i = 1; i < c.length; i += 2) {
      lo = min(lo, c[i]);
      hi = max(hi, c[i]);
    }
  lo = max(0, ceil(lo));
  hi = min(h - 1, floor(hi));
  if (hi < lo) return;
  const rows: number[][] = Array.from({ length: hi - lo + 1 }, () => []);
  for (const c of contours)
    for (let i = 0; i < c.length; i += 2) {
      let ax = c[i],
        ay = c[i + 1],
        bx = c[(i + 2) % c.length],
        by = c[(i + 3) % c.length];
      if (ay === by) continue;
      if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay];
      const k = (bx - ax) / (by - ay);
      for (let j = max(lo, ceil(ay)); j <= min(hi, ceil(by) - 1); j++) rows[j - lo].push(ax + (j - ay) * k);
    }
  for (let j = lo; j <= hi; j++) {
    const r = rows[j - lo].sort((a, b) => a - b);
    for (let q = 0; q + 1 < r.length; q += 2)
      for (let i = max(0, ceil(r[q])); i <= min(w - 1, floor(r[q + 1])); i++) map[j * w + i] = id;
  }
}

/** Exact distance to the nearest seed pixel (Meijster). */
export function distance(seed: Uint8Array, w: number, h: number) {
  const far = w + h,
    g = new Int32Array(w * h),
    out = new Float32Array(w * h),
    s = new Int32Array(w),
    t = new Int32Array(w);
  for (let i = 0; i < w; i++) g[i] = seed[i] ? 0 : far;
  for (let p = w; p < w * h; p++) g[p] = seed[p] ? 0 : min(far, g[p - w] + 1);
  for (let p = w * (h - 1) - 1; p >= 0; p--) g[p] = min(g[p], g[p + w] + 1);
  for (let j = 0; j < h; j++) {
    const o = j * w;
    let q = 0;
    s[0] = t[0] = 0;
    for (let u = 1; u < w; u++) {
      const gu = g[o + u];
      while (q >= 0) {
        const a = t[q] - s[q],
          b = t[q] - u,
          gs = g[o + s[q]];
        if (a * a + gs * gs > b * b + gu * gu) q--;
        else break;
      }
      if (q < 0) {
        q = 0;
        s[0] = u;
        t[0] = 0;
      } else {
        const i = s[q],
          gi = g[o + i],
          next = 1 + floor((u * u - i * i + gu * gu - gi * gi) / (2 * (u - i)));
        if (next < w) {
          q++;
          s[q] = u;
          t[q] = next;
        }
      }
    }
    for (let u = w - 1; u >= 0; u--) {
      const a = u - s[q],
        gs = g[o + s[q]];
      out[o + u] = sqrt(a * a + gs * gs);
      if (u === t[q]) q--;
    }
  }
  return out;
}
/** Pixels that touch another label. */
function borders(map: Uint8Array, w: number, h: number) {
  const b = new Uint8Array(w * h);
  for (let j = 0, p = 0; j < h; j++)
    for (let i = 0; i < w; i++, p++) {
      const v = map[p];
      if ((i && map[p - 1] !== v) || (i < w - 1 && map[p + 1] !== v) || (j && map[p - w] !== v) || (j < h - 1 && map[p + w] !== v))
        b[p] = 1;
    }
  return b;
}

/** Where a row is cut: a point, the direction across the row, and the stretch of a mitred corner. */
interface Cut {
  x: number;
  y: number;
  nx: number;
  ny: number;
  m: number;
  /** -1 or 1 at a loose end of the row. */
  free: number;
}

export function layout({ x0, y0, scale: S, w: W, h: H }: Board, regions: (Region | null)[], shapes: Shape[], inside: (x: number, y: number) => boolean) {
  const rnd = random(11),
    N = W * H,
    toBoard = (p: Path) => p.map((v, i) => (v - (i & 1 ? y0 : x0)) * S - 0.5),
    metre = (i: number, j: number): [number, number] => [(i + 0.5) / S + x0, (j + 0.5) / S + y0];

  // 1. Paint the labels in painter's order.
  const label = new Uint8Array(N),
    boards = new Map<Shape, Path>();
  for (const s of shapes) {
    if (!s.line) {
      fill(label, W, H, s.contours!.map(toBoard), s.id);
      continue;
    }
    const g = toBoard(s.line),
      half = (regions[s.id]!.h * S) / 2,
      n = g.length / 2;
    boards.set(s, g);
    for (let i = 0; i < n - (s.closed ? 0 : 1); i++) {
      const a = i * 2,
        b = ((i + 1) % n) * 2;
      let dx = g[b] - g[a],
        dy = g[b + 1] - g[a + 1];
      const l = hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      const [ax, ay, bx, by] = [g[a] - dx * 0.6, g[a + 1] - dy * 0.6, g[b] + dx * 0.6, g[b + 1] + dy * 0.6],
        [px, py] = [-dy * half, dx * half];
      fill(label, W, H, [[ax + px, ay + py, bx + px, by + py, bx - px, by - py, ax - px, ay - py]], s.id);
    }
  }
  for (let j = 0, p = 0; j < H; j++) for (let i = 0; i < W; i++, p++) if (!inside(...metre(i, j))) label[p] = 0;

  // 2. Distances to the border of every region and of every group.
  const groups = [""],
    group = new Uint8Array(N);
  const groupOf = regions.map((r) => {
    if (!r) return 0;
    if (!groups.includes(r.group)) groups.push(r.group);
    return groups.indexOf(r.group);
  });
  for (let p = 0; p < N; p++) group[p] = groupOf[label[p]];
  const toRegion = distance(borders(label, W, H), W, H),
    toGroup = distance(borders(group, W, H), W, H);

  // 3. The row field: `phi` counts rows, `zone` keeps separate runs apart.
  const SHARED = 800,
    zone = new Uint16Array(N),
    phi = new Float32Array(N),
    rowHeight = new Float32Array(1024),
    zoneRegion = new Int16Array(1024),
    alongBorder = new Uint8Array(1024),
    fitted = new Float32Array(256),
    peak = new Float32Array(256);
  const ridges = regions.map((r) => (r?.fit === "stroke" ? ([] as number[]) : null));
  for (let p = 0; p < N; p++) peak[label[p]] = max(peak[label[p]], toRegion[p]);
  for (let j = 1; j < H - 1; j++)
    for (let i = 1, p = j * W + 1; i < W - 1; i++, p++) {
      const d = toRegion[p];
      if (d > 3 && d >= toRegion[p - 1] && d >= toRegion[p + 1] && d >= toRegion[p - W] && d >= toRegion[p + W]) ridges[label[p]]?.push(d);
    }
  const guides = new Map<Path, Float32Array>();
  regions.forEach((r, i) => {
    if (!r) return;
    let h = r.h * S;
    const ridge = ridges[i];
    if (ridge?.length) {
      ridge.sort((a, b) => a - b);
      const stroke = ridge[floor(ridge.length * 0.82)] + 0.6;
      h = stroke / max(2, round(stroke / h));
    } else if (r.fit && peak[i] > h * 0.7) h = (peak[i] + 0.5) / max(1, round((peak[i] + 0.5) / h));
    if (r.rows?.[1]) h = ((r.rows[1] - r.rows[0]) * S) / max(1, round((r.rows[1] - r.rows[0]) / r.h));
    fitted[i] = rowHeight[i * 2] = rowHeight[i * 2 + 1] = h;
    zoneRegion[i * 2] = zoneRegion[i * 2 + 1] = i;
    alongBorder[i * 2] = 1;
    rowHeight[SHARED + groupOf[i]] ||= h;
    alongBorder[SHARED + groupOf[i]] = 1;
    if (r.along && !guides.has(r.along)) {
      const seed = new Uint8Array(N),
        g = toBoard(r.along);
      for (let k = 0; k + 3 < g.length; k += 2) {
        const m = ceil(hypot(g[k + 2] - g[k], g[k + 3] - g[k + 1])) + 1;
        for (let q = 0; q <= m; q++) {
          const x = round(g[k] + ((g[k + 2] - g[k]) * q) / m),
            y = round(g[k + 1] + ((g[k + 3] - g[k + 1]) * q) / m);
          if (x >= 0 && x < W && y >= 0 && y < H) seed[y * W + x] = 1;
        }
      }
      guides.set(r.along, distance(seed, W, H));
    }
  });
  for (let j = 0, p = 0; j < H; j++)
    for (let i = 0; i < W; i++, p++) {
      const l = label[p],
        r = regions[l];
      if (!r || r.line) continue;
      const h = fitted[l],
        guided = r.polar || r.along,
        d = (guided && r.shared ? toGroup[p] : toRegion[p]) + 0.5,
        rows = typeof r.courses === "function" ? r.courses(...metre(i, j)) : (r.courses ?? 0);
      if (!guided || d < rows * h) {
        zone[p] = guided && r.shared ? SHARED + group[p] : l * 2;
        phi[p] = d / h;
        continue;
      }
      zone[p] = l * 2 + 1;
      const far = r.polar ? hypot(i - ((r.polar[0] - x0) * S - 0.5), j - ((r.polar[1] - y0) * S - 0.5)) : guides.get(r.along!)![p];
      phi[p] = 1000 + (far - (r.rows?.[0] ?? 0) * S) / h;
    }

  // 4. Marching squares: every half-integer level of phi is the centre line of a row.
  const segA: number[] = [],
    segB: number[] = [],
    segZone: number[] = [],
    segRow: number[] = [],
    px: number[] = [],
    py: number[] = [],
    known = new Int32Array(N * 2);
  const cross = (p: number, q: number, id: number, row: number, flat: boolean, i: number, j: number) => {
    if (!known[id]) {
      const a = phi[p] - 0.5,
        t = (row - a) / (phi[q] - 0.5 - a);
      px.push(i + (flat ? t : 0));
      py.push(j + (flat ? 0 : t));
      known[id] = px.length;
    }
    return known[id] - 1;
  };
  const EDGES: Record<number, [number, number][]> = {
    1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[2, 3]],
    8: [[2, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[1, 2]], 12: [[3, 1]], 13: [[0, 1]], 14: [[3, 0]],
  };
  for (let j = 0; j < H - 1; j++)
    for (let i = 0, p = j * W; i < W - 1; i++, p++) {
      const z = zone[p];
      if (!z || zone[p + 1] !== z || zone[p + W] !== z || zone[p + W + 1] !== z) continue;
      const a = phi[p] - 0.5,
        b = phi[p + 1] - 0.5,
        c = phi[p + W + 1] - 0.5,
        d = phi[p + W] - 0.5,
        row = floor(max(a, b, c, d));
      if (row < 0 || min(a, b, c, d) >= row) continue;
      const at = (e: number) =>
        e === 0 ? cross(p, p + 1, p * 2, row, true, i, j)
        : e === 1 ? cross(p + 1, p + W + 1, (p + 1) * 2 + 1, row, false, i + 1, j)
        : e === 2 ? cross(p + W, p + W + 1, (p + W) * 2, row, true, i, j + 1)
        : cross(p, p + W, p * 2 + 1, row, false, i, j);
      for (const [e, f] of EDGES[(a >= row ? 1 : 0) | (b >= row ? 2 : 0) | (c >= row ? 4 : 0) | (d >= row ? 8 : 0)] ?? []) {
        segA.push(at(e));
        segB.push(at(f));
        segZone.push(z);
        segRow.push(row);
      }
    }
  const one = new Int32Array(px.length).fill(-1),
    two = new Int32Array(px.length).fill(-1),
    used = new Uint8Array(segA.length),
    rows: { pts: Path; z: number; row: number; closed: boolean }[] = [];
  segA.forEach((_, k) => {
    for (const e of [segA[k], segB[k]])
      if (one[e] < 0) one[e] = k;
      else two[e] = k;
  });
  const walk = (k: number, from: number) => {
    const pts = [px[from], py[from]];
    for (let e = from; k >= 0 && !used[k]; k = one[e] === k ? two[e] : one[e]) {
      used[k] = 1;
      e = segA[k] === e ? segB[k] : segA[k];
      pts.push(px[e], py[e]);
    }
    return pts;
  };
  for (const loops of [false, true])
    segA.forEach((_, k) => {
      const start = loops || two[segA[k]] < 0 ? segA[k] : two[segB[k]] < 0 ? segB[k] : -1;
      if (used[k] || start < 0) return;
      rows.push({ pts: walk(k, start), z: segZone[k], row: segRow[k], closed: loops });
    });

  // 5. Cut the rows into tiles.
  const taken = new Uint8Array(N),
    tiles: Tile[] = [],
    look = (map: ArrayLike<number>, x: number, y: number, none: number) => {
      const i = round(x),
        j = round(y);
      return i < 0 || j < 0 || i >= W || j >= H ? none : map[j * W + i];
    };
  const phiAt = (x: number, y: number) => {
    const i = max(0, min(W - 2, floor(x))),
      j = max(0, min(H - 2, floor(y))),
      u = x - i,
      v = y - j,
      p = j * W + i;
    return (phi[p] * (1 - u) + phi[p + 1] * u) * (1 - v) + (phi[p + W] * (1 - u) + phi[p + W + 1] * u) * v;
  };
  type Test = (x: number, y: number) => boolean;
  /** Pulls corners that left the shape back towards the centre. */
  const trim = (c: number[], ok: Test) => {
    const [mx, my] = centre(c);
    if (!ok(mx, my)) return false;
    for (let k = 0; k < 8; k += 2) {
      const dx = mx - c[k],
        dy = my - c[k + 1],
        l = hypot(dx, dy) || 1,
        ix = (dx / l) * 1.1,
        iy = (dy / l) * 1.1;
      if (ok(c[k] + ix, c[k + 1] + iy)) continue;
      let a = 0,
        b = 1;
      for (let q = 0; q < 6; q++) {
        const m = (a + b) / 2;
        if (ok(c[k] + dx * m + ix, c[k + 1] + dy * m + iy)) b = m;
        else a = m;
      }
      c[k] += dx * b;
      c[k + 1] += dy * b;
    }
    return true;
  };
  const put = (region: number, row: number, c: number[], kind: number) => {
    tiles.push({ region, row, kind, c });
    const turn = sign(surface(c)) || 1;
    for (let j = max(0, ceil(min(c[1], c[3], c[5], c[7]))); j <= min(H - 1, floor(max(c[1], c[3], c[5], c[7]))); j++)
      for (let i = max(0, ceil(min(c[0], c[2], c[4], c[6]))); i <= min(W - 1, floor(max(c[0], c[2], c[4], c[6]))); i++) {
        let ok = true;
        for (let k = 0; k < 8 && ok; k += 2) {
          const n = (k + 2) & 7;
          ok = ((c[n] - c[k]) * (j - c[k + 1]) - (c[n + 1] - c[k + 1]) * (i - c[k])) * turn >= 0;
        }
        if (ok) taken[j * W + i] = 1;
      }
  };
  const quad = ([a, b]: [Cut, Cut], half: number) => [
    a.x - a.nx * a.m * half, a.y - a.ny * a.m * half, b.x - b.nx * b.m * half, b.y - b.ny * b.m * half,
    b.x + b.nx * b.m * half, b.y + b.ny * b.m * half, a.x + a.nx * a.m * half, a.y + a.ny * a.m * half,
  ];

  // Splits a line at its corners and spaces the cuts along each piece.
  const cuts = (p: Path, closed: boolean, w: number, jitter: number, side: (c: Cut) => number) => {
    const n = p.length / 2,
      far = [0],
      out: [Cut, Cut][] = [];
    for (let i = 1; i < n + (closed ? 1 : 0); i++) {
      const a = (i - 1) * 2,
        b = (i % n) * 2;
      far.push(far[i - 1] + hypot(p[b] - p[a], p[b + 1] - p[a + 1]));
    }
    const total = far[far.length - 1];
    if (total < w * 0.5) return out;
    // Even steps of about 1.5 pixels.
    const M = max(3, round(total / 1.5)),
      X = new Float32Array(M + 1),
      Y = new Float32Array(M + 1),
      step = total / M,
      R = 3;
    for (let i = 0, k = 0; i <= M; i++) {
      const s = min(total, i * step);
      while (k < far.length - 2 && far[k + 1] < s) k++;
      const u = (s - far[k]) / max(1e-6, far[k + 1] - far[k]),
        a = k * 2,
        b = ((k + 1) % n) * 2;
      X[i] = p[a] + (p[b] - p[a]) * u;
      Y[i] = p[a + 1] + (p[b + 1] - p[a + 1]) * u;
    }
    const wrap = (i: number) => (closed ? ((i % M) + M) % M : max(0, min(M, i)));
    const heading = (i: number, j: number): [number, number] => {
      const x = X[wrap(j)] - X[wrap(i)],
        y = Y[wrap(j)] - Y[wrap(i)],
        l = hypot(x, y) || 1;
      return [x / l, y / l];
    };
    const first = closed ? 0 : R,
      last = closed ? M - 1 : M - R,
      bend = new Float32Array(M + 1),
      corners: number[] = [];
    for (let i = first; i <= last; i++) {
      const u = heading(i - R, i),
        v = heading(i, i + R);
      bend[i] = acos(max(-1, min(1, u[0] * v[0] + u[1] * v[1])));
    }
    for (let i = first; i <= last; i++) {
      if (bend[i] < 0.72) continue;
      let top = true;
      for (let q = -R; q <= R && top; q++) {
        const b = bend[wrap(i + q)];
        if (q && (b > bend[i] || (b === bend[i] && q < 0))) top = false;
      }
      if (top) corners.push(i);
    }
    const mitre = (i: number): Cut => {
      const a = heading(i - R, i),
        b = heading(i, i + R);
      let x = -a[1] - b[1],
        y = a[0] + b[0];
      const l = hypot(x, y) || 1;
      x /= l;
      y /= l;
      return { x: X[wrap(i)], y: Y[wrap(i)], nx: x, ny: y, m: min(1.9, 1 / max(0.5, -x * a[1] + y * a[0])), free: 0 };
    };
    // Pieces as [from, to, mitred at the start, mitred at the end].
    const pieces: [number, number, boolean, boolean][] = [];
    if (!closed) [0, ...corners].forEach((a, q, all) => pieces.push([a, all[q + 1] ?? M, q > 0, q + 1 < all.length]));
    else if (!corners.length) pieces.push([0, M, false, false]);
    else corners.forEach((a, q) => pieces.push([a, corners[q + 1] ?? corners[0] + M, true, true]));
    for (const [a, b, from, to] of pieces) {
      const L = b - a,
        loop = closed && !corners.length;
      if (L < 1) continue;
      const x = Float32Array.from({ length: L + 1 }, (_, i) => X[wrap(a + i)]),
        y = Float32Array.from({ length: L + 1 }, (_, i) => Y[wrap(a + i)]);
      for (let pass = 0; pass < 4; pass++) {
        const u = x.slice(),
          v = y.slice();
        for (let i = loop ? 0 : 1; i < L; i++) {
          const q = loop ? (i + L - 1) % L : i - 1,
            r = loop ? (i + 1) % L : i + 1;
          x[i] = (u[q] + 2 * u[i] + u[r]) / 4;
          y[i] = (v[q] + 2 * v[i] + v[r]) / 4;
        }
        if (loop) {
          x[L] = x[0];
          y[L] = y[0];
        }
      }
      if (L * step < w * 0.35) continue;
      const count = max(1, round((L * step) / w)),
        widths = Array.from({ length: count }, () => 1 + (rnd() - 0.5) * 2 * jitter),
        sum = widths.reduce((s, v) => s + v, 0),
        shift = loop ? rnd() * L : 0,
        row: Cut[] = [];
      for (let i = 0, s = 0; i <= count; s += widths[i++] ?? 0) {
        let f = (s / sum) * L + shift;
        if (loop) f %= L;
        f = max(0, min(L, f));
        const g = min(L - 1, floor(f)),
          u = f - g,
          before = loop ? (g - 2 + L) % L : max(0, g - 2),
          after = loop ? (g + 3) % L : min(L, g + 3),
          dx = x[after] - x[before],
          dy = y[after] - y[before],
          l = hypot(dx, dy) || 1;
        row.push({ x: x[g] + (x[g + 1] - x[g]) * u, y: y[g] + (y[g + 1] - y[g]) * u, nx: -dy / l, ny: dx / l, m: 1, free: 0 });
      }
      if (from) row[0] = mitre(a);
      else if (!loop) row[0].free = -1;
      if (to) row[count] = mitre(b);
      else if (!loop) row[count].free = 1;
      if (side(row[count >> 1]) < 0)
        for (const c of row) {
          c.nx = -c.nx;
          c.ny = -c.ny;
        }
      for (let i = 0; i < count; i++) out.push([row[i], row[i + 1]]);
    }
    return out;
  };

  // Single courses first, exactly along their path.
  for (const s of shapes) {
    if (!s.line) continue;
    const r = regions[s.id]!,
      h = r.h * S;
    for (const e of cuts(boards.get(s)!, !!s.closed, h * (r.len ?? 1.1), r.jitter ?? 0.16, () => 1)) {
      const c = quad(e, h / 2);
      if (trim(c, (x, y) => look(label, x, y, 0) === s.id && !look(taken, x, y, 1)) && abs(surface(c)) > 0.3 * h * h) put(s.id, 0, c, 0);
    }
  }
  // Then rows, outermost first.
  rows.sort((a, b) => alongBorder[b.z] - alongBorder[a.z] || a.row - b.row);
  for (const line of rows) {
    const h = rowHeight[line.z],
      border = alongBorder[line.z],
      r = line.z >= SHARED ? null : regions[zoneRegion[line.z]],
      ok: Test = (x, y) => look(zone, x, y, 0) === line.z && !look(taken, x, y, 1),
      side = (q: Cut) => (phiAt(q.x + q.nx * 2, q.y + q.ny * 2) >= phiAt(q.x - q.nx * 2, q.y - q.ny * 2) ? 1 : -1);
    for (const e of cuts(line.pts, line.closed, h * (r?.len ?? 1.12), r?.jitter ?? 0.2, side)) {
      const c = quad(e, h / 2);
      let ux = e[1].x - e[0].x,
        uy = e[1].y - e[0].y;
      const l = hypot(ux, uy) || 1;
      ux /= l;
      uy /= l;
      // At loose ends each corner grows or shrinks until it meets the border of the shape.
      e.forEach((cut, q) => {
        if (!cut.free) return;
        for (const k of q ? [2, 4] : [0, 6]) {
          const sx = ux * cut.free,
            sy = uy * cut.free,
            nudge = k === 0 || k === 2 ? 1.2 : -1.2,
            x = c[k] + cut.nx * nudge + (e[1 - q].x - cut.x) * 0.02,
            y = c[k + 1] + cut.ny * nudge + (e[1 - q].y - cut.y) * 0.02;
          let d = 0;
          if (ok(x, y)) while (d < h * 0.75 && ok(x + sx * (d + 0.7), y + sy * (d + 0.7))) d += 0.5;
          else while (d > -h && !ok(x + sx * d, y + sy * d)) d -= 0.5;
          c[k] += sx * d;
          c[k + 1] += sy * d;
        }
      });
      // On the ridge where two fronts meet there may be no room for the inner half of a tile.
      if (border) {
        let room = 0;
        e.forEach((u, q) => {
          let t = 1;
          while (t > 0.05 && phiAt(u.x + ((u.nx * u.m * h) / 2) * t, u.y + ((u.ny * u.m * h) / 2) * t) < line.row + 0.5 + 0.4 * t) t -= 0.12;
          if (t < 1) {
            const k = q ? 4 : 6;
            c[k] = u.x + ((u.nx * u.m * h) / 2) * t;
            c[k + 1] = u.y + ((u.ny * u.m * h) / 2) * t;
          }
          room += t;
        });
        if (room < 0.9) continue;
      }
      if (!trim(c, ok) || abs(surface(c)) < 0.34 * h * h) continue;
      const l2 = look(label, ...centre(c), 0);
      if (l2) put(l2, line.row, c, border ? 1 : 2);
    }
  }
  // Chips: what is left gets the largest pieces that fit.
  for (const least of [0.3, 0.24]) {
    const shut = taken.map((v, p) => (v || !zone[p] ? 1 : 0)),
      room = distance(shut, W, H),
      byRoom: number[][] = Array.from({ length: 64 }, () => []);
    for (let p = 0; p < N; p++) if (!shut[p] && room[p] > fitted[label[p]] * least) byRoom[min(63, floor(room[p] * 2))].push(p);
    for (const list of byRoom.reverse())
      for (const p of list) {
        const x = p % W,
          y = (p / W) | 0,
          r = room[p],
          q = 0.55 * r;
        if (taken[p] || look(taken, x + q, y, 1) || look(taken, x - q, y, 1) || look(taken, x, y + q, 1) || look(taken, x, y - q, 1)) continue;
        const a = atan2(phiAt(x, y + 2) - phiAt(x, y - 2), phiAt(x + 2, y) - phiAt(x - 2, y)),
          h = fitted[label[p]],
          c: number[] = [],
          ok: Test = (u, v) => look(label, u, v, 0) === label[p] && !look(taken, u, v, 1);
        for (let k = 0; k < 4; k++) {
          const dx = cos(a + PI / 4 + (k * PI) / 2),
            dy = sin(a + PI / 4 + (k * PI) / 2);
          let t = r * 0.8;
          while (t < min(h * 0.86, r * 2.3) && ok(x + dx * (t + 1), y + dy * (t + 1))) t += 0.5;
          c.push(x + dx * t, y + dy * t);
        }
        if (trim(c, ok) && abs(surface(c)) >= 0.16 * h * h) put(label[p], max(0, floor(phiAt(x, y) % 1000)), c, 3);
      }
  }
  return { tiles, label, group, groups, toRegion, toGroup, fitted };
}
export type Layout = ReturnType<typeof layout>;

export const centre = (c: number[]): [number, number] => [(c[0] + c[2] + c[4] + c[6]) / 4, (c[1] + c[3] + c[5] + c[7]) / 4];
/** Signed area of a quad, positive when its corners run counter-clockwise. */
export const surface = (c: number[]) => ((c[4] - c[0]) * (c[7] - c[3]) - (c[6] - c[2]) * (c[5] - c[1])) / 2;

/** Shrinks a quad on every side: this is the joint that shows the grout. */
export function inset(c: number[], g: number) {
  const out = c.slice(),
    turn = sign(surface(c)) || 1;
  for (let k = 0; k < 8; k += 2) {
    const a = (k + 6) & 7,
      d = (k + 2) & 7;
    let ux = c[k] - c[a],
      uy = c[k + 1] - c[a + 1],
      vx = c[d] - c[k],
      vy = c[d + 1] - c[k + 1];
    const lu = hypot(ux, uy) || 1,
      lv = hypot(vx, vy) || 1;
    ux /= lu;
    uy /= lu;
    vx /= lv;
    vy /= lv;
    const q = max(0.45, 1 + ux * vx + uy * vy);
    out[k] += ((-uy - vy) * turn * g) / q;
    out[k + 1] += ((ux + vx) * turn * g) / q;
  }
  return out;
}
/** Repeated box blur. */
export function blur(src: Float32Array, w: number, h: number, r: number, passes = 2) {
  let a = src;
  const width = 2 * r + 1;
  const run = (n: number, stride: number, starts: number, jump: number) => {
    const out = new Float32Array(a.length);
    for (let k = 0; k < starts; k++) {
      const o = k * jump,
        at = (i: number) => a[o + max(0, min(n - 1, i)) * stride];
      let s = 0;
      for (let i = -r; i <= r; i++) s += at(i);
      for (let i = 0; i < n; i++) {
        out[o + i * stride] = s / width;
        s += at(i + r + 1) - at(i - r);
      }
    }
    a = out;
  };
  for (let k = 0; k < passes; k++) {
    run(w, 1, h, w);
    run(h, w, w, 1);
  }
  return a;
}
