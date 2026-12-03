let numeriaTarotPreviewClose = null;
function tarotFocusableElements(root) {
  return [...root.querySelectorAll("button,input,select,textarea,summary,a[href]")].filter(item => !item.disabled && item.getClientRects().length > 0);
}

function openTarotDraftPreview(draft, reading, api, { editable = true, layout = "standard" } = {}) {
  numeriaTarotPreviewClose?.();
  const returnFocus = document.activeElement;
  const overlay = document.createElement("section");
  overlay.className = "ntr-preview";
  overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); overlay.setAttribute("aria-label", "タロットの鑑定ページ確認");
  overlay.innerHTML = `<style>${TAROT_DRAFT_CSS}</style><header class="ntr-controls"><button type="button" data-tr-close>閉じる</button><label>確認するページ<select data-tr-page>${draft.pages.map(page => `<option value="${figureEscape(page.pageDefinitionId)}">${figureEscape(page.title)}</option>`).join("")}</select></label><label>レイアウト<select data-tr-layout><option value="standard">スタンダード</option><option value="magazine">マガジン</option></select></label>${editable ? '<label><input type="checkbox" data-tr-edit>本文を編集する</label><button type="button" data-tr-save>編集を下書き保存</button><button type="button" data-tr-complete>この内容で完成保存</button>' : '<p>完成時に保存した内容</p><button type="button" data-tr-print>確認用PDFを保存</button>'}<p role="status" data-tr-status></p></header><div data-tr-content></div>`;
  const field = key => overlay.querySelector(`[data-tr-${key}]`), content = field("content");
  if (!editable) field("print").onclick = () => printCompletedReport(
    draft, renderTarotDraftPage, TAROT_DRAFT_CSS, field("layout").value, field("status"),
  );
  field("layout").value = layout === "magazine" ? "magazine" : "standard";
  let edits = structuredClone(reading.tarotEditor?.textEdits || {}), comments = structuredClone(reading.tarotEditor?.pageComments || {}), saving = false, completing = false;
  let expectedWriting = JSON.stringify([edits, comments]);
  const update = () => {
    const current = api?.getReadingSnapshot?.();
    if (!editable || current?.id !== reading.id || current.divination !== "tarot") { field("status").textContent = "鑑定が切り替わりました。画面を開き直してください。"; return false; }
    if (tarotPreviewSource(current) !== tarotPreviewSource(reading)
      || JSON.stringify([current.tarotEditor?.textEdits || {}, current.tarotEditor?.pageComments || {}]) !== expectedWriting) { field("status").textContent = "別の入力・編集が更新されています。内容を保持したまま確認画面を開き直してください。"; return false; }
    const result = api.updateTarotReading({ edits, comments })?.ok === true;
    if (result) expectedWriting = JSON.stringify([edits, comments]);
    return result;
  };
  const render = () => {
    content.innerHTML = renderTarotDraftPage(draft, field("page").value, { layout: field("layout").value, editing: editable && field("edit").checked });
    content.querySelectorAll("[data-tarot-segment]").forEach(element => element.oninput = () => {
      const segment = draft.pages.flatMap(page => page.frames.flatMap(frame => frame.segments)).find(item => item.segmentId === element.dataset.tarotSegment);
      if (!segment) return;
      const next = element.value; if (next.length > 10000) { field("status").textContent = "本文は1枠10000文字以内にしてください。"; return; }
      edits[segment.segmentId] = next; if (update()) { segment.text = next; field("status").textContent = "編集内容は未保存です。"; }
    });
    content.querySelectorAll("[data-tarot-restore]").forEach(element => element.onclick = () => {
      const segment = draft.pages.flatMap(page => page.frames.flatMap(frame => frame.segments)).find(item => item.segmentId === element.dataset.tarotRestore);
      if (!segment) return;
      delete edits[segment.segmentId]; if (update()) { segment.text = segment.originalText; render(); field("status").textContent = "作成時の原文へ戻しました。変更は未保存です。"; }
    });
    const comment = content.querySelector("[data-tarot-comment]");
    if (comment) comment.oninput = () => {
      const page = draft.pages.find(item => item.pageDefinitionId === field("page").value);
      if (comment.value.length > 10000) { field("status").textContent = "コメントは10000文字以内にしてください。"; return; }
      comments[page.pageDefinitionId] = comment.value; if (update()) { page.comment = comment.value; field("status").textContent = "コメントは未保存です。"; }
    };
  };
  const close = () => { overlay.remove(); document.removeEventListener("keydown", keydown, true); numeriaTarotPreviewClose = null; if (returnFocus?.isConnected) returnFocus.focus(); };
  const keydown = event => {
    if (event.key === "Escape" && completing) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); close(); }
    if (event.key === "Tab") {
      const items = tarotFocusableElements(overlay);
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
      try { const ok = await api.saveReadingDraft(); field("status").textContent = ok ? "下書きを保存しました。" : "保存できませんでした。入力を保持しています。"; } catch { field("status").textContent = "保存に失敗しました。入力は保持しています。"; }
      finally { saving = false; field("save").disabled = false; }
    };
  }
  if (editable) field("complete").onclick = async () => {
    if (saving || !update()) return; saving = true; completing = true; const controls = [...overlay.querySelectorAll("button,input,select,textarea")]; controls.forEach(item=>item.disabled=true);
    field("status").textContent = "完成した内容を保存しています…";
    try {
      const result = await api.completeReading();
      if (!result?.ok) { field("status").textContent = "完成保存を確認できませんでした。入力は保持しています。"; return; }
      const nextLayout=field("layout").value; close(); if (api.getReadingSnapshot?.()?.id === result.reading.id) openTarotDraftPreview(result.draft, result.reading, api, { editable: false, layout: nextLayout });
    } catch { field("status").textContent = "完成保存に失敗しました。入力は保持しています。"; }
    finally { saving = false; completing = false; controls.forEach(item=>item.disabled=false); }
  };
  document.body.append(overlay); document.addEventListener("keydown", keydown, true); render();
  if (draft.inactiveEditCount) field("status").textContent = `現在の表示へ適用していない以前の編集を${draft.inactiveEditCount}件保持しています。`;
  field("close").focus(); numeriaTarotPreviewClose = close;
}


