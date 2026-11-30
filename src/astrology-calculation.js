import { Body, Ecliptic, GeoVector } from "astronomy-engine";
import { normalizeJapanBirthClock } from "./japan-birth-clock.js";
import { calculateAspect, calculateCompositeMidpoint } from "./astrology-math.js";
import { calculatePlacidusHouses, houseForLongitude } from "./astrology-houses.js";

export const ASTROLOGY_CALCULATION_VERSION = "ns.ast.apparent-geocentric-tropical.2026-12-01.v1";
import { ASTROLOGY_BODIES, ASTROLOGY_SIGNS, elements, modalities } from "./astrology-constants.js";
export { ASTROLOGY_BODIES, ASTROLOGY_SIGNS } from "./astrology-constants.js";
import { astrologyLongitudeTrack } from "./astrology-transits.js";
export function astrologyPositions(instant, subjectRef, chartKind = "natal") {
  const date = new Date(instant);
  if (!Number.isFinite(date.getTime())) throw new TypeError("EXACT_INSTANT_REQUIRED");
  return ASTROLOGY_BODIES.map(body => {
    const p = Ecliptic(GeoVector(Body[body], date, true));
    if (!Number.isFinite(p.elon) || !Number.isFinite(p.elat)) throw Error("ASTROLOGY_POSITION_INVALID");
    const signIndex = Math.floor(p.elon / 30);
    return { body, subjectRef, chartKind, positionRef: `${subjectRef}:${chartKind}:${body}`, longitude: p.elon, latitude: p.elat,
      sign: ASTROLOGY_SIGNS[signIndex], signIndex, degreeInSign: p.elon % 30, element: elements[signIndex % 4], modality: modalities[signIndex % 3], house: null };
  });
}
export function astrologyAspects(sourcePoints, targetPoints = null, chartKind = "natal") {
  if (!Array.isArray(sourcePoints) || (targetPoints !== null && !Array.isArray(targetPoints))) throw TypeError("ASTROLOGY_ASPECT_POINTS_INVALID");
  const targets = targetPoints || sourcePoints, result = [];
  sourcePoints.forEach((source, i) => targets.forEach((target, j) => {
    if (targetPoints === null && j <= i) return;
    const value = calculateAspect({ longitudePair: [source.longitude, target.longitude], chartKind, pair: [source.body, target.body] });
    if (value.status === "calculated") result.push({ id: `${chartKind}:${source.positionRef}->${target.positionRef}:${value.aspect}`,
      chartKind, source: { ...source }, target: { ...target }, ...value });
  }));
  return result;
}
export function calculateAstrologyPerson(person, referenceDate, subjectRef) {
  const base = { calculationVersion: ASTROLOGY_CALCULATION_VERSION, subjectRef, chartKind: "natal", verificationState: "review-required", publicationAllowed: false };
  const fail = code => ({ ...base, status: "input-incomplete", code, planets: [], axes: [], houses: null, aspects: [], elementCounts: null, modalityCounts: null });
  const reference = typeof referenceDate === "string" ? new Date(`${referenceDate}T00:00:00Z`) : new Date(NaN);
  if (typeof referenceDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(referenceDate) || referenceDate < "1901-01-01" || referenceDate > "2100-12-31"
    || !Number.isFinite(reference.getTime()) || reference.toISOString().slice(0, 10) !== referenceDate) return fail("ASTROLOGY_REFERENCE_DATE_INVALID");
  let clock;
  try { clock = normalizeJapanBirthClock(person?.clock); } catch { return fail("ASTROLOGY_BIRTH_CLOCK_INVALID"); }
  if (person.clock.date > referenceDate) return fail("ASTROLOGY_BIRTH_AFTER_REFERENCE");
  if (clock.state !== "ready") {
    if (clock.reasonCode !== "BIRTH_CLOCK_TIME_UNKNOWN") return { ...fail(clock.reasonCode), clock };
    const planets = ASTROLOGY_BODIES.map(body => {
      const indices = new Set(); let stable = true;
      for (const interval of clock.intervals) {
        const track = astrologyLongitudeTrack(body, Date.parse(interval.startInclusiveUtc), Date.parse(interval.endExclusiveUtc));
        const lo = Math.min(...track.points.map(p => p.longitude)), hi = Math.max(...track.points.map(p => p.longitude));
        if (Math.floor((lo - 1e-7) / 30) !== Math.floor((hi + 1e-7) / 30)) stable = false;
        indices.add(((Math.floor(lo / 30) % 12) + 12) % 12);
      }
      const signIndex = stable && indices.size === 1 ? [...indices][0] : null;
      return { body, subjectRef, chartKind: "natal", positionRef: `${subjectRef}:natal:${body}`, precision: signIndex === null ? "unavailable" : "interval-stable-sign",
        longitude: null, latitude: null, house: null, sign: signIndex === null ? null : ASTROLOGY_SIGNS[signIndex], signIndex,
        element: signIndex === null ? null : elements[signIndex % 4], modality: signIndex === null ? null : modalities[signIndex % 3] };
    });
    const all = planets.every(p => p.sign !== null), counts = (keys, field) => all ? Object.fromEntries(keys.map(key => [key, planets.filter(p => p[field] === key).length])) : null;
    return { ...fail(clock.reasonCode), status: "partial", clock, planets, elementCounts: counts(elements, "element"), modalityCounts: counts(modalities, "modality"), countDenominator: all ? 10 : null };
  }
  const instantUTC = clock.selected.utcInstant, planets = astrologyPositions(instantUTC, subjectRef), houses = calculatePlacidusHouses(instantUTC, person.location);
  const axes = houses.status === "calculated" ? Object.entries(houses.axes).map(([body, longitude]) => ({ body, longitude, subjectRef, chartKind: "natal",
    positionRef: `${subjectRef}:natal:${body}`, sign: ASTROLOGY_SIGNS[Math.floor(longitude / 30)], degreeInSign: longitude % 30 })) : [];
  if (houses.status === "calculated") for (const planet of planets) planet.house = houseForLongitude(planet.longitude, houses.cusps);
  const count = (keys, field) => Object.fromEntries(keys.map(key => [key, planets.filter(planet => planet[field] === key).length]));
  return { ...base, status: "calculated", code: null, clock, instantUTC, coordinateFrame: "apparent-geocentric-true-ecliptic/equinox-of-date", zodiac: "tropical",
    planets, axes, houses, aspects: astrologyAspects([...planets, ...axes]), elementCounts: count(elements, "element"), modalityCounts: count(modalities, "modality"), countDenominator: 10 };
}

