import { astro } from "iztro";
import { Lunar } from "lunar-typescript";
import { normalizeJapanBirthClock } from "./japan-birth-clock.js";
import { calculateChineseCalendarDate } from "./calendar-calculators.js";
import { ZIWEI_STAR_LABELS, ZIWEI_PALACE_LABELS, ZIWEI_FIXED_CONFIG } from "./ziwei-fixed-tables.js";

export const ZIWEI_CALCULATION_VERSION = "ns.ziwei.iztro263-japan-standard.2026-11-30.v1";
const starKeys = new Map(Object.entries(ZIWEI_STAR_LABELS).map(([key, value]) => [value.cn, key]));
const palaceKeys = new Map(Object.entries(ZIWEI_PALACE_LABELS).map(([key, value]) => [value.cn, key]));
const brightnessKeys = { "庙": "miao", "旺": "wang", "得": "de", "利": "li", "平": "ping", "不": "bu", "陷": "xian" };
const transformationKeys = { "禄": "sihuaLu", "权": "sihuaQuan", "科": "sihuaKe", "忌": "sihuaJi" };
const fail = code => ({ status: "input-incomplete", code, calculationVersion: ZIWEI_CALCULATION_VERSION });

export function ziweiLunarYearBoundary(year) {
  return Lunar.fromYmd(year, 1, 1).getSolar().toYmd();
}
function periodBounds(firstYear, lastYear) {
  const startInclusive = ziweiLunarYearBoundary(firstYear), endExclusive = ziweiLunarYearBoundary(lastYear + 1);
  return { firstLunarYear: firstYear, lastLunarYear: lastYear, startInclusive, endExclusive,
    calendar: "Chinese lunar year", supported: startInclusive >= "1901-01-01" && endExclusive <= "2101-01-01" };
}

function projectChart(raw, subjectRef) {
  if (!Array.isArray(raw.palaces) || raw.palaces.length !== 12) throw Error("ZIWEI_PALACES_INCOMPLETE");
  return raw.palaces.map(palace => {
    const palaceKey = palaceKeys.get(palace.name);
    if (!palaceKey || typeof palace.earthlyBranch !== "string" || palace.earthlyBranch.length !== 1 || !"子丑寅卯辰巳午未申酉戌亥".includes(palace.earthlyBranch)
      || !["majorStars", "minorStars", "adjectiveStars"].every(key => Array.isArray(palace[key]))) throw Error("ZIWEI_PALACE_UNSUPPORTED");
    const stars = [];
    const add = (star, sourceCollection) => {
      const key = starKeys.get(star.name);
      if (!key || star.brightness && !brightnessKeys[star.brightness] || star.mutagen && !transformationKeys[star.mutagen]) throw Error("ZIWEI_STAR_UNSUPPORTED");
      stars.push({ starKey: key, label: ZIWEI_STAR_LABELS[key].ja, sourceCollection,
        scope: "natal", subjectRef, palaceKey, branch: palace.earthlyBranch,
        placementRef: `${subjectRef}:natal:${palace.index}:${sourceCollection}:${key}`,
        brightnessKey: star.brightness ? brightnessKeys[star.brightness] : null,
        transformationKey: star.mutagen ? transformationKeys[star.mutagen] : null });
    };
    for (const collection of ["majorStars", "minorStars", "adjectiveStars"]) for (const star of palace[collection] || []) add(star, collection);
    for (const collection of ["changsheng12", "boshi12", "jiangqian12", "suiqian12"]) if (palace[collection]) add({ name: palace[collection] }, collection);
    return { index: palace.index, palaceKey, label: ZIWEI_PALACE_LABELS[palaceKey].ja,
      branch: palace.earthlyBranch, stem: palace.heavenlyStem, isBodyPalace: palace.isBodyPalace,
      subjectRef, stars, majors: stars.filter(star => star.sourceCollection === "majorStars") };
  });
}

function projectPeriod(scope, value, model, bounds) {
  if (!Array.isArray(value.mutagen) || value.mutagen.length !== 4 || !Array.isArray(value.palaceNames) || value.palaceNames.length !== 12
    || value.palaceNames.some(name => !palaceKeys.has(name)) || !Array.isArray(value.stars) || value.stars.length !== 12 || value.stars.some(stars => !Array.isArray(stars))
    || !Number.isInteger(value.index) || value.index < 0 || value.index > 11) throw Error("ZIWEI_PERIOD_INCOMPLETE");
  const transformations = value.mutagen.map((name, index) => {
    const key = starKeys.get(name), placements = model.palaces.flatMap(palace => palace.stars).filter(star => star.starKey === key && ["majorStars", "minorStars"].includes(star.sourceCollection));
    if (placements.length !== 1) throw Error("ZIWEI_TRANSFORMATION_UNRESOLVED");
    return { ...placements[0], transformationKey: ["sihuaLu", "sihuaQuan", "sihuaKe", "sihuaJi"][index], scope,
      periodRef: `${scope}:${bounds.startInclusive}:${bounds.endExclusive}` };
  });
  const stars = value.stars.flatMap((items, index) => items.map(star => {
    const key = starKeys.get(star.name);
    if (!key) throw Error("ZIWEI_PERIOD_STAR_UNSUPPORTED");
    return { starKey: key, label: ZIWEI_STAR_LABELS[key].ja, scope, subjectRef: model.subjectRef,
      sourceCollection: `${scope}.stars`, palaceKey: model.palaces[index].palaceKey,
      branch: model.palaces[index].branch, periodPalaceKey: palaceKeys.get(value.palaceNames[index]),
      periodRef: `${scope}:${bounds.startInclusive}:${bounds.endExclusive}` };
  }));
  return { scope, ...bounds, index: value.index, palaceKey: model.palaces[value.index]?.palaceKey || null,
    palaceNames: value.palaceNames.map(name => palaceKeys.get(name)), transformations, stars };
}

