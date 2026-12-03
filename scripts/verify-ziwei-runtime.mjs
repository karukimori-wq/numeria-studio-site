import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ZIWEI_PALACE_LABELS } from "../src/ziwei-fixed-tables.js";
import { buildZiweiRegisteredDraft } from "../src/ziwei-registered-draft.js";
import { renderZiweiDraftPage, ZIWEI_DRAFT_CSS } from "../src/ziwei-draft-renderer.js";
import { figureEscape } from "../src/report-figure-renderer.js";

const input = { methodKey: "zi-wei-dou-shu", referenceDate: "2026-11-30", subject: { birthClock: { date: "1940-01-01", time: "12:00", countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: true, offsetChoiceMinutes: null }, calculationSex: "male" } };
const saved = { id: "runtime-ziwei", selectedCustomerId: "fixture", divination: "zi-wei-dou-shu", ziweiInput: input, ziweiTextEdits: {}, ziweiPageComments: {} };
let live = structuredClone(saved), saves = 0, requests = [], hold = false, release;
const listeners = new Map(), overlays = [];
const document = { activeElement: null, body: { append(overlay) { overlay.isConnected = true; overlays.push(overlay); } },
  createElement: () => new Overlay(), addEventListener: (event, fn) => listeners.set(event, fn), removeEventListener: event => listeners.delete(event) };
const control = (value = "", visible = true) => ({ value, checked: false, disabled: false, textContent: "", dataset: {}, isConnected: true,
  getClientRects: () => visible ? [{}] : [], focus() { document.activeElement = this; } });
class Content {
  set innerHTML(value) {
    this.html = value;
    this.segments = [...value.matchAll(/<textarea[^>]+data-ziwei-segment="([^"]+)"/g)].map(match => ({ ...control(), dataset: { ziweiSegment: match[1] } }));
    this.restore = [...value.matchAll(/data-ziwei-restore="([^"]+)"/g)].map(match => ({ ...control(), dataset: { ziweiRestore: match[1] } }));
    this.comment = value.includes("data-ziwei-comment") ? control() : null;
  }
  querySelectorAll(selector) { return selector === "[data-ziwei-segment]" ? this.segments : selector === "[data-ziwei-restore]" ? this.restore : []; }
  querySelector() { return this.comment; }
}
class Overlay {
  constructor() { this.fields = Object.fromEntries(["close", "page", "layout", "edit", "save", "status","print"].map(key => [key, control(key === "page" ? "ZIW-01" : key === "layout" ? "standard" : "")])); this.fields.content = new Content(); this.lastSummary = control(); this.hiddenSourceLink = control("", false); }
  setAttribute() {}
  set innerHTML(value) { this.html = value; }
  querySelector(selector) { return this.fields[selector.match(/data-zw-([\w-]+)/)[1]]; }
  querySelectorAll() { return [...Object.entries(this.fields).filter(([key]) => !["content", "status"].includes(key)).map(([, item]) => item), this.lastSummary, this.hiddenSourceLink]; }
  remove() { this.isConnected = false; }
}
const window = { NumeriaNavigation: {
  getReadingSnapshot: () => structuredClone(live),
  updateZiweiReading(change) { if (change.input !== undefined) live.ziweiInput = structuredClone(change.input); if (change.edits !== undefined) live.ziweiTextEdits = structuredClone(change.edits); if (change.comments !== undefined) live.ziweiPageComments = structuredClone(change.comments); return { ok: true }; },
  async saveReadingDraft() { saves++; },
}, async NumeriaAuthenticatedFetch(path, options) {
  requests.push([path, options]);
  if (!options) return { ok: true, json: async () => ({ session: { id: saved.id, snapshot: structuredClone(saved) }, sessionState: "active" }) };
  const body = JSON.parse(options.body);
  if (hold) await new Promise(resolve => { release = resolve; });
  return { ok: true, json: async () => ({ draft: await buildZiweiRegisteredDraft({ ...body.snapshot, selectedCustomerId: saved.selectedCustomerId, name: saved.name || null }, "free") }) };
} };
const fields = new Map();
const container = { isConnected: true, classList: { add() {} }, set innerHTML(value) { this.html = value; },
  querySelector(selector) { const key = selector.match(/data-zw-([\w-]+)/)[1]; if (!fields.has(key)) fields.set(key, control()); return fields.get(key); }, querySelectorAll() { return []; } };
