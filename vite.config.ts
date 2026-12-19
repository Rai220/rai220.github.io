import { defineConfig } from "vite";
import { page } from "./client/page";

export default defineConfig({
  root: "client",
  plugins: [
    {
      name: "portfolio-dev",
      apply: "serve",
      transformIndexHtml(html, ctx) {
        const { pathname } = new URL(
          ctx.originalUrl ?? ctx.path,
          "http://localhost",
        );
        return page(html, pathname);
      },
    },
  ],
  esbuild: { charset: "utf8" },
  build: {
    target: "es2020",
    modulePreload: false,
    outDir: "../dist/public",
    emptyOutDir: true,
  },
});
