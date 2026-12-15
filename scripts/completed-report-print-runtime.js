// Print the same saved page markup used by the read-only viewer.
function printCompletedReport(draft, renderPage, css, layout, status, popup) {
  const pages = draft.pages.map(page =>
    '<div class="completed-print-page">' +
    renderPage(draft, page.pageDefinitionId, { layout, editing: false }) +
    '</div>').join("");
  return printCompletedMarkup(pages, css, message => { status.textContent = message; }, popup);
}

async function printCompletedMarkup(pages, css, setStatus, popup = window.open("about:blank", "_blank")) {
  if (!popup) {
    setStatus("ポップアップを許可してから、もう一度お試しください。");
    return;
  }
  popup.opener = null;
  try {
    await printCompletedDocument(popup, `<!doctype html><html lang="ja"><meta charset="utf-8"><base href="${window.location.origin}/"><title>完成鑑定・確認用</title><style>
            @page { size: A4; margin: 12mm; }
      body { margin: 0; color: #302439; font: 15px/1.7 system-ui, sans-serif; }
      .completed-print-page > article { width: 100%; min-height: 0; padding: 0; margin: 0; box-shadow: none; }
      .completed-print-page + .completed-print-page { break-before: page; }
      .completed-print-page figure { break-inside: avoid; }
      .completed-print-page img, .completed-print-page svg { max-width: 100%; }
      ${css}
      @media print {
        body { print-color-adjust: exact; }
        .completed-print-page h2, .completed-print-page h3,
        .completed-print-page figcaption { break-after: avoid; }
        /* A chart and its position table can span multiple pages. Keep the
           wheel intact without pushing the entire figure off the first page. */
        .completed-print-page figure[data-figure-type="FIG-ASTRO"],
        .completed-print-page figure[data-figure-type="FIG-TIME"] { break-inside: auto; }
        .completed-print-page figure svg { break-inside: avoid; }
      }
      </style><body>${pages}</body></html>`);
  } catch {
    popup.close();
    setStatus("鑑定ページの読み込みに失敗しました。もう一度お試しください。");
  }
}

async function printCompletedDocument(popup, markup) {
  if (popup.closed) return;
  const doc = popup.document;
  doc.open();
  doc.write(markup);
  doc.close();
  await Promise.all([
    doc.fonts.ready,
    ...Array.from(doc.images, image => image.decode()),
  ]);
  if (!popup.closed) popup.print();
}
