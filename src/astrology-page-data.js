import { calculateAstrologyPerson, calculateAstrologyPair, ASTROLOGY_CALCULATION_VERSION } from "./astrology-calculation.js";
import { calculateAstrologyTransits } from "./astrology-transits.js";
export function buildAstrologyPageData(input, sessionId, { includeAnnual = false } = {}) {
  const subject = calculateAstrologyPerson(input?.subject, input?.referenceDate, `${sessionId}:subject`);
  const partner = input?.includePartner === true ? calculateAstrologyPerson(input.partner, input.referenceDate, `${sessionId}:partner`) : null;
  const pair = calculateAstrologyPair(subject, partner, `${sessionId}:pair`), ready = subject.status === "calculated", houses = subject.houses?.status === "calculated";
  const planet = body => subject.planets.find(p => p.body === body), signs = subject.planets.length === 10 && subject.planets.every(p => p.sign);
  const annual = includeAnnual ? calculateAstrologyTransits(subject, input?.referenceDate, sessionId) : null;
  const family = ["parent-child", "partners", "other-family"].includes(input?.familyContext) && (input.familyContext !== "parent-child" || ["a-parent", "b-parent"].includes(input?.parentDirection));
  const pages = [], add = (n, available, code, data = {}) => pages.push({ pageDefinitionId: `AST-${String(n).padStart(2, "0")}`, status: available ? "calculated" : "input-incomplete", code: available ? null : code, data: available ? data : null });
  add(1, ready && houses, "ASTROLOGY_FULL_CHART_REQUIRED");
  add(2, !!planet("Sun")?.sign, subject.code || "ASTROLOGY_SUN_REQUIRED");
  add(3, signs, "ASTROLOGY_TEN_SIGNS_REQUIRED");
  add(4, !!subject.elementCounts, "ASTROLOGY_TEN_SIGNS_REQUIRED"); add(5, !!subject.modalityCounts, "ASTROLOGY_TEN_SIGNS_REQUIRED");
  add(6, ready, "ASTROLOGY_EXACT_BIRTH_REQUIRED"); add(7, ready && houses, "ASTROLOGY_HOUSES_REQUIRED"); add(8, ready, "ASTROLOGY_EXACT_BIRTH_REQUIRED");
  add(9, pair.status === "calculated", "ASTROLOGY_TWO_EXACT_CHARTS_REQUIRED", { relationship: input?.relationship === "love" ? "love" : "general" });
  add(10, pair.composite?.status === "calculated", pair.composite?.code || "ASTROLOGY_TWO_EXACT_CHARTS_REQUIRED");
  add(11, !!planet("Venus")?.sign && !!planet("Mars")?.sign, "ASTROLOGY_VENUS_MARS_REQUIRED");
  add(12, ready && houses, "ASTROLOGY_HOUSES_REQUIRED"); add(13, ready && houses, "ASTROLOGY_HOUSES_REQUIRED");
  add(14, annual?.status === "calculated", annual?.code || "ASTROLOGY_ANNUAL_REQUIRED"); add(15, annual?.status === "calculated", annual?.code || "ASTROLOGY_ANNUAL_REQUIRED");
  add(16, pair.status === "calculated" && family, "ASTROLOGY_FAMILY_INPUT_REQUIRED", { familyContext: input?.familyContext, parentDirection: input?.parentDirection || null });
  return { calculationVersion: ASTROLOGY_CALCULATION_VERSION, referenceDate: input?.referenceDate || null, subject, partner, pair, annual, pages, publicationAllowed: false };
}
export function withAstrologyCalculationCheckpoint(reading) {
  if (reading?.divination !== "western-astrology") return reading;
  return { ...reading, astrologyCalculation: { schemaVersion: "numeria.astrology.calculation-checkpoint.v1", verificationState: "review-required", publicationAllowed: false,
    source: structuredClone(reading.astrologyInput || null), calculation: buildAstrologyPageData(reading.astrologyInput, reading.id) } };
}
