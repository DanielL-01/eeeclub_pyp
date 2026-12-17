"use client";

// Moved unchanged from app/admin/upload/page.tsx.

/** DPI to render each page at. 150 DPI is comfortably readable for exam papers. */
const RENDER_SCALE = 150 / 72; // ≈ 2.08×
/** JPEG quality for compressed pages (0–1). */
const JPEG_QUALITY = 0.75;

// ── PDF compressor ────────────────────────────────────────────────────────────
/**
 * Re-render each PDF page to a canvas at 150 DPI, encode as JPEG 75%, and
 * reassemble into a new PDF using pdf-lib. This is lossy (text becomes raster)
 * but typically reduces scanned exam papers by 70–90%.
 *
 * Both pdfjs-dist and pdf-lib are lazy-imported so they don't bloat the
 * initial page load.
 */
export async function compressPDF(
  file: File,
  onProgress: (msg: string) => void,
): Promise<File> {
  const [pdfjsLib, { PDFDocument }] = await Promise.all([
    // Legacy build: includes polyfills (e.g. Iterator helpers) for Safari < 18.4 / older iOS.
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdf-lib"),
  ]);

  // Worker is served from Next.js /public (copied during postinstall).
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const srcDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const numPages = srcDoc.numPages;
  const destDoc = await PDFDocument.create();

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    onProgress(`Compressing… page ${pageNum} / ${numPages}`);
    // Yield to the browser so the status text actually renders.
    await new Promise<void>((r) => setTimeout(r, 0));

    const page = await srcDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: RENDER_SCALE });
    const w = Math.floor(viewport.width);
    const h = Math.floor(viewport.height);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;

    // pdfjs-dist v6: pass the canvas element directly (canvasContext is legacy).
    await page.render({ canvas, viewport }).promise;

    // Encode the rendered page as JPEG.
    const jpegBytes = await new Promise<Uint8Array>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error("Canvas.toBlob returned null"));
          blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
        },
        "image/jpeg",
        JPEG_QUALITY,
      );
    });

    // Release the canvas pixel buffer before the next page.
    canvas.width = 1;
    canvas.height = 1;

    const img = await destDoc.embedJpg(jpegBytes);
    const destPage = destDoc.addPage([w, h]);
    destPage.drawImage(img, { x: 0, y: 0, width: w, height: h });
  }

  onProgress("Finalizing compressed PDF…");
  const compressedBytes = await destDoc.save();
  return new File([compressedBytes], file.name, { type: "application/pdf" });
}
