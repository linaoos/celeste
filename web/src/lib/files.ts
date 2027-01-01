const textExt = /\.(txt|md|csv|json|ts|tsx|js|jsx|py|css|html|xml|yml|yaml|log|svg)$/i;

export function isTextFile(file: File) {
  return file.type.startsWith("text/") || file.type === "application/json" || textExt.test(file.name);
}

export function isPdf(file: File) {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

export async function readAttachmentText(file: File) {
  if (isTextFile(file)) return (await file.text()).slice(0, 12000);
  if (!isPdf(file)) return "";
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages = Math.min(doc.numPages, 12);
  const chunks: string[] = [];
  for (let pageNumber = 1; pageNumber <= pages; pageNumber++) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const line = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .trim();
    if (line) chunks.push(line);
  }
  return chunks.join("\n").slice(0, 12000);
}

export function chatTitleFrom(text: string, fallback: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  return clean.length > 42 ? `${clean.slice(0, 42).trim()}…` : clean;
}
