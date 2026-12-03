// Print the same saved page markup used by the read-only viewer.
async function printCompletedReport(draft, renderPage, css, layout, status) {
  const popup = window.open("about:blank", "_blank");
  if (!popup) {
    status.textContent = "ポップアップを許可してから、もう一度お試しください。";
    return;
  }
  popup.opener = null;
  try {
    const pages = draft.pages.map(page =>
      '<div class="completed-print-page">' +
      renderPage(draft, page.pageDefinitionId, { layout, editing: false }) +
      '</div>').join("");
    const doc = popup.document;
    doc.open();
    doc.write(`<!doctype html><html lang="ja"><meta charset="utf-8"><base href="${window.location.origin}/"><title>完成鑑定・確認用</title><style>
      ${css}
      @page { size: A4; margin: 12mm; }
      body { margin: 0; color: #302439; font: 15px/1.7 system-ui, sans-serif; }
      .completed-print-page > article { width: 100%; padding: 0; margin: 0; }
      .completed-print-page + .completed-print-page { break-before: page; }
      .completed-print-page figure { break-inside: avoid; }
      .completed-print-page img, .completed-print-page svg { max-width: 100%; }
      @media print { body { print-color-adjust: exact; } }
      </style><body>${pages}</body></html>`);
    doc.close();
    await Promise.all([
      doc.fonts.ready,
      ...Array.from(doc.images, image => image.decode()),
    ]);
    if (!popup.closed) popup.print();
  } catch {
    popup.close();
    status.textContent = "鑑定ページの読み込みに失敗しました。もう一度お試しください。";
  }
}
