import { freezeKigakuPreview } from "./kigaku-completed-preview.js";
import { freezeFourPillarsPreview } from "./four-pillars-draft-preview.js";
import { reportPageDefinitionsFor } from "./report-page-definitions.js";
import { buildTarotRegisteredDraft } from "./tarot-registered-draft.js";
import { buildAstrologyRegisteredDraft } from "./astrology-registered-draft.js";
import { buildNumerologyRegisteredDraft } from "./numerology-registered-draft.js";
import { buildZiweiRegisteredDraft } from "./ziwei-registered-draft.js";

export const COMPLETED_READING_REPORT_VERSION = "numeria.completed-reading-report.v1";

// Persist the selected text itself, rather than looking it up again after a
// registry update. Handwritten sections, comments and layout stay in reading.
export async function freezeCompletedReadingReport(reading, planId) {
  if (!reading) return null;
  const { completedReadingReport: ignored, ...input } = reading;
  const registeredDraft = input.divination === "nine-star-ki"
    ? freezeKigakuPreview(input, reportPageDefinitionsFor("nine-star-ki", planId)) : input.divination === "four-pillars"
    ? freezeFourPillarsPreview(input, reportPageDefinitionsFor("four-pillars", planId)) : input.divination === "numerology" && input.numerologyRegisteredPagesEnabled === true
    ? await buildNumerologyRegisteredDraft(input, planId) : input.divination === "tarot" ? await buildTarotRegisteredDraft(input, planId, { originalDraft: input.tarotRegisteredDraft, originalDrafts: input.tarotOriginalDrafts }) : input.divination === "western-astrology" ? await buildAstrologyRegisteredDraft(input, planId, { originalDraft: input.astrologyRegisteredDraft, originalDrafts: input.astrologyOriginalDrafts }) : input.divination === "zi-wei-dou-shu" ? await buildZiweiRegisteredDraft(input, planId, { originalDraft: input.ziweiRegisteredDraft, originalDrafts: input.ziweiOriginalDrafts }) : null;
  const contentReading = { ...input };
  const completedReading = { ...input };
  if (input.divination === "zi-wei-dou-shu") {
    // The fixed report already carries the rendered chart/text values. Avoid
    // storing another two complete copies of this large draft in the D1 cell.
    delete contentReading.ziweiRegisteredDraft; delete contentReading.ziweiCalculation;
    delete contentReading.ziweiOriginalDrafts;
    delete completedReading.ziweiRegisteredDraft;
  }
  if (input.divination === "western-astrology") {
    delete contentReading.astrologyRegisteredDraft; delete contentReading.astrologyCalculation; delete contentReading.astrologyOriginalDrafts;
    delete completedReading.astrologyRegisteredDraft;
  }
  if (input.divination === "tarot") {
    delete contentReading.tarotRegisteredDraft; delete contentReading.tarotCalculation; delete contentReading.tarotOriginalDrafts;
    delete completedReading.tarotRegisteredDraft;
  }
  const content = structuredClone({ reading: contentReading, registeredDraft });
  const contentHash = await hashCompletedContent(content);
  return { ...completedReading, completedReadingReport: { schemaVersion: COMPLETED_READING_REPORT_VERSION,
    sessionId: input.id, methodKey: input.divination, contentHash, content,
    // Immutable storage does not constitute a mathematical/editorial approval.
    verificationState: "review-required", publicationAllowed: false } };
}

async function hashCompletedContent(content) {
  const bytes = new TextEncoder().encode(JSON.stringify(content));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function verifyCompletedReportContent(reading, appraisalId) {
  const report = reading?.completedReadingReport;
  const storedReading = report?.content?.reading;
  if (report?.schemaVersion !== COMPLETED_READING_REPORT_VERSION ||
      !appraisalId || reading.id !== appraisalId || report.sessionId !== appraisalId ||
      storedReading?.id !== appraisalId || storedReading.divination !== report.methodKey ||
      reading.divination !== report.methodKey ||
      !Array.isArray(report.content.registeredDraft?.pages) || !report.content.registeredDraft.pages.length) {
    return false;
  }
  return report.contentHash === await hashCompletedContent(report.content);
}

export function completedReadingExportBody(session, delivery = {}) {
  const reading = session?.snapshot;
  return { ...delivery, appraisalId: session.id, clientName: session.clientName, birthDate: session.birthDate,
    lifePathNumber: reading?.numerologyCalculation ? reading.numerologyCalculation.results?.[0]?.data?.lifePath ?? null : session.lifePathNumber ?? null,
    question: session.question, resultSummary: session.resultSummary, notes: session.notes,
    readingSnapshot: reading ? structuredClone(reading) : null };
}
