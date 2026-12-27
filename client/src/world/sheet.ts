import { program, texture, UNITS, type GL, type Program, type Unit } from "./gl";

const VS = `precision highp float; out vec2 vUV;
void main() { vUV = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vUV * 2. - 1., 0., 1.); }`;
const FS = `precision highp float; uniform sampler2D tSheet; uniform vec4 uPart[4]; uniform float uCut; in vec2 vUV; out vec4 color;
float part(vec4 p) { return p.z > 0. ? texture(tSheet, p.xy + vec2(vUV.x, 1. - vUV.y) * p.zw).r : 1.; }
void main() {
  color = vec4(part(uPart[0]), part(uPart[1]), part(uPart[2]), part(uPart[3]));
  color.rgb *= mix(1., color.a, uCut);
}`;

/** One grey picture on a sheet: left, top, width and height as shares of the whole. */
export type Part = readonly [number, number, number, number];
let join: Program | null = null;

/**
 * Data pictures travel as grey WebP, several side by side: that keeps every channel sharp and small.
 * Here they become the channels of one texture again. A missing channel is 1. With `cut` the fourth
 * channel is coverage and the others are multiplied by it.
 */
export async function sheet(gl: GL, unit: Unit, url: string, [w, h]: number[], parts: Part[], { aniso = 0, cut = false } = {}) {
  join ??= program(gl, VS, FS, "sheet");
  join.ready();
  const image = new Image();
  image.src = url;
  await image.decode();
  while (!join.ready()) await new Promise((done) => setTimeout(done, 15));
  const grey = texture(gl, "tSheet", [gl.R8, gl.RED, gl.UNSIGNED_BYTE], 1, 1, new Uint8Array(1));
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image);
  const out = texture(gl, unit, [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], w, h, null, { mips: true, aniso }),
    target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
  gl.viewport(0, 0, w, h);
  gl.disable(gl.DEPTH_TEST);
  gl.uniform4fv(join.use().u("uPart"), [0, 1, 2, 3].flatMap((i) => parts[i] ?? [0, 0, 0, 0]));
  gl.uniform1f(join.u("uCut"), cut ? 1 : 0);
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(target);
  gl.deleteTexture(grey);
  gl.activeTexture(gl.TEXTURE0 + UNITS[unit]);
  gl.bindTexture(gl.TEXTURE_2D, out);
  gl.generateMipmap(gl.TEXTURE_2D);
  return out;
}
