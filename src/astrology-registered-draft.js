import { buildAstrologyPageData } from "./astrology-page-data.js";
import { assembleAstrologyPageCopy, astrologyOriginalRecord } from "./astrology-page-copy.js";
import { buildAstrologyPageFigures } from "./astrology-figures.js";
import { reportPageDefinitionsFor } from "./report-page-definitions.js";
export function compactAstrologyOriginalDraft(draft) {
  if (draft?.schemaVersion !== "numeria.astrology.registered-draft.v1" || typeof draft.sessionId !== "string" || !/^[a-f0-9]{64}$/.test(draft.sourceRevision) || !Array.isArray(draft.pages)) return null;
  return { schemaVersion: draft.schemaVersion, sessionId: draft.sessionId, sourceRevision: draft.sourceRevision, pages: draft.pages.map(p => ({ pageDefinitionId: p.pageDefinitionId,
    frames: (Array.isArray(p.frames) ? p.frames : []).map(f => ({ frameId: f.frameId, segments: (Array.isArray(f.segments) ? f.segments : []).filter(astrologyOriginalRecord).map(s => ({ copyId: s.copyId, copyVersion: s.copyVersion, shortVersion: s.shortVersion,
      sourceUrl: s.sourceUrl, segmentId: s.segmentId, short: s.short ?? s.originalText === astrologyOriginalRecord(s).short })) })) })) };
}
export async function buildAstrologyRegisteredDraft(reading, planId = "free", { originalDraft = null, originalDrafts = null } = {}) {
  if (reading?.divination !== "western-astrology" || typeof reading.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,139}$/.test(reading.id)) return null;
  const c = buildAstrologyPageData(reading.astrologyInput, reading.id, { includeAnnual: planId === "pro" });
  const personScope = (model, person) => ({ clock: model?.clock?.selected || model?.clock?.original || null,
    location: { municipality: typeof person?.location?.municipality === "string" ? person.location.municipality : null,
      latitude: Number.isFinite(person?.location?.latitude) ? person.location.latitude : null,
      longitude: Number.isFinite(person?.location?.longitude) ? person.location.longitude : null,
      confirmed: person?.location?.confirmed === true, countryCode: typeof person?.location?.countryCode === "string" ? person.location.countryCode : null } });
  const scope = { version: c.calculationVersion, sessionId: reading.id,
    customerRef: typeof reading.selectedCustomerId === "string" ? reading.selectedCustomerId : typeof reading.name === "string" ? reading.name : null,
    subject: personScope(c.subject, reading.astrologyInput?.subject), partner: c.partner ? personScope(c.partner, reading.astrologyInput?.partner) : null,
    referenceDate: typeof c.referenceDate === "string" ? c.referenceDate : null,
    relationship: reading.astrologyInput?.relationship === "love" ? "love" : "general",
    familyContext: ["parent-child", "partners", "other-family"].includes(reading.astrologyInput?.familyContext) ? reading.astrologyInput.familyContext : null,
    parentDirection: ["a-parent", "b-parent"].includes(reading.astrologyInput?.parentDirection) ? reading.astrologyInput.parentDirection : null };
  const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(canonical(scope))));
  c.sourceRevision = [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, "0")).join("");
  originalDraft = originalDrafts?.[c.sourceRevision] || originalDraft;
  const edits = reading.astrologyTextEdits && typeof reading.astrologyTextEdits === "object" && !Array.isArray(reading.astrologyTextEdits) ? reading.astrologyTextEdits : {};
  const pages = reportPageDefinitionsFor("western-astrology", planId === "pro" ? "pro" : "free").map(def => {
    const page = assembleAstrologyPageCopy(c.pages.find(p => p.pageDefinitionId === def.pageDefinitionId), c, edits, typeof reading.astrologyPageComments?.[def.pageDefinitionId] === "string" ? reading.astrologyPageComments[def.pageDefinitionId] : "");
    if (originalDraft?.sourceRevision === c.sourceRevision && originalDraft.sessionId === reading.id && Array.isArray(originalDraft.pages)) {
      const previous = originalDraft.pages.find(p => p.pageDefinitionId === page.pageDefinitionId);
      for (const f of page.frames) for (const [i, segment] of f.segments.entries()) {
        const old = previous?.frames?.find(row => row.frameId === f.frameId)?.segments?.[i], record = astrologyOriginalRecord(old);
        if (!record || old.copyId !== segment.copyId || old.segmentId !== `${page.pageDefinitionId}:${f.frameId}:${i}:${old.copyId}:${old.copyVersion}:${c.sourceRevision}`) continue;
        Object.assign(segment, { segmentId: old.segmentId, copyVersion: old.copyVersion, shortVersion: old.shortVersion, sourceUrl: old.sourceUrl,
          originalText: old.originalText ?? (old.short ? record.short : record.text) });
        segment.text = typeof edits[old.segmentId] === "string" ? edits[old.segmentId] : segment.originalText;
      }
    }
    return { ...page, title: def.title, figures: buildAstrologyPageFigures(page, c, reading.id) };
  });
  const active = new Set(pages.flatMap(p => p.frames.flatMap(f => f.segments.map(s => s.segmentId))));
  return { schemaVersion: "numeria.astrology.registered-draft.v1", sessionId: reading.id, referenceDate: c.referenceDate, sourceRevision: c.sourceRevision,
    calculationVersion: c.calculationVersion, calculationStatus: c.subject.status, scope: { subjectRef: c.subject.subjectRef, partnerRef: c.partner?.subjectRef || null },
    pages, inactiveEditCount: Object.keys(edits).filter(key => !active.has(key)).length, publicationAllowed: false, verificationState: "review-required" };
}
