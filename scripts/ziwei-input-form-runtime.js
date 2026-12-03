let numeriaZiweiPreviewClose = null;
function ziweiFocusableElements(root) {
  return [...root.querySelectorAll("button,input,select,textarea,summary,a[href]")].filter(item => !item.disabled && item.getClientRects().length > 0);
}
function openZiweiDraftPreview(draft, reading, { editable = true, layout = "standard" } = {}) {
  numeriaZiweiPreviewClose?.();
  const api = window.NumeriaNavigation, returnFocus = document.activeElement;
  const overlay = document.createElement("section");
  overlay.className = "nzw-preview";
  overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); overlay.setAttribute("aria-label", "紫微斗数の鑑定ページ確認");
  overlay.innerHTML = `<style>${ZIWEI_DRAFT_CSS}</style><header class="nzw-controls"><button type="button" data-zw-close>閉じる</button><label>確認するページ<select data-zw-page>${draft.pages.map(page => `<option value="${figureEscape(page.pageDefinitionId)}">${figureEscape(page.title)}</option>`).join("")}</select></label><label>レイアウト<select data-zw-layout><option value="standard">スタンダード</option><option value="magazine">マガジン</option></select></label>${editable ? '<label><input type="checkbox" data-zw-edit>本文を編集する</label><button type="button" data-zw-save>編集を下書き保存</button>' : '<p>完成時に保存した内容</p><button type="button" data-zw-print>確認用PDFを保存</button>'}<p role="status" data-zw-status></p></header><div data-zw-content></div>`;
  const field = key => overlay.querySelector(`[data-zw-${key}]`), content = field("content");
  if (!editable) field("print").onclick = () => printCompletedReport(
    draft, renderZiweiDraftPage, ZIWEI_DRAFT_CSS, field("layout").value, field("status"),
  );
  field("layout").value = layout === "magazine" ? "magazine" : "standard";
  let edits = structuredClone(reading.ziweiTextEdits || {}), comments = structuredClone(reading.ziweiPageComments || {}), saving = false;
  let expectedWriting = JSON.stringify([edits, comments]);
  const update = () => {
    const current = api?.getReadingSnapshot?.();
    if (!editable || current?.id !== reading.id || current.divination !== "zi-wei-dou-shu") { field("status").textContent = "鑑定が切り替わりました。画面を開き直してください。"; return false; }
    if (JSON.stringify(current.ziweiInput) !== JSON.stringify(reading.ziweiInput)
      || JSON.stringify([current.ziweiTextEdits || {}, current.ziweiPageComments || {}]) !== expectedWriting) { field("status").textContent = "別の入力・編集が更新されています。内容を保持したまま確認画面を開き直してください。"; return false; }
    const result = api.updateZiweiReading({ edits, comments })?.ok === true;
    if (result) expectedWriting = JSON.stringify([edits, comments]);
    return result;
  };
  const render = () => {
    content.innerHTML = renderZiweiDraftPage(draft, field("page").value, { layout: field("layout").value, editing: editable && field("edit").checked });
    content.querySelectorAll("[data-ziwei-segment]").forEach(element => element.oninput = () => {
      const segment = draft.pages.flatMap(page => page.frames.flatMap(frame => frame.segments)).find(item => item.segmentId === element.dataset.ziweiSegment);
      if (!segment) return;
      const next = element.value; if (next.length > 10000) { field("status").textContent = "本文は1枠10000文字以内にしてください。"; return; }
      edits[segment.segmentId] = next; if (update()) { segment.text = next; field("status").textContent = "編集内容は未保存です。"; }
    });
    content.querySelectorAll("[data-ziwei-restore]").forEach(element => element.onclick = () => {
      const segment = draft.pages.flatMap(page => page.frames.flatMap(frame => frame.segments)).find(item => item.segmentId === element.dataset.ziweiRestore);
      if (!segment) return;
      delete edits[segment.segmentId]; if (update()) { segment.text = segment.originalText; render(); field("status").textContent = "作成時の原文へ戻しました。変更は未保存です。"; }
    });
    const comment = content.querySelector("[data-ziwei-comment]");
    if (comment) comment.oninput = () => {
      const page = draft.pages.find(item => item.pageDefinitionId === field("page").value);
      if (comment.value.length > 10000) { field("status").textContent = "コメントは10000文字以内にしてください。"; return; }
      comments[page.pageDefinitionId] = comment.value; if (update()) { page.comment = comment.value; field("status").textContent = "コメントは未保存です。"; }
    };
  };
  const close = () => { overlay.remove(); document.removeEventListener("keydown", keydown, true); numeriaZiweiPreviewClose = null; if (returnFocus?.isConnected) returnFocus.focus(); };
  const keydown = event => {
    if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); close(); }
    if (event.key === "Tab") {
      const items = ziweiFocusableElements(overlay);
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
  field("close").focus(); numeriaZiweiPreviewClose = close;
}