function tarotPreviewSource(reading) {
  return JSON.stringify([tarotSelectionKey({ id: reading?.selectedCustomerId, name: reading?.name, birthday: reading?.birthday }, reading?.tarotEditor), reading?.tarotEditor?.artStyle]);
}
async function requestTarotRegisteredPreview(api, status) {
  const reading = api.getReadingSnapshot?.(); if (!reading?.id || reading.divination !== "tarot") return;
  status("保存内容を取得しています…");
  try {
    const response = await window.NumeriaAuthenticatedFetch(`/api/appraisals/${encodeURIComponent(reading.id)}`), body = await response.json();
    if (!response.ok || body.session?.id !== reading.id) throw Error("SAVE_REQUIRED");
    let draft = body.session.snapshot?.completedReadingReport?.content?.registeredDraft;
    if (body.sessionState === "completed" && !draft) { status("この鑑定は旧形式で保存されています。保存されたカード入力とメモは保持されていますが、新しい13ページの完成表示は利用できません。"); return; }
    const live = api.getReadingSnapshot?.();
    if (!live || live.id !== reading.id || tarotPreviewSource(live) !== tarotPreviewSource(reading)) throw Error("SOURCE_CHANGED");
    if (!draft) {
      const result = await window.NumeriaAuthenticatedFetch("/api/tarot/page-draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ snapshot: reading }) }), data = await result.json();
      if (!result.ok) throw Error("PREVIEW_UNAVAILABLE"); draft = data.draft;
    }
    const latest = api.getReadingSnapshot?.();
    if (!latest || latest.id !== reading.id || JSON.stringify(latest.tarotEditor) !== JSON.stringify(reading.tarotEditor) || draft?.sessionId !== reading.id) throw Error("READING_CHANGED");
    openTarotDraftPreview(draft, reading, api, { editable: body.sessionState !== "completed", layout: window.NumeriaReportTemplate?.read?.().layoutId });
    status("");
  } catch { status("保存内容を取得できませんでした。入力を保持しています。先に下書きを保存してください。"); }
}
function tarotImageForIndex(index, style) {
  if (!Number.isInteger(index) || index < 0 || index >= TAROT_CARD_IDS.length || !Object.hasOwn(TAROT_ASSETS, style || "")) return null;
  return TAROT_ASSETS[style][TAROT_CARD_IDS[index]];
}
