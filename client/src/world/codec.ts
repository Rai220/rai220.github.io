// Height field codec: closed-loop DPCM with a plane predictor and an adaptive binary range coder.
export const TILE = 16;
export const STEPS = [1 / 64, 1 / 28, 1 / 10];
const P0 = 2048;
export class Model { // shared by encoder and decoder so contexts always agree
  zero = new Uint16Array(3 * 12).fill(P0); sign = new Uint16Array(3 * 3).fill(P0);
  una = new Uint16Array(3 * 12 * 14).fill(P0); esc = new Uint16Array(3 * 40).fill(P0); tile = new Uint16Array(8).fill(P0);
}
export const bucket = (m: number) => (m < 1 ? 0 : m < 2 ? 1 : m < 3 ? 2 : m < 5 ? 3 : m < 7 ? 4 : m < 10 ? 5 : m < 14 ? 6 : m < 20 ? 7 : m < 30 ? 8 : m < 46 ? 9 : m < 80 ? 10 : 11);
export class Decoder {
  code = 0; range = 0xffffffff; pos = 4;
  constructor(public b: Uint8Array) { this.code = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0; }
  bit(p: Uint16Array, i: number) {
    const bound = Math.imul(this.range >>> 12, p[i]) >>> 0; let r: number;
    if (this.code < bound) { this.range = bound; p[i] += (4096 - p[i]) >> 5; r = 0; } else { this.code = (this.code - bound) >>> 0; this.range = (this.range - bound) >>> 0; p[i] -= p[i] >> 5; r = 1; }
    while (this.range < 0x1000000) { this.range = (this.range << 8) >>> 0; this.code = ((this.code << 8) | (this.b[this.pos++] | 0)) >>> 0; }
    return r;
  }
}
export function decode(bytes: Uint8Array, NX: number, NZ: number) {
  const d = new Decoder(bytes), m = new Model(), H = new Float32Array(NX * NZ), E = new Uint16Array(NX * 2), T = new Uint8Array((NX / TILE) * (NZ / TILE));
  for (let i = 0, prev = 0; i < T.length; i++) { const a = d.bit(m.tile, prev), b = d.bit(m.tile, 4 + a); prev = T[i] = a * 2 + b * (a ? 0 : 1); }
  for (let j = 0; j < NZ; j++) {
    const row = j * NX, cur = (j & 1) * NX, up = NX - cur;
    for (let i = 0; i < NX; i++) {
      const t = T[((j / TILE) | 0) * (NX / TILE) + ((i / TILE) | 0)], o = row + i;
      const a = i ? H[o - 1] : j ? H[o - NX] : 0, b = j ? H[o - NX] : a, c = i && j ? H[o - NX - 1] : b === a ? a : i ? a : b;
      const pred = i && j ? a + b - c : i ? a : b;
      const k = t * 12 + bucket(((i ? E[cur + i - 1] : 0) * 2 + E[up + i] + (i + 1 < NX ? E[up + i + 1] : 0)) / 4);
      let v = 0;
      if (d.bit(m.zero, k)) { const s = d.bit(m.sign, t); let u = 0; while (u < 13 && d.bit(m.una, k * 14 + u)) u++;
        if (u === 13) { let n = 0; while (d.bit(m.esc, t * 40 + n)) n++; let x = 1; for (let q = n; q--; ) x = x * 2 + d.bit(m.esc, t * 40 + 20 + q); u += x - 1; } v = u + 1; E[cur + i] = v; if (s) v = -v; } else E[cur + i] = 0;
      H[o] = pred + v * STEPS[t];
    }
  }
  return H;
}