function mountZiweiInputForm(container) {
  const api = window.NumeriaNavigation, snapshot = api?.getReadingSnapshot?.();
  if (!container || snapshot?.divination !== "zi-wei-dou-shu") return;
  const prior = snapshot.ziweiInput || {}, e = figureEscape;
  const personFields = (prefix, label, person = {}) => {
    const clock = person.birthClock || {};
    return `<fieldset><legend>${label}</legend><label>生年月日<input type="date" data-zw-${prefix}-date value="${e(clock.date)}"></label><label>出生時刻（不明は空欄）<input type="time" step="1" data-zw-${prefix}-time value="${e(clock.time)}"></label><label>重複時刻の時差<select data-zw-${prefix}-offset><option value="">自動判定</option><option value="540">標準時 UTC+09:00</option><option value="600">夏時間 UTC+10:00</option></select></label><label>計算用性別区分<select data-zw-${prefix}-sex><option value="">未指定</option><option value="male">男性区分</option><option value="female">女性区分</option></select></label><label><input type="checkbox" data-zw-${prefix}-confirm ${clock.zoneConfirmed ? "checked" : ""}>日本国内の出生時計と確認した</label></fieldset>`;
  };
  container.classList.add("nzw-form");
  container.innerHTML = `<style>${ZIWEI_DRAFT_CSS}</style><h3>紫微斗数の計算入力</h3><p>日本の出生時計を入力してください。夏時間は出生当時の制度から判定し、真太陽時への補正は行いません。時刻不明でも途中保存できますが、仮の命盤は作りません。</p>${personFields("a", "本人", prior.subject)}<label>固定する鑑定基準日<input type="date" data-zw-reference value="${e(prior.referenceDate)}" ${prior.referenceDate && window.NumeriaDraftVersions?.has?.(snapshot.id) ? "readonly" : ""}></label><label><input type="checkbox" data-zw-partner ${prior.includePartner ? "checked" : ""}>相手の命盤も比較する</label>${personFields("b", "相手", prior.partner)}<label>家族の関係<select data-zw-family><option value="">未指定</option><option value="parent-child">親子</option><option value="partners">夫婦・パートナー</option><option value="other-family">その他の家族</option></select></label><label>親子の向き<select data-zw-direction><option value="">未指定</option><option value="a-parent">本人が親</option><option value="b-parent">相手が親</option></select></label><fieldset><legend>比較する項目（選んだ項目だけを使用）</legend>${[["soul-position","命宮位置"],["body-position","身宮位置"],...Object.entries(ZIWEI_PALACE_LABELS).map(([key,value])=>[key,`${value.ja}の主星`])].map(([key,label])=>`<label><input type="checkbox" data-zw-comparison value="${key}" ${(prior.selectedComparisonKeys||[]).includes(key)?"checked":""}>${e(label)}</label>`).join("")}</fieldset><fieldset><legend>詳しく確認する人生領域</legend>${Object.entries(ZIWEI_PALACE_LABELS).map(([key, value]) => `<label><input type="checkbox" data-zw-palace value="${key}" ${(prior.selectedPalaceKeys || []).includes(key) ? "checked" : ""}>${e(value.ja)}</label>`).join("")}</fieldset><button type="button" data-zw-save>入力を反映して下書きを保存</button><button type="button" data-zw-preview>保存内容のページを確認</button><p role="status" class="nzw-status" data-zw-status></p>`;
  const field = key => container.querySelector(`[data-zw-${key}]`);
  field("family").value = prior.familyContext || ""; field("direction").value = prior.parentDirection || "";
  for (const [prefix, person] of [["a", prior.subject], ["b", prior.partner]]) {
    field(`${prefix}-offset`).value = person?.birthClock?.offsetChoiceMinutes == null ? "" : String(person.birthClock.offsetChoiceMinutes);
    field(`${prefix}-sex`).value = person?.calculationSex || "";
    for (const key of ["date", "time", "offset"]) field(`${prefix}-${key}`).oninput = () => { field(`${prefix}-confirm`).checked = false; if (key !== "offset") field(`${prefix}-offset`).value = ""; };
  }
  let busy = false, boundId = snapshot.id;
  field("reference").onfocus = () => { if (prior.referenceDate && window.NumeriaDraftVersions?.has?.(boundId)) field("reference").readOnly = true; };
  const current = () => {
    const value = api.getReadingSnapshot?.();
    return container.isConnected && value?.divination === "zi-wei-dou-shu" && value.id === boundId && value.selectedCustomerId === snapshot.selectedCustomerId ? value : null;
  };
  const person = prefix => ({ birthClock: { date: field(`${prefix}-date`).value, time: field(`${prefix}-time`).value || null,
    countryCode: "JP", zoneId: "Asia/Tokyo", zoneConfirmed: field(`${prefix}-confirm`).checked,
    offsetChoiceMinutes: field(`${prefix}-offset`).value ? Number(field(`${prefix}-offset`).value) : null }, calculationSex: field(`${prefix}-sex`).value });
  field("save").onclick = async () => {
    if (busy) return;
    if (!current()) { field("status").textContent = "鑑定が切り替わりました。入力画面を開き直してください。"; return; }
    const input = { methodKey: "zi-wei-dou-shu", subject: person("a"), referenceDate: field("reference").value,
      includePartner: field("partner").checked, partner: field("partner").checked ? person("b") : null,
      familyContext: field("family").value, parentDirection: field("direction").value,
      selectedComparisonKeys: [...container.querySelectorAll("[data-zw-comparison]:checked")].map(item => item.value),
      selectedPalaceKeys: [...container.querySelectorAll("[data-zw-palace]:checked")].map(item => item.value) };
    if (!api.updateZiweiReading?.({ input })?.ok) return;
    busy = true; const controls = [...container.querySelectorAll("input,select,button")]; controls.forEach(item => item.disabled = true); field("save").disabled = true; field("status").textContent = "保存処理中です。";
    try {
      await api.saveReadingDraft();
      const after = api.getReadingSnapshot?.();
      if (!container.isConnected || after?.divination !== "zi-wei-dou-shu" || after.selectedCustomerId !== snapshot.selectedCustomerId || !after.id) throw Error("SESSION_CHANGED");
      const response = await window.NumeriaAuthenticatedFetch(`/api/appraisals/${encodeURIComponent(after.id)}`), body = await response.json();
      if (!container.isConnected || api.getReadingSnapshot?.()?.id !== after.id || !response.ok || body.session?.id !== after.id || JSON.stringify(body.session.snapshot?.ziweiInput) !== JSON.stringify(input)) throw Error("SAVE_NOT_ACKNOWLEDGED");
      boundId = after.id; field("reference").readOnly = true; field("status").textContent = "入力と計算結果を下書き保存しました。";
    } catch { field("status").textContent = "保存を確認できませんでした。入力を保持しています。画面の保存状態を確認して再試行してください。"; }
    finally { busy = false; controls.forEach(item => item.disabled = false); field("save").disabled = false; }
  };
  field("preview").onclick = async () => {
    if (busy) return;
    const value = current();
    if (!value?.id) { field("status").textContent = "先に入力を下書き保存してください。"; return; }
    busy = true; field("preview").disabled = true;
    try {
      const response = await window.NumeriaAuthenticatedFetch(`/api/appraisals/${encodeURIComponent(value.id)}`), body = await response.json();
      const saved = body.session?.snapshot;
      if (!response.ok || saved?.id !== value.id || !current()) throw Error("SESSION_UNAVAILABLE");
      let draft = saved.completedReadingReport?.content?.registeredDraft;
      let previewReading = saved;
      if (!draft) {
        const live = current();
        if (!live || JSON.stringify(live.ziweiInput) !== JSON.stringify(saved.ziweiInput)) { field("status").textContent = "未保存の出生入力があります。保存してからページを確認してください。"; return; }
        previewReading = { ...saved, ziweiTextEdits: structuredClone(live.ziweiTextEdits || {}), ziweiPageComments: structuredClone(live.ziweiPageComments || {}) };
        const result = await window.NumeriaAuthenticatedFetch("/api/ziwei/page-draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ snapshot: { id: saved.id, divination: saved.divination, ziweiInput: previewReading.ziweiInput, ziweiTextEdits: previewReading.ziweiTextEdits, ziweiPageComments: previewReading.ziweiPageComments } }) });
        const data = await result.json(); if (!result.ok) throw Error("PREVIEW_UNAVAILABLE"); draft = data.draft;
        const latest = current();
        if (!latest || JSON.stringify([latest.ziweiInput, latest.ziweiTextEdits || {}, latest.ziweiPageComments || {}]) !== JSON.stringify([previewReading.ziweiInput, previewReading.ziweiTextEdits, previewReading.ziweiPageComments])) throw Error("INPUT_CHANGED");
      }
      if (!current() || draft?.sessionId !== value.id) throw Error("SESSION_CHANGED");
      openZiweiDraftPreview(draft, previewReading, { editable: body.sessionState !== "completed", layout: window.NumeriaReportTemplate?.read?.().layoutId });
    } catch { field("status").textContent = "保存内容を取得できませんでした。入力を保持しています。"; }
    finally { busy = false; field("preview").disabled = false; }
  };
}
