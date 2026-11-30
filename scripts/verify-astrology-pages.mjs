import { ASTROLOGY_COPY_HISTORY } from "../src/astrology-copy-history.js";
import { ASTROLOGY_COPY_RECORDS } from "../src/astrology-copy-data.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { Body, Ecliptic, GeoVector } from "astronomy-engine";
import { buildAstrologyRegisteredDraft, compactAstrologyOriginalDraft } from "../src/astrology-registered-draft.js";
import { astrologyYearInterval, astrologyLongitudeTrack, transitEventsForTrack } from "../src/astrology-transits.js";
import { renderAstrologyDraftPage } from "../src/astrology-draft-renderer.js";
import { validateReportFigure } from "../src/report-figure-renderer.js";
import { calculateReadingSnapshot, readingReferenceConflict } from "../src/reading-calculation.js";
import { freezeCompletedReadingReport } from "../src/completed-reading-report.js";
const who = (date = "1990-01-01", time = "12:00") => ({ clock: { date, time, countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: true, offsetChoiceMinutes: null },
  location: { countryCode: "JP", municipality: "架空照合地点", latitude: 35.681, longitude: 139.767, confirmed: true } });
const input = { methodKey: "western-astrology", referenceDate: "2026-12-01", subject: who(), partner: who("1988-07-12"), includePartner: true, relationship: "general", familyContext: "parent-child", parentDirection: "a-parent" };
const reading = { id: "ast-pages-fixture", selectedCustomerId: "fixture-person", name: "架空", divination: "western-astrology", astrologyInput: input };
const draft = await buildAstrologyRegisteredDraft(reading, "pro");
assert.equal(draft.pages.length, 16); assert.ok(draft.pages.every(p => p.status === "calculated"));
assert.deepEqual(draft.pages.slice(0, 5).map(p => p.frames.length), [1, 3, 10, 4, 3]);
for (const [n, count] of [[7, 3], [8, 2], [10, 3], [11, 3], [12, 3], [13, 2], [15, 2], [16, 2]]) assert.equal(draft.pages[n - 1].frames.length, count);
const free = await buildAstrologyRegisteredDraft(reading, "free"); assert.deepEqual(free.pages.map(p => p.pageDefinitionId), ["AST-01", "AST-02", "AST-03", "AST-08"]);
for (const p of draft.pages) {
  for (const layout of ["standard", "magazine"]) { const html = renderAstrologyDraftPage(draft, p.pageDefinitionId, { layout }); assert.ok(html.includes(p.title)); assert.ok(!html.includes("図表を表示できません")); }
  for (const f of p.figures) { assert.equal(validateReportFigure(f, { allowDraftChart: true }).ok, true); if (f.type === "FIG-ASTRO") assert.equal(validateReportFigure(f).code, "FULL_CHART_CONTRACT_UNCONNECTED"); }
}
const annualFrames = draft.pages[13].frames;
assert.ok(annualFrames.length > 1000); assert.equal(annualFrames.length, draft.pages[13].figures[0].data.items.length);
const annualBindings = annualFrames.map(f => f.segments.find(s => s.binding.chartKind === "transit")?.binding);
for (const binding of annualBindings) { assert.equal(binding.source.subjectRef, "transit"); assert.equal(binding.target.subjectRef, `${reading.id}:subject`); }
const longterm = draft.pages[14].frames[0].segments.filter(s => s.binding.chartKind === "transit" && s.binding.source);
assert.ok(longterm.every(s => ["Saturn", "Uranus", "Neptune", "Pluto"].includes(s.binding.source.body) && annualBindings.some(b => b.id === s.binding.id)));
assert.ok(draft.pages[15].frames[0].segments.filter(s => s.binding.chartKind === "synastry" && s.binding.source).every(s => ["Sun", "Moon", "Mercury"].includes(s.binding.source.body) && ["Sun", "Moon", "Mercury"].includes(s.binding.target.body)));
for (const binding of annualBindings.filter(b => b.exactInstants.length).filter((_, i) => i % 47 === 0)) for (const instant of binding.exactInstants) {
  const longitude = Ecliptic(GeoVector(Body[binding.source.body], new Date(instant), true)).elon;
  const separation = Math.abs(((longitude - binding.target.longitude + 540) % 360) - 180);
  assert.ok(Math.min(...[0, 60, 90, 120, 180].map(a => Math.abs(a - separation))) < 0.0001);
}
assert.ok(astrologyYearInterval("2024-02-29").endExclusive.startsWith("2025-02-28")); assert.equal(astrologyYearInterval("2100-01-01"), null);
// A narrow grazing visit hidden between regular samples, an exact retrograde
// repeat, and a 360° wrap use independent analytic trajectories.
const period = { start: 0, end: 24 * 3600000 }, target = { body: "Sun", longitude: 0, positionRef: "natal:Sun", subjectRef: "a" };
const hour = 3600000;
const graze = astrologyLongitudeTrack("test", 0, period.end, t => (1.99 + ((t / hour - 10.5) ** 2) / 10 + 360) % 360);
const visits = transitEventsForTrack(graze, target, "Mercury", period, "analytic").filter(e => e.aspect === "conjunction");
assert.equal(visits.length, 1); assert.equal(visits[0].exactInstants.length, 0); assert.ok(Date.parse(visits[0].endExclusive) - Date.parse(visits[0].startInclusive) < hour);
const repeated = astrologyLongitudeTrack("test", 0, period.end, t => ((t / hour - 12) ** 2 / 20 - 3 + 360) % 360);
assert.equal(transitEventsForTrack(repeated, target, "Mercury", period, "analytic").filter(e => e.aspect === "conjunction").flatMap(e => e.exactInstants).length, 2);
const wrap = astrologyLongitudeTrack("test", 0, period.end, t => (359 + t / hour) % 360);
assert.equal(transitEventsForTrack(wrap, target, "Moon", period, "analytic").filter(e => e.aspect === "conjunction").length, 1);
const segment = draft.pages[0].frames[0].segments[0], edited = { ...reading, astrologyTextEdits: { [segment.segmentId]: "編集した原文" }, astrologyPageComments: { "AST-01": "保持コメント" } };
const changed = await buildAstrologyRegisteredDraft({ ...edited, astrologyInput: { ...input, subject: who("1990-01-02") } }, "free");
assert.ok(changed.pages.every(p => p.frames.every(f => f.segments.every(s => s.text !== "編集した原文")))); assert.equal(changed.inactiveEditCount, 1);
const recalculated = await calculateReadingSnapshot({ ...edited, astrologyCalculation: { fake: true }, astrologyRegisteredDraft: { publicationAllowed: true } }, { id: reading.id, methodKey: reading.divination, planId: "pro" });
assert.equal(recalculated.astrologyCalculation.fake, undefined); assert.equal(recalculated.astrologyRegisteredDraft.publicationAllowed, false);
// A controlled history, not a caller-provided body, resolves superseded copies.
const chartRecord = ASTROLOGY_COPY_RECORDS.find(r => r.copyId === segment.copyId), oldRecord = { ...chartRecord };
ASTROLOGY_COPY_HISTORY.push(oldRecord);
try {
  chartRecord.copyVersion = "fixture-new-version"; chartRecord.text = "更新された原文";
  const updated = await buildAstrologyRegisteredDraft(edited, "free", { originalDraft: recalculated.astrologyRegisteredDraft });
  assert.equal(updated.pages[0].frames[0].segments[0].copyVersion, oldRecord.copyVersion);
  assert.equal(updated.pages[0].frames[0].segments[0].originalText, segment.originalText);
  assert.equal(updated.pages[0].frames[0].segments[0].text, "編集した原文");
  const compact = compactAstrologyOriginalDraft(recalculated.astrologyRegisteredDraft);
  const replay = await buildAstrologyRegisteredDraft(edited, "free", { originalDrafts: { [draft.sourceRevision]: compact } });
  assert.equal(replay.pages[0].frames[0].segments[0].originalText, segment.originalText);
  const forged = structuredClone(recalculated.astrologyRegisteredDraft); forged.pages[0].frames[0].segments[0].originalText = "偽の原文";
  assert.equal((await buildAstrologyRegisteredDraft(edited, "free", { originalDraft: forged })).pages[0].frames[0].segments[0].originalText, "更新された原文");
} finally { Object.assign(chartRecord, oldRecord); ASTROLOGY_COPY_HISTORY.pop(); }
const changedSource = await calculateReadingSnapshot({ ...edited, astrologyInput: { ...input, subject: who("1990-01-02") } }, { id: reading.id, methodKey: reading.divination, planId: "free", previousSnapshot: recalculated });
const backToSource = await calculateReadingSnapshot({ ...changedSource, astrologyInput: input }, { id: reading.id, methodKey: reading.divination, planId: "free", previousSnapshot: changedSource });
assert.equal(backToSource.astrologyRegisteredDraft.pages[0].frames[0].segments[0].text, "編集した原文");
assert.equal(backToSource.astrologyOriginalDrafts[draft.sourceRevision].pages.length, 16);
const completed = await freezeCompletedReadingReport(recalculated, "pro");
assert.equal(completed.completedReadingReport.content.registeredDraft.pages[0].frames[0].segments[0].text, "編集した原文");
assert.equal(completed.completedReadingReport.content.registeredDraft.pages[0].comment, "保持コメント");
assert.equal(completed.completedReadingReport.content.reading.astrologyRegisteredDraft, undefined);
assert.equal(readingReferenceConflict(completed, { ...reading, astrologyInput: { ...input, referenceDate: "2026-12-02" } }), "ASTROLOGY_REFERENCE_LOCKED");
const unknown = await buildAstrologyRegisteredDraft({ ...reading, astrologyInput: { ...input, subject: who("1990-01-01", null) } }, "free");
assert.equal(unknown.pages[0].status, "input-incomplete"); assert.equal(unknown.pages[1].status, "calculated"); assert.ok(renderAstrologyDraftPage(unknown, "AST-02").includes("星座のみ確定"));
const source = readFileSync("src/secure-worker-entry.js", "utf8").replace(/^import .*;\n/gm, "").replace("export default {", "const worker = {");
let outbound = 0;
const context = vm.createContext({ Request, Response, Headers, URL, TextEncoder, TextDecoder, Uint8Array, AbortSignal, buildAstrologyRegisteredDraft,
  fetch: async url => { outbound++; assert.ok(url.startsWith("https://msearch.gsi.go.jp/address-search/AddressSearch?q=")); return new Response(JSON.stringify([{ geometry: { type: "Point", coordinates: [139.703613, 35.69389] }, properties: { title: "東京都新宿区" } }])); },
  appWorker: { fetch: async (req, env) => new URL(req.url).pathname === "/api/usage" ? new Response(JSON.stringify({ userId: "owner", workspaceId: "ws", usage: { planId: env.planId } })) : new URL(req.url).pathname === `/api/appraisals/${reading.id}` ? new Response(JSON.stringify({ session: { id: reading.id, snapshot: reading } })) : new Response("{}", { status: 404 }) } });
