import { TAROT_COPY_RECORDS, TAROT_CARD_NAMES, TAROT_POSITION_LABELS } from "./tarot-copy-data.js";
import { TAROT_COPY_HISTORY } from "./tarot-copy-history.js";
const registry = new Map(TAROT_COPY_RECORDS.map(r => [r.copyId, r]));
export function tarotOriginalRecord(s) {
  return TAROT_COPY_HISTORY.find(r => s?.copyId === r.copyId && s.copyVersion === r.copyVersion && s.shortVersion === r.shortVersion && s.sourceUrl === r.sourceUrl
    && (s.originalText === r.text || s.originalText === r.short || typeof s.short === "boolean" && s.originalText === undefined));
}
export function tarotCardLabel(card, spreadId, months) {
  const index = ["month-0", "month-1", "month-2"].indexOf(card.positionId);
  return `${TAROT_POSITION_LABELS[spreadId][card.positionId]}${months && index >= 0 ? `（${months[index]}）` : ""}：${TAROT_CARD_NAMES[card.cardId]}／${card.orientation === "reversed" ? "逆位置" : "正位置"}`;
}
export function assembleTarotPageCopy(source, calculation, edits = {}, comment = "") {
  const page = { ...source, frames: [], comment, publicationAllowed: false };
  if (page.status !== "calculated") return page;
  const spread = calculation.spreadId, all = calculation.cards, selected = source.data.cards;
  const frame = (id, title) => { const f = { frameId: id, title, facts: [], segments: [] }; page.frames.push(f); return f; };
  const add = (f, copyId, cards = [], short = false) => {
    const r = registry.get(copyId); if (!r) throw Error(`TAROT_COPY_MISSING:${copyId}`);
    const segmentId = `${page.pageDefinitionId}:${f.frameId}:${f.segments.length}:${copyId}:${r.copyVersion}:${calculation.sourceRevision}`;
    f.segments.push({ segmentId, copyId, copyVersion: r.copyVersion, shortVersion: r.shortVersion, sourceUrl: r.sourceUrl, originalText: short ? r.short : r.text,
      text: typeof edits[segmentId] === "string" ? edits[segmentId] : short ? r.short : r.text,
      binding: { spreadId: spread, spreadVersion: calculation.spreadVersion, cards: cards.map(c => ({ ...c, resultRef: `${calculation.sessionId}:tarot:${spread}:${c.positionId}` })) } });
  };
  const shortCards = (f, cards) => cards.forEach(c => { f.facts.push({ label: "参照カード", value: tarotCardLabel(c, spread, source.data.months) }); add(f, `tar.card.${c.cardId}.${c.orientation}.base`, [c], true); });
  const positionFrame = (card, copyId = `tar.position.${spread}.${card.positionId}`, fullCard = false) => {
    const f = frame(card.positionId, tarotCardLabel(card, spread, source.data.months));
    if (fullCard) add(f, `tar.card.${card.cardId}.${card.orientation}.base`, [card]);
    else { add(f, copyId, [card]); shortCards(f, [card]); }
    return f;
  };
  const byId = ids => ids.map(id => all.find(c => c.positionId === id));
  switch (page.pageDefinitionId) {
    case "TAR-01": { const f = frame("spread", "配置の読み方"); add(f, `tar.spread.${spread}.reading`, all); break; }
    case "TAR-02": all.forEach(c => positionFrame(c, undefined, true)); break;
    case "TAR-03": selected.forEach(c => positionFrame(c)); break;
    case "TAR-04": { add(frame("relations", "接続線の読み方"), `tar.relation.${spread}`, all); const f = frame("overall", "全体の関係"); add(f, "tar.relation.overall", all); shortCards(f, all); break; }
    case "TAR-05": for (const id of ["reading", "perspective"]) { const f = frame(id, id === "reading" ? "回答の読み方" : "確かめたい視点"); add(f, `tar.answer.${spread}.${id}`, selected); if (id === "reading") shortCards(f, selected); } break;
    case "TAR-06": for (const id of ["hint", "perspective"]) { const copyId = `tar.action.${spread}.${id}`, refs = registry.get(copyId).positionIds, cards = byId(refs), f = frame(id, id === "hint" ? "行動のヒント" : "行動後の見直し方"); add(f, copyId, cards); shortCards(f, cards); } break;
    case "TAR-07": all.forEach(c => positionFrame(c)); page.context = { partnerRef: calculation.partnerRef, relationshipKind: calculation.relationshipKind }; break;
    case "TAR-08": selected.forEach(c => positionFrame(c, `tar.other.${c.positionId}`)); page.context = { partnerRef: calculation.partnerRef }; break;
    case "TAR-09": all.forEach(c => positionFrame(c, `tar.theme.love.${c.positionId}`)); page.context = { partnerRef: calculation.partnerRef, theme: "love" }; break;
    case "TAR-10": all.forEach(c => positionFrame(c, `tar.theme.work.${c.positionId}`)); page.context = { optionA: source.data.optionA, optionB: source.data.optionB }; break;
    case "TAR-11": byId(["a-process", "a-outcome", "b-process", "b-outcome"]).forEach(c => positionFrame(c)); add(frame("compare", "二つの選択肢を比べる視点"), "tar.choice.compare", byId(["a-process", "a-outcome", "b-process", "b-outcome"])); page.context = { optionA: source.data.optionA, optionB: source.data.optionB }; break;
    case "TAR-12": case "TAR-13": selected.forEach(c => positionFrame(c)); break;
  }
  return page;
}
