import { Decoder } from "../codec";

/** Whole numbers of any size; every bit has a model that learns how likely it is. */
class Numbers {
  private p = new Uint16Array(218).fill(2048);
  constructor(private d: Decoder) {}
  next() {
    let n = 0,
      u = 1;
    while (n < 23 && this.d.bit(this.p, n)) n++;
    for (let k = 0; k < n; k++) u = u * 2 + this.d.bit(this.p, 24 + n * 8 + (k < 3 ? u & 7 : 0));
    return u & 1 ? (u - 1) / 2 : -u / 2;
  }
}
export interface Packed {
  /** Corners in grid steps from the origin, three numbers each. */
  grid: Int32Array;
  extra: Uint8Array[];
  index: Uint16Array;
}
/**
 * Unpacks a mesh from scripts/mesh.h. Each triangle grows from a known edge; mostly one symbol says
 * whether it brings a new corner or closes the gap to the edge on its left or right.
 */
export function unpack(bytes: Uint8Array, extras: number): Packed {
  const d = new Decoder(bytes),
    numbers = () => new Numbers(d),
    head = numbers(),
    where = numbers(),
    xyz = [numbers(), numbers(), numbers()],
    more = Array.from({ length: extras }, numbers),
    kind = new Uint16Array(20).fill(2048),
    corners = head.next(),
    faces = head.next(),
    grid = new Int32Array(corners * 3),
    extra = more.map(() => new Uint8Array(corners)),
    index = new Uint16Array(faces * 3);
  let next = 0,
    at = 0;
  // Predicted from the parallelogram next door.
  const corner = (a = -1, b = 0, c = 0) => {
    for (let i = 0; i < 3; i++) {
      const guess = a < 0 ? (next ? grid[next * 3 - 3 + i] : 0) : grid[a * 3 + i] + grid[b * 3 + i] - grid[c * 3 + i];
      grid[next * 3 + i] = guess + xyz[i].next();
    }
    for (let k = 0; k < extras; k++) extra[k][next] = (a < 0 ? 0 : (extra[k][a] + extra[k][b]) >> 1) + more[k].next();
    return next++;
  };
  // Edges that may still get a neighbour: from, to, opposite corner, previous and next edge along the rim, open.
  const E: number[] = [],
    edge = (...e: number[]) => E.push(...e) / 6 - 1,
    face = (a: number, b: number, c: number) => {
      index[at++] = a;
      index[at++] = b;
      index[at++] = c;
    };
  while (at < index.length) {
    const f = [0, 1, 2].map(() => {
        const back = where.next();
        return back ? next - back : corner();
      }),
      first = E.length / 6;
    face(f[0], f[1], f[2]);
    for (let i = 0; i < 3; i++) edge(f[i], f[(i + 1) % 3], f[(i + 2) % 3], first + ((i + 2) % 3), first + ((i + 1) % 3), 1);
    let last = 0;
    for (let g = first; g < E.length / 6; g++) {
      const o = g * 6;
      if (!E[o + 5]) continue;
      E[o + 5] = 0;
      const [a, b, c, L, R] = [E[o], E[o + 1], E[o + 2], E[o + 3], E[o + 4]];
      let s = 0;
      while (s < 4 && d.bit(kind, last * 4 + s)) s++;
      last = s;
      if (!s) continue;
      if (s === 2) {
        const v = E[L * 6],
          p = E[L * 6 + 3];
        face(b, a, v);
        E[L * 6 + 5] = 0;
        const n = edge(v, b, a, p, R, 1);
        E[p * 6 + 4] = E[R * 6 + 3] = n;
      } else if (s === 3) {
        const v = E[R * 6 + 1],
          q = E[R * 6 + 4];
        face(b, a, v);
        E[R * 6 + 5] = 0;
        const n = edge(a, v, b, L, q, 1);
        E[q * 6 + 3] = E[L * 6 + 4] = n;
      } else {
        const v = s === 1 ? corner(a, b, c) : next - where.next();
        face(b, a, v);
        const n = edge(a, v, b, L, E.length / 6 + 1, 1);
        edge(v, b, a, n, R, 1);
        E[L * 6 + 4] = n;
        E[R * 6 + 3] = n + 1;
      }
    }
  }
  return { grid, extra, index };
}