export function calculateAstrologyPair(subject, partner, pairRef) {
  const base = { calculationVersion: ASTROLOGY_CALCULATION_VERSION, publicationAllowed: false, verificationState: "review-required", subjectRef: subject?.subjectRef, partnerRef: partner?.subjectRef };
  if (subject?.status !== "calculated" || partner?.status !== "calculated") return { ...base, status: "input-incomplete", code: "ASTROLOGY_TWO_CHARTS_REQUIRED" };
  const synastry = astrologyAspects([...subject.planets, ...subject.axes], [...partner.planets, ...partner.axes], "synastry");
  const planets = subject.planets.map(a => {
    const b = partner.planets.find(point => point.body === a.body), midpoint = calculateCompositeMidpoint([a.longitude, b.longitude]);
    if (midpoint.status !== "calculated") return null;
    const longitude = midpoint.midpointDegrees;
    return { body: a.body, longitude, chartKind: "composite", subjectRef: pairRef, positionRef: `${pairRef}:composite:${a.body}`,
      sign: ASTROLOGY_SIGNS[Math.floor(longitude / 30)], degreeInSign: longitude % 30, sourceRefs: [a.positionRef, b.positionRef] };
  });
  const axisMidpoints = ["ASC", "MC"].map(body => {
    const a = subject.axes.find(point => point.body === body), b = partner.axes.find(point => point.body === body);
    const midpoint = a && b ? calculateCompositeMidpoint([a.longitude, b.longitude]) : null;
    return midpoint?.status === "calculated" ? { body, longitude: midpoint.midpointDegrees, chartKind: "composite", subjectRef: pairRef,
      positionRef: `${pairRef}:composite:${body}`, sourceRefs: [a.positionRef, b.positionRef] } : null;
  });
  // Corresponding short-arc cusp midpoints must form one ordered circle and
  // agree with the separately calculated midpoint axes; otherwise omit them.
  let houses = null;
  if (subject.houses.status === "calculated" && partner.houses.status === "calculated" && axisMidpoints.every(Boolean)) {
    const midpoints = subject.houses.cusps.map((cusp, i) => calculateCompositeMidpoint([cusp, partner.houses.cusps[i]]));
    if (midpoints.every(value => value.status === "calculated")) {
      const cusps = midpoints.map(value => value.midpointDegrees);
      if (houseForLongitude(cusps[0], cusps) === 1 && Math.abs(cusps[0] - axisMidpoints[0].longitude) < 1e-8 && Math.abs(cusps[9] - axisMidpoints[1].longitude) < 1e-8) houses = { system: "corresponding-short-arc-midpoints", cusps };
    }
  }
  const complete = planets.every(Boolean);
  return { ...base, status: "calculated", synastry, composite: { status: complete ? "calculated" : "input-incomplete", code: complete ? null : "ASTROLOGY_COMPOSITE_OPPOSITION_AMBIGUOUS",
    chartKind: "composite", planets: complete ? planets : [], axes: houses ? axisMidpoints : [], houses,
    aspects: complete ? astrologyAspects([...planets, ...(houses ? axisMidpoints : [])], null, "composite") : [], publicationAllowed: false } };
}
