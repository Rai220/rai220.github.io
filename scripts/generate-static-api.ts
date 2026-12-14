import { mkdir, writeFile } from "node:fs/promises";
import { portfolio } from "../shared/portfolio";

const dir = "dist/public/api";
await mkdir(dir, { recursive: true });
for (const lang of ["ru", "en"] as const) {
  for (const [name, items] of Object.entries(portfolio[lang])) {
    await writeFile(
      dir + "/" + name + (lang === "en" ? ".en" : "") + ".json",
      JSON.stringify(items, null, 2) + "\n",
    );
  }
}
