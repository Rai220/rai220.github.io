import ts from "typescript";
import { defineConfig, type Plugin } from "vite";
import { page } from "./client/page";

const dev: Plugin = {
  name: "portfolio-dev",
  apply: "serve",
  transformIndexHtml(html, ctx) {
    const { pathname } = new URL(ctx.originalUrl ?? ctx.path, "http://localhost");
    return page(html, pathname);
  },
};

// Frequent pieces of GLSL travel as two bytes, @@, @A … @Z. The first entry
// escapes a literal @. Keep the names and bindings seen by WebGL unchanged.
const words = [
  "@", "smoothstep(", "vec3(", "float ", "vec2(", "vec4(", "uniform ", "layout(location=",
  "gl_Position", "gl_VertexID", "texture(", "normalize(", "return ", "void main(){", "sampler2D ",
  "vPos", "tNoise", "mix(", "max(", "color", "length(", "vec3 ", "vec2 ", "vec4 ", "float(", "dot(", "uCam.",
];
const pack = (s: string) => words.reduce((text, word, i) => text.replaceAll(word, "@" + String.fromCharCode(64 + i)), s);
const glsl = /\b(uniform|gl_Position|vec[234]|float) /;
const compact = (text: string) => glsl.test(text) ? text
  .replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, "")
  .replace(/[ \t]*\n\s*/g, "\n")
  .replace(/ ?([*/=,;:?(){}<>&|]+) ?/g, "$1") : text;

/** The template tag unpacks the literal parts once, before inserting shared shader fragments. */
const shaders: Plugin = {
  name: "portfolio-shaders",
  apply: "build",
  enforce: "pre",
  resolveId(id) {
    if (id === "virtual:glsl") return "\0" + id;
  },
  load(id) {
    if (id !== "\0virtual:glsl") return;
    return `const words = ${JSON.stringify(words)};
      export default function shader(parts, ...values) {
        const raw = parts.map(s => s.replace(/@([@A-Z])/g, (_, c) => words[c.charCodeAt(0) - 64]));
        return String.raw({ raw }, ...values);
      }`;
  },
  transform(code, id) {
    if (!/\/world\/.*\.ts$/.test(id)) return;
    const cuts: [number, number, string][] = [],
      visit = (n: ts.Node) => {
        if (ts.isTemplateLiteral(n) && !ts.isTaggedTemplateExpression(n.parent)) {
          const parts = ts.isTemplateExpression(n) ? [n.head, ...n.templateSpans.map((s) => s.literal)] : [n];
          if (parts.some((p) => glsl.test(p.text))) {
            const fragments = parts.map((p) => compact(p.getText()));
            // Avoid interpreting a JavaScript escape as a dictionary entry.
            const plain = fragments.every((s) => !s.includes("\\"));
            parts.forEach((p, i) => {
              const text = plain ? (i ? "" : "__glsl") + pack(fragments[i]) : fragments[i];
              cuts.push([p.getStart(), p.getEnd(), text]);
            });
          }
        }
        ts.forEachChild(n, visit);
      };
    visit(ts.createSourceFile(id, code, ts.ScriptTarget.Latest, true));
    if (!cuts.length) return;
    for (const [from, to, text] of cuts.sort(([a], [b]) => b - a)) code = code.slice(0, from) + text + code.slice(to);
    return { code: 'import __glsl from "virtual:glsl";\n' + code, map: null };
  },
};

export default defineConfig({
  root: "client",
  plugins: [dev, shaders],
  esbuild: { charset: "utf8" },
  build: {
    target: "es2022",
    modulePreload: false,
    outDir: "../dist/public",
    emptyOutDir: true,
  },
});
