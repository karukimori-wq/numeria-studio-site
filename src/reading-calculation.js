import { buildTarotRegisteredDraft, compactTarotOriginalDraft } from "./tarot-registered-draft.js";
import { withAstrologyCalculationCheckpoint } from "./astrology-page-data.js";
import { buildAstrologyRegisteredDraft, compactAstrologyOriginalDraft } from "./astrology-registered-draft.js";
import { withNumerologyCalculationCheckpoint } from "./numerology-result-checkpoint.js";
import { withNumerologyRegisteredSelection } from "./numerology-registered-draft.js";
import { withFourPillarsCalculationCheckpoint } from "./four-pillars-calculation-checkpoint.js";
import { withKigakuCalculationCheckpoint } from "./kigaku-calculation-checkpoint.js";
import { createTarotReadingSnapshot, restoreTarotEditor } from "./tarot-reading-draft.js";
import { withZiweiCalculationCheckpoint } from "./ziwei-page-data.js";
import { buildZiweiRegisteredDraft, compactZiweiOriginalDraft } from "./ziwei-registered-draft.js";

export function readingReferenceConflict(previous, incoming) {
  if (!incoming) return null;
  for (const [inputKey, calculationKey, referenceKey, code] of [
    ["kigakuInput", "kigakuCalculation", "referenceInstant", "KIGAKU_REFERENCE_LOCKED"],
    ["fourPillarsInput", "fourPillarsCalculation", "referenceDate", "FOUR_PILLARS_REFERENCE_LOCKED"],
    ["ziweiInput", "ziweiCalculation", "referenceDate", "ZIWEI_REFERENCE_LOCKED"],
    ["astrologyInput", "astrologyCalculation", "referenceDate", "ASTROLOGY_REFERENCE_LOCKED"],
    ["tarotEditor", "tarotCalculation", "referenceDate", "TAROT_REFERENCE_LOCKED"],
  ]) {
    const fixed = previous?.[inputKey]?.[referenceKey] || previous?.[calculationKey]?.source?.[referenceKey];
    if (fixed && incoming?.[inputKey]?.[referenceKey] !== fixed) return code;
  }
  return null;
}

// A saved calculation is derived data. Client-supplied values and approval
// fields never become authority merely because a Session is completed.
export async function calculateReadingSnapshot(snapshot, { id, methodKey, planId = "free", previousSnapshot = null } = {}) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
  let reading = { ...snapshot, id, divination: methodKey };
  delete reading.completedReadingReport;
  delete reading.tarotRegisteredDraft;
  delete reading.tarotOriginalDrafts;
  delete reading.astrologyOriginalDrafts;
  delete reading.astrologyRegisteredDraft;
  delete reading.astrologyCalculation;
  delete reading.ziweiRegisteredDraft;
  delete reading.ziweiOriginalDrafts;
  reading = withNumerologyCalculationCheckpoint(reading);
  reading = withFourPillarsCalculationCheckpoint(withKigakuCalculationCheckpoint(reading));
  reading = withZiweiCalculationCheckpoint(reading);
  reading = withAstrologyCalculationCheckpoint(reading);
  if (methodKey === "western-astrology") {
    const origins = {};
    for (const original of Object.values(previousSnapshot?.astrologyOriginalDrafts || {})) { const compact = compactAstrologyOriginalDraft(original); if (compact?.sessionId === id) origins[compact.sourceRevision] = compact; }
    reading.astrologyRegisteredDraft = await buildAstrologyRegisteredDraft(reading, planId, { originalDraft: previousSnapshot?.astrologyRegisteredDraft, originalDrafts: origins });
    const current = compactAstrologyOriginalDraft(reading.astrologyRegisteredDraft);
    if (current) {
      const pages = new Map((origins[current.sourceRevision]?.pages || []).map(p => [p.pageDefinitionId, p]));
      for (const page of current.pages) pages.set(page.pageDefinitionId, page);
      origins[current.sourceRevision] = { ...current, pages: [...pages.values()] };
    }
    reading.astrologyOriginalDrafts = origins;
  }
  if (methodKey === "zi-wei-dou-shu") {
    const origins = {};
    for (const original of Object.values(previousSnapshot?.ziweiOriginalDrafts || {})) {
      const compact = compactZiweiOriginalDraft(original);
      if (compact?.sessionId === id) origins[compact.sourceRevision] = compact;
    }
    reading.ziweiRegisteredDraft = await buildZiweiRegisteredDraft(reading, planId,
      { originalDraft: previousSnapshot?.ziweiRegisteredDraft, originalDrafts: origins });
    const current = compactZiweiOriginalDraft(reading.ziweiRegisteredDraft);
    if (current) {
      const prior = origins[current.sourceRevision];
      const pages = new Map((prior?.pages || []).map(page => [page.pageDefinitionId, page]));
      for (const page of current.pages) {
        const frames = new Map((pages.get(page.pageDefinitionId)?.frames || []).map(frame => [frame.frameId, frame]));
        for (const frame of page.frames) frames.set(frame.frameId, frame);
        pages.set(page.pageDefinitionId, { ...page, frames: [...frames.values()] });
      }
      origins[current.sourceRevision] = { ...current, pages: [...pages.values()] };
    }
    reading.ziweiOriginalDrafts = origins;
  }
  if (methodKey === "tarot") {
    const editor = restoreTarotEditor(reading);
    const captured = createTarotReadingSnapshot({ id, customer: { id: reading.selectedCustomerId, name: reading.name, birthday: reading.birthday }, editor });
    reading = { ...reading, tarotEditor: editor, tarotCalculation: captured.tarotCalculation };
    const origins = {};
    for (const original of Object.values(previousSnapshot?.tarotOriginalDrafts || {})) { const compact = compactTarotOriginalDraft(original); if (compact?.sessionId === id) origins[compact.sourceRevision] = compact; }
    reading.tarotRegisteredDraft = await buildTarotRegisteredDraft(reading, planId, { originalDraft: previousSnapshot?.tarotRegisteredDraft, originalDrafts: origins });
    const current = compactTarotOriginalDraft(reading.tarotRegisteredDraft);
    if (current) { const pages = new Map((origins[current.sourceRevision]?.pages || []).map(p => [p.pageDefinitionId, p])); for (const page of current.pages) pages.set(page.pageDefinitionId, page); origins[current.sourceRevision] = { ...current, pages: [...pages.values()] }; }
    reading.tarotOriginalDrafts = origins;
  } else {
    delete reading.tarotCalculation;
  }
  return withNumerologyRegisteredSelection(reading, planId);
}
