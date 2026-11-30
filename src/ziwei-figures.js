import { ZIWEI_PALACE_LABELS } from "./ziwei-fixed-tables.js";
import { validateReportFigure } from "./report-figure-renderer.js";

const transformLabels = { sihuaLu: "化禄", sihuaQuan: "化権", sihuaKe: "化科", sihuaJi: "化忌" };
const table = (columns, rows) => ({ columns: columns.map(([key, label]) => ({ key, label })), rows });

export function buildZiweiPageFigures(page, calculation, sessionId) {
  if (!page.data || page.status !== "calculated") return [];
  const subject = calculation.subject, partner = calculation.partner, figures = [];
  const add = (type, suffix, alt, data, who = subject) => figures.push({ schemaVersion: "ns.figure.v1", figureId: `${page.pageDefinitionId}:${suffix}`,
    pageId: page.pageDefinitionId, type, state: "ready", draftOnly: true, publicationAllowed: false, exampleOnly: false,
    alt, subjectRefs: [who.subjectRef], resultRevision: sessionId, calculationVersion: calculation.calculationVersion, data });
  const chart = (who, suffix, highlights = [], period = null) => {
    const transformations = period?.transformations || who.natalFourTransformations;
    add("FIG-ZIW", suffix, `${suffix === "partner" ? "相手" : "本人"}の${period ? "流年" : "生年"}命盤`, {
      schemaVersion: "ns.ziwei.chart.v1", scope: period?.scope || "natal", highlightPalaceKeys: highlights,
      coverage: period ? `流年 ${period.startInclusive}〜${period.endExclusive}（終了日を含まない）／生年配置と流年配置は別参照` : `生年命盤／五行局：${who.fiveElementsClass}／身宮は十二宮のうちの所在宮に表示`,
      palaces: who.palaces.map(palace => ({ ...palace, label: palace.label + (period ? `／流年${ZIWEI_PALACE_LABELS[period.palaceNames[palace.index]]?.ja || "未算出"}` : ""),
        majorStars: palace.majors.map(star => star.label), placements: [...palace.stars, ...(period?.stars.filter(star => star.branch === palace.branch) || [])],
        transformations: transformations.filter(star => star.branch === palace.branch).map(star => ({ label: transformLabels[star.transformationKey], starLabel: star.label, scope: star.scope })) })),
    }, who);
  };
  switch (page.pageDefinitionId) {
    case "ZIW-04": add("FIG-TABLE", "stars", "異なる十四主星の確定配置", table([["star", "主星"], ["palace", "宮"], ["branch", "地支"], ["brightness", "明るさ"]], subject.palaces.flatMap(palace => palace.majors.map(star => ({ star: star.label, palace: palace.label, branch: palace.branch, brightness: { miao: "廟", wang: "旺", de: "得", li: "利", ping: "平", bu: "不", xian: "陥" }[star.brightnessKey] || "未付与" }))))); break;
    case "ZIW-06": add("FIG-TABLE", "decades", "全十二大限の数え年と旧暦年による期間", table([["age", "数え年"], ["period", "開始〜終了（終了日を含まない）"], ["palace", "対象宮"]], subject.decadalIntervals.map(period => ({ age: `${period.ageRange[0]}〜${period.ageRange[1]}歳`, period: `${period.startInclusive}〜${period.endExclusive}`, palace: ZIWEI_PALACE_LABELS[period.palaceKey].ja })))); break;
    case "ZIW-07": chart(subject, "annual", [...new Set([subject.annual.palaceKey, ...subject.annual.transformations.map(star => star.palaceKey)])], subject.annual); break;
    case "ZIW-08": case "ZIW-12": chart(subject, "subject", page.data.palaceKeys || []); chart(partner, "partner", page.data.palaceKeys || []); break;
    case "ZIW-13": add("FIG-TIME", "transition", "現在と次の大限・境界年の流年", { items: [...[subject.currentDecadal, subject.nextDecadal].map((period, index) => ({ id: `${sessionId}:decadal:${period.startInclusive}`, label: `${index ? "次" : "現在"}の大限`, value: `${ZIWEI_PALACE_LABELS[period.palaceKey].ja}／数え年${period.ageRange[0]}〜${period.ageRange[1]}歳`, start: period.startInclusive, end: period.endExclusive })),
      { id: `${sessionId}:boundary-annual`, label: "境界年の流年", value: ZIWEI_PALACE_LABELS[subject.boundaryAnnual.palaceKey].ja, start: subject.boundaryAnnual.startInclusive, end: subject.boundaryAnnual.endExclusive }] }); break;
    default: chart(subject, "natal", page.data.palaceKeys || (page.pageDefinitionId === "ZIW-05" ? [...new Set(subject.natalFourTransformations.map(star => star.palaceKey))] : []));
  }
  if (figures.some(figure => !validateReportFigure(figure, { allowDraftChart: true }).ok)) throw Error("ZIWEI_FIGURE_INVALID");
  return figures;
}
