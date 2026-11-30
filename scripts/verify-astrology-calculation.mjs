import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placidusFromSidereal, calculatePlacidusHouses, houseForLongitude } from "../src/astrology-houses.js";
import { calculateAstrologyPerson, calculateAstrologyPair, astrologyAspects } from "../src/astrology-calculation.js";
import { ASTROLOGY_COPY_RECORDS } from "../src/astrology-copy-data.js";
import { astrologyPositions } from "../src/astrology-calculation.js";
import { MakeTime } from "astronomy-engine";

const reference = JSON.parse(readFileSync("test-fixtures/astrology-source/placidus-reference.json", "utf8"));
const distance = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
for (const row of reference.cases) {
  const value = placidusFromSidereal(row); assert.equal(value.status, "calculated");
  value.cusps.forEach((cusp, i) => { assert.ok(distance(cusp, row.cusps[i]) < 1e-7); assert.equal(houseForLongitude(cusp, value.cusps), i + 1); });
  for (const axis of ["ASC", "MC"]) assert.ok(distance(value.axes[axis], row.axes[axis]) < 1e-7);
  assert.ok(value.residualDegrees < 1e-8);
}
assert.equal(placidusFromSidereal({ armcDegrees: 0, latitude: 75, obliquityDegrees: 23.4 }).status, "unavailable");
assert.equal(houseForLongitude(0, Array(12).fill(0)), null);
assert.equal(calculatePlacidusHouses("bad", null).status, "unavailable");
const person = { clock: { date: "1990-01-01", time: "12:34:56", countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: true },
  location: { countryCode: "JP", confirmed: true, municipality: "架空照合地点", latitude: 35.681, longitude: 139.767 } };
const dated = JSON.parse(readFileSync("test-fixtures/astrology-source/dated-chart-reference.json", "utf8"));
for (const row of dated.cases) {
  assert.ok(Math.abs(MakeTime(new Date(row.instant)).tt + 2451545 - row.comparisonJdTT) < 1e-9);
  for (const planet of astrologyPositions(row.instant, "reference")) {
    assert.ok(distance(planet.longitude, row.planetsAtAdoptedTT[planet.body].longitude) < 1 / 60, `${row.instant} ${planet.body}`);
    assert.ok(Math.abs(planet.latitude - row.planetsAtAdoptedTT[planet.body].latitude) < 1 / 60);
  }
  const house = calculatePlacidusHouses(row.instant, person.location);
  house.cusps.forEach((value, i) => assert.ok(distance(value, row.cusps[i]) < 2 / 3600));
}
const subject = calculateAstrologyPerson(person, "2026-12-01", "fixture:subject");
assert.equal(subject.status, "calculated"); assert.equal(subject.planets.length, 10); assert.equal(subject.axes.length, 2); assert.equal(subject.publicationAllowed, false);
assert.equal(Object.values(subject.elementCounts).reduce((a, b) => a + b), 10); assert.equal(Object.values(subject.modalityCounts).reduce((a, b) => a + b), 10);
assert.ok(subject.planets.every(p => p.house >= 1 && p.house <= 12));
assert.ok(subject.aspects.every(a => ![a.source.body, a.target.body].every(body => ["ASC", "MC"].includes(body))));
assert.ok(subject.aspects.every(a => a.source.subjectRef === "fixture:subject" && a.target.subjectRef === "fixture:subject"));
for (const date of ["bad", "2026-99-99", "2026-02-30", "2101-01-01"]) assert.equal(calculateAstrologyPerson(person, date, "x").status, "input-incomplete");
const missingPlace = calculateAstrologyPerson({ ...person, location: null }, "2026-12-01", "x");
assert.equal(missingPlace.planets.length, 10); assert.equal(missingPlace.axes.length, 0); assert.equal(missingPlace.houses.status, "unavailable");
const unknown = calculateAstrologyPerson({ ...person, clock: { ...person.clock, time: null } }, "2026-12-01", "x");
assert.equal(unknown.status, "partial"); assert.equal(unknown.clock.intervals.length, 1); assert.equal(unknown.planets.length, 10); assert.ok(unknown.planets.every(p => p.longitude === null && p.house === null)); assert.equal(unknown.axes.length, 0);
const gap = calculateAstrologyPerson({ ...person, clock: { ...person.clock, date: "1948-05-02", time: "00:30" } }, "2026-12-01", "x");
assert.equal(gap.code, "BIRTH_CLOCK_TIME_NONEXISTENT");
const partner = calculateAstrologyPerson({ ...person, clock: { ...person.clock, date: "1988-07-12" } }, "2026-12-01", "fixture:partner");
const pair = calculateAstrologyPair(subject, partner, "fixture:pair");
assert.equal(pair.status, "calculated"); assert.equal(pair.composite.planets.length, 10); assert.equal(pair.composite.chartKind, "composite");
assert.ok(pair.synastry.every(a => a.source.subjectRef === subject.subjectRef && a.target.subjectRef === partner.subjectRef));
assert.ok(pair.composite.planets.every(p => p.sourceRefs.length === 2 && p.subjectRef === "fixture:pair"));
const opposite = structuredClone(partner); opposite.planets[0].longitude = (subject.planets[0].longitude + 180) % 360;
assert.equal(calculateAstrologyPair(subject, opposite, "pair").composite.status, "input-incomplete");
const p = (body, longitude, subjectRef) => ({ body, longitude, subjectRef, positionRef: `${subjectRef}:${body}` });
assert.equal(astrologyAspects([p("Sun", 0, "a")], [p("Sun", 0, "b")], "synastry").length, 1);
assert.equal(astrologyAspects([p("ASC", 0, "a")], [p("MC", 0, "b")], "synastry").length, 0);
assert.equal(ASTROLOGY_COPY_RECORDS.length, 308); assert.equal(new Set(ASTROLOGY_COPY_RECORDS.map(r => r.copyId)).size, 308);
assert.ok(ASTROLOGY_COPY_RECORDS.every(r => r.text && r.short && r.reviewStatus === "draft" && r.releaseEnabled === false));
console.log("Astrology core: 30 independent Placidus numerical references, cusp boundaries, 10-body counts, unavailable clock/location, source-directed synastry/composite and 308 pinned draft texts PASS. Unknown-time interval signs are checked; page/event/runtime coverage is verified separately.");
