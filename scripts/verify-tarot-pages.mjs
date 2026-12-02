import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";
import { TAROT_CARD_IDS, TAROT_SPREAD_POSITIONS } from "../src/tarot-calculator.js";
import { TAROT_ASSETS, TAROT_ART_STYLES } from "../src/tarot-asset-data.js";
import { TAROT_COPY_RECORDS, TAROT_RELATION_EDGES } from "../src/tarot-copy-data.js";
import { TAROT_COPY_HISTORY } from "../src/tarot-copy-history.js";
import { createTarotReadingSnapshot, tarotSelectionKey } from "../src/tarot-reading-draft.js";
import { buildTarotRegisteredDraft } from "../src/tarot-registered-draft.js";
import { renderTarotDraftPage } from "../src/tarot-draft-renderer.js";
import { validateReportFigure, renderReportFigure } from "../src/report-figure-renderer.js";
import { reportFigureTypesForPage } from "../src/report-figure-types.js";
import { reportPageDefinitionsFor } from "../src/report-page-definitions.js";
import { calculateReadingSnapshot, readingReferenceConflict } from "../src/reading-calculation.js";
import { freezeCompletedReadingReport } from "../src/completed-reading-report.js";
const customer = { id: "tar-person", name: "架空", birthday: "2000-01-01" };
function reading(spreadId, change = {}) {
  const editor = { spreadId, selections: TAROT_SPREAD_POSITIONS[spreadId].map((_, i) => ({ cardIndex: i, reversed: i % 2 === 1, text: `位置メモ${i}` })), deckSize: 78, reversalsEnabled: true,
    referenceDate: "2026-12-02", question: "検証用の問い", situation: "以前の現状メモ", advice: "以前の助言", action: "以前の行動", overall: "以前のまとめ", artDeck: "rider-waite", artStyle: "mucha-nouveau",
    theme: spreadId === "choice-five" ? "work" : "love", optionA: "A案", optionB: "B案", partnerRef: "相手の識別", relationshipKind: "partners", textEdits: {}, pageComments: {}, ...change };
  editor.confirmationKey = tarotSelectionKey(customer, editor);
  return createTarotReadingSnapshot({ id: `tar-pages-${spreadId}`, customer, editor });
}
assert.equal(TAROT_COPY_RECORDS.length, 242); assert.equal(new Set(TAROT_COPY_RECORDS.map(r => r.copyId)).size, 242);
assert.equal(TAROT_ART_STYLES.length, 30);
for (const style of TAROT_ART_STYLES) { assert.equal(new Set(Object.values(TAROT_ASSETS[style.id]).map(a=>a.sha256)).size,78); }
for (const style of TAROT_ART_STYLES) for (const id of TAROT_CARD_IDS) {
  const asset = TAROT_ASSETS[style.id][id], file = readFileSync(asset.url.slice(1));
  assert.equal(createHash("sha256").update(file).digest("hex"), asset.sha256);
  if (TAROT_CARD_IDS.indexOf(id) >= 22) { assert.equal(asset.kind, "original-symbolic"); assert.ok(file.toString().includes(`>${id}</text>`)); }
}
assert.equal(new Set(TAROT_CARD_IDS.slice(22).map(id => TAROT_ASSETS["mucha-nouveau"][id].sha256)).size, 56);
for (const name of readdirSync("assets/tarot-decks/frozen")) assert.equal(createHash("sha256").update(readFileSync(`assets/tarot-decks/frozen/${name}`)).digest("hex"), name.split(".")[0], "content-addressed images remain immutable");
const expected = { "one-oracle": [1,2,5], "three-time": [1,2,3,4,5], "choice-five": [1,2,4,5,10,11], "relationship-six": [1,2,4,5,6,7,8,9], "horseshoe-seven": [1,2,3,4,5,6], "celtic-cross": [1,2,3,4,5], "three-months": [1,2,4,12], "problem-solving-three": [1,2,4,6,13] };
let candidates = 0;
for (const spread of Object.keys(TAROT_SPREAD_POSITIONS)) {
  const value = reading(spread), draft = await buildTarotRegisteredDraft(value, "pro");
  assert.equal(draft.pages.length, 13);
  assert.deepEqual(draft.pages.filter(p => p.status === "calculated").map(p => Number(p.pageDefinitionId.slice(-2))), expected[spread]);
  candidates += expected[spread].length;
  assert.deepEqual((await buildTarotRegisteredDraft(value, "free")).pages.map(p => p.pageDefinitionId), ["TAR-01","TAR-02","TAR-05","TAR-06"]);
  for (const p of draft.pages.filter(p => p.status === "calculated")) {
    const n = Number(p.pageDefinitionId.slice(-2)), count = n === 1 ? 1 : [4,5,6,8].includes(n) ? 2 : n === 11 ? 5 : n === 3 || n === 12 || n === 13 ? 3 : value.tarotCalculation.cards.length;
    assert.equal(p.frames.length, count);
    assert.deepEqual(p.figures.map(f => f.type), reportFigureTypesForPage(reportPageDefinitionsFor("tarot", "pro").find(d => d.pageDefinitionId === p.pageDefinitionId)));
    for (const layout of ["standard","magazine"]) { const html = renderTarotDraftPage(draft, p.pageDefinitionId, { layout }); assert.ok(html.includes(p.title)); assert.ok(!html.includes("図表を表示できません")); }
    p.figures.forEach(f => assert.equal(validateReportFigure(f).ok, true));
  }
  const detail = draft.pages[1]; assert.ok(detail.frames.every(f => f.segments.length === 1 && f.segments[0].copyId.endsWith(".base")));
  if (spread !== "one-oracle") assert.deepEqual(draft.pages[3].figures[0].data.edges.map(e => [e.from,e.to]), TAROT_RELATION_EDGES[spread]);
  const unconfirmed = structuredClone(value); unconfirmed.tarotEditor.confirmationKey = "";
  assert.ok((await buildTarotRegisteredDraft(unconfirmed, "pro")).pages.every(p => p.status !== "calculated"));
}
assert.equal(candidates, 42);
const celtic = await buildTarotRegisteredDraft(reading("celtic-cross"), "pro"), cross = celtic.pages[0].figures[0].data.positions[1];
assert.equal(cross.rotationDegrees, 90); assert.equal(cross.orientation, "reversed");
const uprightCross = await buildTarotRegisteredDraft(reading("celtic-cross", { selections: TAROT_SPREAD_POSITIONS["celtic-cross"].map((_,i)=>({cardIndex:i,reversed:false,text:""})) }), "pro");
assert.equal(uprightCross.pages[0].figures[0].data.positions[1].rotationDegrees, 90); assert.equal(uprightCross.pages[0].figures[0].data.positions[1].orientation, "upright");
assert.ok(renderReportFigure(uprightCross.pages[0].figures[0]).includes('transform="rotate(0)"'));
assert.deepEqual(celtic.pages[2].frames.map(f=>f.frameId), ["past","present","near-future"]);
const monthly = await buildTarotRegisteredDraft(reading("three-months"), "pro"); assert.ok(monthly.pages[11].frames[2].title.includes("2027-02"));
assert.deepEqual(monthly.pages[11].figures[0].data.items.map(i=>i.label),["2026-12","2027-01","2027-02"]);
assert.equal((await buildTarotRegisteredDraft(reading("three-months", {referenceDate:"9999-10-01"}), "pro")).pages[11].status,"calculated");
assert.equal((await buildTarotRegisteredDraft(reading("three-months", {referenceDate:"0001-01-01"}), "pro")).pages[11].status,"calculated");
const problem = await buildTarotRegisteredDraft(reading("problem-solving-three"), "pro"); assert.ok(!problem.pages[5].frames.flatMap(f=>f.segments).some(s=>s.binding.cards.some(c=>["future","outcome"].includes(c.positionId))));
const noPartner = await buildTarotRegisteredDraft(reading("relationship-six", {partnerRef:""}), "pro"); assert.ok([6,7,8].every(i=>noPartner.pages[i].status !== "calculated"));
const noKind = await buildTarotRegisteredDraft(reading("relationship-six", {relationshipKind:""}), "pro"); assert.equal(noKind.pages[6].status,"input-incomplete");
const missingStyle = await buildTarotRegisteredDraft(reading("three-time", {artStyle:"__proto__"}),"pro"); assert.equal(missingStyle.pages[0].code,"TAROT_ART_STYLE_REQUIRED");
const value = reading("three-time"), first = (await buildTarotRegisteredDraft(value,"pro")).pages[1].frames[0].segments[0];
const legacy = reading("one-oracle", {relationshipKind:""});
const oldPayload = JSON.parse(legacy.tarotEditor.confirmationKey); delete oldPayload.input.relationshipKind;
legacy.tarotEditor.confirmationKey = JSON.stringify(oldPayload);
assert.equal(createTarotReadingSnapshot({id:legacy.id,customer,editor:legacy.tarotEditor}).tarotCalculation.status,"calculated");
const migrated = await calculateReadingSnapshot(legacy,{id:legacy.id,methodKey:"tarot",planId:"free"});
assert.equal(migrated.tarotCalculation.status,"calculated"); assert.equal(migrated.tarotEditor.confirmationKey,tarotSelectionKey(customer,migrated.tarotEditor));
for(const change of [{question:"別の問い"},{referenceDate:"2026-12-03"},{relationshipKind:"partners"},{selections:[{cardIndex:2,reversed:false,text:""}]}]) assert.equal(createTarotReadingSnapshot({id:legacy.id,customer,editor:{...legacy.tarotEditor,...change}}).tarotCalculation.status,"input-incomplete");
value.tarotEditor.textEdits[first.segmentId] = "保存するカード本文"; value.tarotEditor.pageComments["TAR-02"] = "ページに一つのコメント";
const saved = await calculateReadingSnapshot(value,{id:value.id,methodKey:"tarot",planId:"pro"});
const changed = reading("three-time", {selections:[5,6,7].map(cardIndex=>({cardIndex,reversed:false,text:""})),textEdits:value.tarotEditor.textEdits});
changed.id=value.id;
const phaseB=await calculateReadingSnapshot(changed,{id:value.id,methodKey:"tarot",planId:"pro",previousSnapshot:saved});
assert.ok(phaseB.tarotRegisteredDraft.pages.every(p=>p.frames.every(f=>f.segments.every(s=>s.text!=="保存するカード本文"))));
const back=await calculateReadingSnapshot(value,{id:value.id,methodKey:"tarot",planId:"free",previousSnapshot:phaseB});
assert.equal(back.tarotRegisteredDraft.pages[1].frames[0].segments[0].text,"保存するカード本文"); assert.equal(back.tarotOriginalDrafts[back.tarotRegisteredDraft.sourceRevision].pages.length,13);
const row=TAROT_COPY_RECORDS.find(r=>r.copyId===first.copyId), old={...row}; TAROT_COPY_HISTORY.push(old);
try { row.copyVersion="fixture-next-version";row.text="更新されたカード本文"; const d=await buildTarotRegisteredDraft(value,"pro",{originalDraft:saved.tarotRegisteredDraft}); assert.equal(d.pages[1].frames[0].segments[0].originalText,first.originalText); assert.equal(d.pages[1].frames[0].segments[0].text,"保存するカード本文"); }
finally {Object.assign(row,old);TAROT_COPY_HISTORY.pop();}
const frozen=await freezeCompletedReadingReport(saved,"pro"); assert.equal(frozen.completedReadingReport.content.registeredDraft.pages[1].comment,"ページに一つのコメント");
assert.equal(frozen.completedReadingReport.content.registeredDraft.pages[1].frames[0].segments[0].text,"保存するカード本文");
assert.equal(readingReferenceConflict(saved,{...value,tarotEditor:{...value.tarotEditor,referenceDate:"2026-12-03"}}),"TAROT_REFERENCE_LOCKED");
const source=readFileSync("src/secure-worker-entry.js","utf8").replace(/^import .*;\n/gm,"").replace("export default {","const worker = {");
const context=vm.createContext({Request,Response,Headers,URL,TextEncoder,buildTarotRegisteredDraft,appWorker:{fetch:async(req,env)=>new URL(req.url).pathname==="/api/usage"?new Response(JSON.stringify({userId:"owner",workspaceId:"ws",usage:{planId:env.planId}})):new URL(req.url).pathname===`/api/appraisals/${value.id}`?new Response(JSON.stringify({session:{id:value.id,snapshot:saved}})):new Response("{}",{status:404})}});
vm.runInContext(source+'\nresolveVerifiedClerkIdentity=async(_r,env)=>({verified:env.verified,userId:"owner",workspaceId:"ws"});globalThis.entry=worker;',context);
for(const [verified,planId,status]of[[false,"pro",401],[true,"free",200],[true,"pro",200]]){const response=await context.entry.fetch(new Request("https://fixture/api/tarot/page-draft",{method:"POST",body:JSON.stringify({snapshot:{...value,selectedCustomerId:"forged",name:"forged",birthday:"1900-01-01"},planId:"pro"})}),{verified,planId});assert.equal(response.status,status);if(verified){const body=await response.json();assert.equal(body.draft.pages.length,planId==="pro"?13:4);assert.equal(body.draft.sourceRevision,saved.tarotRegisteredDraft.sourceRevision);}}
assert.equal((await context.entry.fetch(new Request("https://fixture/api/tarot/page-draft",{method:"POST",body:JSON.stringify({snapshot:{...value,id:"foreign"}})}),{verified:true,planId:"pro"})).status,422);
console.log("Tarot: 242 texts, 104 page/spread decisions (42 supported), fixed frames, 30x78 hashed asset bindings, short/base scope, cross rotation, real months, versioned originals/edits, completion freeze and owner/Free-Pro filtering PASS.");
