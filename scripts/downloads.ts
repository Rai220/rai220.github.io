// Counts the downloads of the GigaChat SDK in the public PyPI logs and writes them into shared/portfolio.ts:
//   npx tsx scripts/downloads.ts
import { readFileSync, writeFileSync } from "node:fs";

const FILE = "shared/portfolio.ts",
  ask = async (query: string) => {
    const answer = await fetch("https://sql-clickhouse.clickhouse.com/?user=demo", { method: "POST", body: query });
    if (!answer.ok) throw Error(`ClickPy answers ${answer.status}`);
    return (await answer.text()).trim().split("\t");
  },
  [total, year, day] = await ask(
    `SELECT sum(count), sumIf(count, date > (SELECT max(date) FROM pypi.pypi_downloads_per_day WHERE project = 'gigachat') - 365), max(date)
     FROM pypi.pypi_downloads_per_day WHERE project = 'gigachat' FORMAT TSV`,
  );
if (!(+total > 2e6 && +year > 0)) throw Error(`That cannot be right: ${total}, ${year}`);
const source = readFileSync(FILE, "utf8"),
  line = `export const downloads = { total: ${total}, year: ${year}, day: "${day.split("-").reverse().join(".")}" };`;
writeFileSync(FILE, source.replace(/export const downloads = .*;/, line));
console.log(line);
