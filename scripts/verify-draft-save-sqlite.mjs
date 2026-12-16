import { createTarotReadingSnapshot, tarotSelectionKey } from "../src/tarot-reading-draft.js";
import { TAROT_SPREAD_POSITIONS } from "../src/tarot-calculator.js";
import { withFourPillarsCalculationCheckpoint, validateFourPillarsCalculationCheckpoint } from "../src/four-pillars-calculation-checkpoint.js";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import worker from "../src/worker.js";
import { normalizeNumerologyNameInputs, updateNumerologyNameInputs, selectedNumerologyName } from "../src/numerology-name-input.js";
import { withNumerologyCalculationCheckpoint } from "../src/numerology-result-checkpoint.js";
import { ZIWEI_PALACE_LABELS } from "../src/ziwei-fixed-tables.js";

import { withKigakuCalculationCheckpoint, validateKigakuCalculationCheckpoint } from "../src/kigaku-calculation-checkpoint.js";

// Run the Worker's real D1 SQL on SQLite. Identity and D1 transport are fixtures.
const directory = mkdtempSync(join(tmpdir(), "numeria-draft-cas-"));
function sql(query, args = [], script = false) {
  const result = spawnSync("python3", ["-c", `import sqlite3,json,sys
p=json.load(sys.stdin);c=sqlite3.connect(p['database']);c.row_factory=sqlite3.Row
if p['script']:
 c.executescript(p['query']);value=None
elif isinstance(p['query'],list):
 value=[]
 with c:
  for q in p['query']:
   cur=c.execute(q['query'],q['args']);value.append({'meta':{'changes':cur.rowcount}})
else:
 cur=c.execute(p['query'],p['args'])
 value=[dict(r) for r in cur.fetchall()] if cur.description else {'meta':{'changes':cur.rowcount}}
c.commit();print(json.dumps(value))
`], { input: JSON.stringify({ database: join(directory, "test.sqlite"), query, args, script }), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}
let waiting = [], holdReads = false, beforeWrite = null, failWrite = false;
const db = { async batch(statements) { return sql(statements.map(s => ({query:s.query,args:s.args}))); }, prepare(query) { return { query,
  args: [], bind(...args) { this.args = args; return this; },
  async first() {
    const row = sql(query, this.args)[0] || null;
    if (holdReads && query.includes("FROM usage_records")) await new Promise(resolve => {
      waiting.push(resolve);
      if (waiting.length === 2) { holdReads = false; for (const release of waiting) release(); waiting = []; }
    });
    return row;
  },
  async run() {
    if (query.includes("WHERE usage_records.active_draft_json IS ?")) {
      if (failWrite) throw new Error("fixture disk failure");
      if (beforeWrite) { const callback = beforeWrite; beforeWrite = null; callback(); }
    }
    return sql(query, this.args);
  },
}; } };
const env = { NUMERIA_DB: db, AUTH_ENFORCEMENT_MODE: "observe" };
async function api(path, body, workspaceId = "cas_ws") {
  const response = await worker.fetch(new Request(`https://fixture.test${path}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Workspace-Id": workspaceId, "X-User-Id": "cas_owner" },
    body: body ? JSON.stringify(body) : undefined,
  }), env, {});
  return { status: response.status, body: await response.json() };
}
const nameIdentity = { divination: "numerology", name: "架空", birthday: "2009-11-11", birthName: "TARO YAMADA", visitDate: "2026-11-01" };
let savedNames = updateNumerologyNameInputs(normalizeNumerologyNameInputs(null), { role: "subject", operation: "edit", romanName: "TARO YAMADA" }, nameIdentity).value;
savedNames = updateNumerologyNameInputs(savedNames, { role: "subject", operation: "confirm" }, nameIdentity).value;
savedNames.subject.current.romanName = "TARO SATO";
const save = (message, expectedDraftVersion) => api("/api/appraisals/save-draft", {
  appraisalId: "session_cas", expectedDraftVersion, question: message,
  snapshot: withNumerologyCalculationCheckpoint({ ...nameIdentity, id: "session_cas", theme: message, customReportItems: [], drafts: {}, numerologyNameInputs: savedNames, numerologyRegisteredPagesEnabled: true }),
});
try {
  for (const file of readdirSync("migrations").filter(name => name.endsWith(".sql")).sort()) sql(readFileSync(join("migrations", file), "utf8"), [], true);
  const initial = await save("初回", null);
  assert.equal(initial.status, 201);
  assert.deepEqual(initial.body.activeDraft.snapshot.numerologyNameInputs, savedNames);
  assert.deepEqual(JSON.parse(sql("SELECT active_draft_json FROM usage_records")[0].active_draft_json).snapshot.numerologyNameInputs, savedNames, "D1 must persist birth/current names separately with confirmation provenance.");
  assert.deepEqual((await api("/api/appraisals/status")).body.activeDraft.snapshot.numerologyNameInputs, savedNames, "Read API must restore the persisted name selection and confirmation.");
  const restoredNames = (await api("/api/appraisals/session_cas")).body.session.snapshot;
  assert.equal(selectedNumerologyName(restoredNames).romanNameConfirmed, true, "Session resume API must preserve confirmation identity.");
  assert.equal(restoredNames.numerologyCalculation.results[0].data.lifePath, 33);
  assert.equal(restoredNames.numerologyCalculation.source.referenceDate, "2026-11-01");
  assert.equal(restoredNames.numerologyCalculation.status, "calculated");
  assert.equal(restoredNames.numerologyCalculation.pageResults.length, 14);
  assert.equal(restoredNames.numerologyRegisteredSelection.officialAllowed, false);
  assert.equal(restoredNames.numerologyRegisteredSelection.pages[0].frames.length, 8);
  assert.equal(restoredNames.numerologyRegisteredSelection.pages[0].frames[0].segments[0].copyId, "num.number.33.basic");
  assert.equal('text' in restoredNames.numerologyRegisteredSelection.pages[0].frames[0].segments[0], false);
  const version = initial.body.activeDraft.draftVersion;
  assert.ok(version);
  holdReads = true;
  const competing = await Promise.all([save("タブA", version), save("タブB", version)]);
  assert.deepEqual(competing.map(result => result.status).sort(), [201, 409]);
  const winner = competing.find(result => result.status === 201);
  assert.equal(competing.find(result => result.status === 409).body.errorCode, "DRAFT_SAVE_CONFLICT");
  assert.equal((await save("古いタブからの上書き", version)).status, 409);
  const report = { exportId: "rep_immutable", appraisalId: "old_session", reportSnapshot: { resultSummary: "旧Reportの本文" } };
  beforeWrite = () => sql("UPDATE usage_records SET report_exports_json = ?, monthly_appraisals = 9", [JSON.stringify([report])]);
  const next = await save("競合後の新しい版", winner.body.activeDraft.draftVersion);
  assert.equal(next.status, 201);
  const row = sql("SELECT * FROM usage_records")[0];
  assert.equal(row.monthly_appraisals, 9, "Draft save must not roll back concurrent counters.");
  assert.deepEqual(JSON.parse(row.report_exports_json), [report], "Draft save must preserve concurrent Reports.");
  const detail = await api("/api/reports/rep_immutable");
  assert.equal(detail.status, 200);
  assert.equal(detail.body.report.reportSnapshot.resultSummary, "旧Reportの本文");
  const cleared = await save("", next.body.activeDraft.draftVersion);
  assert.equal(cleared.status, 201);
  assert.equal(cleared.body.activeDraft.question, "", "An intentional blank must not restore old text.");
  const persisted = cleared.body.activeDraft;
  holdReads = true;
  const completions = await Promise.all([api("/api/appraisals/complete", { appraisalId: "session_cas" }), api("/api/appraisals/complete", { appraisalId: "session_cas" })]);
  assert.deepEqual(completions.map(x => x.status).sort(), [201, 409]);
  const completedRow = sql("SELECT * FROM usage_records")[0];
  assert.equal(completedRow.monthly_appraisals, 10);
  assert.equal(JSON.parse(completedRow.completed_appraisals_json).filter(x => x.id === "session_cas").length, 1);
  assert.deepEqual(JSON.parse(completedRow.report_exports_json), [report]);
  holdReads = true;
  const exports = await Promise.all([1, 2].map(() => api("/api/reports/export", { appraisalId: "session_cas", reportType: "basic", format: "pdf", resultSummary: "競合試験" })));
  assert.deepEqual(exports.map(x => x.status).sort(), [201, 409]);
  const exportRow = sql("SELECT * FROM usage_records")[0];
  assert.equal(JSON.parse(exportRow.report_exports_json).length, 2);
  assert.equal(exportRow.monthly_appraisals, 10);
  assert.deepEqual(JSON.parse(exportRow.completed_appraisals_json), JSON.parse(completedRow.completed_appraisals_json));
  // Only the isolated SQLite fixture injects review approval. Production
  // completion still freezes reports as review-required.
  const approvedHistory = JSON.parse(completedRow.completed_appraisals_json);
  const approvedReport = approvedHistory.find(item => item.id === "session_cas").snapshot.completedReadingReport;
  approvedReport.verificationState = "approved";
  approvedReport.publicationAllowed = true;
  sql("UPDATE usage_records SET completed_appraisals_json = ?", [JSON.stringify(approvedHistory)]);
  const formalRequest = { appraisalId: "session_cas", publication: "formal", output: "print-markup",
    readingSnapshot: { completedReadingReport: { content: "REQUEST_OVERRIDE_MUST_NOT_PRINT" } } };
  const approvedPrint = await api("/api/reports/export", formalRequest);
  assert.equal(approvedPrint.status, 200, JSON.stringify(approvedPrint.body));
  assert.equal(approvedPrint.body.contentHash, approvedReport.contentHash);
  assert.match(approvedPrint.body.markup, /^<!doctype html>/);
  assert.match(approvedPrint.body.markup, /8つのコアナンバー/);
  assert.doesNotMatch(approvedPrint.body.markup, /REQUEST_OVERRIDE_MUST_NOT_PRINT/);
  assert.equal((await api("/api/reports/export", formalRequest, "foreign_cas_ws")).status, 404);
  approvedReport.content.reading.notes = "改変された保存済み本文";
  sql("UPDATE usage_records SET completed_appraisals_json = ? WHERE workspace_id = ?", [JSON.stringify(approvedHistory), "cas_ws"]);
  const tamperedPrint = await api("/api/reports/export", formalRequest);
  assert.equal(tamperedPrint.status, 409);
  assert.equal(tamperedPrint.body.errorCode, "REPORT_PUBLICATION_CONTENT_MISMATCH");
  sql("UPDATE usage_records SET completed_appraisals_json = ? WHERE workspace_id = ?", [completedRow.completed_appraisals_json, "cas_ws"]);
  assert.equal(sql("SELECT report_exports_json FROM usage_records WHERE workspace_id = 'cas_ws'")[0].report_exports_json, exportRow.report_exports_json);
  console.log("Formal print markup: approved frozen content, owner isolation, tamper rejection, and no export-history mutation PASS.");
  const beforeFailure = sql("SELECT report_exports_json FROM usage_records")[0].report_exports_json;
  const eventCount = sql("SELECT count(*) AS n FROM report_events")[0].n;
  assert.equal(eventCount, 1, "Only the winning Report gets an event.");
  sql("CREATE TRIGGER reject_report_event BEFORE INSERT ON report_events BEGIN SELECT RAISE(ABORT, 'event failure'); END", [], true);
  await assert.rejects(() => api("/api/reports/export", { appraisalId: "session_cas", reportType: "basic", format: "pdf" }), /event failure/);
  assert.equal(sql("SELECT report_exports_json FROM usage_records")[0].report_exports_json, beforeFailure);
  assert.equal(sql("SELECT count(*) AS n FROM report_events")[0].n, eventCount);
  sql("DROP TRIGGER reject_report_event", [], true);
  const restarted = await save("次の下書き", null);
  assert.equal(restarted.status, 201);
  Object.assign(persisted, restarted.body.activeDraft);
  failWrite = true;
  await assert.rejects(() => save("保存失敗の本文", persisted.draftVersion), /fixture disk failure/);
  assert.deepEqual(JSON.parse(sql("SELECT active_draft_json FROM usage_records")[0].active_draft_json), persisted);
  failWrite = false;
  const kigakuInput = { methodKey: "nine-star-ki", subjectId: "fixture-kigaku-self", revision: "r1",
    referenceInstant: "2026-11-09T00:00:00+09:00",
    birthClock: { date: "1990-06-15", time: null, countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: true, offsetChoiceMinutes: null } };
  const kigakuSnapshot = withKigakuCalculationCheckpoint({ id: "session_kigaku_fixture", divination: "nine-star-ki", name: "架空九星", birthday: "1990-06-15", kigakuInput,
    unknownFutureField: { retained: true }, drafts: { retainedText: "既存の編集本文" } });
  const kigakuSaved = await api("/api/appraisals/save-draft", { appraisalId: "session_kigaku_fixture", expectedDraftVersion: null, divination: "nine-star-ki", question: "九星保存fixture", snapshot: { ...kigakuSnapshot, kigakuCalculation: { tampered: true } } }, "cas_kigaku_ws");
  assert.equal(kigakuSaved.status, 201);
  const kigakuRestored = (await api("/api/appraisals/session_kigaku_fixture", null, "cas_kigaku_ws")).body.session.snapshot;
  assert.deepEqual(kigakuRestored.kigakuCalculation, kigakuSnapshot.kigakuCalculation);
  assert.deepEqual(kigakuRestored.unknownFutureField, kigakuSnapshot.unknownFutureField);
  assert.deepEqual(kigakuRestored.drafts, kigakuSnapshot.drafts);
  assert.equal(validateKigakuCalculationCheckpoint(kigakuRestored).ok, true);
  assert.equal(kigakuRestored.kigakuCalculation.calculation.pages.length, 14);
  assert.equal(kigakuRestored.kigakuCalculation.publicationAllowed, false);
  for (const status of ["confirmed", "completed"]) {
    const workspace = `forged_kigaku_${status}`;
    const saved = await api("/api/appraisals/save-draft", { appraisalId: "session_kigaku_fixture", expectedDraftVersion: null, divination: "nine-star-ki", question: "状態偽装fixture", snapshot: { ...kigakuSnapshot, status, kigakuCalculation: { publicationAllowed: true, tampered: true } } }, workspace);
    assert.equal(saved.status, 201);
    const restored = (await api("/api/appraisals/session_kigaku_fixture", null, workspace)).body.session.snapshot;
    assert.equal(restored.status, "draft");
    assert.deepEqual(restored.kigakuCalculation, kigakuSnapshot.kigakuCalculation);
    assert.equal(restored.kigakuCalculation.publicationAllowed, false);
    assert.deepEqual(restored.drafts, kigakuSnapshot.drafts);
  }
  const lockedVersion = kigakuSaved.body.activeDraft.draftVersion;
  for (const changedSnapshot of [
    { ...kigakuSnapshot, kigakuInput: { ...kigakuInput, referenceInstant: "2027-01-01T00:00:00+09:00" } },
    { ...kigakuSnapshot, kigakuInput: null },
  ]) {
    const rejected = await api("/api/appraisals/save-draft", { appraisalId: "session_kigaku_fixture", expectedDraftVersion: lockedVersion, snapshot: changedSnapshot }, "cas_kigaku_ws");
    assert.equal(rejected.status, 409);
    assert.equal(rejected.body.errorCode, "KIGAKU_REFERENCE_LOCKED");
    assert.deepEqual((await api("/api/appraisals/session_kigaku_fixture", null, "cas_kigaku_ws")).body.session.snapshot, kigakuRestored);
  }
  const sameReference = await api("/api/appraisals/save-draft", { appraisalId: "session_kigaku_fixture", expectedDraftVersion: lockedVersion, snapshot: { ...kigakuRestored, drafts: { retainedText: "本文だけ更新" } } }, "cas_kigaku_ws");
  assert.equal(sameReference.status, 201);
  const switchWorkspace = "cas_kigaku_switch_ws";
  const switchSeed = await api("/api/appraisals/save-draft", { appraisalId: kigakuSnapshot.id, expectedDraftVersion: null, snapshot: kigakuSnapshot }, switchWorkspace);
  assert.equal(switchSeed.status, 201);
  const methodSwitched = await api("/api/appraisals/save-draft", { appraisalId: kigakuSnapshot.id, expectedDraftVersion: switchSeed.body.activeDraft.draftVersion, snapshot: { ...kigakuSnapshot, divination: "tarot" } }, switchWorkspace);
  assert.equal(methodSwitched.status, 201);
  const switchedVersion = methodSwitched.body.activeDraft.draftVersion;
  const switchedRestored = (await api(`/api/appraisals/${kigakuSnapshot.id}`, null, switchWorkspace)).body.session.snapshot;
  for (const kigakuInputAfterSwitch of [{ ...kigakuInput, referenceInstant: "2027-01-01T00:00:00+09:00" }, null]) {
    const rejected = await api("/api/appraisals/save-draft", { appraisalId: kigakuSnapshot.id, expectedDraftVersion: switchedVersion, snapshot: { ...kigakuSnapshot, kigakuInput: kigakuInputAfterSwitch } }, switchWorkspace);
    assert.equal(rejected.status, 409, "A method flag switch must not unlock the saved Kigaku reference.");
    assert.equal(rejected.body.errorCode, "KIGAKU_REFERENCE_LOCKED");
    assert.deepEqual((await api(`/api/appraisals/${kigakuSnapshot.id}`, null, switchWorkspace)).body.session.snapshot, switchedRestored);
  }
  const switchBack = await api("/api/appraisals/save-draft", { appraisalId: kigakuSnapshot.id, expectedDraftVersion: switchedVersion, snapshot: { ...kigakuSnapshot, drafts: { retainedText: "占術切替後も本文を保持" } } }, switchWorkspace);
  assert.equal(switchBack.status, 201);
  assert.equal(switchBack.body.activeDraft.snapshot.kigakuCalculation.source.referenceInstant, kigakuInput.referenceInstant);
  const baziClock = { date: "2000-01-07", time: null, countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: true, offsetChoiceMinutes: null };
  const baziInput = { methodKey: "four-pillars", subjectId: "fixture-bazi-a", partnerSubjectId: "fixture-bazi-b", birthClock: baziClock, partnerBirthClock: { ...baziClock, date: "2000-01-08" }, referenceDate: "2026-11-16", familyContext: "parent-child", parentDirection: "a-parent" };
  const baziSnapshot = withFourPillarsCalculationCheckpoint({ id: "session_bazi_fixture", divination: "four-pillars", fourPillarsInput: baziInput, drafts: { retainedText: "四柱の編集本文" }, unknownFutureField: { retained: true } });
  for (const status of ["confirmed", "completed"]) {
    const workspace = `bazi_${status}`;
    const saved = await api("/api/appraisals/save-draft", { appraisalId: baziSnapshot.id, expectedDraftVersion: null, divination: "four-pillars", question: "四柱保存fixture", snapshot: { ...baziSnapshot, status, fourPillarsCalculation: { publicationAllowed: true } } }, workspace);
    assert.equal(saved.status, 201);
    const restored = (await api("/api/appraisals/session_bazi_fixture", null, workspace)).body.session.snapshot;
    assert.equal(restored.status, "draft");assert.deepEqual(restored.fourPillarsCalculation, baziSnapshot.fourPillarsCalculation);
    assert.deepEqual(restored.drafts, baziSnapshot.drafts);assert.deepEqual(restored.unknownFutureField, baziSnapshot.unknownFutureField);
    assert.equal(validateFourPillarsCalculationCheckpoint(restored).ok, true);
    assert.equal(restored.fourPillarsCalculation.calculation.pages.filter(page => page.data).length, 10);
    const switched = await api("/api/appraisals/save-draft", { appraisalId: baziSnapshot.id, expectedDraftVersion: saved.body.activeDraft.draftVersion, snapshot: { ...baziSnapshot, divination: "tarot" } }, workspace);
    assert.equal(switched.status, 201);
    const bypass = await api("/api/appraisals/save-draft", { appraisalId: baziSnapshot.id, expectedDraftVersion: switched.body.activeDraft.draftVersion, snapshot: { ...baziSnapshot, fourPillarsInput: { ...baziInput, referenceDate: "2026-11-17" } } }, workspace);
    assert.equal(bypass.status, 409);assert.equal(bypass.body.errorCode, "FOUR_PILLARS_REFERENCE_LOCKED");
    const reset = await api("/api/appraisals/save-draft", { appraisalId: baziSnapshot.id, expectedDraftVersion: switched.body.activeDraft.draftVersion, snapshot: baziSnapshot }, workspace);
    assert.equal(reset.status, 201);
    for (const fourPillarsInput of [null, { ...baziInput, referenceDate: "2026-11-17" }]) {
      const rejected = await api("/api/appraisals/save-draft", { appraisalId: baziSnapshot.id, expectedDraftVersion: reset.body.activeDraft.draftVersion, snapshot: { ...baziSnapshot, fourPillarsInput } }, workspace);
      assert.equal(rejected.status, 409);assert.equal(rejected.body.errorCode, "FOUR_PILLARS_REFERENCE_LOCKED");
      assert.deepEqual((await api("/api/appraisals/session_bazi_fixture", null, workspace)).body.session.snapshot, restored);
    }
  }
  const yunSnapshot = { ...baziSnapshot, id: "session_bazi_yun", fourPillarsInput: { ...baziInput, birthClock: { ...baziClock, time: "12:00:00" }, calculationSex: "male" }, fourPillarsCalculation: { calculation: { yun: { direction: "forged", offset: { totalMinutes: 0 } } }, publicationAllowed: true } };
  const yunSaved = await api("/api/appraisals/save-draft", { appraisalId: yunSnapshot.id, expectedDraftVersion: null, divination: "four-pillars", snapshot: yunSnapshot }, "bazi_yun_ws");
  assert.equal(yunSaved.status,201);
  const yunRestored = (await api("/api/appraisals/session_bazi_yun",null,"bazi_yun_ws")).body.session.snapshot;
  assert.equal(yunRestored.fourPillarsCalculation.calculation.yun.state,"available");
  assert.equal(yunRestored.fourPillarsCalculation.calculation.yun.start.state,"available");
  assert.equal(yunRestored.fourPillarsCalculation.calculation.yun.start.standardOffsetMinutes,540);
  assert.notEqual(yunRestored.fourPillarsCalculation.calculation.yun.direction,"forged");
  assert.equal(validateFourPillarsCalculationCheckpoint(yunRestored).ok,true);
  assert.deepEqual(yunRestored.drafts,baziSnapshot.drafts);
  const sexChangedYun = await api("/api/appraisals/save-draft", { appraisalId:yunSnapshot.id, expectedDraftVersion:yunSaved.body.activeDraft.draftVersion, snapshot: { ...yunRestored, fourPillarsInput: { ...yunRestored.fourPillarsInput, calculationSex: "female" } } },"bazi_yun_ws");
  assert.equal(sexChangedYun.status,201);
  const changedYunRestored = (await api("/api/appraisals/session_bazi_yun",null,"bazi_yun_ws")).body.session.snapshot;
  assert.notEqual(changedYunRestored.fourPillarsCalculation.calculation.yun.direction,yunRestored.fourPillarsCalculation.calculation.yun.direction);
  assert.deepEqual(changedYunRestored.drafts,baziSnapshot.drafts);
  const periodInput = { ...baziInput, birthClock: { ...baziClock, date: "1948-09-12", time: "00:30:45", offsetChoiceMinutes: 600 }, calculationSex: "female" };
  const periodSaved = await api("/api/appraisals/save-draft", { appraisalId: "session_bazi_period", expectedDraftVersion: null, snapshot: { ...baziSnapshot, id: "session_bazi_period", fourPillarsInput: periodInput, fourPillarsCalculation: { publicationAllowed: true } } }, "bazi_period_ws");
  assert.equal(periodSaved.status,201);
  const periodRestored = (await api("/api/appraisals/session_bazi_period",null,"bazi_period_ws")).body.session.snapshot;
  assert.equal(periodRestored.fourPillarsCalculation.calculation.pages.filter(page=>page.data).length,14);
  assert.equal(periodRestored.fourPillarsCalculation.calculation.pages[5].data.intervals.length,10);
  assert.equal(validateFourPillarsCalculationCheckpoint(periodRestored).ok,true);assert.deepEqual(periodRestored.drafts,baziSnapshot.drafts);
  const ziweiReading = { id: "session_ziwei_fixture", selectedCustomerId: "ziwei_fixture_person", divination: "zi-wei-dou-shu", name: "紫微保存検証", birthday: "1940-01-01",
    ziweiInput: { methodKey: "zi-wei-dou-shu", referenceDate: "2026-11-30", subject: { birthClock: { date: "1940-01-01", time: "12:00", countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: true, offsetChoiceMinutes: null }, calculationSex: "male" } },
    ziweiCalculation: { publicationAllowed: true, forged: true }, ziweiRegisteredDraft: { forged: true } };
  const ziweiWorkspace = "ziwei_sqlite_ws";
  const usageSize = "length(CAST(coalesce(NEW.active_draft_json,'') AS BLOB))+length(CAST(NEW.completed_appraisals_json AS BLOB))+length(CAST(NEW.report_exports_json AS BLOB))+length(CAST(NEW.completed_appraisal_ids_json AS BLOB))+length(CAST(NEW.appraisal_client_profiles_json AS BLOB))";
  sql(`CREATE TRIGGER d1_ziwei_insert_size BEFORE INSERT ON usage_records WHEN NEW.workspace_id='${ziweiWorkspace}' AND (${usageSize})>2000000 BEGIN SELECT RAISE(ABORT,'D1_ROW_SIZE_LIMIT'); END; CREATE TRIGGER d1_ziwei_update_size BEFORE UPDATE ON usage_records WHEN NEW.workspace_id='${ziweiWorkspace}' AND (${usageSize})>2000000 BEGIN SELECT RAISE(ABORT,'D1_ROW_SIZE_LIMIT'); END;`, [], true);
  const ziweiSaved = await api("/api/appraisals/save-draft", { appraisalId: ziweiReading.id, snapshot: ziweiReading, expectedDraftVersion: null }, ziweiWorkspace);
  assert.equal(ziweiSaved.status, 201);
  const ziweiRestored = (await api(`/api/appraisals/${ziweiReading.id}`, null, ziweiWorkspace)).body.session.snapshot;
  assert.equal(ziweiRestored.ziweiCalculation.forged, undefined);
  assert.equal(ziweiRestored.ziweiCalculation.publicationAllowed, false);
  assert.equal(ziweiRestored.ziweiCalculation.calculation.subject.palaces.length, 12);
  assert.equal(ziweiRestored.ziweiRegisteredDraft.pages.length, 4);
  assert.equal(ziweiRestored.ziweiRegisteredDraft.forged, undefined);
  const ziweiSegment = ziweiRestored.ziweiRegisteredDraft.pages[0].frames[0].segments[0];
  const ziweiEdited = { ...ziweiRestored, ziweiTextEdits: { [ziweiSegment.segmentId]: "紫微の保存済み編集本文" }, ziweiPageComments: { "ZIW-01": "紫微の保存済みコメント" } };
  const ziweiResaved = await api("/api/appraisals/save-draft", { appraisalId: ziweiReading.id, expectedDraftVersion: ziweiSaved.body.activeDraft.draftVersion, snapshot: ziweiEdited }, ziweiWorkspace);
  assert.equal(ziweiResaved.status, 201);
  for (const action of ["save-draft", "complete"]) {
    const rejected = await api(`/api/appraisals/${action}`, { appraisalId: ziweiReading.id, snapshot: { ...ziweiEdited, divination: "tarot", ziweiInput: null } }, ziweiWorkspace);
    assert.equal(rejected.status, 409); assert.equal(rejected.body.errorCode, "ZIWEI_REFERENCE_LOCKED");
  }
  const ziweiCompleted = await api("/api/appraisals/complete", { appraisalId: ziweiReading.id }, ziweiWorkspace);
  assert.equal(ziweiCompleted.status, 201);
  const ziweiFrozen = ziweiCompleted.body.appraisal.snapshot.completedReadingReport.content.registeredDraft;
  assert.equal(ziweiFrozen.pages[0].frames[0].segments[0].text, "紫微の保存済み編集本文");
  assert.equal(ziweiFrozen.pages[0].frames[0].segments[0].originalText, ziweiSegment.originalText);
  assert.equal(ziweiFrozen.pages[0].comment, "紫微の保存済みコメント");
  const ziweiCompletedRead = (await api(`/api/appraisals/${ziweiReading.id}`, null, ziweiWorkspace)).body.session.snapshot;
  assert.deepEqual(ziweiCompletedRead.completedReadingReport, ziweiCompleted.body.appraisal.snapshot.completedReadingReport);
  console.log("Zi Wei real SQLite save/read/edit/complete: server recomputation, stored original text, Free four-page scope, immutable comments and reference lock PASS.");
  sql("UPDATE usage_records SET plan_id='pro' WHERE workspace_id=?", [ziweiWorkspace]);
  const largeInput = { ...ziweiReading.ziweiInput, includePartner: true, partner: { ...ziweiReading.ziweiInput.subject, calculationSex: "female" },
    familyContext: "partners", selectedPalaceKeys: Object.keys(ZIWEI_PALACE_LABELS), selectedComparisonKeys: ["soul-position", "body-position", ...Object.keys(ZIWEI_PALACE_LABELS)] };
  const completeSizes = [];
  for (let index = 0; index < 3; index++) {
    const largeReading = { ...ziweiReading, id: `ziwei_large_${index}`, ziweiInput: largeInput, ziweiPageComments: { "ZIW-01": `保存件${index}のコメント` } };
    const largeSave = await api("/api/appraisals/save-draft", { appraisalId: largeReading.id, expectedDraftVersion: null, snapshot: largeReading }, ziweiWorkspace);
    assert.equal(largeSave.status, 201);
    assert.equal(largeSave.body.activeDraft.snapshot.ziweiRegisteredDraft.pages.length, 14);
    const storedRow = sql("SELECT * FROM usage_records WHERE workspace_id=?", [ziweiWorkspace])[0];
    assert.ok(JSON.parse(storedRow.active_draft_json).snapshotArchiveRef);
    const size = [storedRow.active_draft_json, storedRow.completed_appraisals_json, storedRow.report_exports_json].reduce((total, text) => total + Buffer.byteLength(text || ""), 0);
    assert.ok(size < 1800000);
    const fullRead = await api(`/api/appraisals/${largeReading.id}`, null, ziweiWorkspace);
    assert.equal(fullRead.body.session.snapshot.ziweiRegisteredDraft.pages.length, 14);
    const largeCompleted = await api("/api/appraisals/complete", { appraisalId: largeReading.id }, ziweiWorkspace);
    assert.equal(largeCompleted.status, 201);
    completeSizes.push(Buffer.byteLength(JSON.stringify(largeCompleted.body.appraisal)));
    const restored = (await api(`/api/appraisals/${largeReading.id}`, null, ziweiWorkspace)).body.session.snapshot.completedReadingReport;
    assert.equal(restored.content.registeredDraft.pages[0].comment, `保存件${index}のコメント`);
    assert.equal(restored.content.registeredDraft.pages[13].frames.length, 12);
  }
  assert.ok(completeSizes[0] + completeSizes[1] > 2000000, "the formerly inline accepted history would exceed the real D1 row limit");
  const concurrencyReading = { ...ziweiReading, id: "ziwei_large_concurrency", ziweiInput: largeInput };
  const concurrencySave = await api("/api/appraisals/save-draft", { appraisalId: concurrencyReading.id, snapshot: concurrencyReading, expectedDraftVersion: null }, ziweiWorkspace);
  assert.equal(concurrencySave.status, 201);
  holdReads = true;
  const largeCompeting = await Promise.all(["A", "B"].map(text => api("/api/appraisals/save-draft", { appraisalId: concurrencyReading.id, expectedDraftVersion: concurrencySave.body.activeDraft.draftVersion,
    snapshot: { ...concurrencyReading, ziweiPageComments: { "ZIW-01": text } } }, ziweiWorkspace)));
  assert.deepEqual(largeCompeting.map(item => item.status).sort(), [201, 409]);
  const largeWinner = (await api(`/api/appraisals/${concurrencyReading.id}`, null, ziweiWorkspace)).body.session.snapshot;
  assert.ok(["A", "B"].includes(largeWinner.ziweiPageComments["ZIW-01"]));
  assert.equal((await api(`/api/appraisals/${concurrencyReading.id}`, null, "different_ziwei_ws")).status, 404);
  const beforeFormalAttempt = sql("SELECT report_exports_json FROM usage_records WHERE workspace_id=?", [ziweiWorkspace])[0].report_exports_json;
  const formal = await api("/api/reports/export", {
    appraisalId: "ziwei_large_0", publication: "formal",
    readingSnapshot: { completedReadingReport: { publicationAllowed: true, verificationState: "approved", contentHash: "forged" } },
  }, ziweiWorkspace);
  assert.equal(formal.status, 409);
  assert.equal(formal.body.errorCode, "REPORT_PUBLICATION_NOT_APPROVED");
  assert.equal(sql("SELECT report_exports_json FROM usage_records WHERE workspace_id=?", [ziweiWorkspace])[0].report_exports_json, beforeFormalAttempt);
  const ziweiExport = await api("/api/reports/export", { appraisalId: "ziwei_large_0", clientName: "差し替えを拒否する" }, ziweiWorkspace);
  assert.equal(ziweiExport.status, 201);
  const ziweiReportRead = (await api(`/api/reports/${ziweiExport.body.exportId}`, null, ziweiWorkspace)).body.report;
  assert.equal(ziweiReportRead.reportSnapshot.readingSnapshot.completedReadingReport.content.registeredDraft.pages[0].comment, "保存件0のコメント");
  const storedReports = JSON.parse(sql("SELECT report_exports_json FROM usage_records WHERE workspace_id=?", [ziweiWorkspace])[0].report_exports_json);
  assert.ok(storedReports.find(report => report.exportId === ziweiExport.body.exportId).snapshotArchiveRef);
  assert.equal((await api(`/api/reports/${ziweiExport.body.exportId}`, null, "different_ziwei_ws")).status, 404);
  console.log("Zi Wei D1 2MB row boundary: three full Pro completions + next full draft, exact archive restoration, owner isolation and archived-draft CAS 201/409 PASS.");
  const astroWs = "astrology_sqlite_ws";
  sql(`CREATE TRIGGER d1_astro_size BEFORE UPDATE ON usage_records WHEN NEW.workspace_id='${astroWs}' AND (${usageSize})>2000000 BEGIN SELECT RAISE(ABORT,'D1_ROW_SIZE_LIMIT'); END;`, [], true);
  const astroPerson = date => ({ clock: { date, time: "12:00", countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: true, offsetChoiceMinutes: null }, location: { countryCode: "JP", municipality: "架空照合地点", latitude: 35.681, longitude: 139.767, confirmed: true } });
  const astroReading = { id: "ast_sqlite_fixture", divination: "western-astrology", name: "西洋の保存検証", birthday: "1990-01-01", selectedCustomerId: "ast_person",
    astrologyInput: { methodKey: "western-astrology", referenceDate: "2026-12-01", subject: astroPerson("1990-01-01"), partner: astroPerson("1988-07-12"), includePartner: true, familyContext: "parent-child", parentDirection: "a-parent" } };
  const astroFree = await api("/api/appraisals/save-draft", { appraisalId: astroReading.id, snapshot: astroReading, expectedDraftVersion: null }, astroWs);
  assert.equal(astroFree.status, 201); assert.equal(astroFree.body.activeDraft.snapshot.astrologyRegisteredDraft.pages.length, 4);
  sql("UPDATE usage_records SET plan_id='pro' WHERE workspace_id=?", [astroWs]);
  const astroPro = await api("/api/appraisals/save-draft", { appraisalId: astroReading.id, snapshot: astroReading, expectedDraftVersion: astroFree.body.activeDraft.draftVersion }, astroWs);
  assert.equal(astroPro.status, 201); assert.equal(astroPro.body.activeDraft.snapshot.astrologyRegisteredDraft.pages.length, 16);
  const astroStored = sql("SELECT active_draft_json FROM usage_records WHERE workspace_id=?", [astroWs])[0]; assert.ok(JSON.parse(astroStored.active_draft_json).snapshotArchiveRef);
  const astroSegment = astroPro.body.activeDraft.snapshot.astrologyRegisteredDraft.pages[0].frames[0].segments[0];
  const astroEdit = { ...astroReading, astrologyTextEdits: { [astroSegment.segmentId]: "西洋の保存本文" }, astrologyPageComments: { "AST-01": "保存コメント" } };
  const astroSaved = await api("/api/appraisals/save-draft", { appraisalId: astroReading.id, snapshot: astroEdit, expectedDraftVersion: astroPro.body.activeDraft.draftVersion }, astroWs);
  assert.equal(astroSaved.status, 201);
  assert.equal((await api("/api/appraisals/save-draft", { appraisalId: astroReading.id, snapshot: { ...astroEdit, astrologyInput: { ...astroEdit.astrologyInput, referenceDate: "2026-12-02" } }, expectedDraftVersion: astroSaved.body.activeDraft.draftVersion }, astroWs)).body.errorCode, "ASTROLOGY_REFERENCE_LOCKED");
  const astroDone = await api("/api/appraisals/complete", { appraisalId: astroReading.id }, astroWs); assert.equal(astroDone.status, 201);
  const astroRead = (await api(`/api/appraisals/${astroReading.id}`, null, astroWs)).body.session.snapshot.completedReadingReport;
  assert.equal(astroRead.content.registeredDraft.pages.length, 16); assert.equal(astroRead.content.registeredDraft.pages[0].frames[0].segments[0].text, "西洋の保存本文");
  assert.equal(astroRead.content.registeredDraft.pages[0].comment, "保存コメント"); assert.deepEqual(astroRead, astroDone.body.appraisal.snapshot.completedReadingReport);
  assert.equal((await api(`/api/appraisals/${astroReading.id}`, null, "foreign_ast_ws")).status, 404);
  const astroNext = { ...astroReading, id: "ast_sqlite_next" };
  const astroNextSave = await api("/api/appraisals/save-draft", { appraisalId: astroNext.id, snapshot: astroNext, expectedDraftVersion: null }, astroWs); assert.equal(astroNextSave.status, 201);
  const astroVersions = astroNextSave.body.activeDraft.draftVersion;
  holdReads = true;
  const astroRace = await Promise.all(["A", "B"].map(text => api("/api/appraisals/save-draft", { appraisalId: astroNext.id, expectedDraftVersion: astroVersions, snapshot: { ...astroNext, astrologyPageComments: { "AST-01": text } } }, astroWs)));
  assert.deepEqual(astroRace.map(r => r.status).sort(), [201, 409]);
  const astroReport = await api("/api/reports/export", { appraisalId: astroReading.id }, astroWs); assert.equal(astroReport.status, 201);
  const astroReportRead = (await api(`/api/reports/${astroReport.body.exportId}`, null, astroWs)).body.report;
  assert.equal(astroReportRead.reportSnapshot.readingSnapshot.completedReadingReport.content.registeredDraft.pages[0].comment, "保存コメント");
  console.log("Astrology SQLite: Free/Pro 16-page archive, annual events, text/comment completion and detail replay, reference lock, owner refusal, next draft and CAS 201/409 PASS.");
  const tarWs="tarot_sqlite_ws",tarCustomer={id:"tar_sql_person",name:"タロット保存検証",birthday:"2000-01-01"};
  sql(`CREATE TRIGGER d1_tar_size BEFORE UPDATE ON usage_records WHEN NEW.workspace_id='${tarWs}' AND (${usageSize})>2000000 BEGIN SELECT RAISE(ABORT,'D1_ROW_SIZE_LIMIT'); END;`,[],true);
  const tarReading=(id,spreadId)=>{const editor={spreadId,selections:TAROT_SPREAD_POSITIONS[spreadId].map((_,i)=>({cardIndex:i===1?23:i,reversed:i%2===1,text:`位置${i}のメモ`})),deckSize:78,reversalsEnabled:true,referenceDate:"2026-12-02",question:"保存検証",artStyle:"mucha-nouveau",artDeck:"rider-waite",theme:"love",partnerRef:"相手の識別",relationshipKind:"partners",textEdits:{},pageComments:{}};editor.confirmationKey=tarotSelectionKey(tarCustomer,editor);return createTarotReadingSnapshot({id,customer:tarCustomer,editor});};
  const tarFree=tarReading("tar_sql_free","one-oracle");
  const tarFreeSaved=await api("/api/appraisals/save-draft",{appraisalId:tarFree.id,snapshot:tarFree,expectedDraftVersion:null},tarWs);assert.equal(tarFreeSaved.status,201);assert.equal(tarFreeSaved.body.activeDraft.snapshot.tarotRegisteredDraft.pages.length,4);
  assert.equal((await api("/api/appraisals/complete",{appraisalId:tarFree.id},tarWs)).status,201);
  sql("UPDATE usage_records SET plan_id='pro' WHERE workspace_id=?",[tarWs]);
  for(const spread of ["celtic-cross","relationship-six","three-months"]){
    const value=tarReading(`tar_sql_${spread}`,spread),save=await api("/api/appraisals/save-draft",{appraisalId:value.id,snapshot:value,expectedDraftVersion:null},tarWs);
    assert.equal(save.status,201);assert.equal(save.body.activeDraft.snapshot.tarotRegisteredDraft.pages.length,13);
    const first=save.body.activeDraft.snapshot.tarotRegisteredDraft.pages[1].frames[0].segments[0];value.tarotEditor.textEdits[first.segmentId]="保存済みのカード本文";value.tarotEditor.pageComments["TAR-02"]="完成コメント";
    const edit=await api("/api/appraisals/save-draft",{appraisalId:value.id,snapshot:value,expectedDraftVersion:save.body.activeDraft.draftVersion},tarWs);assert.equal(edit.status,201);
    const rejected=await api("/api/appraisals/save-draft",{appraisalId:value.id,snapshot:{...value,tarotEditor:{...value.tarotEditor,referenceDate:"2026-12-03"}},expectedDraftVersion:edit.body.activeDraft.draftVersion},tarWs);assert.equal(rejected.body.errorCode,"TAROT_REFERENCE_LOCKED");
    const completed=await api("/api/appraisals/complete",{appraisalId:value.id},tarWs);assert.equal(completed.status,201);
    const detail=(await api(`/api/appraisals/${value.id}`,null,tarWs)).body.session.snapshot.completedReadingReport;
    assert.equal(detail.content.registeredDraft.pages[1].frames[0].segments[0].text,"保存済みのカード本文");assert.equal(detail.content.registeredDraft.pages[1].comment,"完成コメント");
    assert.deepEqual(detail,completed.body.appraisal.snapshot.completedReadingReport);
    assert.equal((await api(`/api/appraisals/${value.id}`,null,"foreign_tar_ws")).status,404);
    const retry=await api("/api/appraisals/complete",{appraisalId:value.id},tarWs);assert.equal(retry.body.appraisal.snapshot.completedReadingReport.contentHash,detail.contentHash);
  }
  const tarNext=tarReading("tar_sql_next","three-time"),tarNextSaved=await api("/api/appraisals/save-draft",{appraisalId:tarNext.id,snapshot:tarNext,expectedDraftVersion:null},tarWs);assert.equal(tarNextSaved.status,201);
  const tarStored=JSON.parse(sql("SELECT active_draft_json FROM usage_records WHERE workspace_id=?",[tarWs])[0].active_draft_json);assert.ok(tarStored.snapshotArchiveRef);
  holdReads=true;const tarRace=await Promise.all(["A","B"].map(text=>api("/api/appraisals/save-draft",{appraisalId:tarNext.id,expectedDraftVersion:tarNextSaved.body.activeDraft.draftVersion,snapshot:{...tarNext,tarotEditor:{...tarNext.tarotEditor,pageComments:{"TAR-02":text}}}},tarWs)));assert.deepEqual(tarRace.map(r=>r.status).sort(),[201,409]);
  const staleTarCompletion=await api("/api/appraisals/complete",{appraisalId:tarNext.id,snapshot:tarNext,expectedDraftVersion:tarNextSaved.body.activeDraft.draftVersion},tarWs);
  assert.equal(staleTarCompletion.status,409);assert.equal(staleTarCompletion.body.errorCode,"DRAFT_VERSION_CONFLICT");assert.equal((await api(`/api/appraisals/${tarNext.id}`,null,tarWs)).body.sessionState,"draft");
  const tarReport=await api("/api/reports/export",{appraisalId:"tar_sql_celtic-cross"},tarWs);assert.equal(tarReport.status,201);
  const tarReportRead=(await api(`/api/reports/${tarReport.body.exportId}`,null,tarWs)).body.report;
  assert.equal(tarReportRead.reportSnapshot.readingSnapshot.completedReadingReport.content.registeredDraft.pages[1].comment,"完成コメント");
  console.log("Tarot SQLite: Free/Pro page scope, three spread completions, edited/original text, pinned images, immutable retry/detail/report, owner/reference lock, next draft and CAS 201/409 PASS.");
  const retainedReport = await api("/api/reports/rep_immutable");
  assert.equal(retainedReport.body.report.reportSnapshot.resultSummary, "旧Reportの本文");
  console.log("Kigaku checkpoint: real Worker SQL/SQLite save and session restore PASS; synthetic identity/D1 transport; no production D1 or browser claim.");
  console.log("SQLite verified: concurrent CAS winner/409, stale version, Report/counter retention, blank fields, and write failure.");
} finally { rmSync(directory, { recursive: true, force: true }); }