export function calculateZiweiPerson(person, referenceDate, subjectRef) {
  const reference = calculateChineseCalendarDate(referenceDate);
  if (reference.status !== "calculated") return fail("ZIWEI_REFERENCE_DATE_REQUIRED");
  if (!person?.birthClock || typeof person.birthClock.date !== "string" || person.birthClock.date > referenceDate) return fail("ZIWEI_BIRTH_DATE_REQUIRED");
  let clock;
  try { clock = normalizeJapanBirthClock(person.birthClock); } catch { return fail("ZIWEI_BIRTH_CLOCK_INVALID"); }
  if (!clock.selected) return { ...fail(clock.reasonCode || "ZIWEI_BIRTH_TIME_REQUIRED"), clock };
  if (!["male", "female"].includes(person.calculationSex)) return fail("ZIWEI_CALCULATION_SEX_REQUIRED");
  const birthDate = clock.selected.standardDate, hour = Number(clock.selected.standardTime.slice(0, 2));
  const birthLunar = calculateChineseCalendarDate(birthDate);
  if (birthLunar.status !== "calculated") return fail("ZIWEI_STANDARD_DATE_OUT_OF_RANGE");
  try {
    const chart = astro.withOptions({ type: "solar", dateStr: birthDate, timeIndex: hour === 23 ? 12 : Math.floor((hour + 1) / 2),
      gender: person.calculationSex, fixLeap: true, language: "zh-CN", config: structuredClone(ZIWEI_FIXED_CONFIG) });
    const raw = chart.toJSON(), palaces = projectChart(raw, subjectRef);
    if (new Set(palaces.map(palace => palace.palaceKey)).size !== 12 || new Set(palaces.map(palace => palace.branch)).size !== 12
      || palaces.filter(palace => palace.isBodyPalace).length !== 1 || palaces.flatMap(palace => palace.majors).length !== 14
      || new Set(palaces.flatMap(palace => palace.majors.map(star => star.starKey))).size !== 14) throw Error("ZIWEI_CHART_INCOMPLETE");
    const model = { status: "calculated", calculationVersion: ZIWEI_CALCULATION_VERSION, subjectRef, clock,
      birthDate, birthLunar, calculationMonth: birthLunar.isLeap && birthLunar.day > 15 ? birthLunar.month % 12 + 1 : birthLunar.month,
      fiveElementsClass: raw.fiveElementsClass, palaces,
      soulPalace: palaces.find(palace => palace.palaceKey === "soulPalace"), bodyPalace: palaces.find(palace => palace.isBodyPalace),
      natalFourTransformations: palaces.flatMap(palace => palace.stars.filter(star => star.transformationKey)),
      referenceDate, nominalAge: reference.year - birthLunar.year + 1, verificationState: "review-required", publicationAllowed: false };
    model.decadalIntervals = chart.decadalList().map(value => ({ ...projectPeriod("decadal", value, model, periodBounds(value.yearRange[0], value.yearRange[1])), ageRange: value.ageRange }));
    const annual = date => {
      const lunar = calculateChineseCalendarDate(date), bounds = periodBounds(lunar.year, lunar.year);
      return projectPeriod("yearly", chart.horoscope(date, 0).yearly, model, bounds);
    };
    model.annual = annual(referenceDate);
    if (model.natalFourTransformations.length !== 4 || new Set(model.natalFourTransformations.map(star => star.transformationKey)).size !== 4
      || chart.horoscope(referenceDate, 0).age.nominalAge !== model.nominalAge) throw Error("ZIWEI_SCOPE_MISMATCH");
    const currentIndex = model.decadalIntervals.findIndex(period => model.nominalAge >= period.ageRange[0] && model.nominalAge <= period.ageRange[1]);
    model.currentDecadal = currentIndex >= 0 ? model.decadalIntervals[currentIndex] : null;
    model.nextDecadal = currentIndex >= 0 ? model.decadalIntervals[currentIndex + 1] || null : null;
    model.boundaryAnnual = model.nextDecadal?.supported ? annual(model.nextDecadal.startInclusive) : null;
    return model;
  } catch { return fail("ZIWEI_CALCULATION_UNAVAILABLE"); }
}
