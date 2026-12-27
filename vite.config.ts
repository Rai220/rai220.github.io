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

/** Shaders travel as strings, which no minifier touches: comments and spacing go here, a tenth of the whole world. */
const shaders: Plugin = {
  name: "portfolio-shaders",
  apply: "build",
  enforce: "pre",
  transform(code, id) {
    if (!/\/world\/.*\.ts$/.test(id)) return;
    const cuts: [number, number, string][] = [],
      visit = (n: ts.Node) => {
        if (ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) {
          const text = n.getText();
          if (/\b(uniform|gl_Position|vec[234]|float) /.test(text))
            cuts.push([n.getStart(), n.getEnd(), text
              .replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, "")
              .replace(/[ \t]*\n\s*/g, "\n")
              .replace(/ ?([*/=,;:?(){}<>&|]+) ?/g, "$1")]);
        }
        ts.forEachChild(n, visit);
      };
    visit(ts.createSourceFile(id, code, ts.ScriptTarget.Latest, true));
    return { code: cuts.reduceRight((all, [from, to, text]) => all.slice(0, from) + text + all.slice(to), code), map: null };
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
