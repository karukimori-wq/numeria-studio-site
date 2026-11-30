import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { Lunar } from "lunar-typescript";
import { astro } from "iztro";
import { calculateZiweiPerson, ziweiLunarYearBoundary } from "../src/ziwei-calculation.js";
import { buildZiweiPageData } from "../src/ziwei-page-data.js";
import { buildZiweiRegisteredDraft } from "../src/ziwei-registered-draft.js";
import { ZIWEI_COPY_RECORDS } from "../src/ziwei-copy-data.js";
import { ZIWEI_PALACE_LABELS } from "../src/ziwei-fixed-tables.js";
import { renderZiweiDraftPage } from "../src/ziwei-draft-renderer.js";
import { validateReportFigure } from "../src/report-figure-renderer.js";
import { calculateReadingSnapshot, readingReferenceConflict } from "../src/reading-calculation.js";
import { freezeCompletedReadingReport } from "../src/completed-reading-report.js";

const person = (date = "1940-01-01", time = "12:00", calculationSex = "male", offsetChoiceMinutes = null) => ({ birthClock: { date, time, countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: true, offsetChoiceMinutes }, calculationSex });
const input = { methodKey: "zi-wei-dou-shu", subject: person(), partner: person("1941-02-03", "23:30", "female"), includePartner: true,
  referenceDate: "2026-11-30", selectedPalaceKeys: Object.keys(ZIWEI_PALACE_LABELS), selectedComparisonKeys: ["soul-position", "body-position", ...Object.keys(ZIWEI_PALACE_LABELS)], familyContext: "parent-child", parentDirection: "a-parent" };
const reading = { id: "ziwei-test-session", selectedCustomerId: "ziwei-test-person", name: "本人データ", divination: "zi-wei-dou-shu", ziweiInput: input };
const original = JSON.stringify(reading), calculation = buildZiweiPageData(input, reading.id);
assert.equal(JSON.stringify(reading), original);
assert.equal(calculation.subject.status, "calculated");
assert.equal(calculation.subject.palaces.length, 12);
assert.equal(calculation.subject.palaces.flatMap(p => p.majors).length, 14);
assert.equal(calculation.subject.palaces.filter(p => p.isBodyPalace).length, 1);
assert.equal(calculation.subject.natalFourTransformations.length, 4);
assert.deepEqual(calculation.subject.annual.transformations.map(star => star.transformationKey), ["sihuaLu", "sihuaQuan", "sihuaKe", "sihuaJi"]);
assert.equal(calculation.subject.decadalIntervals.length, 12);
for (let i = 1; i < 12; i++) assert.equal(calculation.subject.decadalIntervals[i - 1].endExclusive, calculation.subject.decadalIntervals[i].startInclusive);
assert.ok(calculation.subject.palaces.flatMap(p => p.stars).every(star => star.subjectRef.endsWith(":subject") && star.scope === "natal"));
assert.ok(calculation.partner.palaces.flatMap(p => p.stars).every(star => star.subjectRef.endsWith(":partner")));
assert.ok(calculation.subject.annual.transformations.every(star => star.scope === "yearly" && star.periodRef.startsWith("yearly:")));
assert.ok(calculation.pages.every(page => page.status === "calculated"));
assert.equal(ZIWEI_COPY_RECORDS.length, 380);
assert.equal(new Set(ZIWEI_COPY_RECORDS.map(record => record.copyId)).size, 380);
assert.ok(ZIWEI_COPY_RECORDS.every(record => record.short && record.reviewStatus === "draft" && record.releaseEnabled === false));

