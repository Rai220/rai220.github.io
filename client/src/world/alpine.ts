import { abs, clamp, floor, hypot, max, min, mix, sin, smooth, sqrt } from "./math";
import { TRAIL } from "./places";

/** The footpath as legs: start, direction, length, metres before it. */
const LEGS = TRAIL.slice(1).reduce<number[][]>((legs, [bx, , bz], i) => {
  const [ax, , az] = TRAIL[i],
    l = hypot(bx - ax, bz - az),
    last = legs[i - 1];
  legs.push([ax, az, (bx - ax) / l, (bz - az) / l, l, last ? last[4] + last[5] : 0]);
  return legs;
}, []);
/** Where a point lies next to the footpath: metres to the side (positive towards the valley) and along it. */
export function beside(x: number, z: number): [side: number, along: number] {
  let best = 1e18,
    q = 1e9,
    s = 0;
  for (const [ax, az, ux, uz, l, run] of LEGS) {
    const dx = x - ax,
      dz = z - az,
      t = min(l, max(0, dx * ux + dz * uz)),
      px = dx - ux * t,
      pz = dz - uz * t,
      d = px * px + pz * pz;
    if (d < best) {
      best = d;
      q = pz * ux - px * uz > 0 ? 1 : -1;
      s = run + t;
    }
  }
  return [q * sqrt(best), s];
}

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const value = (x: number, y: number) => {
  const i = floor(x),
    j = floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
};

/** Tongues of old snow that lie across the footpath: where along it, and half their width. */
const TONGUES = [[8, 5], [31, 4.4], [49, 5.2], [74, 4], [101, 6]];

/**
 * What covers the ground around the footpath: 0 trodden earth, 1 bare ground, 2 whatever height
 * and slope make of it, 3 old snow. Baked into two spare bits of the normal map.
 */
export function cover(x: number, z: number): number {
  // Far from the path there is nothing to decide.
  if (z > -150 || z < -665 || x > 10 || x < -235 || (z < -400 && x < -110)) return 2;
  const [q, s] = beside(x, z),
    a = abs(q);
  let c = 2;
  if (s < 190) {
    const n = value(x / 11, z / 11) * 0.65 + value(x / 4.3 + 9, z / 4.3) * 0.35;
    // The slope above the path keeps its snow; below it the sun has done its work.
    if (q < 0) {
      // It comes down to the path where words lie over it.
      const near = smooth(26.2, 27.8, s) * (1 - smooth(48, 56, s));
      c = mix(1.2, 3, smooth(mix(1.7, 1.15, near), mix(4.2, 2.3, near), a + (n - 0.5) * mix(4.5, 1.8, near)));
    }
    else c = mix(1.15, 2, smooth(9, 24, q));
    for (const [at, half] of TONGUES) {
      const w = half * (1 + 0.09 * q * (q < 0 ? -1 : -1.4)) + (n - 0.5) * 5 + 0.5 * sin(q * 0.7 + at);
      if (q < 16) c = max(c, 3 * smooth(0, 1.6, w - abs(s - at + 0.25 * q)));
    }
    // Beyond the crest height and slope decide again.
    if (q < 0) c = mix(c, 2, smooth(34, 56, a + (n - 0.5) * 16));
  }
  const worn = 1 - smooth(0.55, 1.35, a + 0.2 * sin(s * 0.9));
  // Old snow stays under his boots, everything else is worn down to the earth.
  return clamp(mix(c, c > 2.4 ? 2.75 : 0, worn), 0, 3);
}
/** 1 where feet leave prints. */
export const softness = (x: number, z: number) => smooth(1.5, 2.3, cover(x, z));

/**
 * Bare mountain: frost-broken stone, dry grass, the footpath and what is left of the winter.
 * Needs tNoise and tScree. `code` is the cover map, 0..1. Only with ROCK defined may the lens come close to it.
 */
