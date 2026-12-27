import { DENTS } from "./salt/pits";

/** Per-frame state shared by every program through one uniform buffer. */
export const FRAME_FLOATS = 92;
/** Offsets into the buffer, in floats. */
export const F = {
  vp: 0, cam: 16, sun: 20, light: 24, up: 28, down: 32, glow: 36, fog: 40, cloud: 44,
  style: 48, lampA: 52, lampB: 60, res: 68, moon: 72, disc: 76, veil: 80, stage: 84, tint: 88,
};
export const FRAME = `
precision highp float; precision highp int; precision highp sampler2D;
layout(std140) uniform Frame {
  mat4 uVP;
  vec4 uCam;      // xyz, seconds
  vec4 uSun;      // direction to the main light, w: contrast of cast shadows
  vec4 uSunCol;   // its colour, w: brightness of the disc in the sky
  vec4 uUp;       // light from the sky, w: exposure
  vec4 uDown;     // light bounced from the ground, w: stars
  vec4 uGlow;     // halo around the sun, w: strength
  vec4 uFog;      // density, falloff with height, base height, whiteout inside a cloud
  vec4 uCloud;    // cloud sea: top, softness, opacity; strength of cloud shadows on the land
  vec4 uStyle;    // unused, how far sunlight is held back below the picture, snow line, sparkle
  vec4 uLampA; vec4 uLampAC;   // xyz + radius, colour
  vec4 uLampB; vec4 uLampBC;
  vec4 uRes;      // width, height, underside of the cloud we are in, clip height
  vec4 uMoon;     // direction, w: brightness
  vec4 uDisc;     // direction of the sun in the sky, w: its azimuth in turns
  vec4 uVeil;     // darkens (below 0) or lightens the side with text; reach; 1 when text is below; corner
  vec4 uStage;    // colours drawn together around the sun, cirrus fanned out of it, light of the opening, nearest tint of vapour
  vec4 uTint;     // colour of the veil behind text
};
`;

