import { restoreTarotEditor, createTarotReadingSnapshot } from "./tarot-reading-draft.js";
import { assembleTarotPageCopy, tarotOriginalRecord } from "./tarot-page-copy.js";
import { buildTarotPageFigures } from "./tarot-figures.js";
import { reportPageDefinitionsFor } from "./report-page-definitions.js";
export function compactTarotOriginalDraft(draft) {
  if (draft?.schemaVersion !== "numeria.tarot.registered-draft.v1" || typeof draft.sessionId !== "string" || !/^[a-f0-9]{64}$/.test(draft.sourceRevision) || !Array.isArray(draft.pages)) return null;
  return { schemaVersion: draft.schemaVersion, sessionId: draft.sessionId, sourceRevision: draft.sourceRevision, pages: draft.pages.map(p => ({ pageDefinitionId: p.pageDefinitionId,
    frames: (Array.isArray(p.frames) ? p.frames : []).map(f => ({ frameId: f.frameId, segments: (Array.isArray(f.segments) ? f.segments : []).filter(tarotOriginalRecord).map(s => ({ copyId: s.copyId, copyVersion: s.copyVersion, shortVersion: s.shortVersion,
      sourceUrl: s.sourceUrl, segmentId: s.segmentId, short: s.short ?? s.originalText === tarotOriginalRecord(s).short })) })) })) };
}
export async function buildTarotRegisteredDraft(reading, planId = "free", { originalDraft = null, originalDrafts = null } = {}) {
  if (reading?.divination !== "tarot" || typeof reading.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,139}$/.test(reading.id)) return null;
  const editor = restoreTarotEditor(reading);
  const captured = createTarotReadingSnapshot({ id: reading.id, customer: { id: reading.selectedCustomerId, name: reading.name, birthday: reading.birthday }, editor });
  const c = { ...captured.tarotCalculation, sessionId: reading.id, customerRef: `${reading.id}:subject`, partnerRef: editor?.partnerRef || "", relationshipKind: editor?.relationshipKind || "" };
  const scope = { version: c.calculationVersion, sessionId: reading.id, customerRef: typeof reading.selectedCustomerId === "string" ? reading.selectedCustomerId : null,
    name: typeof reading.name === "string" ? reading.name : null, referenceDate: editor?.referenceDate || null, question: editor?.question || null, theme: editor?.theme || null,
    spreadId: c.spreadId || null, cards: c.cards || [], deckSize: editor?.deckSize || null, reversalsEnabled: editor?.reversalsEnabled,
    partnerRef: editor?.partnerRef || null, relationshipKind: editor?.relationshipKind || null, optionA: editor?.optionA || null, optionB: editor?.optionB || null, deckConvention: editor?.artDeck || null };
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(scope)));
  c.sourceRevision = [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, "0")).join("");
  originalDraft = originalDrafts?.[c.sourceRevision] || originalDraft;
  const edits = editor?.textEdits || {}, comments = editor?.pageComments || {};
  const legacyComment = id => id === "TAR-01" ? editor?.situation || "" : id === "TAR-02" ? (editor?.selections || []).map((card, i) => card.text?.trim() ? `${i + 1}：${card.text}` : "").filter(Boolean).join("\n") : id === "TAR-05" ? editor?.overall || "" : id === "TAR-06" ? [editor?.advice, editor?.action].filter(Boolean).join("\n") : "";
  const pages = reportPageDefinitionsFor("tarot", planId === "pro" ? "pro" : "free").map(def => {
    const page = assembleTarotPageCopy(c.pages.find(p => p.pageDefinitionId === def.pageDefinitionId), c, edits, typeof comments[def.pageDefinitionId] === "string" ? comments[def.pageDefinitionId] : legacyComment(def.pageDefinitionId));
    if (originalDraft?.sourceRevision === c.sourceRevision && originalDraft.sessionId === reading.id && Array.isArray(originalDraft.pages)) {
      const previous = originalDraft.pages.find(p => p.pageDefinitionId === page.pageDefinitionId);
      for (const f of page.frames) for (const [i, segment] of f.segments.entries()) {
        const old = previous?.frames?.find(row => row.frameId === f.frameId)?.segments?.[i], record = tarotOriginalRecord(old);
        if (!record || old.copyId !== segment.copyId || old.segmentId !== `${page.pageDefinitionId}:${f.frameId}:${i}:${old.copyId}:${old.copyVersion}:${c.sourceRevision}`) continue;
        Object.assign(segment, { segmentId: old.segmentId, copyVersion: old.copyVersion, shortVersion: old.shortVersion, sourceUrl: old.sourceUrl, originalText: old.originalText ?? (old.short ? record.short : record.text) });
        segment.text = typeof edits[old.segmentId] === "string" ? edits[old.segmentId] : segment.originalText;
      }
    }
    const result = buildTarotPageFigures(page, c, editor?.artStyle, reading.id);
    return { ...page, title: def.title, ...(result.available ? {} : { status: "input-incomplete", code: result.code, frames: [] }), figures: result.figures };
  });
  const active = new Set(pages.flatMap(p => p.frames.flatMap(f => f.segments.map(s => s.segmentId))));
  return { schemaVersion: "numeria.tarot.registered-draft.v1", sessionId: reading.id, referenceDate: editor?.referenceDate || null, sourceRevision: c.sourceRevision,
    calculationVersion: c.calculationVersion, calculationStatus: c.status, artStyle: editor?.artStyle || null, question: editor?.question || "", scope: { subjectRef: c.customerRef, partnerRef: c.partnerRef },
    pages, inactiveEditCount: Object.keys(edits).filter(key => !active.has(key)).length, publicationAllowed: false, verificationState: "review-required" };
}
