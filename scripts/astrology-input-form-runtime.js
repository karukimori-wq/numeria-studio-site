let numeriaAstrologyPreviewClose = null;
function astrologyFocusableElements(root) {
  return [...root.querySelectorAll("button,input,select,textarea,summary,a[href]")].filter(item => !item.disabled && item.getClientRects().length > 0);
}

function mountAstrologyInputForm(container) {
  const api = window.NumeriaNavigation, snapshot = api?.getReadingSnapshot?.();
  if (!container || snapshot?.divination !== "western-astrology") return;
  const prior = snapshot.astrologyInput || {}, e = figureEscape;
  const personFields = (prefix, label, person = {}) => {
    const clock = person.clock || {}, place = person.location || {};
    return `<fieldset><legend>${label}</legend><label>生年月日<input type="date" data-aw-${prefix}-date value="${e(clock.date)}"></label><label>出生時刻（不明は空欄）<input type="time" step="1" data-aw-${prefix}-time value="${e(clock.time)}"></label><label>重複時刻の時差<select data-aw-${prefix}-offset><option value="">自動判定</option><option value="540">標準時 UTC+09:00</option><option value="600">夏時間 UTC+10:00</option></select></label><label><input type="checkbox" data-aw-${prefix}-confirm ${clock.zoneConfirmed ? "checked" : ""}>日本国内の出生時計と確認した</label><label>出生地の都道府県・市区町村<input data-aw-${prefix}-city value="${e(place.municipality)}" maxlength="60"></label><button type="button" data-aw-${prefix}-lookup>市区町村の座標を調べる</button><select aria-label="${label}の市区町村候補" data-aw-${prefix}-places><option value="">検索結果から選択</option></select><label>緯度<input type="number" step="any" data-aw-${prefix}-lat value="${e(place.latitude)}"></label><label>経度<input type="number" step="any" data-aw-${prefix}-lon value="${e(place.longitude)}"></label><label><input type="checkbox" data-aw-${prefix}-place-confirm ${place.confirmed ? "checked" : ""}>この市区町村の代表座標を出生地として使用する</label><p>検索時は市区町村名だけを国土地理院へ照会します。出生日時・氏名は送りません。代表点を確認し、必要なら出生地点の座標へ修正できます。</p></fieldset>`;
  };
  container.classList.add("naw-form");
  container.innerHTML = `<style>${ASTROLOGY_DRAFT_CSS}</style><h3>西洋占星術の計算入力</h3><p>日本の出生時計を入力してください。時刻不明の場合は一日全体で変わらない星座のみを扱い、仮の時刻・軸・ハウスは使いません。</p>${personFields("a", "本人", prior.subject || { clock: { date: snapshot.birthday } })}<label>固定する鑑定基準日<input type="date" data-aw-reference value="${e(prior.referenceDate)}" ${prior.referenceDate && window.NumeriaDraftVersions?.has?.(snapshot.id) ? "readonly" : ""}></label><label><input type="checkbox" data-aw-partner ${prior.includePartner ? "checked" : ""}>相手の出生図も比較する</label>${personFields("b", "相手", prior.partner)}<label>比較の用途<select data-aw-relationship><option value="general">一般の関係</option><option value="love">恋愛</option></select></label><label>家族の関係<select data-aw-family><option value="">未指定</option><option value="parent-child">親子</option><option value="partners">夫婦・パートナー</option><option value="other-family">その他の家族</option></select></label><label>親子の向き<select data-aw-direction><option value="">未指定</option><option value="a-parent">本人が親</option><option value="b-parent">相手が親</option></select></label><button type="button" data-aw-save>入力を反映して下書きを保存</button><button type="button" data-aw-preview>保存内容のページを確認</button><p role="status" class="naw-status" data-aw-status></p>`;
  const field = key => container.querySelector(`[data-aw-${key}]`), placeSources = {};
  field("family").value = prior.familyContext || ""; field("direction").value = prior.parentDirection || ""; field("relationship").value = prior.relationship === "love" ? "love" : "general";
  for (const [prefix, person] of [["a", prior.subject], ["b", prior.partner]]) {
    field(`${prefix}-offset`).value = person?.clock?.offsetChoiceMinutes == null ? "" : String(person.clock.offsetChoiceMinutes);
    placeSources[prefix] = person?.location?.source || "manual";
    for (const key of ["date", "time", "offset"]) field(`${prefix}-${key}`).oninput = () => { field(`${prefix}-confirm`).checked = false; if (key !== "offset") field(`${prefix}-offset`).value = ""; };
    for (const key of ["city", "lat", "lon"]) field(`${prefix}-${key}`).oninput = () => { field(`${prefix}-place-confirm`).checked = false; placeSources[prefix] = "manual"; };
    let candidates = [], request = 0;
    field(`${prefix}-lookup`).onclick = async () => {
      const city = field(`${prefix}-city`).value, serial = ++request;
      field("status").textContent = "市区町村を検索中です。";
      try {
        const response = await window.NumeriaAuthenticatedFetch(`/api/astrology/municipality?q=${encodeURIComponent(city)}`), body = await response.json();
        if (busy || !current() || !container.isConnected || serial !== request || field(`${prefix}-city`).value !== city) return;
        if (!response.ok || !Array.isArray(body.places)) throw Error("LOOKUP_FAILED");
        candidates = body.places;
        field(`${prefix}-places`).innerHTML = '<option value="">検索結果から選択</option>' + candidates.map((p, i) => `<option value="${i}">${e(p.title)}</option>`).join("");
        field("status").textContent = candidates.length ? "市区町村を選び、座標を確認してください。" : "候補がありません。市区町村名を見直すか、座標を直接入力してください。";
      } catch { field("status").textContent = "市区町村を検索できませんでした。入力は保持しています。"; }
    };
    field(`${prefix}-places`).onchange = () => {
      const value = field(`${prefix}-places`).value, place = value === "" ? null : candidates[Number(value)]; if (!place) return;
      field(`${prefix}-city`).value = place.title; field(`${prefix}-lat`).value = place.latitude; field(`${prefix}-lon`).value = place.longitude;
      field(`${prefix}-place-confirm`).checked = false; placeSources[prefix] = "gsi-address-search.2026-12-01";
    };
  }
  let busy = false, boundId = snapshot.id;
  const current = () => { const value = api.getReadingSnapshot?.(); return container.isConnected && value?.divination === "western-astrology" && value.id === boundId && value.selectedCustomerId === snapshot.selectedCustomerId ? value : null; };
  field("reference").onfocus = () => { if (prior.referenceDate && window.NumeriaDraftVersions?.has?.(boundId)) field("reference").readOnly = true; };
  const person = prefix => ({ clock: { date: field(`${prefix}-date`).value, time: field(`${prefix}-time`).value || null, countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: field(`${prefix}-confirm`).checked,
    offsetChoiceMinutes: field(`${prefix}-offset`).value ? Number(field(`${prefix}-offset`).value) : null }, location: { municipality: field(`${prefix}-city`).value, countryCode: "JP", confirmed: field(`${prefix}-place-confirm`).checked,
    latitude: field(`${prefix}-lat`).value === "" ? null : Number(field(`${prefix}-lat`).value), longitude: field(`${prefix}-lon`).value === "" ? null : Number(field(`${prefix}-lon`).value), source: placeSources[prefix] } });
  field("save").onclick = async () => {
    if (busy || !current()) return;
    const input = { methodKey: "western-astrology", subject: person("a"), referenceDate: field("reference").value, includePartner: field("partner").checked, partner: field("partner").checked ? person("b") : null,
      relationship: field("relationship").value, familyContext: field("family").value, parentDirection: field("direction").value };
    if (!api.updateAstrologyReading?.({ input })?.ok) return;
    busy = true; const controls = [...container.querySelectorAll("input,select,button")]; controls.forEach(item => item.disabled = true); field("status").textContent = "保存処理中です。";
    try {
      await api.saveReadingDraft(); const after = api.getReadingSnapshot?.();
      if (!container.isConnected || after?.divination !== "western-astrology" || after.selectedCustomerId !== snapshot.selectedCustomerId || !after.id) throw Error("SESSION_CHANGED");
      const response = await window.NumeriaAuthenticatedFetch(`/api/appraisals/${encodeURIComponent(after.id)}`), body = await response.json();
      if (!container.isConnected || api.getReadingSnapshot?.()?.id !== after.id || !response.ok || body.session?.id !== after.id || JSON.stringify(body.session.snapshot?.astrologyInput) !== JSON.stringify(input)) throw Error("SAVE_NOT_ACKNOWLEDGED");
      boundId = after.id; field("reference").readOnly = true; field("status").textContent = "入力と計算結果を下書き保存しました。";
    } catch { field("status").textContent = "保存を確認できませんでした。入力を保持しています。画面の保存状態を確認して再試行してください。"; }
    finally { busy = false; controls.forEach(item => item.disabled = false); }
  };
  field("preview").onclick = async () => {
    if (busy) return; const value = current(); if (!value?.id) { field("status").textContent = "先に入力を下書き保存してください。"; return; }
    busy = true; field("preview").disabled = true;
    try {
      const response = await window.NumeriaAuthenticatedFetch(`/api/appraisals/${encodeURIComponent(value.id)}`), body = await response.json(), saved = body.session?.snapshot;
      if (!response.ok || saved?.id !== value.id || !current()) throw Error("SESSION_UNAVAILABLE");
      let draft = saved.completedReadingReport?.content?.registeredDraft, previewReading = saved;
      if (!draft) {
        const live = current(); if (!live || JSON.stringify(live.astrologyInput) !== JSON.stringify(saved.astrologyInput)) { field("status").textContent = "未保存の出生入力があります。保存してからページを確認してください。"; return; }
        previewReading = { ...saved, astrologyTextEdits: structuredClone(live.astrologyTextEdits || {}), astrologyPageComments: structuredClone(live.astrologyPageComments || {}) };
        const result = await window.NumeriaAuthenticatedFetch("/api/astrology/page-draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ snapshot: { id: saved.id, divination: saved.divination, astrologyInput: previewReading.astrologyInput, astrologyTextEdits: previewReading.astrologyTextEdits, astrologyPageComments: previewReading.astrologyPageComments } }) });
        const data = await result.json(); if (!result.ok) throw Error("PREVIEW_UNAVAILABLE"); draft = data.draft;
        const latest = current(); if (!latest || JSON.stringify([latest.astrologyInput, latest.astrologyTextEdits || {}, latest.astrologyPageComments || {}]) !== JSON.stringify([previewReading.astrologyInput, previewReading.astrologyTextEdits, previewReading.astrologyPageComments])) throw Error("INPUT_CHANGED");
      }
      if (!current() || draft?.sessionId !== value.id) throw Error("SESSION_CHANGED");
      openAstrologyDraftPreview(draft, previewReading, { editable: body.sessionState !== "completed", layout: window.NumeriaReportTemplate?.read?.().layoutId });
    } catch { field("status").textContent = "保存内容を取得できませんでした。入力を保持しています。"; }
    finally { busy = false; field("preview").disabled = false; }
  };
}
function openAstrologyDraftPreview(draft, reading, { editable = true, layout = "standard" } = {}) {
  numeriaAstrologyPreviewClose?.();
  const api = window.NumeriaNavigation, returnFocus = document.activeElement;
  const overlay = document.createElement("section");
  overlay.className = "naw-preview";
  overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); overlay.setAttribute("aria-label", "西洋占星術の鑑定ページ確認");
  const hasAnnualDetails = draft.pages.length > 1 && draft.pages.some(
    page => page.pageDefinitionId === "AST-14" && page.status === "calculated",
  );
  const annualOption = hasAnnualDetails
    ? '<label><input type="checkbox" data-aw-print-annual checked>PDFに年間運勢の詳細を含める</label>'
    : "";
  overlay.innerHTML = `<style>${ASTROLOGY_DRAFT_CSS}</style><header class="naw-controls"><button type="button" data-aw-close>閉じる</button><label>確認するページ<select data-aw-page>${draft.pages.map(page => `<option value="${figureEscape(page.pageDefinitionId)}">${figureEscape(page.title)}</option>`).join("")}</select></label><label>レイアウト<select data-aw-layout><option value="standard">スタンダード</option><option value="magazine">マガジン</option></select></label>${editable ? '<label><input type="checkbox" data-aw-edit>本文を編集する</label><button type="button" data-aw-save>編集を下書き保存</button>' : '<p>完成時に保存した内容</p>' + annualOption + '<button type="button" data-aw-print>確認用PDFを保存</button>'}<p role="status" data-aw-status></p></header><div data-aw-content></div>`;
  const field = key => overlay.querySelector(`[data-aw-${key}]`), content = field("content");
  if (!editable) field("print").onclick = () => {
    const includeAnnual = !hasAnnualDetails || field("print-annual").checked;
    const printDraft = includeAnnual ? draft : {
      ...draft,
      pages: draft.pages.filter(page => page.pageDefinitionId !== "AST-14"),
    };
    return printCompletedReport(
      printDraft, renderAstrologyDraftPage, ASTROLOGY_DRAFT_CSS, field("layout").value, field("status"),
    );
  };
  field("layout").value = layout === "magazine" ? "magazine" : "standard";
  let edits = structuredClone(reading.astrologyTextEdits || {}), comments = structuredClone(reading.astrologyPageComments || {}), saving = false;
  let expectedWriting = JSON.stringify([edits, comments]);
  const update = () => {
    const current = api?.getReadingSnapshot?.();
    if (!editable || current?.id !== reading.id || current.divination !== "western-astrology") { field("status").textContent = "鑑定が切り替わりました。画面を開き直してください。"; return false; }
    if (JSON.stringify(current.astrologyInput) !== JSON.stringify(reading.astrologyInput)
      || JSON.stringify([current.astrologyTextEdits || {}, current.astrologyPageComments || {}]) !== expectedWriting) { field("status").textContent = "別の入力・編集が更新されています。内容を保持したまま確認画面を開き直してください。"; return false; }
    const result = api.updateAstrologyReading({ edits, comments })?.ok === true;
    if (result) expectedWriting = JSON.stringify([edits, comments]);
    return result;
  };
  const render = () => {
    content.innerHTML = renderAstrologyDraftPage(draft, field("page").value, { layout: field("layout").value, editing: editable && field("edit").checked });
    content.querySelectorAll("[data-astrology-segment]").forEach(element => element.oninput = () => {
      const segment = draft.pages.flatMap(page => page.frames.flatMap(frame => frame.segments)).find(item => item.segmentId === element.dataset.astrologySegment);
      if (!segment) return;
      const next = element.value; if (next.length > 10000) { field("status").textContent = "本文は1枠10000文字以内にしてください。"; return; }
      edits[segment.segmentId] = next; if (update()) { segment.text = next; field("status").textContent = "編集内容は未保存です。"; }
    });
    content.querySelectorAll("[data-astrology-restore]").forEach(element => element.onclick = () => {
      const segment = draft.pages.flatMap(page => page.frames.flatMap(frame => frame.segments)).find(item => item.segmentId === element.dataset.astrologyRestore);
      if (!segment) return;
      delete edits[segment.segmentId]; if (update()) { segment.text = segment.originalText; render(); field("status").textContent = "作成時の原文へ戻しました。変更は未保存です。"; }
    });
    const comment = content.querySelector("[data-astrology-comment]");
    if (comment) comment.oninput = () => {
      const page = draft.pages.find(item => item.pageDefinitionId === field("page").value);
      if (comment.value.length > 10000) { field("status").textContent = "コメントは10000文字以内にしてください。"; return; }
      comments[page.pageDefinitionId] = comment.value; if (update()) { page.comment = comment.value; field("status").textContent = "コメントは未保存です。"; }
    };
  };
  const close = () => { overlay.remove(); document.removeEventListener("keydown", keydown, true); numeriaAstrologyPreviewClose = null; if (returnFocus?.isConnected) returnFocus.focus(); };
  const keydown = event => {
    if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); close(); }
    if (event.key === "Tab") {
      const items = astrologyFocusableElements(overlay);
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus(); }
    }
  };
  field("close").onclick = close; field("page").onchange = render; field("layout").onchange = render;
  if (editable) {
    field("edit").onchange = render;
    field("save").onclick = async () => {
      if (saving || !update()) return;
      saving = true; field("save").disabled = true; field("status").textContent = "保存処理中です。画面の保存状態も確認してください。";
      try { await api.saveReadingDraft(); } catch { field("status").textContent = "保存に失敗しました。入力は保持しています。"; }
      finally { saving = false; field("save").disabled = false; }
    };
  }
  document.body.append(overlay); document.addEventListener("keydown", keydown, true); render();
  if (draft.inactiveEditCount) field("status").textContent = `現在の表示へ適用していない以前の編集を${draft.inactiveEditCount}件保持しています。`;
  field("close").focus(); numeriaAstrologyPreviewClose = close;
}

