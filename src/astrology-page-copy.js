import { ASTROLOGY_COPY_RECORDS } from "./astrology-copy-data.js";
import { ASTROLOGY_COPY_HISTORY } from "./astrology-copy-history.js";
import { ASTROLOGY_BODIES } from "./astrology-constants.js";
const registry = new Map(ASTROLOGY_COPY_RECORDS.map(row => [row.copyId, row]));
export const ASTROLOGY_BODY_LABELS = { Sun: "太陽", Moon: "月", Mercury: "水星", Venus: "金星", Mars: "火星", Jupiter: "木星", Saturn: "土星", Uranus: "天王星", Neptune: "海王星", Pluto: "冥王星", ASC: "ASC", MC: "MC" };
export const ASTROLOGY_SIGN_LABELS = Object.fromEntries(["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"].map((key, i) => [key, ["牡羊座", "牡牛座", "双子座", "蟹座", "獅子座", "乙女座", "天秤座", "蠍座", "射手座", "山羊座", "水瓶座", "魚座"][i]]));
export const ASTROLOGY_ASPECT_LABELS = { conjunction: "合", sextile: "六分", square: "矩", trine: "三分", opposition: "衝" };
const pointLabel = p => `${p.subjectRef === "transit" ? "運行" : p.subjectRef.endsWith(":partner") ? "相手" : p.chartKind === "composite" ? "合成" : "本人"} ${ASTROLOGY_BODY_LABELS[p.body]}`;
export function astrologyOriginalMatchesRegistry(segment) {
  return !!astrologyOriginalRecord(segment);
}
export function astrologyOriginalRecord(segment) {
  return ASTROLOGY_COPY_HISTORY.find(row => segment?.copyId === row.copyId && segment.copyVersion === row.copyVersion && segment.shortVersion === row.shortVersion && segment.sourceUrl === row.sourceUrl
    && (segment.originalText === row.text || segment.originalText === row.short || typeof segment.short === "boolean" && segment.originalText === undefined));
}
export function assembleAstrologyPageCopy(page, c, edits = {}, comment = "") {
  const out = { ...page, frames: [], comment, publicationAllowed: false };
  if (page.status !== "calculated") return out;
  const s = c.subject, p = c.partner, frames = out.frames;
  const frame = (id, title, facts = []) => { const value = { frameId: id, title, facts, segments: [] }; frames.push(value); return value; };
  const add = (f, copyId, binding = {}, short = false) => {
    const row = registry.get(copyId); if (!row) throw Error(`ASTROLOGY_COPY_MISSING:${copyId}`);
    const segmentId = `${page.pageDefinitionId}:${f.frameId}:${f.segments.length}:${copyId}:${row.copyVersion}:${c.sourceRevision}`;
    f.segments.push({ segmentId, copyId, copyVersion: row.copyVersion, shortVersion: row.shortVersion, sourceUrl: row.sourceUrl,
      originalText: short ? row.short : row.text, text: typeof edits[segmentId] === "string" ? edits[segmentId] : short ? row.short : row.text, binding });
  };
  const planets = (f, values, short = true, natalHouse = false) => values.forEach(value => {
    add(f, ASTROLOGY_BODIES.includes(value.body) ? `ast.planet.${value.body}.role` : `ast.axis.${value.body}`, value, short);
    if (value.sign) add(f, `ast.sign.${value.sign}.style`, value, short);
    if (natalHouse && value.house) add(f, `ast.planet-house.${value.body}.${value.house}`, value, short);
  });
  const relation = (f, value, short = false) => {
    const endpoints = [value.source, value.target], bodies = endpoints.map(p => p.body);
    bodies.sort((a, b) => [...ASTROLOGY_BODIES, "ASC", "MC"].indexOf(a) - [...ASTROLOGY_BODIES, "ASC", "MC"].indexOf(b));
    const binding = { id: value.id, chartKind: value.chartKind, source: value.source, target: value.target, ...(value.exactInstants ? { startInclusive: value.startInclusive, endExclusive: value.endExclusive, exactInstants: value.exactInstants } : {}) };
    add(f, `ast.pair.${bodies[0]}.${bodies[1]}.theme`, binding, short); const reference = { id: value.id, chartKind: value.chartKind, sourceRef: value.source.positionRef, targetRef: value.target.positionRef }; add(f, `ast.aspect.${value.aspect}.${value.chartKind}`, reference, short);
    if (value.chartKind === "transit") { add(f, `ast.transit.${value.source.body}.source`, reference, short); add(f, ASTROLOGY_BODIES.includes(value.target.body) ? `ast.planet.${value.target.body}.role` : `ast.axis.${value.target.body}`, reference, true); }
  };
  const house = (f, number, domain = false) => {
    if (domain) add(f, `ast.house.${number}.domain`, { subjectRef: s.subjectRef, house: number }, true);
    const values = s.planets.filter(p => p.house === number);
    if (!values.length) add(f, "ast.domains.empty", { subjectRef: s.subjectRef, house: number });
    values.forEach(p => add(f, `ast.planet-house.${p.body}.${number}`, p, true));
  };
  const facts = value => [{ label: "参照", value: `${pointLabel(value)}／${ASTROLOGY_SIGN_LABELS[value.sign] || "未確定"}／${Number.isFinite(value.longitude) ? `${value.longitude.toFixed(6)}°` : "星座のみ確定・度数未確定"}${value.house ? `／第${value.house}ハウス` : ""}` }];
  switch (page.pageDefinitionId) {
    case "AST-01": add(frame("chart", "出生図の読み方"), "ast.chart.reading"); break;
    case "AST-02": for (const body of ["Sun", "Moon", "ASC"]) {
      const value = [...s.planets, ...s.axes].find(p => p.body === body);
      if (value?.sign) planets(frame(body, ASTROLOGY_BODY_LABELS[body], facts(value)), [value]);
    } if (!s.planets.find(p => p.body === "Moon")?.sign) add(frames[0], "ast.optional.moon"); if (!s.axes.length) add(frames[0], "ast.optional.ASC"); break;
    case "AST-03": s.planets.forEach(value => planets(frame(value.body, ASTROLOGY_BODY_LABELS[value.body], facts(value)), [value], false, true)); break;
    case "AST-04": case "AST-05": {
      const elemental = page.pageDefinitionId === "AST-04", counts = elemental ? s.elementCounts : s.modalityCounts;
      Object.entries(counts).forEach(([key, value], index) => { const f = frame(key, ({ fire: "火", earth: "地", air: "風", water: "水", cardinal: "活動", fixed: "不動", mutable: "柔軟" })[key], [{ label: "構成", value: `${value}/10（${value * 10}%）` }]); if (!index) add(f, "ast.balance.reading"); add(f, `ast.${elemental ? "element" : "modality"}.${key}`); }); break;
    }
    case "AST-06": case "AST-09": {
      const natal = page.pageDefinitionId === "AST-06", values = natal ? s.aspects : c.pair.synastry;
      if (!values.length) add(frame("empty", "採用関係なし"), natal ? "ast.aspects.empty" : "ast.synastry.empty");
      values.forEach((value, index) => { const f = frame(value.id, `${pointLabel(value.source)} × ${pointLabel(value.target)}／${ASTROLOGY_ASPECT_LABELS[value.aspect]}`);
        if (!index) { add(f, `ast.pair-context.${natal ? "natal" : "synastry"}`); if (!natal) add(f, `ast.pair-theme.${page.data.relationship}`); } relation(f, value); }); break;
    }
    case "AST-07": { const a = frame("domains", "注目する四領域"), b = frame("planets", "関わる天体"), d = frame("meaning", "全体の意味"); for (const h of [1, 4, 7, 10]) { add(a, `ast.house.${h}.domain`, { house: h }, true); house(b, h); } add(d, "ast.domains.reading"); break; }
    case "AST-08": { const a = frame("strengths", "強みの読み方"), b = frame("challenges", "課題との向き合い方"); add(a, "ast.summary.strength"); add(b, "ast.summary.challenge"); planets(a, s.planets.filter(p => ["Sun", "Moon"].includes(p.body))); for (const value of s.aspects) relation(b, value, true); if (!s.aspects.length) add(b, "ast.aspects.empty"); break; }
    case "AST-10": [["theme", "direction", ["Sun", "Moon"]], ["features", "expression", ["Mercury", "Venus", "Mars"]], ["challenge", "adjustment", ["Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]]].forEach(([id, focus, bodies]) => { const f = frame(id, ({ theme: "関係のテーマ", features: "特徴", challenge: "調整する視点" })[id]); add(f, `ast.composite.${id}`); add(f, `ast.composite.focus.${focus}`); planets(f, c.pair.composite.planets.filter(p => bodies.includes(p.body))); if (id === "theme" && !c.pair.composite.houses) add(f, "ast.composite.axis-missing"); }); break;
    case "AST-11": { for (const [id, body] of [["values", "Venus"], ["action", "Mars"], ["partnership", "Moon"]]) { const f = frame(id, ({ values: "恋愛観", action: "関わり方", partnership: "結婚観" })[id]); add(f, `ast.theme.love.${id}`); const value = s.planets.find(p => p.body === body); if (value?.sign) planets(f, [value]); else add(f, "ast.optional.moon"); if (id === "partnership") { if (s.houses?.status === "calculated") house(f, 7, true); else add(f, "ast.optional.ASC"); } } break; }
    case "AST-12": for (const [id, h] of [["strength", 2], ["environment", 6], ["role", 10]]) { const f = frame(id, `仕事の視点／第${h}ハウス`); add(f, `ast.theme.career.${id}`); house(f, h, true); if (h === 10) planets(f, s.axes.filter(p => p.body === "MC")); } break;
    case "AST-13": for (const [id, h] of [["values", 2], ["sharing", 8]]) { const f = frame(id, `価値観と資源／第${h}ハウス`); add(f, `ast.theme.money.${id}`); house(f, h, true); if (h === 2) planets(f, s.planets.filter(p => p.body === "Venus")); } break;
    case "AST-14": if (!c.annual.events.length) add(frame("empty", "採用イベントなし"), "ast.transit.empty"); else c.annual.events.forEach((value, index) => { const f = frame(value.id, `${pointLabel(value.source)} → ${pointLabel(value.target)}／${ASTROLOGY_ASPECT_LABELS[value.aspect]}`, [{ label: "期間（JSTはUTC+9時間）", value: `${value.startInclusive}〜${value.endExclusive}／正確角：${value.exactInstants.join("、") || "この期間内なし"}${value.entryClipped ? "／期間開始時に既にオーブ内" : ""}${value.exitClipped ? "／期間終了時もオーブ内" : ""}` }]); if (!index) { add(f, "ast.transit.reading"); add(f, "ast.transit.repeat"); } relation(f, value); }); break;
    case "AST-15": { const f = frame("cycles", "転機として振り返る周期"), g = frame("response", "受け止め方"); const events = c.annual.events.filter(e => ["Saturn", "Uranus", "Neptune", "Pluto"].includes(e.source.body)); add(f, "ast.longterm.reading"); if (!events.length) add(f, "ast.longterm.empty"); events.forEach(value => relation(f, value, true)); add(g, "ast.longterm.response"); break; }
    case "AST-16": { const f = frame("differences", "特徴の違い", [{ label: "家族の関係", value: `${page.data.familyContext}／${page.data.parentDirection || "親子の向きなし"}` }]), g = frame("dialogue", "関わり方"); add(f, "ast.family.difference"); add(f, "ast.pair-theme.family"); const bodies = ["Sun", "Moon", "Mercury"]; planets(f, [...s.planets, ...p.planets].filter(p => bodies.includes(p.body))); const values = c.pair.synastry.filter(a => bodies.includes(a.source.body) && bodies.includes(a.target.body)); values.forEach(value => relation(f, value, true)); if (!values.length) add(f, "ast.synastry.empty"); add(g, "ast.family.dialogue"); break; }
  }
  return out;
}
