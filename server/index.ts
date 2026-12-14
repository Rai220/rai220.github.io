import express from "express";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { portfolio } from "../shared/portfolio";

const app = express();
const server = createServer(app);
for (const key of Object.keys(portfolio.ru) as (keyof typeof portfolio.ru)[]) {
  app.get("/api/" + key, (req, res) =>
    res.json(portfolio[req.query.lang === "en" ? "en" : "ru"][key]),
  );
  for (const lang of ["ru", "en"] as const) {
    app.get("/api/" + key + (lang === "en" ? ".en" : "") + ".json", (_, res) =>
      res.json(portfolio[lang][key]),
    );
  }
}
app.use("/api", (_, res) => res.sendStatus(404));

if (app.get("env") === "development") {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: { server } },
  });
  app.use(vite.middlewares);
} else {
  const root = resolve("dist/public");
  app.use(express.static(root));
  app.use((_, res) => res.status(404).sendFile(resolve(root, "404.html")));
}
server.listen(Number(process.env.PORT || 5000), "0.0.0.0");
