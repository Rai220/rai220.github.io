import { spare, type Job } from "./idle";

export type GL = WebGL2RenderingContext;

export interface Program {
  use(): Program;
  /** Uniform location by name, looked up once. */
  u(name: string): WebGLUniformLocation | null;
  /** The driver has decided about it, one way or the other. */
  ready(): boolean;
  /** The driver has turned it down. Ask only when it is ready. */
  refused(): boolean;
}

/** Without these there is no picture worth showing. The ground has several faces and looks after itself. */
const VITAL = ["sky", "cast", "crag", "letters", "sheet", "shade", "smooth shade"];
/** Stands in for whatever a driver turns down: it draws nothing, so the thing is missing and the rest is not. */
let blank: WebGLProgram | null = null;

function link(gl: GL, vs: string, fs: string) {
  const p = gl.createProgram()!,
    parts = [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ].map(([type, source]) => {
      const s = gl.createShader(type as number)!;
      gl.shaderSource(s, "#version 300 es\n" + source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
  gl.linkProgram(p);
  return { p, parts };
}

/**
 * A shader program. It is compiled when somebody first asks for it, or in a spare moment, and never waited for:
 * drivers that support KHR_parallel_shader_compile build many of them at the same time. Without it a fence
 * behind the order tells when the driver has worked its way there.
 */
export function program(gl: GL, vs: string, fs: string, name: string): Program {
  const parallel = gl.getExtension("KHR_parallel_shader_compile"),
    seen = new Map<string, WebGLUniformLocation | null>();
  let p: WebGLProgram | null = null,
    parts: WebGLShader[] = [],
    fence: WebGLSync | null = null,
    linked = false,
    refusal: Error | null = null;
  const start = () => {
    if (p) return p;
    ({ p, parts } = link(gl, vs, fs));
    if (!parallel) {
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
    return p;
  };
  const check = () => {
    if (linked) return p!;
    start();
    linked = true;
    if (!gl.getProgramParameter(p!, gl.LINK_STATUS) && !gl.isContextLost()) {
      refusal = Error(name + ": " + (parts.map((s) => gl.getShaderInfoLog(s)).join("") || gl.getProgramInfoLog(p!)));
      console.warn(refusal);
      return (p = blank ??= link(gl, "void main() { gl_Position = vec4(2., 2., 2., 1.); }", "precision lowp float; out vec4 color; void main() { color = vec4(0.); }").p);
    }
    BLOCKS.forEach((name, i) => {
      const block = gl.getUniformBlockIndex(p!, name);
      if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(p!, block, i);
    });
    gl.useProgram(p);
    // Every sampler keeps one texture unit for the life of the page.
    for (const [sampler, unit] of Object.entries(UNITS)) {
      if (!vs.includes(sampler) && !fs.includes(sampler)) continue;
      const at = gl.getUniformLocation(p!, sampler);
      if (at) gl.uniform1i(at, unit);
    }
    return p!;
  };
  const made: Program = {
    use() {
      gl.useProgram(check());
      if (refusal && VITAL.includes(name)) throw refusal;
      return this;
    },
    u(key) {
      if (!seen.has(key)) seen.set(key, gl.getUniformLocation(check(), key));
      return seen.get(key)!;
    },
    ready() {
      if (linked) return true;
      const p = start();
      if (parallel) return gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR);
      return !fence || gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.UNSIGNALED;
    },
    refused() {
      check();
      return !!refusal;
    },
  };
  // Asking for the result makes the browser wait for it. Better in a spare moment than at the first look at a place.
  spare(finish(made));
  return made;
}
function* finish(p: Program): Job {
  while (!p.ready()) yield true;
  p.use();
}

/** Uniform blocks by binding point. */
const BLOCKS = ["Frame", "Pits"];
export const UNITS = {
  tHeight: 0,
  tNormal: 1,
  tShade: 2,
  tNoise: 3,
  tBones: 4,
  tRelief: 5,
  tSky: 6,
  tCloud: 7,
  tMirror: 8,
  tScreen: 9,
  tGalaxy: 10,
  tMoon: 11,
  tSalt: 12,
  tBalls: 13,
  tScree: 14,
  tTiles: 15,
  tBed: 16,
  tRays: 17,
  tCrag: 18,
  tCast: 19,
  tSheet: 20,
  tWord: 21,
  tPrint: 22,
  tRaw: 23,
  tFilmA: 24,
  tFilmB: 25,
};
export type Unit = keyof typeof UNITS;

export function texture(
  gl: GL,
  unit: Unit,
  [internal, format, type]: [number, number, number],
  w: number,
  h: number,
  data: ArrayBufferView | null,
  { linear = true, mips = false, wrap = gl.CLAMP_TO_EDGE as number, aniso = 0 } = {},
) {
  const t = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0 + UNITS[unit]);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  const mag = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : mag);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  const ext = aniso && gl.getExtension("EXT_texture_filter_anisotropic");
  if (ext)
    gl.texParameterf(
      gl.TEXTURE_2D,
      ext.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(aniso, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)),
    );
  return t;
}

export function buffer(
  gl: GL,
  data: AllowSharedBufferSource | number,
  target: number = gl.ARRAY_BUFFER,
  usage: number = gl.STATIC_DRAW,
) {
  const b = gl.createBuffer()!;
  gl.bindBuffer(target, b);
  if (typeof data === "number") gl.bufferData(target, data, usage);
  else gl.bufferData(target, data, usage);
  return b;
}