const context = vm.createContext({ window, document, structuredClone, JSON, encodeURIComponent, ZIWEI_PALACE_LABELS, renderZiweiDraftPage, ZIWEI_DRAFT_CSS, figureEscape });
vm.runInContext(readFileSync("scripts/ziwei-input-form-runtime.js", "utf8") + "\nglobalThis.mount=mountZiweiInputForm;globalThis.open=openZiweiDraftPreview;globalThis.focusable=ziweiFocusableElements;", context);
context.mount(container);
const preview = fields.get("preview");
await preview.onclick();
let modal = overlays.at(-1);
assert.ok(modal, fields.get("status")?.textContent);
modal.fields.edit.checked = true; modal.fields.edit.onchange();
const first = modal.fields.content.segments[0];
first.value = "未保存の編集A"; first.oninput();
const firstKey = first.dataset.ziweiSegment;
assert.equal(live.ziweiTextEdits[firstKey], "未保存の編集A");
modal.fields.close.onclick();
await preview.onclick();
modal = overlays.at(-1); modal.fields.edit.checked = true; modal.fields.edit.onchange();
const second = modal.fields.content.segments[1]; second.value = "続けた編集B"; second.oninput();
assert.equal(live.ziweiTextEdits[firstKey], "未保存の編集A", "reopening cannot overwrite an earlier unsaved edit");
assert.equal(live.ziweiTextEdits[second.dataset.ziweiSegment], "続けた編集B");
modal.fields.content.comment.value = "未保存コメント"; modal.fields.content.comment.oninput();
assert.equal(live.ziweiPageComments["ZIW-01"], "未保存コメント");
modal.fields.close.onclick(); await preview.onclick();
modal = overlays.at(-1); modal.fields.edit.checked = true; modal.fields.edit.onchange();
assert.ok(modal.fields.content.html.includes("未保存コメント"));
assert.ok(context.focusable(modal).includes(modal.lastSummary));
assert.ok(!context.focusable(modal).includes(modal.hiddenSourceLink));
let prevented = 0;
modal.fields.close.focus(); listeners.get("keydown")({ key: "Tab", shiftKey: true, preventDefault() { prevented++; } });
assert.equal(document.activeElement, modal.lastSummary);
listeners.get("keydown")({ key: "Tab", shiftKey: false, preventDefault() { prevented++; } });
assert.equal(document.activeElement, modal.fields.close); assert.equal(prevented, 2);
const before = structuredClone(live.ziweiTextEdits);
live.ziweiInput.subject.birthClock.date = "1940-01-02";
modal.fields.content.segments[0].value = "別の星へ付けてはいけない編集"; modal.fields.content.segments[0].oninput();
assert.deepEqual(live.ziweiTextEdits, before);
assert.ok(modal.fields.status.textContent.includes("更新されています"));
modal.fields.close.onclick();
const oldCount = overlays.length;
await preview.onclick();
assert.equal(overlays.length, oldCount, "dirty birth inputs require save instead of opening an obsolete chart");
assert.ok(fields.get("status").textContent.includes("未保存の出生入力"));
live.ziweiInput = structuredClone(input);
hold = true;
const pending = preview.onclick();
while (!release) await new Promise(resolve => setTimeout(resolve, 0));
live.ziweiTextEdits.newer = "通信中の編集"; release(); await pending; hold = false;
assert.equal(overlays.length, oldCount, "late preview cannot replace newer writing");
assert.equal(live.ziweiTextEdits.newer, "通信中の編集");
release = null; hold = true;
const detachedPending = preview.onclick();
while (!release) await new Promise(resolve => setTimeout(resolve, 0));
container.isConnected = false; release(); await detachedPending; hold = false;
assert.equal(overlays.length, oldCount, "a response must not reopen a detached reading screen");
container.isConnected = true;
assert.equal(saves, 0);
assert.ok(requests.some(([path, options]) => path === "/api/ziwei/page-draft" && JSON.parse(options.body).snapshot.ziweiTextEdits[firstKey] === "未保存の編集A"));
console.log("Zi Wei actual modal/form runtime: dirty edit/comment close-reopen, source-change refusal, late request, closed-details focus loop and no implicit save PASS.");