// HKO's independent 2026 conversion/almanac fixes lunar New Year's Day to Feb 17.
// This verifies the calendar boundary, not independent correctness of all stars.
assert.equal(ziweiLunarYearBoundary(2026), "2026-02-17");
const before = calculateZiweiPerson(person(), "2026-02-16", "calendar"), after = calculateZiweiPerson(person(), "2026-02-17", "calendar");
assert.equal(after.nominalAge, before.nominalAge + 1);
assert.equal(after.annual.startInclusive, "2026-02-17");
assert.notEqual(before.annual.startInclusive, after.annual.startInclusive);
const early = calculateZiweiPerson(person("1940-01-01", "00:30"), input.referenceDate, "same-date");
const late = calculateZiweiPerson(person("1940-01-01", "23:30"), input.referenceDate, "same-date");
assert.deepEqual(early.birthLunar, late.birthLunar, "23h belongs to the current day");
assert.deepEqual(early.palaces, late.palaces, "early/late Zi share the adopted current-day placements");
for (const day of [15, 16]) {
  const date = Lunar.fromYmd(2023, -2, day).getSolar().toYmd();
  const result = calculateZiweiPerson(person(date), input.referenceDate, "leap");
  assert.equal(result.birthLunar.isLeap, true); assert.equal(result.birthLunar.day, day);
  assert.equal(result.calculationMonth, day === 15 ? 2 : 3);
}
const dst = calculateZiweiPerson(person("1948-09-12", "00:30:45", "female", 600), input.referenceDate, "dst");
assert.equal(dst.birthDate, "1948-09-11"); assert.equal(dst.clock.selected.standardTime, "23:30:45");
assert.equal(calculateZiweiPerson(person("1948-09-12", "00:30:45", "female"), input.referenceDate, "dst").code, "BIRTH_CLOCK_TIME_AMBIGUOUS");
assert.equal(calculateZiweiPerson(person("1948-05-02", "00:30"), input.referenceDate, "gap").code, "BIRTH_CLOCK_TIME_NONEXISTENT");
assert.equal(calculateZiweiPerson(person("1940-01-01", null), input.referenceDate, "unknown").status, "input-incomplete");
assert.equal(calculateZiweiPerson(person("1940-01-01", "12:00", ""), input.referenceDate, "sex").code, "ZIWEI_CALCULATION_SEX_REQUIRED");
assert.equal(calculateZiweiPerson(person("2027-01-01"), input.referenceDate, "future").status, "input-incomplete");
const young = buildZiweiPageData({ ...input, subject: person("2009-11-11") }, reading.id);
assert.equal(young.pages[5].code, "ZIWEI_PERIOD_OUT_OF_RANGE", "full coverage is not silently shortened to 2100");
assert.deepEqual(buildZiweiPageData({ ...input, selectedPalaceKeys: ["soulPalace", "soulPalace"] }, reading.id).pages[13].data.palaceKeys, ["soulPalace"]);
assert.equal(buildZiweiPageData({ ...input, includePartner: false }, reading.id).pages[7].code, "ZIWEI_PARTNER_REQUIRED");
assert.equal(buildZiweiPageData({ ...input, parentDirection: "" }, reading.id).pages[11].code, "ZIWEI_FAMILY_INPUT_REQUIRED");

