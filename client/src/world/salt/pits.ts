import { clamp, sqrt } from "../math";

/** Pit 0 holds the correct answer, 1 to 12 the scattered errors, 13 the one false rule. */
export const PITS = 14;

/**
 * Round pits pressed into level salt. The same few lines exist twice: here for the balls
 * and the wanderer's boots, and in GLSL for the picture. Whatever rolls touches what is drawn.
 *
 * Inside: depth * (1 - q^2)^1.5, a bowl with a crisp edge. Around it a low collar of
 * salt that was squeezed out; it swells when the ground heaves and tips balls outwards.
 */
export class Pits {
  /** What the shaders read: shapes, rims, field. */
  readonly block = new Float32Array(PITS * 8 + 4);
  /** x, z, 1 / radius, depth */
  readonly shape = this.block.subarray(0, PITS * 4);
  /** collar height, pigment on the rim: orange, black */
  readonly rim = this.block.subarray(PITS * 4, PITS * 8);
  /** centre x, z and radius of everything together; how far it has opened to the eye, 0..1 */
  readonly field = this.block.subarray(PITS * 8);
  /** Result of the last `sample`: height above the level ground, its slope, how fast it moves. */
  h = 0;
  gx = 0;
  gz = 0;
  vy = 0;
  private before = new Float32Array(PITS * 4);
  private collar = new Float32Array(PITS);
  private dt = 0;

  /** Whether the pits are out and this point is among them. */
  near(x: number, z: number) {
    const f = this.field;
    return f[3] > 0 && (x - f[0]) ** 2 + (z - f[1]) ** 2 < f[2] * f[2];
  }
  /** Whether a square of ground reaches into a pit: only that needs a fine mesh. */
  touches(x: number, z: number, size: number) {
    if (this.field[3] <= 0) return false;
    for (let o = 0; o < PITS * 4; o += 4) {
      const [px, pz, inv, depth] = [this.shape[o], this.shape[o + 1], this.shape[o + 2], this.shape[o + 3]],
        dx = px - clamp(px, x, x + size),
        dz = pz - clamp(pz, z, z + size);
      if (depth && (dx * dx + dz * dz) * inv * inv < 1.5) return true;
    }
    return false;
  }
  /** Call after the pits have been moved, with the time that took. */
  moved(dt: number) {
    this.dt = dt;
  }
  /** Call before the pits are moved. */
  remember() {
    this.before.set(this.shape);
    for (let k = 0; k < PITS; k++) this.collar[k] = this.rim[k * 4];
    this.dt = 0;
  }

  sample(x: number, z: number) {
    const { shape: S, rim: C, before: B, dt } = this;
    let h = 0,
      gx = 0,
      gz = 0,
      old = 0;
    for (let k = 0, o = 0; k < PITS; k++, o += 4) {
      const inv = S[o + 2],
        dx = (x - S[o]) * inv,
        dz = (z - S[o + 1]) * inv,
        q2 = dx * dx + dz * dz;
      if (q2 >= 4) continue;
      const d = S[o + 3],
        c = C[o];
      if (d === 0 && c === 0 && (!dt || (B[o + 3] === 0 && this.collar[k] === 0))) continue;
      if (q2 < 1) {
        const a = sqrt(1 - q2);
        h += c - d * a * (1 - q2);
        gx += 3 * d * a * dx * inv;
        gz += 3 * d * a * dz * inv;
      } else {
        const q = sqrt(q2),
          t = 2 - q,
          s = -c * 6 * t * (1 - t) * inv / q;
        h += c * t * t * (3 - 2 * t);
        gx += s * dx;
        gz += s * dz;
      }
      if (dt) {
        const e = q2 * (B[o + 2] / inv) ** 2;
        if (e < 1) old += this.collar[k] - B[o + 3] * (1 - e) * sqrt(1 - e);
        else if (e < 4) {
          const t = 2 - sqrt(e);
          old += this.collar[k] * t * t * (3 - 2 * t);
        }
      }
    }
    this.h = h;
    this.gx = gx;
    this.gz = gz;
    this.vy = dt ? (h - old) / dt : 0;
    return h;
  }
}

/** The same ground for shaders. The block is shared: whoever asks for `land` gets the pits as well. */
export const DENTS = `
const int PITS = ${PITS};
layout(std140) uniform Pits {
  vec4 uPit[PITS];  // x, z, 1 / radius, depth
  vec4 uRim[PITS];  // collar height, orange pigment, black pigment, unused
  vec4 uField;      // centre x, z, radius; how far the pits have opened, 0..1
};
// Height over the level salt and its slope; depth inside a pit; distance from the nearest rim and its two pigments.
void dents(vec2 p, out vec3 lift, out float depth, out vec3 rim) {
  lift = vec3(0.); depth = 0.; rim = vec3(99., 0., 0.);
  vec2 c = p - uField.xy;
  if (uField.w <= 0. || dot(c, c) > uField.z * uField.z) return;
  for (int i = 0; i < PITS; i++) {
    vec4 b = uPit[i]; vec2 d = (p - b.xy) * b.z; float q = length(d), away = (q - 1.) / b.z, k = uRim[i].x;
    if (q >= 2.) continue;
    if (q < 1.) {
      float a = sqrt(1. - q * q), deep = b.w * a * a * a;
      depth += deep;
      lift += vec3(k - deep, 3. * b.w * a * b.z * d);
    } else {
      float t = 2. - q;
      lift += vec3(k * t * t * (3. - 2. * t), -k * 6. * t * (1. - t) * b.z / q * d);
    }
    if (away < rim.x && uRim[i].y + uRim[i].z > 0.) rim = vec3(away, uRim[i].yz);
  }
  lift *= uField.w; depth *= uField.w; rim.yz *= uField.w;
}
`;