export const ALPINE = `
uniform sampler2D tScree;
struct Alp { vec3 albedo; float snow, grass, path; };
Alp alpine(vec3 p, float dist, float ao, float code, vec4 broad, vec4 mid, vec4 fine, inout vec3 n) {
  float level = n.y, lay = code * 3. + (fine.r - .5) * .9;
  // Steep faces are seen from the side, so their stone is projected from the side as well.
  bool wall = level + (mid.a - .5) * .2 < .77, east = abs(n.x) > abs(n.z);
#ifdef ROCK
  bool close = dist < 45.;
#else
  const bool close = false;
#endif
  vec2 st = wall ? vec2(east ? p.z : p.x, p.y * 1.6) : p.xz;
  // Gravel under the lens, blocks further off, whole buttresses in the distance.
  float w = close ? 1. - smoothstep(7., 40., dist) : .7 * smoothstep(180., 700., dist);
  vec4 a = texture(tScree, st * (close ? .83 : .019)), b = texture(tScree, st.yx * (wall ? vec2(-.066, .066) : vec2(-.107, .107)) + .37);
  // Blades and wind crust: threads along the wind, only where the lens is near.
  vec4 thread = vec4(.5);
#ifdef ROCK
  if (close) thread = texture(tNoise, vec2(dot(p.xz, vec2(.72, -.42)), dot(p.xz, vec2(.085, .146))));
#endif
  float ra = (a.z - .5) * w, rb = b.z - .5;

  // Snow lies high, in hollows and, until the day gets warm, where the wind left it. Stones break through along its edge.
  float high = smoothstep(uStyle.z - 30., uStyle.z + 30., p.y + (mid.r - .5) * 70. + (broad.a - .5) * 50.);
  float bank = max(high * smoothstep(.56, .80, level) + (1. - ao) * high * .5, smoothstep(2.05, 2.9, lay) * smoothstep(.45, .7, level) * smoothstep(205., 175., uStyle.z));
  float edge = close ? .05 : .13, snow = smoothstep(.5 - edge, .5 + edge, bank - (ra * .5 + rb * .3) * (1. - bank) + (fine.a - .5) * .22);
  float path = (1. - smoothstep(.25, 1.15, lay)) * (1. - snow);
  float grass = smoothstep(.70, .86, level + (mid.g - .5) * .16) * smoothstep(.40, .56, mid.a * .55 + fine.a * .3 + broad.g * .25 - ra * .25 - rb * .12) * (1. - snow) * (1. - path);
  // Grass and snow bury the stones, the path is trodden flat: how much of each size still shows.
  vec2 show = mix(mix(mix(vec2(1.), vec2(.14, .10), grass), vec2(.60, .10), path), vec2(.05, .10), snow);
  if (!close) show.x *= 1. - grass;

  // Stone: layers of warm grey with lichen on whatever faces up.
  float strata = sin(p.y * .55 + broad.r * 9.) * .5 + .5;
  vec3 stone = mix(vec3(.150, .128, .120), vec3(.36, .315, .28), strata * .35 + mix(b.a, a.a, w * .7) * .55 + (fine.g - .4) * .25);
  stone = mix(stone, vec3(.33, .31, .13), smoothstep(.56, .78, fine.g + mid.r * .3) * smoothstep(.6, .9, level) * .6);
  stone *= clamp(.80 + ra * 1.7 + rb * 1.5, .22, 1.35);
  vec3 soil = mix(vec3(.24, .165, .105), vec3(.40, .30, .20), fine.r * .7 + (a.a - .5) * w * .5) * clamp(.92 + ra * 1.3, .4, 1.25);
  // Dry gold on the heights, greener towards the valley floor, with dark cushions of juniper there.
  float low = smoothstep(118., 58., p.y + (broad.g - .4) * 90.);
  vec3 hay = mix(vec3(.47, .285, .105), vec3(.185, .215, .075), clamp(low * .85 + (mid.r - .5) * .9, 0., 1.));
  hay *= (.56 + .85 * fine.g) * (1. + ((thread.b - .5) * .9 + (thread.a - .5) * .8) * w) + ra * show.x * 1.6;
  hay = mix(hay, vec3(.055, .085, .040), low * smoothstep(.60, .70, fine.a * .55 + mid.g * .55) * .8);
  vec3 c = mix(mix(stone, hay, grass), soil, path);
  // Old snow: thin and grey at the rim, dimpled by the sun.
  c = mix(c, vec3(.78, .82, .88) * (1. - .16 * smoothstep(.62, .5, bank) + rb * .10), snow);

  vec2 bump = (a.xy * 2. - 1.) * w * show.x + (b.yx * vec2(1., -1.) * 2. + vec2(-1., 1.)) * show.y * .8;
  vec3 tilt = wall ? (east ? vec3(0., bump.y * 1.4, bump.x) : vec3(bump.x, bump.y * 1.4, 0.)) : vec3(bump.x, 0., bump.y);
  n += tilt + vec3(thread.r - .5, 0., thread.a - .5) * mix(.5 * grass, .34, snow) * w + vec3(fine.r - .5, 0., fine.a - .5) * mix(.34, .22, snow) * (1. - smoothstep(30., 260., dist)) + vec3(mid.r - .5, 0., mid.a - .5) * mix(.40, .34, snow);
  n = normalize(n);
  return Alp(c, snow, grass, path);
}
`;