let bundle = readFileSync("assets/numeria-app-Cckhajir.js", "utf8");
for (const name of ["patch-legacy-static-assets.mjs", "patch-navigation-bridge.mjs", "patch-numerology-name-input.mjs", "patch-ziwei-reading.mjs"]) {
  vm.runInNewContext(readFileSync(`scripts/${name}`, "utf8").replace(/^import .*;\n/gm, ""), { readdirSync: () => ["numeria-app-fixture.js"], readFileSync: () => bundle, writeFileSync: (_path, value) => { bundle = value; }, console: { log() {} } });
}
const updaterStart = bundle.indexOf("updateZiweiReading:function(change){") + "updateZiweiReading:".length;
const updaterEnd = bundle.indexOf(",updateNumerologyNames:function(change){", updaterStart);
const ref = { current: { input: structuredClone(input), edits: { previous: "保持" }, comments: { "ZIW-01": "保持コメント" } } };
const state = { l: "zi-wei-dou-shu", numeriaZiweiRef: ref, structuredClone, window: { dispatchEvent() {} }, CustomEvent: class {} };
const updater = vm.runInNewContext(`(${bundle.slice(updaterStart, updaterEnd)})`, state);
const newEdits = { new: "変更" }; updater({ edits: newEdits }); newEdits.new = "外側で変更";
assert.equal(ref.current.edits.new, "変更"); assert.equal(ref.current.comments["ZIW-01"], "保持コメント");
assert.deepEqual(ref.current.input, input);
state.l = "numerology"; assert.equal(updater({ comments: {} }).ok, false);
const restore = bundle.match(/numeriaZiweiRef\.current=n\.divination[^;]+;/)[0];
vm.runInNewContext(restore, { numeriaZiweiRef: ref, structuredClone, n: saved });
assert.deepEqual(ref.current.input, input);
const captureStart = bundle.indexOf("ziweiInput:l==="), captureEnd = bundle.indexOf("numerologyNameInputs:", captureStart);
const captured = vm.runInNewContext(`({${bundle.slice(captureStart, captureEnd)}})`, { l: "zi-wei-dou-shu", numeriaZiweiRef: ref, structuredClone });
assert.deepEqual(captured.ziweiInput, input);
captured.ziweiInput.subject.birthClock.date = "2000-01-01";
assert.equal(ref.current.input.subject.birthClock.date, "1940-01-01");
for (const prefix of ["di=()=>{", "hi=e=>{"]) assert.ok(bundle.includes(prefix + "numeriaZiweiRef.current={input:null,edits:{},comments:{}};"));
const estimateStart = bundle.indexOf('wr=l!=="zi-wei-dou-shu"'), estimateEnd = bundle.indexOf(":null", estimateStart) + 5;
let estimates = 0;
const estimate = vm.runInNewContext(`(()=>{let ${bundle.slice(estimateStart, estimateEnd)};return wr})()`, { l: "zi-wei-dou-shu", vo() { estimates++; } });
assert.equal(estimate, null); assert.equal(estimates, 0);
console.log("Actual patched legacy handlers: Zi Wei map merge/deep capture/reset/restore and old placeholder-calculator suppression PASS.");