const draft = await buildZiweiRegisteredDraft(reading, "pro");
assert.equal(draft.pages.length, 14);
assert.deepEqual(draft.pages.map(page => page.frames.length), [1, 3, 12, 14, 2, 2, 2, 15, 3, 3, 2, 2, 2, 12]);
assert.ok(draft.pages.every(page => page.status === "calculated" && page.figures.length > 0));
assert.equal((await buildZiweiRegisteredDraft(reading, "free")).pages.length, 4);
for (const page of draft.pages) {
  assert.ok(!renderZiweiDraftPage(draft, page.pageDefinitionId).includes("図表を表示できません"));
  for (const figure of page.figures) {
    assert.equal(validateReportFigure(figure, { allowDraftChart: true }).ok, true);
    if (figure.type === "FIG-ZIW") assert.equal(validateReportFigure(figure).code, "FULL_CHART_CONTRACT_UNCONNECTED");
  }
}
const transformCopyIds = draft.pages[4].frames.flatMap(frame => frame.segments.map(segment => segment.copyId));
assert.ok(transformCopyIds.every(id => !id.endsWith(".annual")));
assert.equal(draft.pages[7].figures[0].subjectRefs[0], `${reading.id}:subject`);
assert.equal(draft.pages[7].figures[1].subjectRefs[0], `${reading.id}:partner`);
const segmentId = draft.pages[0].frames[0].segments[0].segmentId;
const edited = { ...reading, ziweiTextEdits: { [segmentId]: '<script>変更</script>\n保存する本文' }, ziweiPageComments: { "ZIW-01": "固定コメント" } };
const changed = await buildZiweiRegisteredDraft(edited, "pro");
assert.equal(changed.pages[0].frames[0].segments[0].text, edited.ziweiTextEdits[segmentId]);
assert.equal(changed.pages[0].frames[0].segments[0].originalText, draft.pages[0].frames[0].segments[0].text);
assert.ok(renderZiweiDraftPage(changed, "ZIW-01").includes("&lt;script&gt;変更&lt;/script&gt;"));
const oldStar = draft.pages[1].frames[0].segments[1];
const changedBirth = { ...reading, ziweiInput: { ...input, subject: person("1940-01-02") }, ziweiTextEdits: { [oldStar.segmentId]: "天梁についての編集" } };
const changedBirthDraft = await buildZiweiRegisteredDraft(changedBirth, "pro", { originalDraft: draft });
assert.ok(changedBirthDraft.pages.every(page => page.frames.every(frame => frame.segments.every(segment => segment.text !== "天梁についての編集"))));
assert.equal(changedBirthDraft.inactiveEditCount, 1);
assert.equal(changedBirth.ziweiTextEdits[oldStar.segmentId], "天梁についての編集", "earlier-source edits remain archived rather than deleted");
const originalVersion = structuredClone(draft);
originalVersion.pages[0].frames[0].segments[0].originalText = "作成時に登録されていた原文";
originalVersion.pages[0].frames[0].segments[0].copyVersion = "saved-older-source-version";
const originalRetained = await buildZiweiRegisteredDraft(reading, "pro", { originalDraft: originalVersion });
assert.equal(originalRetained.pages[0].frames[0].segments[0].text, draft.pages[0].frames[0].segments[0].text, "corrupt/imported source text cannot impersonate the registry");
assert.equal(originalRetained.pages[0].frames[0].segments[0].copyVersion, draft.pages[0].frames[0].segments[0].copyVersion);
assert.equal((await buildZiweiRegisteredDraft({ ...reading, ziweiRegisteredDraft: originalVersion }, "pro")).pages[0].frames[0].segments[0].text, draft.pages[0].frames[0].segments[0].text, "caller-supplied originals are ignored");
assert.equal((await buildZiweiRegisteredDraft({ ...reading, ziweiInput: { ...input, selectedComparisonKeys: ["soul-position"] } }, "pro")).pages[7].frames.length, 2);
assert.equal((await buildZiweiRegisteredDraft({ ...reading, ziweiInput: { ...input, selectedComparisonKeys: [] } }, "pro")).pages[7].code, "ZIWEI_COMPARISON_SELECTION_REQUIRED");
assert.equal(draft.pages[7].data.adoptedComparisonKeys.length, 14);
assert.ok(draft.pages[7].data.comparisonRuleVersion);
const frozen = await freezeCompletedReadingReport(await calculateReadingSnapshot({ ...edited, ziweiCalculation: { publicationAllowed: true, fake: true } }, { id: reading.id, methodKey: reading.divination, planId: "pro" }), "pro");
assert.equal(frozen.ziweiCalculation.publicationAllowed, false);
assert.equal(frozen.ziweiCalculation.fake, undefined);
assert.equal(frozen.completedReadingReport.content.registeredDraft.pages[0].comment, "固定コメント");
assert.equal(frozen.completedReadingReport.content.registeredDraft.pages[0].frames[0].segments[0].text, edited.ziweiTextEdits[segmentId]);
assert.equal(readingReferenceConflict(frozen, { divination: "tarot" }), "ZIWEI_REFERENCE_LOCKED");
assert.equal(JSON.stringify(reading), original);

// Global defaults from another consumer cannot change the pinned result tables.
try {
  astro.config({ algorithm: "zhongzhou", dayDivide: "forward", yearDivide: "exact", horoscopeDivide: "exact", ageDivide: "birthday", mutagens: { jiaHeavenly: ["ziweiMaj", "ziweiMaj", "ziweiMaj", "ziweiMaj"] }, brightness: { ziweiMaj: Array(12).fill("xian") } });
  assert.deepEqual(calculateZiweiPerson(person(), input.referenceDate, `${reading.id}:subject`), calculation.subject);
} finally { astro.resetConfig(); }

// Exercise the authenticated endpoint with server-owned entitlement fixtures.
const source = readFileSync("src/secure-worker-entry.js", "utf8").replace(/^import .*;\n/gm, "").replace("export default {", "const worker = {");
const ownedSnapshot = await calculateReadingSnapshot(reading, { id: reading.id, methodKey: reading.divination, planId: "pro" });
const context = vm.createContext({ Request, Response, Headers, URL, TextEncoder, buildZiweiRegisteredDraft,
  appWorker: { fetch: async (request, env) => new URL(request.url).pathname === "/api/usage"
    ? new Response(JSON.stringify({ userId: "fixture", workspaceId: "fixture-ws", usage: { planId: env.planId } }))
    : new URL(request.url).pathname === `/api/appraisals/${reading.id}` ? new Response(JSON.stringify({ session: { id: reading.id, snapshot: ownedSnapshot } })) : new Response("{}", { status: 404 }) } });
