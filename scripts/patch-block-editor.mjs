import { TAROT_ASSETS } from "../src/tarot-asset-data.js";
import { TAROT_CARD_NAMES, TAROT_POSITION_LABELS } from "../src/tarot-copy-data.js";
import { ASTROLOGY_BODY_LABELS } from "../src/astrology-page-copy.js";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { ZIWEI_PALACE_LABELS } from "../src/ziwei-fixed-tables.js";

const assetDirectory = "dist/assets";
const asset = readdirSync(assetDirectory).find((file) => /^numeria-app-runtime-.*\.js$/.test(file)) || "numeria-app-Cckhajir.js";
const target = `${assetDirectory}/${asset}`;
let source = readFileSync(target, "utf8");
source = source.replace(/;\(\(\)=>\{if\(window\.__NumeriaBlockEditorV2\)[\s\S]*?\/\* block-editor-v2-end \*\/\}\)\(\);/g, "");
source = source.replace(/;\(\(\)=>\{if\(window\.__NumeriaBlockEditorV1\)[\s\S]*?\/\* block-editor-end \*\/\}\)\(\);/g, "");
const baziCopyRuntime = readFileSync("src/four-pillars-copy-data.js","utf8").replaceAll("export const ","const ") + readFileSync("src/four-pillars-page-copy.js","utf8").replace(/^import .*;\n/gm,"").replaceAll("export function ","function ");
const baziFigureRuntime = readFileSync("src/four-pillars-figures.js","utf8").replace(/^import .*;\n/gm,"").replaceAll("export const ","const ").replaceAll("export function ","function ");
const baziA4Runtime = readFileSync("src/four-pillars-a4-plan.js","utf8").replaceAll("export function ","function ") + readFileSync("scripts/four-pillars-a4-runtime.js","utf8");
const baziPreviewRuntime = baziCopyRuntime + baziFigureRuntime + baziA4Runtime + readFileSync("src/four-pillars-draft-preview.js", "utf8").replace(/^import .*;\n/gm,"").replaceAll("export const ","const ").replaceAll("export function ","function ") + readFileSync("scripts/four-pillars-draft-preview-runtime.js","utf8");
const kigakuPreviewRuntime = readFileSync("src/kigaku-completed-preview.js", "utf8").replace(/^import .*;\n/gm, "").replaceAll("export const ", "const ").replaceAll("export function ", "function ");
const runtime = kigakuPreviewRuntime + baziPreviewRuntime + readFileSync("scripts/four-pillars-input-form-runtime.js", "utf8") + readFileSync("scripts/kigaku-input-form-runtime.js", "utf8") + readFileSync("scripts/block-editor-runtime.js", "utf8");
const figureRuntime = ["src/report-result-references.js", "src/report-figure-types.js", "src/report-figure-renderer.js", "src/report-page-figures.js"].map(path => readFileSync(path, "utf8").replace(/^import .*;\s*$/gm, "").replaceAll("export const ", "const ").replaceAll("export function ", "function ")).join("\n");
const pageCommentRuntime = readFileSync("src/report-page-comment.js", "utf8")
  .replace("export const ", "const ")
  .replace("export function ", "function ");
const hydrationRuntime = readFileSync("src/report-format-hydration.js", "utf8")
  .replace("export function ", "function ");
const resultContractRuntime = readFileSync("src/divination-result-contract.js", "utf8")
  .replaceAll("export const ", "const ")
  .replaceAll("export function ", "function ");
const availabilityRuntime = readFileSync("src/report-page-availability.js", "utf8")
  .replace(/^import .*divination-result-contract\.js";\s*/m, "")
  .replaceAll("export function ", "function ");
const catalogViewRuntime = readFileSync("src/report-page-catalog-view.js", "utf8")
  .replaceAll("export function ", "function ");
const visualSlotRuntime = readFileSync("src/report-visual-slot.js", "utf8")
  .replaceAll("export function ", "function ");
const numerologyRuntime = readFileSync("src/numerology-calculator.js", "utf8")
  .replaceAll("export const ", "const ").replaceAll("export function ", "function ")
  + readFileSync("src/numerology-name-input.js", "utf8").replace(/^import .*;\s*/gm, "")
    .replaceAll("export const ", "const ").replaceAll("export function ", "function ")
  + readFileSync("src/numerology-page-data.js", "utf8").replace(/^import .*;\s*/gm, "")
    .replaceAll("export function ", "function ")
  + readFileSync("src/numerology-result-checkpoint.js", "utf8").replace(/^import .*;\s*/gm, "")
    .replaceAll("export const ", "const ").replaceAll("export function ", "function ")
  + readFileSync("src/numerology-confirmed-result.js", "utf8").replace(/^import .*;\s*/gm, "")
    .replaceAll("export const ", "const ").replaceAll("export function ", "function ")
  + readFileSync("src/numerology-review-client.js", "utf8").replace(/^import .*;\s*/gm, "")
    .replaceAll("export async function ", "async function ").replaceAll("export function ", "function ")
  + readFileSync("scripts/numerology-name-form-runtime.js", "utf8");
const layoutRuntime = readFileSync("src/report-physical-page-plan.js", "utf8")
  .replace("export const ", "const ")
  .replace("export function ", "function ")
  + "\nwindow.NumeriaPhysicalPagePlan={createPhysicalPagePlan,A4_LAYOUT_CONTRACT_VERSION};\n";
const tarotRuntime = ["src/tarot-calculator.js", "src/tarot-reading-draft.js"].map(path => readFileSync(path, "utf8").replace(/^import .*;\s*/gm, "").replaceAll("export const ", "const ").replaceAll("export async function ", "async function ").replaceAll("export function ", "function ")).join("\n");
const ziweiRuntime = `\nconst ZIWEI_PALACE_LABELS=${JSON.stringify(ZIWEI_PALACE_LABELS)};\n` + readFileSync("src/ziwei-draft-renderer.js", "utf8").replace(/^import .*;\s*/gm, "").replaceAll("export const ", "const ").replaceAll("export function ", "function ") + readFileSync("scripts/ziwei-input-form-runtime.js", "utf8");
const astrologyRuntime = `\nconst ASTROLOGY_BODY_LABELS=${JSON.stringify(ASTROLOGY_BODY_LABELS)};\n` + readFileSync("src/astrology-draft-renderer.js", "utf8").replace(/^import .*;\s*/gm, "").replaceAll("export const ", "const ").replaceAll("export function ", "function ") + readFileSync("scripts/astrology-input-form-runtime.js", "utf8");
const tarotRegisteredRuntime = `\nconst TAROT_ASSETS=${JSON.stringify(TAROT_ASSETS)};\nconst TAROT_CARD_NAMES=${JSON.stringify(TAROT_CARD_NAMES)};\nconst TAROT_POSITION_LABELS=${JSON.stringify(TAROT_POSITION_LABELS)};\n` + readFileSync("src/tarot-draft-renderer.js", "utf8").replace(/^import .*;\s*/gm, "").replaceAll("export const ", "const ").replaceAll("export function ", "function ") + readFileSync("scripts/tarot-registered-runtime.js", "utf8");
writeFileSync(target, source + layoutRuntime + pageCommentRuntime + hydrationRuntime + resultContractRuntime + availabilityRuntime + catalogViewRuntime + visualSlotRuntime + numerologyRuntime + tarotRuntime + figureRuntime + readFileSync("scripts/completed-report-print-runtime.js", "utf8") + ziweiRuntime + astrologyRuntime + tarotRegisteredRuntime + runtime);
console.log(`Block editor v2 patched into ${target}.`);
