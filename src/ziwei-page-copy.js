import { ZIWEI_COPY_RECORDS } from "./ziwei-copy-data.js";
import { ZIWEI_PALACE_LABELS, ZIWEI_STAR_LABELS } from "./ziwei-fixed-tables.js";

const registry = new Map(ZIWEI_COPY_RECORDS.map(record => [record.copyId, record]));
export function ziweiOriginalMatchesRegistry(segment) {
  const record = registry.get(segment?.copyId);
  return Boolean(record && segment.copyVersion === record.copyVersion && segment.shortVersion === record.shortVersion
    && segment.sourceUrl === record.sourceUrl && [record.text, record.short].includes(segment.originalText));
}
const names = keys => keys.map(key => ZIWEI_PALACE_LABELS[key]?.ja || key).join("・");

export function assembleZiweiPageCopy(page, calculation, edits = {}, comment = "") {
  if (!page.data) return { ...page, frames: [], comment, publicationAllowed: false };
  const subject = calculation.subject, partner = calculation.partner, frames = [];
  const missing = [];
  const frame = (id, title, refs, binding = {}) => {
    const segments = refs.map((item, index) => {
      const ref = typeof item === "string" ? { copyId: item } : item;
      const source = registry.get(ref.copyId);
      if (!source) { missing.push(ref.copyId); return null; }
      const segmentId = `${page.pageDefinitionId}:${id}:${index}:${source.copyId}:${source.copyVersion}:${calculation.sourceRevision}`;
      return { segmentId, copyId: source.copyId, copyVersion: source.copyVersion, shortVersion: source.shortVersion,
        sourceUrl: source.sourceUrl, originalText: ref.short ? source.short : source.text,
        text: typeof edits[segmentId] === "string" ? edits[segmentId] : ref.short ? source.short : source.text,
        reviewStatus: "draft", binding: { subjectRef: subject.subjectRef, ...binding, ...ref.binding } };
    }).filter(Boolean);
    frames.push({ frameId: id, title, segments });
  };
  const palace = (key, who = subject) => who.palaces.find(item => item.palaceKey === key);
  const palaceRefs = (keys, detail = false, who = subject) => keys.flatMap(key => {
    const value = palace(key, who);
    const refs = [{ copyId: `ziw.palace.${key}.${detail ? "detail" : "overview"}`, binding: { subjectRef: who.subjectRef, palaceKey: key, branch: value.branch } }];
    const stars = detail ? value.majors : value.stars;
    if (!value.majors.length) refs.push({ copyId: "ziw.major.empty", binding: { subjectRef: who.subjectRef, palaceKey: key } });
    for (const star of stars) refs.push({ copyId: detail ? `ziw.starPalace.${star.starKey}.${key}.natal` : `ziw.star.${star.starKey}.basic`,
      short: !detail, binding: { ...star } });
    return refs;
  });
  const periodRefs = period => [
    { copyId: `ziw.palace.${period.palaceKey}.overview`, binding: { scope: period.scope, periodRef: `${period.startInclusive}〜${period.endExclusive}（終了日を含まない）`, palaceKey: period.palaceKey } },
    ...period.stars.map(star => ({ copyId: star.starKey === "nianjie" ? "ziw.star.nianjie.basic" : `ziw.periodStar.${period.scope}.${star.starKey}.reading`, binding: { ...star } })),
  ];
  const comparison = (keys = Object.keys(ZIWEI_PALACE_LABELS)) => keys.map(key => {
    const a = palace(key).majors.map(star => star.starKey), b = palace(key, partner).majors.map(star => star.starKey);
    const same = a.filter(star => b.includes(star)), onlyA = a.filter(star => !b.includes(star)), onlyB = b.filter(star => !a.includes(star));
    return { key, a, b, same, onlyA, onlyB, copyId: !a.length || !b.length ? "ziw.comparison.empty-major" : onlyA.length || onlyB.length ? "ziw.comparison.different" : "ziw.comparison.same" };
  });
  switch (page.pageDefinitionId) {
    case "ZIW-01": frame("chart", "命盤の読み方", ["ziw.chart.reading", "ziw.five-class.reading"]); break;
    case "ZIW-02": {
      const soul = subject.soulPalace, body = subject.bodyPalace;
      frame("soul", "命宮", ["ziw.role.soul", ...soul.majors.map(star => ({ copyId: `ziw.star.${star.starKey}.basic`, short: true, binding: star })), ...(!soul.majors.length ? ["ziw.major.empty"] : [])], { palaceKey: soul.palaceKey });
      frame("body", "身宮", ["ziw.role.body", { copyId: `ziw.palace.${body.palaceKey}.overview` }, ...(body.palaceKey !== soul.palaceKey ? body.majors.length ? body.majors.map(star => ({ copyId: `ziw.star.${star.starKey}.basic`, short: true, binding: star })) : ["ziw.major.empty"] : [])], { palaceKey: body.palaceKey, sameAsSoul: body.palaceKey === soul.palaceKey });
      frame("personality", "性質の読み方", ["ziw.personality.reading"]); break;
    }
    case "ZIW-03": for (const key of page.data.palaceKeys) frame(key, names([key]), palaceRefs([key])); break;
    case "ZIW-04": for (const key of page.data.starKeys) frame(key, subject.palaces.flatMap(p => p.majors).find(star => star.starKey === key).label,
      [`ziw.star.${key}.basic`, ...[...new Set(subject.palaces.flatMap(p => p.majors).filter(star => star.starKey === key && star.brightnessKey).map(star => `ziw.brightness.${star.brightnessKey}`))]],
      { starKey: key, placements: subject.palaces.flatMap(p => p.majors).filter(star => star.starKey === key) }); break;
    case "ZIW-05":
      frame("transformations", "生年四化の配置", ["ziw.transformation.natal-reading", ...subject.natalFourTransformations.map(star => ({ copyId: `ziw.transformation.${star.transformationKey}.natal`, binding: star }))]);
      frame("domains", "人生領域との関係", palaceRefs([...new Set(subject.natalFourTransformations.map(star => star.palaceKey))])); break;
    case "ZIW-06":
      frame("reading", "大限の読み方", ["ziw.decadal.reading"]);
      frame("periods", "各期間のテーマ", ["ziw.decadal.theme", "ziw.periodContext.decadal.focus", "ziw.periodContext.decadal.interval", ...subject.decadalIntervals.flatMap(periodRefs)]); break;
    case "ZIW-07": {
      frame("year", "今年の命盤の読み方", ["ziw.annual.reading", "ziw.transformation.annual-reading", "ziw.periodContext.yearly.boundary", ...subject.annual.transformations.map(star => ({ copyId: `ziw.transformation.${star.transformationKey}.annual`, binding: star }))]);
      const keys = [...new Set([subject.annual.palaceKey, ...subject.annual.transformations.map(star => star.palaceKey)])];
      frame("focus", "注目領域", ["ziw.annual.focus", ...keys.map(key => ({ copyId: `ziw.palace.${key}.overview`, binding: { scope: "yearly", palaceKey: key, periodRef: subject.annual.startInclusive,
        reasons: [...(subject.annual.palaceKey === key ? ["annual-life-palace"] : []), ...subject.annual.transformations.filter(star => star.palaceKey === key).map(star => star.transformationKey)] } })), ...periodRefs(subject.annual).slice(1)]); break;
    }
    case "ZIW-08": {
      frame("overview", "命盤の比較", ["ziw.comparison.overview"]);
      for (const [id, a, b] of [["soul", subject.soulPalace, partner.soulPalace], ["body", subject.bodyPalace, partner.bodyPalace]]) if (page.data.adoptedComparisonKeys.includes(`${id}-position`)) {
        frame(id, id === "soul" ? "命宮位置" : "身宮位置", [a.branch === b.branch ? "ziw.comparison.same" : "ziw.comparison.different"], { partnerRef: partner.subjectRef, subjectBranch: a.branch, partnerBranch: b.branch });
        frames.at(-1).facts = [{ label: "本人の位置", value: `${names([a.palaceKey])}・${a.branch}` }, { label: "相手の位置", value: `${names([b.palaceKey])}・${b.branch}` }];
      }
      for (const row of comparison(page.data.adoptedComparisonKeys.filter(key => Object.hasOwn(ZIWEI_PALACE_LABELS, key)))) {
        frame(row.key, names([row.key]), [row.copyId], { ...row, partnerRef: partner.subjectRef });
        frames.at(-1).facts = [["共通の主星", row.same], ["本人だけの主星", row.onlyA], ["相手だけの主星", row.onlyB]].map(([label, keys]) => ({ label, value: keys.map(key => ZIWEI_STAR_LABELS[key].ja).join("・") || "該当なし" }));
      } break;
    }
    case "ZIW-09": case "ZIW-10": {
      const work = page.pageDefinitionId === "ZIW-10", [first, own, last] = page.data.palaceKeys;
      const refs = work ? ["work.features", "work.role", "work.use"] : ["love.relation", "love.partnership", "love.growth"];
      frame("domain", names([first]), [`ziw.theme.${refs[0]}`, ...palaceRefs([first], true)]);
      frame("role", names([own, first]), [`ziw.theme.${refs[1]}`], { palaceKeys: [own, first] });
      frame("actions", names([last]), [`ziw.theme.${refs[2]}`, ...palaceRefs([last], true)]); break;
    }
    case "ZIW-11":
      frame("resources", "お金と基盤", ["ziw.theme.money.reading", ...palaceRefs(["wealthPalace", "propertyPalace"], true)]);
      frame("values", "満足と負担", ["ziw.theme.money.values", ...palaceRefs(["spiritPalace"], true)]); break;
    case "ZIW-12":
      frame("family", "家族の特徴", ["ziw.comparison.family", ...palaceRefs(page.data.palaceKeys), ...palaceRefs(page.data.palaceKeys, false, partner)], { partnerRef: partner.subjectRef, familyContext: page.data.familyContext, parentDirection: page.data.parentDirection });
      frames.at(-1).facts = [{ label: "家族の関係", value: { "parent-child": "親子", partners: "夫婦・パートナー", "other-family": "その他の家族" }[page.data.familyContext] }, ...(page.data.familyContext === "parent-child" ? [{ label: "親子の向き", value: page.data.parentDirection === "a-parent" ? "本人が親" : "相手が親" }] : [])];
      frame("dialogue", "関わり方", ["ziw.family.dialogue", ...comparison(page.data.palaceKeys).map(row => ({ copyId: row.copyId, binding: { ...row, partnerRef: partner.subjectRef } }))]); break;
    case "ZIW-13":
      frame("transition", "大限の切り替わり", ["ziw.transition.reading", "ziw.periodContext.transition.compare", ...periodRefs(subject.currentDecadal), ...periodRefs(subject.nextDecadal)]);
      frame("annual", "境界年の流年", ["ziw.transition.annual", "ziw.periodContext.transition.boundaryYear", ...periodRefs(subject.boundaryAnnual)]); break;
    case "ZIW-14": for (const key of page.data.palaceKeys) frame(key, names([key]), ["ziw.selected.reading", ...palaceRefs([key], true)]); break;
  }
  return { ...page, status: missing.length ? "copy-incomplete" : page.status, code: missing.length ? "ZIWEI_COPY_MISSING" : null,
    frames, missingCopyIds: [...new Set(missing)], comment, publicationAllowed: false };
}
