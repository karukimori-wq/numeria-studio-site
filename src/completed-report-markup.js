import { renderToStaticMarkup } from "react-dom/server.edge";
import { jsx, jsxs } from "react/jsx-runtime";
import { renderAstrologyDraftPage, ASTROLOGY_DRAFT_CSS } from "./astrology-draft-renderer.js";
import { renderZiweiDraftPage, ZIWEI_DRAFT_CSS } from "./ziwei-draft-renderer.js";
import { renderTarotDraftPage, TAROT_DRAFT_CSS } from "./tarot-draft-renderer.js";
import { renderFourPillarsDraftPage, FOUR_PILLARS_DRAFT_PREVIEW_CSS } from "./four-pillars-draft-preview.js";
import { renderKigakuCompletedPage, KIGAKU_COMPLETED_CSS } from "./kigaku-completed-preview.js";
import { renderNumerologyFigure, NUMEROLOGY_FIGURE_CSS } from "./numerology-figure-renderer.js";
import { numerologyA4Units } from "./numerology-a4.js";
import { figureEscape, REPORT_FIGURE_CSS } from "./report-figure-renderer.js";

const renderers = {
  "western-astrology": [renderAstrologyDraftPage, ASTROLOGY_DRAFT_CSS],
  "zi-wei-dou-shu": [renderZiweiDraftPage, ZIWEI_DRAFT_CSS],
  tarot: [renderTarotDraftPage, TAROT_DRAFT_CSS],
  "four-pillars": [renderFourPillarsDraftPage, REPORT_FIGURE_CSS + FOUR_PILLARS_DRAFT_PREVIEW_CSS],
  "nine-star-ki": [renderKigakuCompletedPage, KIGAKU_COMPLETED_CSS],
  numerology: [renderNumerologyPage, NUMEROLOGY_FIGURE_CSS],
};

function renderNumerologyPage(draft, pageId) {
  const page = draft.pages.find(item => item.pageId === pageId);
  const e = figureEscape;
  if (page.state !== "preview_ready") return "";
  const { figures, text } = numerologyA4Units(page, draft);
  const charts = figures.map(({ figure }) => renderToStaticMarkup(renderNumerologyFigure({ jsx, jsxs }, figure))).join("");
  const paragraphs = text.map(unit => `<section>${unit.first ? `<h3>${e(unit.title)}</h3>` : ""}${unit.annotation ? `<small>${e(unit.annotation)}</small>` : ""}<p>${e(unit.text)}</p></section>`).join("");
  return `<article><h2>${e(page.title)}</h2>${charts}${paragraphs}</article>`;
}

// A saved report can be rendered without calculating again or consulting a
// newer copy registry. The calling endpoint is responsible for approval.
export function renderCompletedReportMarkup(report, { layout = "standard" } = {}) {
  const renderer = Object.hasOwn(renderers, report?.methodKey) && renderers[report.methodKey];
  const draft = report?.content?.registeredDraft;
  if (!renderer || !draft?.pages?.length) return null;
  const [render, css] = renderer;
  const selectedLayout = layout === "magazine" ? "magazine" : "standard";
  const pages = draft.pages.map(page => {
    const id = page.pageDefinitionId ?? page.pageId ?? page.definition?.pageDefinitionId;
    const model = report.methodKey === "four-pillars" ? { ...draft, layoutId: selectedLayout } : draft;
    const markup = render(model, id, { layout: selectedLayout, editing: false });
    return markup ? `<div class="completed-print-page">${markup}</div>` : "";
  }).join("");
  if (!pages) return null;
  return `<!doctype html><html lang="ja"><meta charset="utf-8"><title>鑑定書の組版確認</title><style>
    ${css}
    @page {size:A4;margin:12mm}
    body {margin:0;font:14px/1.6 system-ui,sans-serif;color:#302439}
    .completed-print-page > article {box-sizing:border-box;width:100%;min-height:0;margin:0;padding:0;box-shadow:none;overflow-wrap:anywhere}
    .completed-print-page + .completed-print-page {break-before:page}
    .completed-print-page h2,.completed-print-page h3 {break-after:avoid}
    .completed-print-page p {white-space:pre-line}
    .completed-print-page img,.completed-print-page svg {max-width:100%;break-inside:avoid}
    .completed-print-page .nbdp-graph-viewport {overflow:visible}
    .completed-print-page svg {min-width:0}
    .completed-print-page figure[data-figure-type="FIG-ASTRO"],.completed-print-page figure[data-figure-type="FIG-TIME"] {break-inside:auto}
    @media print {body {print-color-adjust:exact}}
    </style><body>${pages}</body></html>`;
}
