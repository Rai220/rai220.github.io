import { cos, cross, max, min, PI, random, sin, sqrt, type V3 } from "./math";

/**
 * The night above the lake: a desert latitude, late autumn, the heart of the Milky Way going
 * down behind the mountains. Bright stars stand where they stand in the real sky.
 */
const LATITUDE = 24,
  SIDEREAL = 22, // hours
  /** Compass turn of the valley. */
  TURN = 53;

const D = PI / 180;
/** Direction in the world for right ascension in hours and declination in degrees. */
function equatorial(ra: number, dec: number): V3 {
  const h = (SIDEREAL - ra) * 15 * D, d = dec * D, p = LATITUDE * D,
    south = cos(d) * cos(h) * sin(p) - sin(d) * cos(p),
    west = cos(d) * sin(h),
    up = cos(d) * cos(h) * cos(p) + sin(d) * sin(p),
    a = TURN * D;
  return [south * cos(a) - west * sin(a), up, south * sin(a) + west * cos(a)];
}
const pole = equatorial(192.8595 / 15, 27.1283),
  heart = equatorial(266.405 / 15, -28.9362);
/** Galactic frame in world space: towards the centre, along the band, to the north pole. */
export const GALAXY: [V3, V3, V3] = [heart, cross(heart, pole).map((v) => -v) as V3, pole];
/** The painted part of the band (scripts/bake-galaxy.ts): degrees of longitude and latitude. */
export const BAND = { from: -24, length: 88, half: 22 };

/** Right ascension, declination, magnitude, colour index: Sagittarius with its teapot, and what surrounds it. */
const CATALOGUE = [
  18.403,-34.38,1.79,0, 18.921,-26.3,2.05,-.1, 19.044,-29.88,2.6,.1, 18.35,-29.83,2.72,1.4, 18.466,-25.42,2.82,1, 19.163,-21.02,2.88,.4, 18.097,-30.42,2.98,1, 18.294,-36.76,3.1,1.5, 18.761,-26.99,3.17,-.1, 19.116,-27.67,3.32,1.2, 18.962,-21.11,3.52,1.2, 19.078,-21.74,3.76,1, 18.229,-21.06,3.84,.2, 19.361,-17.85,3.92,.2, 19.377,-44.46,3.96,0, 19.398,-40.62,3.96,0, 19.921,-41.87,4.12,1, 19.996,-35.28,4.37,-.1,
  19.158,-37.9,4.11,0, 19.167,-39.34,4.11,1.2, 19.107,-37.06,4.23,.5, 19.139,-40.5,4.57,1.1,
  16.49,-26.43,1.06,1.8, 17.56,-37.1,1.62,-.2, 17.622,-43,1.86,.4, 16.836,-34.29,2.29,1.1, 17.708,-39.03,2.39,-.2, 17.513,-37.3,2.7,-.2, 16.598,-28.22,2.82,-.2, 16.353,-25.59,2.9,.1, 17.793,-40.13,2.99,.5, 16.864,-38.05,3,-.2, 17.831,-37.04,3.19,1.2, 17.203,-43.24,3.32,.4,
  21.784,-16.13,2.85,.2, 20.35,-14.78,3.05,.8, 20.301,-12.55,3.58,.9, 21.668,-16.66,3.69,.3, 21.444,-22.41,3.77,1, 21.099,-17.23,4.08,0, 20.864,-26.92,4.12,1.6, 20.768,-25.27,4.15,.4, 21.371,-16.83,4.28,.9, 21.618,-19.47,4.51,-.1,
  21.526,-5.57,2.9,.8, 22.096,-.32,2.95,1, 22.911,-15.82,3.27,.1, 20.795,-9.5,3.78,0, 22.877,-7.58,3.73,1.6, 22.361,-1.39,3.86,-.1, 22.48,-.02,3.65,.4, 23.157,-21.17,3.68,1.2, 22.827,-13.59,4.05,1.6,
  22.961,-29.62,1.16,.1, 22.678,-27.04,4.17,-.1, 22.932,-32.54,4.2,1, 22.137,-46.96,1.74,-.1, 22.711,-46.88,2.07,1.6, 21.899,-37.37,3,-.1, 22.809,-51.32,3.49,.1, 23.173,-45.25,3.88,1, 22.488,-43.5,3.97,1,
  20.626,-47.29,3.11,1, 20.427,-56.74,1.94,-.1, 18.45,-45.97,3.49,-.2, 17.421,-55.53,2.84,1.5, 17.531,-49.88,2.95,-.2,
  19.846,8.87,.76,.2, 19.771,10.61,2.72,1.5, 19.09,13.86,2.99,0, 20.188,-.82,3.24,-.1, 19.425,3.11,3.36,.3, 19.104,-4.88,3.43,-.1, 19.922,6.41,3.71,.9, 19.875,1.01,3.9,.6, 18.994,15.07,4.02,1.1, 19.028,-5.74,4.02,1.1,
  18.587,-8.24,3.85,1.3, 18.786,-4.75,4.22,1.1, 18.355,-2.9,3.23,.9, 17.626,-15.4,3.54,.3, 18.937,4.2,4,.2,
  17.582,12.56,2.08,.1, 17.173,-15.72,2.43,.1, 16.619,-10.57,2.54,0, 16.239,-3.69,2.73,1.6, 17.725,4.57,2.76,1.2, 16.961,9.38,3.19,1.2, 16.305,-4.69,3.23,1, 17.984,-9.77,3.32,1, 17.367,-25,3.26,-.2, 17.798,2.71,3.75,0, 18.123,9.56,3.71,.1,
  20.661,15.91,3.77,0, 20.626,14.6,3.63,.4, 20.777,16.12,3.87,1, 20.724,15.07,4.43,.3, 20.554,11.3,4.03,-.1, 19.979,19.49,3.51,1.6, 19.79,18.53,3.68,1.3, 19.668,18.01,4.39,.8, 19.684,17.48,4.39,1,
  18.616,38.78,.03,0, 20.69,45.28,1.25,.1, 20.37,40.26,2.23,.7, 20.77,33.97,2.48,1, 19.75,45.13,2.87,0, 19.512,27.96,3.05,1.1, 19.938,35.08,3.89,1, 18.835,33.36,3.52,0, 18.982,32.69,3.25,0,
  21.736,9.88,2.38,1.5, 22.17,6.2,3.53,.1, 22.691,10.83,3.41,-.1, 23.079,15.21,2.49,0, 21.264,5.25,3.92,.5, 17.244,14.39,3.1,1.4, 17.251,24.84,3.12,.1, 17.774,27.72,3.42,.8,
];

