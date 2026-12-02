import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { TAROT_CARD_IDS, TAROT_SPREAD_POSITIONS } from "../src/tarot-calculator.js";
const sources = [0, 1].map(i => JSON.parse(readFileSync(`test-fixtures/tarot-source/source-${i}.json`, "utf8")));
const records = [], names = {}, labels = {}, edges = {}, clean = x => x.replace(/<\/?code>/g, "").trim();
const add = (copyId, text, index, positionIds = []) => records.push({ copyId, text, short: text.slice(0, text.indexOf("。") + 1), positionIds,
  copyVersion: `ns.tar.copy.draft.2026-10-20.${index + 1}`, shortVersion: "ns.tar.short.registration.2026-12-02.1", sourceUrl: sources[index].url, reviewStatus: "draft", releaseEnabled: false });
for (const line of sources[0].text.split("\n")) {
  if (!line.startsWith("| ")) continue;
  const row = line.slice(1, -1).split(/(?<!\\)\|/).map(clean);
  if (row.length === 4 && TAROT_CARD_IDS.includes(row[0])) { names[row[0]] = row[1]; add(`tar.card.${row[0]}.upright.base`, row[2], 0); add(`tar.card.${row[0]}.reversed.base`, row[3], 0); }
}
let spread = "", section = "";
for (const line of sources[1].text.split("\n")) {
  if (line.startsWith("## ")) section = line;
  if (line.startsWith("### ")) spread = line.split("｜")[1];
  if (line.startsWith("配置の本文：")) add(`tar.spread.${spread}.reading`, line.slice(6), 1, TAROT_SPREAD_POSITIONS[spread]);
  if (!line.startsWith("| ")) continue;
  const row = line.slice(1, -1).split(/(?<!\\)\|/).map(clean);
  if (row.length !== 3) continue;
  if (section.includes("8配置") && TAROT_SPREAD_POSITIONS[spread]?.includes(row[0])) { add(`tar.position.${spread}.${row[0]}`, row[2], 1, [row[0]]); (labels[spread] ||= {})[row[0]] = row[1]; }
  if (section.includes("接続線7") && Object.hasOwn(TAROT_SPREAD_POSITIONS, row[0])) edges[row[0]] = row[1].split("／").map(pair => pair.split(" → "));
  if (section.includes("回答・行動・比較・テーマ") && row[0].startsWith("tar.")) add(row[0], row[2], 1, row[1] === "対象配置の全位置" ? ["*"] : row[1].split("／"));
}
if (records.length !== 242 || new Set(records.map(r => r.copyId)).size !== 242 || records.some(r => !r.text || !r.short)) throw Error(`TAROT_COPY_COVERAGE:${records.length}`);
for (const [spread, positions] of Object.entries(TAROT_SPREAD_POSITIONS)) {
  if (Object.keys(labels[spread] || {}).length !== positions.length) throw Error("TAROT_POSITION_COVERAGE");
  if (spread !== "one-oracle" && (!edges[spread]?.length || edges[spread].some(pair => pair.length !== 2 || pair.some(id => !positions.includes(id))))) throw Error("TAROT_EDGE_SCOPE");
}
const oldHistory = existsSync("src/tarot-copy-history.js") ? (await import("../src/tarot-copy-history.js")).TAROT_COPY_HISTORY : [];
for (const row of oldHistory) { const current = records.find(r => r.copyId === row.copyId && r.copyVersion === row.copyVersion); if (current && JSON.stringify(row) !== JSON.stringify(current)) throw Error("TAROT_COPY_VERSION_REUSED"); }
const current = new Set(records.map(r => `${r.copyId}:${r.copyVersion}`)), historical = [...new Map(oldHistory.filter(r => !current.has(`${r.copyId}:${r.copyVersion}`)).map(r => [`${r.copyId}:${r.copyVersion}`, r])).values()];
const sourcesManifest = sources.map(s => ({ url: s.url, sha256: createHash("sha256").update(s.text).digest("hex") }));
writeFileSync("src/tarot-copy-data.js", `// Generated user-owned drafts; no formal approval.\nexport const TAROT_COPY_SOURCES=${JSON.stringify(sourcesManifest, null, 2)};\nexport const TAROT_COPY_RECORDS=${JSON.stringify(records, null, 2)};\nexport const TAROT_CARD_NAMES=${JSON.stringify(names, null, 2)};\nexport const TAROT_POSITION_LABELS=${JSON.stringify(labels, null, 2)};\nexport const TAROT_RELATION_EDGES=${JSON.stringify(edges, null, 2)};\n`);
writeFileSync("src/tarot-copy-history.js", `import { TAROT_COPY_RECORDS } from "./tarot-copy-data.js";\nexport const TAROT_COPY_HISTORY=[...${JSON.stringify(historical, null, 2)},...TAROT_COPY_RECORDS];\n`);
console.log("242 Tarot texts, 78 card IDs, 38 position labels and seven endpoint manifests recovered.");