vm.runInContext(source + '\nresolveVerifiedClerkIdentity=async(_request,env)=>({verified:env.verified,userId:"fixture",workspaceId:"fixture-ws"});globalThis.entry=worker;', context);
for (const [verified, planId, expected] of [[false, "pro", 401], [true, "free", 200], [true, "pro", 200]]) {
  const response = await context.entry.fetch(new Request("https://fixture.test/api/ziwei/page-draft", { method: "POST", headers: { "X-Plan-Id": "pro" }, body: JSON.stringify({ snapshot: reading, planId: "pro" }) }), { verified, planId });
  assert.equal(response.status, expected);
  const body = await response.json();
  if (verified) assert.equal(body.draft.pages.length, planId === "pro" ? 14 : 4);
}
const screenPayload = { id: reading.id, divination: reading.divination, ziweiInput: reading.ziweiInput,
  ziweiTextEdits: { [ownedSnapshot.ziweiRegisteredDraft.pages[0].frames[0].segments[0].segmentId]: "画面確認と保存で一致する本文" }, ziweiPageComments: {} };
const screenResponse = await context.entry.fetch(new Request("https://fixture.test/api/ziwei/page-draft", { method: "POST", body: JSON.stringify({ snapshot: screenPayload }) }), { verified: true, planId: "pro" });
assert.equal(screenResponse.status, 200);
const screenDraft = (await screenResponse.json()).draft;
const savedAgain = await calculateReadingSnapshot({ ...ownedSnapshot, ziweiTextEdits: screenPayload.ziweiTextEdits }, { id: reading.id, methodKey: reading.divination, planId: "pro", previousSnapshot: ownedSnapshot });
assert.equal(screenDraft.sourceRevision, savedAgain.ziweiRegisteredDraft.sourceRevision);
assert.equal(screenDraft.pages[0].frames[0].segments[0].text, "画面確認と保存で一致する本文");
assert.equal(savedAgain.ziweiRegisteredDraft.pages[0].frames[0].segments[0].text, screenDraft.pages[0].frames[0].segments[0].text);
const phaseB = await calculateReadingSnapshot({ ...savedAgain, ziweiInput: { ...input, subject: person("1940-01-02") } }, { id: reading.id, methodKey: reading.divination, planId: "pro", previousSnapshot: savedAgain });
const phaseAAgain = await calculateReadingSnapshot({ ...phaseB, ziweiInput: input }, { id: reading.id, methodKey: reading.divination, planId: "pro", previousSnapshot: phaseB });
assert.equal(Object.keys(phaseAAgain.ziweiOriginalDrafts).length, 2);
assert.equal(phaseAAgain.ziweiRegisteredDraft.pages[0].frames[0].segments[0].originalText, savedAgain.ziweiRegisteredDraft.pages[0].frames[0].segments[0].originalText);
assert.equal(phaseAAgain.ziweiRegisteredDraft.pages[0].frames[0].segments[0].text, "画面確認と保存で一致する本文", "A→B→A restores A's source-bound original and edit");
const downgraded = await calculateReadingSnapshot(phaseAAgain, { id: reading.id, methodKey: reading.divination, planId: "free", previousSnapshot: phaseAAgain });
assert.equal(downgraded.ziweiRegisteredDraft.pages.length, 4);
assert.equal(downgraded.ziweiOriginalDrafts[downgraded.ziweiRegisteredDraft.sourceRevision].pages.length, 14, "plan filtering must not delete earlier source originals");
assert.equal((await context.entry.fetch(new Request("https://fixture.test/api/ziwei/page-draft", { method: "POST", body: JSON.stringify({ snapshot: { ...screenPayload, id: "other-person-session" } }) }), { verified: true, planId: "pro" })).status, 422);
console.log("Zi Wei 14-page calculations/copy/figures, 380 source records, calendar boundaries, DST, period scopes, input failures, immutable edits, draft-only figures and server Free/Pro filtering PASS. Independent full-chart validation remains pending.");
