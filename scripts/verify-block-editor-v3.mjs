import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { confirmedResultForBinding } from "../src/divination-result-contract.js";
import { REPORT_FIGURE_CSS } from "../src/report-figure-renderer.js";
import { createReportFigurePrintFormat } from "../src/report-page-figures.js";

const runtime = readFileSync("scripts/block-editor-runtime.js", "utf8");
const previewFunction = runtime.slice(runtime.indexOf("function isResultBlock("), runtime.indexOf("function renderBlock("));
const numericBlock = { type: "numerology-result", dataBinding: { source: "confirmed-result", methodKey: "numerology", resultKey: "core_numbers" } };
const numericResult = { methodKey: "numerology", status: "confirmed", calculationVersion: "fixture.v1", validationEvidence: ["fixture"], results: [{ resultKey: "core_numbers", data: { lifePath: 7, destiny: 3 } }] };
const tarotBlock = { type: "tarot-cards", dataBinding: { source: "confirmed-result", methodKey: "tarot", resultKey: "spread" } };
const tarotResult = { ...numericResult, methodKey: "tarot", results: [{ resultKey: "spread", data: { cards: [{ cardName: "The Sun", orientation: "reversed" }] } }] };
function preview(source, block) {
  return vm.runInNewContext(`${previewFunction};renderResultBlock(block)`, { block, confirmedResultForBinding, confirmedResultSource: () => source, T: { "numerology-result": "数秘術の結果", "tarot-cards": "タロットカード" }, esc: (value) => String(value) });
}
assert.match(preview(numericResult, numericBlock), /<dd>7<\/dd>/);
assert.match(preview([numericResult, tarotResult], tarotBlock), /The Sun（reversed）/);
for (const source of [null, tarotResult, { ...numericResult, status: "draft" }, { ...numericResult, calculationVersion: "" }, { ...numericResult, validationEvidence: [] }]) {
  assert.match(preview(source, numericBlock), /nbe-result-empty/);
}
assert.equal(confirmedResultForBinding(numericResult, { ...numericBlock.dataBinding, source: "draft" }), null);
const printStart = runtime.indexOf("function print(){");
const printFunction = runtime.slice(printStart, runtime.indexOf("document.addEventListener(", printStart));
const printSupport = runtime.slice(runtime.indexOf("const PRINT_PAGE_CSS="), runtime.indexOf("function measurePhysicalPlan("));
function printResult(source, block, blockers = [], popupBlocked = false) {
  let html = "";
  let detached = false;
  const printedBlock = { ...block, blockId: "result", content: "stale cached result" };
  vm.runInNewContext(`${previewFunction};${printSupport};${printFunction};print()`, {
    data: { pages: [{ layoutRegions: [{ columnBlocks: [[printedBlock]] }] }] },
    pageDefinitionsReady: true, pageDefinitions: [], status: "", render() {}, REPORT_FIGURE_CSS, createReportFigurePrintFormat,
    reportPublicationBlockers: () => blockers,
    measurePhysicalPlan: () => ({ physicalPages: [{ logicalPageId: "page", items: [{ regionId: "region", blockId: "result", sourceColumns: 1, columnIndex: 0 }] }] }),
    confirmedResultForBinding, confirmedResultSource: () => source,
    T: { "numerology-result": "数秘術の結果", "tarot-cards": "タロットカード" },
    esc: (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"),
    window: { open: (url, target, features) => {
      assert.equal(url, "about:blank");
      assert.equal(target, "_blank");
      if (popupBlocked || /noopener|noreferrer/.test(features || "")) return null;
      return { set opener(value) { assert.equal(value, null); detached = true; }, document: { write: (value) => { assert.equal(detached, true); html = value; }, close() {} } };
    } },
  });
  return html;
}
assert.match(printResult(numericResult, numericBlock), /<dd>7<\/dd>/);
assert.match(printResult(tarotResult, tarotBlock), /The Sun（reversed）/);
assert.doesNotMatch(printResult(numericResult, numericBlock), /stale cached result/);
assert.match(printResult({ ...numericResult, status: "draft" }, numericBlock), /nbe-result-empty/);
assert.match(printResult({ ...tarotResult, results: [{ resultKey: "spread", data: { cards: [{ cardName: "<script>bad</script>" }] } }] }, tarotBlock), /&lt;script&gt;bad&lt;\/script&gt;/);
assert.equal(printResult(numericResult, numericBlock, [{ title: "blocked", reason: "missing evidence" }]), "");
assert.equal(printResult(numericResult, numericBlock, [], true), "");
const measurementFunction = runtime.slice(runtime.indexOf("function measurePhysicalPlan("), runtime.indexOf("function print(){"));
const measuredFormat = { pages: ["opened", "unopened"].map((pageId) => ({ pageId, layoutRegions: [{ columns: 1, columnBlocks: [[{ blockId: pageId, type: "body", content: pageId }]] }] })) };
const beforeMeasurement = JSON.stringify(measuredFormat);
for (const fails of [false, true]) {
  let removed = false, markup = "", measured = false;
  const frame = {
    style: {}, setAttribute() {}, remove() { removed = true; },
    contentDocument: { open() {}, write(value) { markup = value; }, close() {},
      querySelector() { return {}; },
      querySelectorAll() { return ["opened", "unopened"].map((id, i) => ({ dataset: { printMeasure: id }, getBoundingClientRect: () => ({ height: 100 + i * 100 }) })); },
    },
    contentWindow: { getComputedStyle: () => ({ paddingTop: "75.59", paddingBottom: "75.59" }) },
  };
  const context = { data: measuredFormat, pageDefinitions: [], confirmedResultSource:()=>null, createReportFigurePrintFormat, document: { createElement: () => frame, body: { append() {} } }, esc: (value) => value,
    REPORT_FIGURE_CSS, window: { NumeriaPhysicalPagePlan: { createPhysicalPagePlan(format, heights, options) {
      measured = true;
      assert.deepEqual(JSON.parse(JSON.stringify(format)), measuredFormat);
      assert.deepEqual({ ...heights }, { opened: 100, unopened: 200 });
      assert.ok(options.contentHeightPx > 970 && options.contentHeightPx < 972);
      if (fails) throw new Error("measurement failure");
      return { physicalPages: [], warnings: [] };
    } } },
  };
  if (fails) assert.throws(() => vm.runInNewContext(`${previewFunction};${printSupport};${measurementFunction};measurePhysicalPlan()`, context), /measurement failure/);
  else vm.runInNewContext(`${previewFunction};${printSupport};${measurementFunction};measurePhysicalPlan()`, context);
  assert.equal(measured, true);
  assert.equal(removed, true);
  assert.match(markup, /data-print-measure="unopened"/);
  assert.match(markup, /width:210mm/);
  assert.equal(JSON.stringify(measuredFormat), beforeMeasurement);
}
const pageComment = readFileSync("src/report-page-comment.js", "utf8");
const cloudPatch = readFileSync("scripts/patch-block-editor-cloud-sync.mjs", "utf8");
const printPatch = readFileSync("scripts/patch-block-editor-print.mjs", "utf8");
const aiPatch = readFileSync("scripts/patch-ai-assist-ui.mjs", "utf8");

assert.match(runtime, /__NumeriaBlockEditorV3/);
assert.match(runtime, /schemaVersion:3/);
assert.match(runtime, /numeria:report-format:v1:ws_personal/);
assert.match(runtime, /numeria\.report-format\.blocks\.migration-backup\.v1/);
assert.match(runtime, /x\.version===1/);
assert.match(runtime, /\/api\/report-formats\/default/);
assert.match(runtime, /expectedRevision/);
assert.match(runtime, /競合 · 再読み込みが必要/);
assert.match(runtime, /サーバー保存済み/);
assert.match(runtime, /保存失敗 · 再試行/);
assert.match(runtime, /beforeunload/);
assert.match(runtime, /未保存の鑑定書フォーマットがあります/);
assert.match(runtime, /X-Workspace-Id/);
assert.match(runtime, /crypto\.randomUUID/);
assert.match(runtime, /cols-2/);
assert.match(runtime, /data-insert/);
assert.match(runtime, /data-type/);
assert.match(runtime, /data-v3-page-order/);
assert.match(runtime, /data-v3-block-move/);
assert.match(runtime, /data-block-column/);
assert.match(runtime, /data-block-page/);
assert.match(runtime, /numerology-result/);
assert.match(runtime, /tarot-cards/);
assert.match(runtime, /NumeriaConfirmedDivinationResult/);
assert.match(runtime, /NumeriaBlockEditorAiTarget/);
assert.match(runtime, /targetBlockId/);
assert.match(runtime, /characterSnapshot/);
assert.match(runtime, /pendingDraft/);
assert.match(runtime, /data-ai-adopt/);
assert.match(runtime, /sourceDataKeys/);
assert.match(runtime, /nine-star-ki/);
for (const methodKey of ["numerology", "tarot", "nine-star-ki", "four-pillars", "western-astrology", "zi-wei-dou-shu"]) {
  assert.match(runtime, new RegExp(`(?:^|[,{])(?:"${methodKey}"|${methodKey.replaceAll("-", "\\-")})?:?\\{label:[^}]+catalogSelectable:true`), `${methodKey} must be selectable for its fixed-page catalog`);
}
assert.match(runtime, /data-v3-divination-visuals/);
assert.match(runtime, /assets\/divination-visuals/);
assert.match(runtime, /data-print/);
assert.match(runtime, /function print\(\)/);
assert.match(runtime, /if\(!pageDefinitionsReady\)\{status="ページの利用条件を確認中です。読み込み完了後にもう一度お試しください。"/);
assert.match(runtime, /reportPublicationBlockers\(data,pageDefinitions,confirmedResultSource\(\)\)/);
assert.match(runtime, /発行できません：\$\{blockers\[0\]\.title\} — \$\{blockers\[0\]\.reason\}/);
assert.match(runtime, /measurePhysicalPlan/);
assert.match(runtime, /NumeriaPhysicalPagePlan/);
assert.match(runtime, /restoreBackup/);
assert.match(runtime, /data-v3-format-backups/);
assert.match(runtime, /data-restore-backup/);
assert.match(runtime, /NumeriaBlockEditorPrintToPdf/);
assert.match(runtime, /pageLimit=3/);
assert.match(runtime, /このプランでは自由ページは/);
assert.match(runtime, /pageKind:"free"/);
assert.match(runtime, /makePage\("鑑定書","cover"\),makePage\("鑑定のまとめ"\)/);
assert.match(runtime, /p\.pageKind=p\.pageDefinitionId\?"fixed":p\.pageKind==="cover"\?"cover":"free"/);
assert.match(runtime, /const isFixedPage=page=>Boolean\(page\?\.pageDefinitionId\),isFreePage=page=>/);
assert.match(runtime, /match\(\/\^自由ページ \(\\d\+\)\$\/\)/);
assert.match(runtime, /自由ページを追加しました/);
assert.match(runtime, /自由ページを追加/);
assert.match(runtime, /自由ページを複製/);
assert.match(runtime, /自由ページを削除/);
assert.match(runtime, /if\(!isFreePage\(current\(\)\)\)return/);
assert.match(runtime, /titleField\.disabled=fixedPage/);
assert.match(runtime, /titleSection\?\.querySelectorAll\("input,textarea,button"\)/);
assert.match(runtime, /data-v3-page-limit/);
assert.match(runtime, /v3PageLimitBound/);
assert.match(runtime, /data-block-page][\s\S]*data\.pages\.filter\(isFreePage\)\.length>=pageLimit/);
assert.match(runtime, /\/api\/report-page-definitions/);
assert.match(runtime, /let methodKey=data\.selectedDivination/);
assert.match(runtime, /methodKey=\$\{encodeURIComponent\(methodKey\)\}/);
assert.match(runtime, /if\(methodKey!==data\.selectedDivination\)return/);
assert.match(runtime, /pageDefinitions\.filter\(definition=>definition\.tier==="basic"\)\.forEach\(definition=>\{ensurePageSelection\(definition\.pageDefinitionId\);ensureFixedPage\(definition\.pageDefinitionId\)\}\)/);
assert.match(runtime, /rebaseHydratedReportFormat\(last,data/);
assert.match(runtime, /if\(hydration\.changed\)\{last=hydration\.serialized;dirty=true\}/);
assert.match(runtime, /resultConnected:false/);
assert.match(runtime, /ページ台帳は確認できます。確定結果スキーマが未接続/);
assert.match(runtime, /data\.selectedDivination=e\.target\.value;pageDefinitions=\[\];remember\(\);render\(\);void loadPageDefinitions\(\)/);
assert.match(runtime, /data-v3-page-definitions/);
assert.match(runtime, /結果が確定した場合のみ追加できます/);
assert.match(runtime, /function renderDefinitionCatalog\(definitions\)/);
assert.match(runtime, /function renderDefinitionRow\(definition\)/);
assert.match(runtime, /items\.map\(renderDefinitionRow\)\.join\(""\)/);
assert.match(runtime, /function renderFixedPageVisualSlot\(page\)/);
assert.match(runtime, /if\(!definition\.visualRequired\)return ""/);
assert.match(runtime, /data-report-visual-slot/);
assert.match(runtime, /renderReportPageFigures\(definition,confirmedResultSource\(\)\)/);
assert.match(runtime, /buildReportPageCatalogView\(definitions\)/);
assert.match(runtime, /data-page-definition-id=/);
assert.match(runtime, /data-renderer-type=/);
assert.match(runtime, /表示タイプ：\$\{esc\(definition\.rendererLabel\)\}（\$\{esc\(definition\.rendererType\)\}）/);
assert.match(runtime, /利用可能なページ定義（\$\{pageDefinitions\.length\}件）/);
assert.match(runtime, /assessReportPageAvailability\(definition,confirmedResultSource\(\)\)/);
assert.match(runtime, /発行不可：\$\{esc\(availability\.reason\)\}/);
assert.match(runtime, /orderedDefinitions\(view\.basic\)/);
assert.match(runtime, /orderedDefinitions\(view\.additional\)/);
assert.match(runtime, /data-page-tier="basic"/);
assert.match(runtime, /data-page-tier="additional"/);
assert.match(runtime, /基本ページ（\$\{basic\.length\}）/);
assert.match(runtime, /追加ページ・Pro（\$\{additional\.length\}）/);
assert.match(runtime, /<details data-page-tier="additional">/);
assert.match(runtime, /pageSelection:\[\]/);
assert.match(runtime, /function pageSelectionFor\(definition\)/);
assert.match(runtime, /visible:definition\.tier==="basic"/);
assert.match(runtime, /data-page-visibility/);
assert.match(runtime, /function setPageVisibility\(pageDefinitionId,visible\)/);
assert.match(runtime, /data\.pageSelection\.push\(selection\)/);
assert.match(runtime, /selection\.visible=visible;if\(visible\)ensureFixedPage\(pageDefinitionId\);remember\(\)/);
assert.match(runtime, /内容は保持されます/);
assert.match(runtime, /function setPageDefinitionTitle\(pageDefinitionId,title\)/);
assert.match(runtime, /function ensurePageSelection\(pageDefinitionId\)/);
assert.match(runtime, /data-page-definition-title/);
assert.match(runtime, /元の定義：/);
assert.match(runtime, /if\(titleBlock\)titleBlock\.content=title;else page\.layoutRegions\[0\]\.columnBlocks\[0\]\.unshift\(makeBlock\("page-title",title\)\)/);
assert.match(runtime, /if\(titleBlock\)titleBlock\.content=selection\.title;else page\.layoutRegions\[0\]\.columnBlocks\[0\]\.unshift\(makeBlock\("page-title",selection\.title\)\)/);
assert.match(runtime, /ページタイトルを変更しました/);
assert.match(runtime, /syncReportPageCommentBlocks\(page,selection,makeBlock\)/);
assert.match(runtime, /role:REPORT_PAGE_COMMENT_ROLES\.has\(b\?\.role\)\?b\.role:null/);
assert.match(runtime, /generated=REPORT_PAGE_COMMENT_ROLES\.has\(b\.role\)/);
assert.match(runtime, /generated\?"":`<button data-copy=/);
assert.match(runtime, /customComment:\{visible:true,content:""\}/);
assert.match(runtime, /function setPageComment\(pageDefinitionId,update\)/);
assert.match(runtime, /function ensureFixedPage\(pageDefinitionId\)/);
assert.match(runtime, /data-page-comment-visibility/);
assert.match(runtime, /data-page-comment=/);
assert.match(runtime, /独自コメントをOFFにしました（内容は保持されます）/);
assert.match(pageComment, /custom-comment-heading/);
assert.match(runtime, /function orderedDefinitions\(definitions\)/);
assert.match(runtime, /function movePageDefinition\(pageDefinitionId,direction\)/);
assert.match(runtime, /data-page-definition-up/);
assert.match(runtime, /data-page-definition-down/);
assert.match(runtime, /selections\.forEach\(\(selection,index\)=>selection\.order=index\)/);
assert.match(runtime, /出力順/);
assert.match(runtime, /ページ順序を変更しました/);
assert.match(runtime, /plan\.physicalPages\.map/);
assert.match(runtime, /data-logical-page/);
assert.match(runtime, /data-block-id/);
assert.match(runtime, /@media\(max-width:760px\)/);
assert.doesNotMatch(runtime, /width:620px/);
assert.doesNotMatch(runtime, /\.nbe-a4\.two\{display:block/);
assert.match(cloudPatch, /v3 uses ACK-based persistence/);
assert.match(printPatch, /v3 owns print rendering/);
assert.match(aiPatch, /targetBlockId/);

console.log("Block editor v3 runtime contract verified.");
