import { calculateZiweiPerson, ZIWEI_CALCULATION_VERSION } from "./ziwei-calculation.js";
import { ZIWEI_PALACE_LABELS } from "./ziwei-fixed-tables.js";

export const ZIWEI_COMPARISON_RULE_VERSION = "ns.ziwei.direct-placement-set-comparison.2026-11-30.v1";
export const ZIWEI_COMPARISON_CANDIDATES = ["soul-position", "body-position", ...Object.keys(ZIWEI_PALACE_LABELS)];

export function buildZiweiPageData(input, sessionId) {
  const subject = calculateZiweiPerson(input?.subject, input?.referenceDate, `${sessionId}:subject`);
  const partner = input?.includePartner === true ? calculateZiweiPerson(input.partner, input.referenceDate, `${sessionId}:partner`) : null;
  const ready = subject.status === "calculated", pairReady = ready && partner?.status === "calculated";
  const selected = Array.isArray(input?.selectedPalaceKeys) ? [...new Set(input.selectedPalaceKeys)] : null;
  const selectedValid = Array.isArray(selected) && selected.length > 0 && selected.length <= 12 && selected.every(key => Object.hasOwn(ZIWEI_PALACE_LABELS, key));
  const allPeriods = ready && subject.decadalIntervals.every(period => period.supported);
  const comparisons = input?.selectedComparisonKeys;
  const comparisonsValid = Array.isArray(comparisons) && comparisons.length > 0 && comparisons.length <= 14 && new Set(comparisons).size === comparisons.length && comparisons.every(key => ZIWEI_COMPARISON_CANDIDATES.includes(key));
  const familyValid = ["parent-child", "partners", "other-family"].includes(input?.familyContext)
    && (input.familyContext !== "parent-child" || ["a-parent", "b-parent"].includes(input.parentDirection));
  const pages = [];
  const add = (number, available, data, code = "ZIWEI_INPUT_REQUIRED") => pages.push({ pageDefinitionId: `ZIW-${String(number).padStart(2, "0")}`,
    status: available ? "calculated" : "input-incomplete", code: available ? null : ready ? code : subject.code,
    data: available ? { subjectRef: subject.subjectRef, ...data } : null });
  add(1, ready, { palaceKeys: Object.keys(ZIWEI_PALACE_LABELS) });
  add(2, ready, { palaceKeys: ready ? [subject.soulPalace.palaceKey, subject.bodyPalace.palaceKey] : [] });
  add(3, ready, { palaceKeys: Object.keys(ZIWEI_PALACE_LABELS) });
  add(4, ready, { starKeys: ready ? [...new Set(subject.palaces.flatMap(palace => palace.majors.map(star => star.starKey)))] : [] });
  add(5, ready, { scope: "natal" });
  add(6, allPeriods, { scope: "decadal", coverage: "all 12 iztro natal-palace decadal intervals; no truncation" }, "ZIWEI_PERIOD_OUT_OF_RANGE");
  add(7, ready && subject.annual.supported, { scope: "yearly" }, "ZIWEI_PERIOD_OUT_OF_RANGE");
  add(8, pairReady && comparisonsValid, { partnerRef: partner?.subjectRef, comparisonRuleVersion: ZIWEI_COMPARISON_RULE_VERSION, adoptedComparisonKeys: comparisons }, pairReady ? "ZIWEI_COMPARISON_SELECTION_REQUIRED" : "ZIWEI_PARTNER_REQUIRED");
  add(9, ready, { palaceKeys: ["spousePalace", "soulPalace", "spiritPalace"] });
  add(10, ready, { palaceKeys: ["careerPalace", "soulPalace", "surfacePalace"] });
  add(11, ready, { palaceKeys: ["wealthPalace", "propertyPalace", "spiritPalace"] });
  add(12, pairReady && familyValid, { palaceKeys: ["soulPalace", "parentsPalace", "childrenPalace"], partnerRef: partner?.subjectRef,
    familyContext: input?.familyContext, parentDirection: input?.parentDirection || null,
    comparisonRuleVersion: ZIWEI_COMPARISON_RULE_VERSION, adoptedComparisonKeys: ["soulPalace", "parentsPalace", "childrenPalace"] }, "ZIWEI_FAMILY_INPUT_REQUIRED");
  add(13, ready && subject.currentDecadal?.supported && subject.nextDecadal?.supported && subject.boundaryAnnual?.supported,
    { scope: "transition" }, "ZIWEI_NEXT_DECADAL_REQUIRED");
  add(14, ready && selectedValid, { palaceKeys: selected }, "ZIWEI_SELECTED_PALACES_REQUIRED");
  return { calculationVersion: ZIWEI_CALCULATION_VERSION, methodKey: "zi-wei-dou-shu", referenceDate: input?.referenceDate || null,
    status: ready ? "calculated" : "input-incomplete", subject, partner, pages, publicationAllowed: false };
}

export function withZiweiCalculationCheckpoint(snapshot) {
  if (!snapshot || snapshot.divination !== "zi-wei-dou-shu") return snapshot;
  const { ziweiCalculation, ...reading } = snapshot;
  return { ...reading, ziweiCalculation: { schemaVersion: "numeria.ziwei.calculation-checkpoint.v1", verificationState: "review-required",
    publicationAllowed: false, source: structuredClone(snapshot.ziweiInput || null), calculation: buildZiweiPageData(snapshot.ziweiInput, snapshot.id) } };
}