/** How many pixels a length covers at a distance in front of the lens. */
export const PIXELS = `
float pixels(float metres, float w) { return metres * length(vec3(uVP[0].y, uVP[1].y, uVP[2].y)) * .5 * uRes.y / w; }
`;
/** The painted sky, usable from vertex shaders too. */
export const SKY = `
uniform sampler2D tSky;
// Turns away from the sun. Tall windows see a narrow slice of the world, so they draw the colours together.
float turn(vec3 d) { return clamp((fract(atan(d.x, -d.z) * .15915494 - uDisc.w + .5) - .5) * uStage.x, -.5, .5) + .5; }
vec3 band(vec3 d, float row) { return textureLod(tSky, vec2(turn(d), row / 96.), 0.).rgb; }
vec3 sky(vec3 d) { return band(d, sqrt(clamp(d.y, 0., 1.)) * 47. + .5); }
vec3 cloudLit(vec3 d) { return band(d, 50.5); }
vec3 cloudDim(vec3 d) { return band(d, 55.5); }
vec3 deepShade(vec3 d) { return band(d, 61.); }
/** What the inside of a cloud looks like: not one flat white, thicker and thinner folds drift past. */
vec3 inside(vec3 d) {
  vec3 q = d * 2.3 + uCam.xyz * .045 + uCam.w * vec3(.05, .03, .02);
  float fold = sin(q.x * 1.9 + 1.4 * sin(q.y * 2.3 + q.z)) * sin(q.y * 2.6 + 1.3 * sin(q.z * 1.7 - q.x * 1.2)) + .4 * sin(q.x * 5.1 + 2. * sin(q.y * 4.3)) * sin(q.z * 4.7 + q.y * 3.1);
  return mix(cloudDim(d), cloudLit(d), .7) * mix(vec3(.50, .60, .68), vec3(1.1), smoothstep(-1.1, .7, fold));
}
/** Scene light to screen colour, the curve inside finish(). */
vec3 shown(vec3 c) {
  c *= uUp.w;
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}
// Vapour is painted rather than lit: screen colours by distance, 100 m to 3 km. Finish them with paint().
float depthRow(float d) { return clamp(log(max(d, max(uStage.w, 1.)) * .01) * .294, 0., 1.) * 9. + .5; }
vec3 vapour(vec3 d, float dist) { return band(d, 64. + depthRow(dist)); }     // in its own shade
vec3 vapourRim(vec3 d, float dist) { return band(d, 74. + depthRow(dist)); }  // edges with the sun behind
vec3 vapourTop(vec3 d, float dist) { return band(d, 84. + depthRow(dist)); }  // shoulders under the open sky
vec3 softShade(vec3 d) { return band(d, 95.); }                               // stone where mist begins
/** Screen colour of the veil behind text, for paint(). The same everywhere, so ask for it once per vertex. */
vec3 veilTint() { return shown(uTint.rgb); }
float hazeAmount(vec3 p, vec3 v, float dist) {
  float k = uFog.y * v.y;
  float through = abs(k * dist) < 1e-3 ? dist : (1. - exp(-k * dist)) / k;
  return 1. - exp(-uFog.x * exp(-uFog.y * max(uCam.y - uFog.z, -40.)) * through);
}
// Whiteness of the way to a point at height y. The cloud thickens over 14 m above its underside and
// there is none below, so the view opens from the ground up when the camera sinks out of it.
float cloudBelow(float h) { h = max(h, 0.); return h < 14. ? h * h / 28. : h - 7.; }
float clouded(float y, float dist) {
  float a = uCam.y - uRes.z, d = y - uCam.y; if (abs(d) < .1) d = .1;
  return uFog.w * (1. - exp(-.1 * dist * (cloudBelow(a + d) - cloudBelow(a)) / d));
}
`;
/** Haze and tone curve. Every surface fades into the same sky it stands in front of. */
export const AIR = `${SKY}
vec3 haze(vec3 c, vec3 p) {
  vec3 v = p - uCam.xyz; float dist = length(v); v /= dist;
  // Looking down turns the eye away from the sun, and the air in between shines less.
  vec3 air = sky(vec3(v.x, max(v.y, 0.) * .6 + .004, v.z)) * mix(1., .38, smoothstep(.12, .62, -v.y));
  c = mix(c, air, clamp(hazeAmount(p, v, dist), 0., 1.));
  // Ground sinks into the cloud sea below its surface.
  if (uCloud.z > 0.) {
    float sunk = uCloud.z * smoothstep(uCloud.x + uCloud.y, uCloud.x - uCloud.y, p.y);
    c = mix(c, mix(cloudDim(v), cloudLit(v), .45), sunk);
  }
  // Light spills around whatever stands in front of the sun.
  float s = max(0., dot(v, uDisc.xyz));
  c += uGlow.rgb * uGlow.w * (.34 * pow(s, 260.) + .10 * pow(s, 28.)) * smoothstep(8., 300., dist);
  // Inside the cloud everything beyond arm's length turns white.
  if (uFog.w > 0.) c = mix(c, inside(v), clouded(p.y, dist));
  return c;
}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
/** Where words lie below the picture, the ground is in shade, as if a dune stood in the way of the sun. */
float calm() { return 1. - uStyle.y * smoothstep(.51, .36, gl_FragCoord.y / uRes.y); }
/** A soft veil over the part of the picture that carries text, instead of boxes behind the words. */
float veiled() {
  vec2 q = gl_FragCoord.xy / uRes.xy;
  float side = mix(q.x, q.y, uVeil.z), other = mix(q.y, q.x, uVeil.z);
  return smoothstep(uVeil.y, uVeil.y * .25, side) * mix(1., smoothstep(.85, .2, other), uVeil.w) * abs(uVeil.x) * .82;
}
// Marks that are multiplied onto the finished picture have to grow thinner under a light veil.
float unveiled() { return uVeil.x > 0. ? pow(1. - veiled(), 3.) : 1.; }
vec3 veil(vec3 c) { return uVeil.x == 0. ? c : mix(c, uTint.rgb, veiled()); }
/** Before the sun is up everything is dimmer and bluer. */
vec3 first(vec3 c) { return c * mix(vec3(.40, .50, .66), vec3(1.), uStage.z); }
/** Last step for colours that are screen colours already. The tint is veilTint() from the vertex shader. */
vec3 paint(vec3 c, vec3 tint) { return first(mix(c, tint, veiled())) + (grain(gl_FragCoord.xy) - .5) / 180.; }
vec3 tone(vec3 c) {
  c = veil(c * uUp.w);
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}
vec3 finish(vec3 c) { return first(tone(c)) + (grain(gl_FragCoord.xy) - .5) / 180.; }
/** Moonlight is too faint for colour: what it touches turns a cold grey, all of it where k is 1. Lamps bring the colours back. */
vec3 moonlit(vec3 albedo, float k) {
  return mix(albedo, dot(albedo, vec3(.26, .54, .20)) * vec3(.70, .88, 1.14), smoothstep(.5, 1., uDown.w) * k);
}
vec3 lamps(vec3 p, vec3 n) {
  vec3 a = uLampA.xyz - p, b = uLampB.xyz - p;
  float da = dot(a, a), db = dot(b, b);
  return uLampAC.rgb * max(0., dot(n, a) / sqrt(da) * .75 + .25) / (1. + da / (uLampA.w * uLampA.w))
       + uLampBC.rgb * max(0., dot(n, b) / sqrt(db) * .75 + .25) / (1. + db / (uLampB.w * uLampB.w));
}
/** What a shadow leaves of the picture of sunlit ground; \`through\` is the light that passes whatever casts it. */
vec3 shaded(vec3 p, vec3 through) {
  float sand = smoothstep(-900., -955., p.z);
  vec3 ground = mix(vec3(.55, .52, .5), vec3(.87, .54, .29), sand), amb = mix(uDown.rgb, uUp.rgb, .97) + lamps(p, vec3(0., 1., 0.)),
    sun = uSunCol.rgb * max(.1, mix(uSun.y, uSun.y * .9 + .1, sand));
  return tone(ground * (amb + sun * through)) / tone(ground * (amb + sun));
}
`;

