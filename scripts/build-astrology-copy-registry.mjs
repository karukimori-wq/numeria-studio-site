import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const previousHistory = (await import("../src/astrology-copy-history.js")).ASTROLOGY_COPY_HISTORY.map(row => ({ ...row }));
const sources = [1, 2, 3].map(i => JSON.parse(readFileSync(`test-fixtures/astrology-source/source-${i}.json`, "utf8")));
const records = [], clean = value => value.replace(/<\/?code>/g, "").trim();
sources.forEach((source, index) => {
  let section = "";
  const add = (copyId, text) => records.push({ copyId, text, short: text.includes("。") ? text.slice(0, text.indexOf("。") + 1) : text,
    copyVersion: `ns.ast.copy.draft.2026-10-20.${index + 1}`, shortVersion: "ns.ast.short.registration.2026-12-01.1",
    sourceUrl: source.url, reviewStatus: "draft", releaseEnabled: false });
  for (const line of source.text.split("\n")) {
    if (line.startsWith("## ")) section = line;
    if (!line.startsWith("| ")) continue;
    const row = line.slice(1, -1).split(/(?<!\\)\|/).map(clean), key = row[0].split(" ")[0];
    if (index === 0) {
      if (row.length === 2 && key.startsWith("ast.")) add(key, row[1]);
      else if (section.includes("天体の役割10") && row.length === 2 && /^[A-Z][a-z]+$/.test(key)) add(`ast.planet.${key}.role`, row[1]);
      else if (section.includes("星座の表し方12") && row.length === 2 && /^[a-z]+$/.test(key)) add(`ast.sign.${key}.style`, row[1]);
      else if (section.includes("ハウスの領域12") && row.length === 2 && /^(?:[1-9]|1[0-2])$/.test(key)) add(`ast.house.${key}.domain`, row[1]);
      else if (section.includes("アスペクト20") && row.length === 5 && ["conjunction", "sextile", "square", "trine", "opposition"].includes(key)) ["natal", "synastry", "composite", "transit"].forEach((kind, i) => add(`ast.aspect.${key}.${kind}`, row[i + 1]));
    } else if (index === 1) {
      if (row.length === 2 && key.startsWith("ast.")) add(key, row[1]);
      else if (section.includes("天体ペア45") && row.length === 2 && /^[A-Z][a-z]+ \/ [A-Z][a-z]+$/.test(row[0])) add(`ast.pair.${row[0].replace(" / ", ".")}.theme`, row[1]);
    } else {
      const planet = section.match(/｜(\w+) × 12ハウス/)?.[1];
      if (planet && row.length === 2 && /^(?:[1-9]|1[0-2])$/.test(key)) add(`ast.planet-house.${planet}.${key}`, row[1]);
    }
  }
});
if (records.length !== 308 || new Set(records.map(row => row.copyId)).size !== 308 || records.some(row => !row.text)) throw Error(`ASTROLOGY_COPY_COVERAGE:${records.length}`);
const manifest = sources.map(source => ({ url: source.url, sha256: createHash("sha256").update(source.text).digest("hex") }));
const currentKeys = new Set(records.map(row => `${row.copyId}:${row.copyVersion}`));
const old = [...new Map(previousHistory.filter(row => !currentKeys.has(`${row.copyId}:${row.copyVersion}`)).map(row => [`${row.copyId}:${row.copyVersion}`, row])).values()];
for (const previous of previousHistory) {
  const current = records.find(row => row.copyId === previous.copyId && row.copyVersion === previous.copyVersion);
  if (current && JSON.stringify(current) !== JSON.stringify(previous)) throw Error(`ASTROLOGY_COPY_VERSION_REUSED:${previous.copyId}`);
}
writeFileSync("src/astrology-copy-data.js", `// Generated from user-owned Notion drafts; publication remains disabled.\nexport const ASTROLOGY_COPY_SOURCES = ${JSON.stringify(manifest, null, 2)};\nexport const ASTROLOGY_COPY_RECORDS = ${JSON.stringify(records, null, 2)};\n`);
writeFileSync("src/astrology-copy-history.js", `import { ASTROLOGY_COPY_RECORDS } from "./astrology-copy-data.js";\n// Generated superseded versions plus the current pinned registry.\nexport const ASTROLOGY_COPY_HISTORY = [...${JSON.stringify(old, null, 2)}, ...ASTROLOGY_COPY_RECORDS];\n`);
console.log("Recovered 308 unique Astrology draft texts with source hashes and registered short fields.");
