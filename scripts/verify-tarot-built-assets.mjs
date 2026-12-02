import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { TAROT_ASSETS } from "../src/tarot-asset-data.js";
const urls = new Set(Object.values(TAROT_ASSETS).flatMap(cards => Object.values(cards).map(a => a.url)));
for (const url of urls) {
  const value = readFileSync(`dist${url}`);
  assert.equal(createHash("sha256").update(value).digest("hex"), url.split("/").at(-1).split(".")[0]);
}
console.log(`Tarot production asset paths: ${urls.size} immutable card faces copied with matching SHA-256.`);
