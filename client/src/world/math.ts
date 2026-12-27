export type V3 = [number, number, number];
export type M4 = Float32Array;

export const { abs, atan2, ceil, cos, exp, floor, hypot, max, min, PI, round, sign, sin, sqrt } =
  Math;
export const TAU = PI * 2;
export const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent approach towards a target. */
export const damp = (a: number, b: number, rate: number, dt: number) =>
  mix(b, a, exp(-rate * dt));
export const mod = (a: number, n: number) => ((a % n) + n) % n;

export const add = (a: V3, b: V3, k = 1): V3 => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: V3): V3 => {
  const l = hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a: V3, b: V3, t: number): V3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
/** Unit vector from azimuth (0 looks down -z, positive turns to +x) and elevation, in degrees. */
export const polar = (az: number, el: number): V3 => {
  const a = (az * PI) / 180,
    e = (el * PI) / 180;
  return [sin(a) * cos(e), sin(e), -cos(a) * cos(e)];
};

export const mat4 = (): M4 => {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};
export function mul(o: M4, a: M4, b: M4): M4 {
  for (let c = 0; c < 16; c += 4) {
    const x = b[c],
      y = b[c + 1],
      z = b[c + 2],
      w = b[c + 3];
    for (let r = 0; r < 4; r++)
      o[c + r] = a[r] * x + a[r + 4] * y + a[r + 8] * z + a[r + 12] * w;
  }
  return o;
}
/** General inverse; used once per frame to turn screen corners into view rays. */
export function invert(o: M4, m: M4): M4 {
  const [a, b, c, d, e, f, g, h, i, j, k, l, n, p, q, r] = m;
  const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f,
    E = b * h - d * f, F = c * h - d * g, G = i * p - j * n, H = i * q - k * n,
    I = i * r - l * n, J = j * q - k * p, K = j * r - l * p, L = k * r - l * q;
  const t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
  o[0] = (f * L - g * K + h * J) * t;
  o[1] = (c * K - b * L - d * J) * t;
  o[2] = (p * F - q * E + r * D) * t;
  o[3] = (k * E - j * F - l * D) * t;
  o[4] = (g * I - e * L - h * H) * t;
  o[5] = (a * L - c * I + d * H) * t;
  o[6] = (q * C - n * F - r * B) * t;
  o[7] = (i * F - k * C + l * B) * t;
  o[8] = (e * K - f * I + h * G) * t;
  o[9] = (b * I - a * K - d * G) * t;
  o[10] = (n * E - p * C + r * A) * t;
  o[11] = (j * C - i * E - l * A) * t;
  o[12] = (f * H - e * J - g * G) * t;
  o[13] = (a * J - b * H + c * G) * t;
  o[14] = (p * B - n * D - q * A) * t;
  o[15] = (i * D - j * B + k * A) * t;
  return o;
}
/** Off-centre perspective: (sx, sy) slides the picture in clip space without turning the camera. */
export function perspective(
  o: M4,
  fovY: number,
  aspect: number,
  near: number,
  far: number,
  sx = 0,
  sy = 0,
) {
  const f = 1 / Math.tan(fovY / 2);
  o.fill(0);
  o[0] = f / aspect;
  o[5] = f;
  o[8] = -sx;
  o[9] = -sy;
  o[10] = (far + near) / (near - far);
  o[11] = -1;
  o[14] = (2 * far * near) / (near - far);
  return o;
}
export function lookAt(o: M4, eye: V3, at: V3, roll = 0) {
  const z = norm(sub(eye, at));
  let x = norm(cross([sin(roll), cos(roll), 0], z));
  const y = cross(z, x);
  x = cross(y, z);
  o.set([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0]);
  o[12] = -dot(x, eye);
  o[13] = -dot(y, eye);
  o[14] = -dot(z, eye);
  o[15] = 1;
  return o;
}
/** Rigid transform from a position, a forward yaw and small pitch / roll angles (radians, YXZ). */
export function pose(
  o: M4,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  pitch = 0,
  roll = 0,
  s = 1,
) {
  const a = cos(yaw),
    b = sin(yaw),
    c = cos(pitch),
    d = sin(pitch),
    e = cos(roll),
    f = sin(roll);
  o[0] = (a * e + b * d * f) * s;
  o[1] = c * f * s;
  o[2] = (-b * e + a * d * f) * s;
  o[3] = 0;
  o[4] = (-a * f + b * d * e) * s;
  o[5] = c * e * s;
  o[6] = (b * f + a * d * e) * s;
  o[7] = 0;
  o[8] = b * c * s;
  o[9] = -d * s;
  o[10] = a * c * s;
  o[11] = 0;
  o[12] = x;
  o[13] = y;
  o[14] = z;
  o[15] = 1;
  return o;
}
export const apply = (m: M4, p: V3): V3 => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];

/** Cheap repeatable random numbers. */
export function random(seed: number) {
  let s = seed | 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
/** "#rrggbb" to linear light. */
export const rgb = (hex: string): V3 =>
  [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as V3;
