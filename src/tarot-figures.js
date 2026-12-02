import { TAROT_ASSETS } from "./tarot-asset-data.js";
import { TAROT_CARD_NAMES, TAROT_POSITION_LABELS, TAROT_RELATION_EDGES } from "./tarot-copy-data.js";
import { TAROT_LAYOUTS, TAROT_LAYOUT_VERSION } from "./tarot-layouts.js";
import { tarotCardLabel } from "./tarot-page-copy.js";
import { validateReportFigure } from "./report-figure-renderer.js";
export function buildTarotPageFigures(page, calculation, artStyle, sessionId) {
  if (page.status !== "calculated" || ["TAR-05", "TAR-06"].includes(page.pageDefinitionId)) return { available: true, figures: [] };
  if (!Object.hasOwn(TAROT_ASSETS, artStyle || "")) return { available: false, code: "TAROT_ART_STYLE_REQUIRED", figures: [] };
  const spread = calculation.spreadId, cards = page.data.cards.map(c => ({ ...c, name: TAROT_CARD_NAMES[c.cardId], positionLabel: TAROT_POSITION_LABELS[spread][c.positionId], asset: TAROT_ASSETS[artStyle][c.cardId] }));
  const result = [], add = (type, data, alt) => result.push({ schemaVersion: "ns.figure.v1", type, state: "ready", data, alt, pageId: page.pageDefinitionId,
    figureId: `${page.pageDefinitionId}:${type}`, subjectRefs: [calculation.customerRef], resultRevision: sessionId, calculationVersion: calculation.calculationVersion, draftOnly: true, publicationAllowed: false });
  switch (page.pageDefinitionId) {
    case "TAR-02": add("FIG-CARDS", { cards, assetState: "ID別の固定画像／小アルカナは数字・人物札とスートを示す図案" }, "定義順のカード・正逆・位置"); break;
    case "TAR-04": { const edges = TAROT_RELATION_EDGES[spread].map(([from, to]) => ({ from, to, kind: from === "conscious" ? "意識の対比" : ["past", "present", "month-0", "month-1"].includes(from) && ["present", "future", "near-future", "month-1", "month-2"].includes(to) ? "時間の読解順" : "位置の参照関係" })); add("FIG-RELATION", { nodes: cards.map(c => ({ id: c.positionId, value: tarotCardLabel(c, spread) })), edges,
      legend: [...new Set(edges.map(e => e.kind))].map(kind => ({ kind, label: `${kind}／因果・数値相関は示さない` })) }, "登録済み端点だけの参照関係"); break; }
    case "TAR-12": add("FIG-TIME", { unit: "暦月", timeZone: "日本の鑑定基準月", items: cards.map((c, i) => { const month = page.data.months[i], date = new Date(`${month}-01T00:00:00Z`); date.setUTCMonth(date.getUTCMonth() + 1); return { id: c.positionId, label: month, value: tarotCardLabel(c, spread, page.data.months), start: `${month}-01T00:00:00+09:00`, end: `${date.toISOString().split("T")[0]}T00:00:00+09:00`, card: c }; }) }, "固定した基準月から三つの実年月"); break;
    default: add("FIG-SPREAD", { schemaVersion: "ns.tarot.spread.v1", spreadId: spread, spreadVersion: calculation.spreadVersion, layoutVersion: TAROT_LAYOUT_VERSION, coordinateSystem: "normalized", sourceCompleteCardCount: calculation.cards.length,
      positions: cards.map((c, i) => ({ ...c, ...(page.pageDefinitionId === "TAR-03" ? { x: (i + 1) / 4, y: .5, rotationDegrees: 0 } : TAROT_LAYOUTS[spread].find(p => p.positionId === c.positionId)) })),
      coverage: page.pageDefinitionId === "TAR-03" ? "時間比較用に過去・現在・未来の順へ表示／元の位置IDを保持" : "確定スプレッドの参照位置／交差角と正逆は別の値", assetState: "小アルカナ・非挿絵スタイルはID別シンボル図案" }, "カード配置と独立した正逆・交差角");
  }
  if (result.some(f => !validateReportFigure(f).ok)) throw Error("TAROT_FIGURE_INVALID");
  return { available: true, figures: result };
}