vm.runInContext(source + '\nresolveVerifiedClerkIdentity=async(_req,env)=>({verified:env.verified,userId:"owner",workspaceId:"ws"});globalThis.entry=worker;', context);
for (const [verified, planId, status] of [[false, "pro", 401], [true, "free", 200], [true, "pro", 200]]) {
  const response = await context.entry.fetch(new Request("https://fixture/api/astrology/page-draft", { method: "POST", body: JSON.stringify({ snapshot: { ...edited, selectedCustomerId: "forged", name: "forged" }, planId: "pro" }) }), { verified, planId });
  assert.equal(response.status, status); if (verified) { const body = await response.json(); assert.equal(body.draft.pages.length, planId === "pro" ? 16 : 4); assert.equal(body.draft.sourceRevision, draft.sourceRevision); }
}
assert.equal((await context.entry.fetch(new Request("https://fixture/api/astrology/page-draft", { method: "POST", body: JSON.stringify({ snapshot: { ...reading, id: "foreign" } }) }), { verified: true, planId: "pro" })).status, 422);
for (const [q, verified, expected] of [["東京都新宿区", false, 401], ["太郎1990-01-01", true, 422], ["東京都新宿区", true, 200]]) assert.equal((await context.entry.fetch(new Request(`https://fixture/api/astrology/municipality?q=${encodeURIComponent(q)}`), { verified })).status, expected);
assert.equal(outbound, 1);
console.log("Astrology 16-page/308-text/figure bindings, annual grazing/repeats/wrap/exact residuals, unknown-time precision, edit scope, frozen content, server owner/Free-Pro checks and municipality-only lookup PASS.");
