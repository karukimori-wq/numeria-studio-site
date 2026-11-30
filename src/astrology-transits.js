import { Body, Ecliptic, GeoVector } from "astronomy-engine";
import { ASTROLOGY_BODIES } from "./astrology-constants.js";
export const ASTROLOGY_TRANSIT_VERSION = "ns.ast.transit.monotone-extrema.3h.1s.2026-12-01.v1";
const day = 86400000, signed = x => ((x + 540) % 360) - 180;
const rules = [["conjunction", 0], ["sextile", 60], ["square", 90], ["trine", 120], ["opposition", 180]];
const cache = new Map();
const iso = t => new Date(Math.round(t)).toISOString();
export function astrologyYearInterval(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "1901-01-01" || date > "2100-12-31") return null;
  const d = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(+d) || d.toISOString().slice(0, 10) !== date) return null;
  const y = d.getUTCFullYear() + 1, m = d.getUTCMonth(), n = Math.min(d.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate());
  const endDate = new Date(Date.UTC(y, m, n)).toISOString().slice(0, 10);
  if (endDate > "2100-12-31") return null;
  return { start: Date.parse(`${date}T00:00:00+09:00`), end: Date.parse(`${endDate}T00:00:00+09:00`), startInclusive: `${date}T00:00:00+09:00`, endExclusive: `${endDate}T00:00:00+09:00`, boundaryRule: "one-calendar-year; Feb29 clamps to Feb28; end-exclusive" };
}
function bisect(fn, a, b, target = 0) {
  let fa = fn(a) - target;
  if (Math.abs(fa) < 1e-10) return a;
  if (Math.abs(fn(b) - target) < 1e-10) return b;
  for (let i = 0; i < 50 && b - a > 250; i++) {
    const m = (a + b) / 2, fm = fn(m) - target;
    if (fa * fm <= 0) b = m; else { a = m; fa = fm; }
  }
  return (a + b) / 2;
}
// Stationary points split each track before boundary searches. A longitude
// that enters and leaves an orb between regular samples is therefore retained.
// No interpolation is used as a final astronomical position.
export function astrologyLongitudeTrack(body, start, end, evaluator = null) {
  const memo = new Map();
  const at = t => { if (!memo.has(t)) memo.set(t, evaluator ? evaluator(t) : Ecliptic(GeoVector(Body[body], new Date(t), true)).elon); return memo.get(t); };
  const speed = t => signed(at(t + 60000) - at(t - 60000));
  const times = [start];
  for (let t = start; t < end;) {
    const next = Math.min(t + 3 * 3600000, end), va = speed(t), vb = speed(next);
    if (va * vb < 0) { const stationary = bisect(speed, t, next); if (stationary > t + 250 && stationary < next - 250) times.push(stationary); }
    times.push(next); t = next;
  }
  let longitude = at(start);
  const points = times.map((time, i) => { if (i) longitude += signed(at(time) - at(times[i - 1])); return { time, longitude }; });
  return { points, at: (t, anchor) => anchor.longitude + signed(at(t) - at(anchor.time)) };
}
function annualTrack(body, period) {
  const key = `${period.start}:${period.end}:${body}`;
  if (!cache.has(key)) { if (cache.size >= 10) cache.clear(); cache.set(key, astrologyLongitudeTrack(body, period.start, period.end)); }
  return cache.get(key);
}
export function transitEventsForTrack(track, target, body, period, sessionId) {
  const events = [];
  for (const [aspect, angle] of rules) for (const side of angle === 0 || angle === 180 ? [1] : [1, -1]) {
    const offset = target.longitude + angle * side, knots = [{ time: period.start, kind: "start" }, { time: period.end, kind: "end" }];
    for (let i = 1; i < track.points.length; i++) {
      const a = track.points[i - 1], b = track.points[i], lo = Math.min(a.longitude, b.longitude), hi = Math.max(a.longitude, b.longitude);
      for (let turn = Math.floor((lo - offset - 2) / 360); turn <= Math.ceil((hi - offset + 2) / 360); turn++) {
        const center = offset + turn * 360;
        for (const [delta, kind] of [[-2, "orb"], [0, "exact"], [2, "orb"]]) {
          const level = center + delta;
          if (level < lo - 1e-9 || level > hi + 1e-9) continue;
          const time = bisect(t => track.at(t, a), a.time, b.time, level);
          if (time >= period.start && time <= period.end) knots.push({ time, kind });
        }
      }
    }
    knots.sort((a, b) => a.time - b.time);
    const unique = knots.filter((k, i) => !i || k.time - knots[i - 1].time > 500 || k.kind !== knots[i - 1].kind);
    const inside = time => {
      const index = Math.max(0, track.points.findIndex(p => p.time >= time) - 1), lon = track.at(time, track.points[index]);
      return Math.abs(signed(lon - offset)) <= 2 + 1e-8;
    };
    let active = null;
    for (let i = 0; i < unique.length - 1; i++) {
      const a = unique[i], b = unique[i + 1];
      if (b.time - a.time < 0.1 || !inside((a.time + b.time) / 2)) { if (active) { events.push(active); active = null; } continue; }
      if (!active) active = { start: a.time, end: b.time, exact: [] }; else active.end = b.time;
      for (const k of [a, b]) if (k.kind === "exact" && k.time < period.end && !active.exact.some(t => Math.abs(t - k.time) < 1000)) active.exact.push(k.time);
    }
    if (active) events.push(active);
    for (const event of events.filter(e => !e.id)) Object.assign(event, { id: `${sessionId}:transit:${body}->${target.positionRef}:${aspect}:${side}:${iso(event.start)}`,
      chartKind: "transit", aspect, angle, orb: 2, source: { body, subjectRef: "transit", chartKind: "transit", positionRef: `transit:${body}` }, target: { ...target },
      startInclusive: iso(event.start), endExclusive: iso(event.end), exactInstants: event.exact.map(iso),
      entryClipped: Math.abs(event.start - period.start) < 1000, exitClipped: Math.abs(event.end - period.end) < 1000 });
  }
  return events.map(({ start, end, exact, ...event }) => event);
}
export function calculateAstrologyTransits(subject, referenceDate, sessionId) {
  const period = astrologyYearInterval(referenceDate);
  const base = { calculationVersion: ASTROLOGY_TRANSIT_VERSION, period, publicationAllowed: false };
  if (!period) return { ...base, status: "unavailable", code: "ASTROLOGY_YEAR_OUT_OF_RANGE", events: [] };
  if (subject?.status !== "calculated") return { ...base, status: "input-incomplete", code: "ASTROLOGY_EXACT_BIRTH_REQUIRED", events: [] };
  const events = [];
  for (const body of ASTROLOGY_BODIES) {
    const track = annualTrack(body, period);
    for (const target of [...subject.planets, ...subject.axes]) events.push(...transitEventsForTrack(track, target, body, period, sessionId));
  }
  events.sort((a, b) => Date.parse(a.startInclusive) - Date.parse(b.startInclusive) || a.id.localeCompare(b.id));
  return { ...base, status: "calculated", coverage: "all ten transit bodies to confirmed natal bodies/axes; five aspects; all passes; no truncation", events };
}
