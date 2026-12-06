import { figureEscape } from "./report-figure-renderer.js";

const kigakuDirections = { NW: "北西", N: "北", NE: "北東", W: "西", C: "中央", E: "東", SW: "南西", S: "南", SE: "南東" };
const kigakuRelations = { biwa: "比和", gasei: "我生", seiga: "生我", gakoku: "我剋", kokuga: "剋我" };
const kigakuStar = value => value == null ? "不明" : `${value}番星`;

export function freezeKigakuPreview(reading, definitions) {
  const checkpoint = reading.kigakuCalculation;
  if (checkpoint?.schemaVersion !== "numeria.kigaku.calculation-checkpoint.v1") return null;
  const calculation = checkpoint.calculation;
  const pages = definitions.flatMap(definition => {
    const page = calculation.pages.find(item => item.pageDefinitionId === definition.pageDefinitionId);
    return page ? [{ pageDefinitionId: page.pageDefinitionId, title: definition.title, state: page.state, data: page.data }] : [];
  });
  return { methodKey: "nine-star-ki", sessionId: reading.id, referenceInstant: calculation.referenceInstant, pages };
}

export const KIGAKU_COMPLETED_CSS = `
.kigaku-sheet table{border-collapse:collapse;width:100%;margin:0 0 1em}
.kigaku-sheet th,.kigaku-sheet td{border:1px solid #9cb7b2;padding:.4em;overflow-wrap:anywhere}
.kigaku-sheet tr,.kigaku-sheet figure{break-inside:avoid}
.kigaku-sheet figure{margin:0 0 1em}
.kigaku-sheet .kigaku-board{table-layout:fixed;text-align:center;max-width:26em}
.kigaku-sheet h2,.kigaku-sheet h3{break-after:avoid}
`;

export function renderKigakuCompletedPage(draft, pageId) {
  const page = draft.pages.find(item => item.pageDefinitionId === pageId);
  if (!page) return "";
  const e = figureEscape;
  const table = (head, rows) => `<table><thead><tr>${head.map(value => `<th scope="col">${e(value)}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(value => `<td>${e(value)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const board = (title, period) => {
    if (!period?.board) return "";
    return `<figure><h3>${e(title)}</h3>${period.interval ? `<p>${e(period.interval.startInclusive)} 以上 ～ ${e(period.interval.endExclusive)} 未満</p>` : ""}${period.date ? `<p>${e(period.date)}</p>` : ""}<table class="kigaku-board"><tbody>${
      [["NW","N","NE"], ["W","C","E"], ["SW","S","SE"]].map(row => `<tr>${row.map(key => `<td>${kigakuDirections[key]}<br>${e(kigakuStar(period.board[key]))}</td>`).join("")}</tr>`).join("")
    }</tbody></table></figure>`;
  };
  const directions = (title, rows) => `<h3>${title}</h3>` + table(
    ["方位", "星", "判定", "凶理由"], rows.map(row => [row.label, kigakuStar(row.star), row.judgementLabel, row.dangerReasons.map(reason => reason.label).join("・") || "なし"]),
  );
  const data = page.data;
  let content = "<p>必要な計算結果が保存されていません。</p>";
  if (data && ["available", "valid-zero"].includes(page.state)) {
    switch (pageId) {
      case "KIG-01": case "KIG-02":
        content = table(["本命星", "月命星"], [[kigakuStar(data.mainStar), kigakuStar(data.monthStar)]]);
        break;
      case "KIG-03": case "KIG-04": case "KIG-05":
        content = board({ "KIG-03": "年盤", "KIG-04": "月盤", "KIG-05": "日盤" }[pageId], data);
        break;
      case "KIG-06":
        content = directions("年盤の判定", data.year) + directions("月盤の判定", data.month) +
          `<p>年盤と月盤に共通する吉方位：${data.common.directions.map(key => kigakuDirections[key]).join("・") || "該当なし"}</p>`;
        break;
      case "KIG-07": case "KIG-14":
        content = table(["開始（含む）", "終了（含まない）", "中宮", "本命星の位置"],
          data.rows.map(row => [row.startInclusive, row.endExclusive, kigakuStar(row.centerStar), kigakuDirections[row.honmeiPosition]]));
        break;
      case "KIG-08": case "KIG-09": case "KIG-10": case "KIG-13":
        content = table(["区分", "本人", "相手", "関係"], [
          ["本命星", kigakuStar(data.self), kigakuStar(data.partner), kigakuRelations[data.relation]],
          ...(data.monthComparison ? [["月命星", kigakuStar(data.monthComparison.self), kigakuStar(data.monthComparison.partner), kigakuRelations[data.monthComparison.relation]]] : []),
        ]) + (data.context ? `<p>関係種別：${e(data.context)}</p>` : "");
        break;
      case "KIG-11":
        content = `<p>テーマ：${data.workTheme === "job-change" ? "転職" : "独立"}</p>` + board("年盤", data.year) + board("月盤", data.month);
        break;
      case "KIG-12":
        content = `<p>目的：${data.purpose === "travel" ? "旅行" : "転居"}／指定方位：${e(kigakuDirections[data.direction])}</p>` +
          directions("年盤の判定", [data.year]) + directions("月盤の判定", [data.month]);
        break;
    }
  }
  return `<article class="kigaku-sheet"><p>計算確認用・正式発行前</p><h2>${e(page.title)}</h2><p>固定基準日時：${e(draft.referenceInstant)}</p>${content}</article>`;
}
