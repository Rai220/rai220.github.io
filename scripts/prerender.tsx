import { readFile, writeFile } from "node:fs/promises";
import { renderToString } from "react-dom/server";
import App from "../client/src/App";

const root = "dist/public/";
const shell = await readFile(root + "index.html", "utf8");
const placeholder = '<div id="root"></div>';
if (!shell.includes(placeholder)) throw new Error("Missing root element");
const html = shell.replace(
  placeholder,
  () => '<div id="root">' + renderToString(<App />) + "</div>",
);
await writeFile(root + "index.html", html);
await writeFile(
  root + "404.html",
  shell.replace(
    placeholder,
    '<div id="root"><main><h1>404</h1><a href="/">На главную</a></main></div>',
  ),
);
