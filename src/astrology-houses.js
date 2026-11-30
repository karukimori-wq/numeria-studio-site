import { MakeTime, SiderealTime, e_tilt } from "astronomy-engine";

export const ASTROLOGY_HOUSE_VERSION = "ns.ast.placidus.semi-arc.2026-12-01.v1";
const rad = Math.PI / 180, deg = 180 / Math.PI;
export const wrapDegrees = value => ((value % 360) + 360) % 360;
const signed = value => wrapDegrees(value + 180) - 180;

// Solve the temporal semi-arc definition, rather than copying a house library.
// Upper east quadrant: RA=ARMC+f*(90+AD), f=1/3 or 2/3.
// Lower east quadrant: RA=ARMC+180-f*(90-AD), f=2/3 or 1/3.
export function placidusFromSidereal({ armcDegrees, latitude, obliquityDegrees } = {}) {
  if (![armcDegrees, latitude, obliquityDegrees].every(Number.isFinite) || Math.abs(latitude) >= 66 || obliquityDegrees < 20 || obliquityDegrees > 25) return { status: "unavailable", code: "PLACIDUS_GEOMETRY_UNSUPPORTED" };
  const theta = wrapDegrees(armcDegrees), phi = latitude * rad, eps = obliquityDegrees * rad;
  const longitude = ra => wrapDegrees(Math.atan2(Math.sin(ra * rad), Math.cos(ra * rad) * Math.cos(eps)) * deg);
  const mc = longitude(theta);
  const asc = wrapDegrees(Math.atan2(-Math.cos(theta * rad), Math.sin(theta * rad) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps)) * deg + 180);
  const cusps = Array(12).fill(null); cusps[0] = asc; cusps[3] = wrapDegrees(mc + 180); cusps[6] = wrapDegrees(asc + 180); cusps[9] = mc;
  const residuals = [];
  for (const [house, offset, factor] of [[11, 30, 1 / 3], [12, 60, 2 / 3], [2, 120, 2 / 3], [3, 150, 1 / 3]]) {
    let ra = theta + offset, converged = false;
    for (let step = 0; step < 128; step++) {
      const lambda = longitude(ra), delta = Math.asin(Math.sin(lambda * rad) * Math.sin(eps));
      const argument = Math.tan(phi) * Math.tan(delta);
      if (Math.abs(argument) >= 1) break;
      const next = theta + offset + factor * Math.asin(argument) * deg;
      if (Math.abs(next - ra) < 1e-11) { ra = next; converged = true; break; }
      ra = next;
    }
    if (!converged) return { status: "unavailable", code: "PLACIDUS_DID_NOT_CONVERGE" };
    const lambda = longitude(ra), delta = Math.asin(Math.sin(lambda * rad) * Math.sin(eps));
    residuals.push(Math.abs(signed(ra - theta - offset - factor * Math.asin(Math.tan(phi) * Math.tan(delta)) * deg)));
    cusps[house - 1] = lambda; cusps[(house + 5) % 12] = wrapDegrees(lambda + 180);
  }
  const spans = cusps.map((value, index) => wrapDegrees(cusps[(index + 1) % 12] - value));
  if (spans.some(value => value <= 0 || value >= 180) || Math.abs(spans.reduce((a, b) => a + b, 0) - 360) > 1e-8) return { status: "unavailable", code: "PLACIDUS_CUSP_ORDER_INVALID" };
  return { status: "calculated", calculationVersion: ASTROLOGY_HOUSE_VERSION, system: "placidus", axes: { ASC: asc, MC: mc }, cusps,
    armcDegrees: theta, obliquityDegrees, latitude, residualDegrees: Math.max(...residuals), boundaryRule: "cusp-inclusive/start; next-cusp-exclusive" };
}

export function calculatePlacidusHouses(instant, location) {
  if (!location || location.countryCode !== "JP" || location.confirmed !== true || typeof location.municipality !== "string" || !location.municipality.trim()
    || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude) || location.latitude < 20 || location.latitude > 46 || location.longitude < 122 || location.longitude > 154) return { status: "unavailable", code: "CONFIRMED_JAPAN_COORDINATES_REQUIRED" };
  const date = new Date(instant);
  if (!Number.isFinite(date.getTime())) return { status: "unavailable", code: "EXACT_INSTANT_REQUIRED" };
  const time = MakeTime(date);
  return { ...placidusFromSidereal({ armcDegrees: SiderealTime(time) * 15 + location.longitude, latitude: location.latitude, obliquityDegrees: e_tilt(time).tobl }),
    instantUTC: date.toISOString(), location: { ...location }, coordinateFrame: "true-equator/equinox-of-date" };
}

export function houseForLongitude(longitude, cusps) {
  if (!Number.isFinite(longitude) || longitude < 0 || longitude >= 360 || !Array.isArray(cusps) || cusps.length !== 12 || !cusps.every(value => Number.isFinite(value) && value >= 0 && value < 360)) return null;
  const spans = cusps.map((value, index) => wrapDegrees(cusps[(index + 1) % 12] - value));
  if (spans.some(value => value <= 0 || value >= 180) || Math.abs(spans.reduce((a, b) => a + b, 0) - 360) > 1e-8) return null;
  const index = cusps.findIndex((value, index) => wrapDegrees(longitude - value) < spans[index]);
  return index < 0 ? null : index + 1;
}
