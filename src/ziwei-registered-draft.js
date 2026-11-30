import { buildZiweiPageData } from "./ziwei-page-data.js";
import { assembleZiweiPageCopy, ziweiOriginalMatchesRegistry } from "./ziwei-page-copy.js";
import { buildZiweiPageFigures } from "./ziwei-figures.js";
import { reportPageDefinitionsFor } from "./report-page-definitions.js";

export function compactZiweiOriginalDraft(draft) {
  if (draft?.schemaVersion !== "numeria.ziwei.registered-draft.v1" || typeof draft.sessionId !== "string" || !/^[a-f0-9]{64}$/.test(draft.sourceRevision) || !Array.isArray(draft.pages)) return null;
  return { schemaVersion: draft.schemaVersion, sessionId: draft.sessionId, sourceRevision: draft.sourceRevision,
    pages: draft.pages.map(page => ({ pageDefinitionId: page.pageDefinitionId, frames: (Array.isArray(page.frames) ? page.frames : []).map(frame => ({ frameId: frame.frameId,
      segments: (Array.isArray(frame.segments) ? frame.segments : []).filter(ziweiOriginalMatchesRegistry).map(segment => ({ segmentId: segment.segmentId, copyId: segment.copyId,
        copyVersion: segment.copyVersion, shortVersion: segment.shortVersion, sourceUrl: segment.sourceUrl, originalText: segment.originalText })) })) })) };
}

export async function buildZiweiRegisteredDraft(reading, planId = "free", { originalDraft = null, originalDrafts = null } = {}) {
  if (reading?.divination !== "zi-wei-dou-shu" || typeof reading.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,139}$/.test(reading.id)) return null;
  const calculation = buildZiweiPageData(reading.ziweiInput, reading.id);
  const subjectScope = (model, person) => model?.status === "calculated" ? { clock: model.clock.selected, calculationSex: person.calculationSex } : null;
  const identity = typeof reading.selectedCustomerId === "string" ? reading.selectedCustomerId : typeof reading.name === "string" ? reading.name : null;
  const scope = { version: calculation.calculationVersion, sessionId: reading.id, subject: subjectScope(calculation.subject, reading.ziweiInput?.subject),
    partner: subjectScope(calculation.partner, reading.ziweiInput?.partner), referenceDate: typeof calculation.referenceDate === "string" ? calculation.referenceDate : null,
    customerRef: identity, familyContext: ["parent-child", "partners", "other-family"].includes(reading.ziweiInput?.familyContext) ? reading.ziweiInput.familyContext : null,
    parentDirection: ["a-parent", "b-parent"].includes(reading.ziweiInput?.parentDirection) ? reading.ziweiInput.parentDirection : null };
  const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(canonical(scope))));
  calculation.sourceRevision = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
  originalDraft = originalDrafts?.[calculation.sourceRevision] || originalDraft;
  const definitions = reportPageDefinitionsFor("zi-wei-dou-shu", planId === "pro" ? "pro" : "free");
  const edits = reading.ziweiTextEdits && typeof reading.ziweiTextEdits === "object" && !Array.isArray(reading.ziweiTextEdits) ? reading.ziweiTextEdits : {};
  const pages = definitions.map(definition => {
    const source = calculation.pages.find(page => page.pageDefinitionId === definition.pageDefinitionId);
    const page = assembleZiweiPageCopy(source, calculation, edits,
      typeof reading.ziweiPageComments?.[source.pageDefinitionId] === "string" ? reading.ziweiPageComments[source.pageDefinitionId] : "");
    if (originalDraft?.sourceRevision === calculation.sourceRevision && originalDraft.sessionId === reading.id && Array.isArray(originalDraft.pages)) {
      const previous = originalDraft.pages.find(item => item.pageDefinitionId === page.pageDefinitionId);
      for (const frame of page.frames) for (const [index, segment] of frame.segments.entries()) {
        const old = Array.isArray(previous?.frames) ? previous.frames.find(item => item.frameId === frame.frameId)?.segments?.[index] : null;
        if (old?.copyId === segment.copyId && old.segmentId === segment.segmentId && ziweiOriginalMatchesRegistry(old)) {
          segment.segmentId = old.segmentId; segment.originalText = old.originalText; segment.copyVersion = old.copyVersion;
          segment.shortVersion = old.shortVersion; segment.sourceUrl = old.sourceUrl;
          segment.text = typeof edits[old.segmentId] === "string" ? edits[old.segmentId] : old.originalText;
        }
      }
    }
    return { ...page, title: definition.title, figures: buildZiweiPageFigures(page, calculation, reading.id) };
  });
  return { schemaVersion: "numeria.ziwei.registered-draft.v1", sessionId: reading.id, referenceDate: reading.ziweiInput?.referenceDate || null,
    sourceRevision: calculation.sourceRevision,
    calculationVersion: calculation.calculationVersion, calculationStatus: calculation.status,
    scope: { subjectRef: calculation.subject.subjectRef || null, partnerRef: calculation.partner?.subjectRef || null },
    pages, inactiveEditCount: Object.keys(edits).filter(key => !pages.some(page => page.frames.some(frame => frame.segments.some(segment => segment.segmentId === key)))).length,
    publicationAllowed: false, verificationState: "review-required" };
}
