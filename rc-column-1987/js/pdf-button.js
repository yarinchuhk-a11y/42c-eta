/** Attach the PDF button without loading the shared sheet code until it is clicked. */
export function bindPdfDownload(buildSheet) {
  const button = document.querySelector("#download-pdf");
  const markInput = document.querySelector("#member-mark");
  if (!button) return;
  const label = button.textContent;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const mark = markInput ? markInput.value.trim() : "";
      const { downloadSheet } = await import("../../calc-pdf/download.js");
      await downloadSheet(await buildSheet(mark));
    } catch (error) {
      console.error(error);
      button.textContent = "PDF could not be prepared";
      window.setTimeout(() => {
        button.textContent = label;
      }, 2500);
    } finally {
      button.disabled = false;
    }
  });
}
