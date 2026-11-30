import { ASTROLOGY_BODY_LABELS, ASTROLOGY_SIGN_LABELS, ASTROLOGY_ASPECT_LABELS } from "./astrology-page-copy.js";
import { validateReportFigure } from "./report-figure-renderer.js";
export function buildAstrologyPageFigures(page, c, sessionId) {
  if (page.status !== "calculated") return [];
  const result = [], s = c.subject;
  const add = (type, data, alt, refs = [s.subjectRef], state = "ready") => result.push({ schemaVersion: "ns.figure.v1", type, state, data, alt, subjectRefs: refs,
    figureId: `${page.pageDefinitionId}:${type}`, pageId: page.pageDefinitionId, resultRevision: sessionId, calculationVersion: c.calculationVersion,
    draftOnly: true, publicationAllowed: false });
  const chart = (who = s, comparison = null, highlights = []) => add("FIG-ASTRO", { schemaVersion: "ns.astrology.chart.v1", chartKind: who.chartKind || "natal",
    coverage: `${comparison ? "本人と相手の比較／それぞれの出生図" : who.chartKind === "composite" ? "短弧中点による合成図／個人の出生図とは別" : "本人の出生図"}／${c.referenceDate}`,
    instant: who.instantUTC || "短弧中点", planets: who.planets, axes: who.axes, houses: who.houses?.status === "unavailable" ? null : who.houses,
    aspects: comparison ? c.pair.synastry.filter(a => page.pageDefinitionId !== "AST-16" || ["Sun", "Moon", "Mercury"].includes(a.source.body) && ["Sun", "Moon", "Mercury"].includes(a.target.body)) : who.aspects, comparison: comparison ? { planets: comparison.planets, axes: comparison.axes, houses: comparison.houses, subjectRef: comparison.subjectRef } : null,
    highlightHouses: highlights }, "確定した天体・軸・ハウス・採用関係", comparison ? [s.subjectRef, comparison.subjectRef] : [who.subjectRef || `${sessionId}:pair`]);
  const timeline = events => add("FIG-TIME", { items: events.map(e => ({ id: e.id, label: `${ASTROLOGY_BODY_LABELS[e.source.body]}→${ASTROLOGY_BODY_LABELS[e.target.body]} ${ASTROLOGY_ASPECT_LABELS[e.aspect]}`,
    value: `正確角：${e.exactInstants.join("、") || "期間内なし"}`, start: e.startInclusive, end: e.endExclusive })) }, "固定された一年の採用イベント", [s.subjectRef], events.length ? "ready" : "empty");
  switch (page.pageDefinitionId) {
    case "AST-02": add("FIG-RESULT", { items: [...s.planets.filter(p => ["Sun", "Moon"].includes(p.body)), ...s.axes.filter(p => p.body === "ASC")].filter(p => p.sign).map(p => ({ key: p.body, label: ASTROLOGY_BODY_LABELS[p.body], value: `${ASTROLOGY_SIGN_LABELS[p.sign]}／${Number.isFinite(p.longitude) ? `${p.longitude.toFixed(6)}°` : "星座のみ確定"}` })) }, "太陽・確定した月とASC"); break;
    case "AST-03": add("FIG-TABLE", { columns: [["body", "天体"], ["sign", "星座"], ["degree", "黄経"], ["house", "ハウス"]].map(([key, label]) => ({ key, label })), rows: s.planets.map(p => ({ body: ASTROLOGY_BODY_LABELS[p.body], sign: ASTROLOGY_SIGN_LABELS[p.sign], degree: Number.isFinite(p.longitude) ? `${p.longitude.toFixed(6)}°` : "度数未確定", house: p.house || "未算出" })) }, "十天体の確定配置"); break;
    case "AST-04": case "AST-05": { const counts = page.pageDefinitionId === "AST-04" ? s.elementCounts : s.modalityCounts; add("FIG-BALANCE", { denominator: 10, unit: "天体（各1票）", items: Object.entries(counts).map(([label, value]) => ({ label: ({ fire: "火", earth: "地", air: "風", water: "水", cardinal: "活動", fixed: "不動", mutable: "柔軟" })[label], value })) }, "十天体を母数にした分布"); break; }
    case "AST-08": break;
    case "AST-09": case "AST-16": chart(s, c.partner); break;
    case "AST-10": chart({ ...c.pair.composite, subjectRef: `${sessionId}:pair` }); break;
    case "AST-14": timeline(c.annual.events); break;
    case "AST-15": timeline(c.annual.events.filter(e => ["Saturn", "Uranus", "Neptune", "Pluto"].includes(e.source.body))); break;
    case "AST-07": chart(s, null, [1, 4, 7, 10]); break;
    case "AST-12": chart(s, null, [2, 6, 10]); break;
    case "AST-13": chart(s, null, [2, 8]); break;
    case "AST-11": if (s.status === "calculated") chart(s, null, [7]); else add("FIG-RESULT", { items: s.planets.filter(p => ["Venus", "Mars", "Moon"].includes(p.body) && p.sign).map(p => ({ key: p.body, label: ASTROLOGY_BODY_LABELS[p.body], value: `${ASTROLOGY_SIGN_LABELS[p.sign]}／星座のみ確定` })) }, "必要精度で確定した本人の恋愛テーマ天体"); break;
    default: chart();
  }
  if (result.some(f => !validateReportFigure(f, { allowDraftChart: true }).ok)) throw Error("ASTROLOGY_FIGURE_INVALID");
  return result;
}