/** Bytes per star: direction as three shorts, then brightness, size, warmth and seed. */
export const STAR_BYTES = 12;
/**
 * Named stars, a field as dense as a dark night shows it, and the grain of the Milky Way
 * scattered by the brightness of its own picture (`map`, a small RGBA copy). Twelve thousand stars are
 * too many for one spare moment, so it pauses now and then.
 */
export function* starfield(map: { data: Uint8ClampedArray; width: number; height: number } | null): Generator<void, { bytes: ArrayBuffer; count: number }> {
  const rnd = random(90210),
    out: number[][] = [];
  const put = (d: V3, magnitude: number, colour: number) => {
    // Eyes and film both squeeze the range: five magnitudes are a factor of a hundred in light.
    const light = 10 ** (-0.24 * (magnitude - 2.9)),
      size = 0.5 + 0.14 * max(0, 4.6 - magnitude) ** 1.15;
    out.push([...d, min(1, light / 3.4), min(1, size / 2), min(1, max(0, (colour + 0.3) / 2)), rnd()]);
  };
  for (let i = 0; i < CATALOGUE.length; i += 4) put(equatorial(CATALOGUE[i], CATALOGUE[i + 1]), CATALOGUE[i + 2], CATALOGUE[i + 3]);
  for (let i = 0; i < 4200; i++) {
    if (i % 1400 === 0) yield;
    const y = rnd(), a = rnd() * 2 * PI, r = sqrt(1 - y * y);
    put([sin(a) * r, y, cos(a) * r], max(4, 6.6 + 2 * Math.log10(rnd() + 1e-4)), rnd() * rnd() * 1.9 - 0.2);
  }
  if (map) {
    let left = 7600;
    for (let tries = 0; left && tries < 160000; tries++) {
      if (tries % 9000 === 0) yield;
      const u = rnd(), v = rnd(), o = (((v * map.height) | 0) * map.width + ((u * map.width) | 0)) * 4,
        glow = (map.data[o + 1] / 255) ** 2.2;
      if (rnd() > glow * 1.3) continue;
      const l = (BAND.from + u * BAND.length) * D, b = BAND.half * (1 - 2 * v) * D,
        d = [0, 1, 2].map((k) => GALAXY[0][k] * cos(l) * cos(b) + GALAXY[1][k] * sin(l) * cos(b) + GALAXY[2][k] * sin(b)) as V3;
      if (d[1] < 0) continue;
      put(d, max(4.6, 7.2 + 1.7 * Math.log10(rnd() + 1e-3)), rnd() * 1.6 - 0.1);
      left--;
    }
  }
  yield;
  const bytes = new ArrayBuffer(out.length * STAR_BYTES),
    view = new DataView(bytes);
  out.forEach((s, i) => {
    for (let k = 0; k < 3; k++) view.setInt16(i * STAR_BYTES + k * 2, Math.round(s[k] * 32767), true);
    for (let k = 0; k < 4; k++) view.setUint8(i * STAR_BYTES + 8 + k, Math.round(s[3 + k] * 255));
  });
  return { bytes, count: out.length };
}