/** Height lookups. Beyond the mapped kilometre the land is mirrored, so it never ends. */
export const LAND = `${DENTS}
uniform sampler2D tHeight;
int fold(int i, int n) { int q = i & (2 * n - 1); return q < n ? q : 2 * n - 1 - q; }
float tap(ivec2 p) { return texelFetch(tHeight, ivec2(fold(p.x, 1024), fold(p.y, 2048)), 0).r; }
float bedrock(vec2 p) {
  vec2 q = vec2(p.x + 511.5, 255.5 - p.y); ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i);
  return mix(mix(tap(i), tap(i + ivec2(1, 0)), f.x), mix(tap(i + ivec2(0, 1)), tap(i + 1), f.x), f.y);
}
float land(vec2 p) { vec3 lift, rim; float depth; dents(p, lift, depth, rim); return bedrock(p) + lift.x; }
`;
export const LAND_UV = `
vec2 landUV(vec2 p) { return vec2((p.x + 512.) / 1024., (256. - p.y) / 2048.); }
`;
/** Shadows of clouds that drift over the land, 1 in the sun. Needs tNoise. */
export const WEATHER = `
float overcast(vec3 p) {
  if (uCloud.w <= 0.) return 1.;
  vec2 q = p.xz - uSun.xz * ((190. - p.y) / max(uSun.y, .2)) + vec2(uCam.w * 6.6, uCam.w * -2.4);
  return 1. - uCloud.w * smoothstep(.54, .60, texture(tNoise, q / 760.).r);
}
`;
