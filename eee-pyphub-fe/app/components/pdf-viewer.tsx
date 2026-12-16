"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PDFDocumentProxy } from "pdfjs-dist";

interface PDFViewerProps {
  url: string;
  /** Used as the downloaded file's name. */
  filename?: string;
  /** Shown centered in the toolbar (e.g. "IE2104 Final — Sem 2 2023/2024"). */
  title?: string;
  className?: string;
}

export function PDFViewer({ url, filename = "paper.pdf", title, className }: PDFViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.5);
  const [fitScale, setFitScale] = useState(1.5);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [downloading, setDownloading] = useState(false);

  // ── Load PDF ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!url) return;
    setStatus("loading");
    setPdf(null);
    setNumPages(0);
    let cancelled = false;

    (async () => {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const doc = await pdfjsLib.getDocument({ url }).promise;
        if (cancelled) return;

        // Fit-to-width: measure page 1 at scale=1, then scale to container width.
        const page1 = await doc.getPage(1);
        const naturalW = page1.getViewport({ scale: 1 }).width;
        const containerW = (containerRef.current?.clientWidth ?? 800) - 48;
        const fit = Math.max(0.25, containerW / naturalW);

        if (cancelled) return;
        setFitScale(fit);
        setScale(fit);
        setPdf(doc);
        setNumPages(doc.numPages);
        setStatus("ready");
      } catch (e) {
        if (!cancelled) {
          setErrorMsg(String(e));
          setStatus("error");
        }
      }
    })();

    return () => { cancelled = true; };
  }, [url]);

  // ── Pinch-to-zoom (Mac trackpad: wheel + ctrlKey) ───────────────────────────
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey) return;       // only intercept pinch, not regular scroll
      e.preventDefault();           // block browser's native page zoom
      // deltaY < 0 → pinch open (zoom in); deltaY > 0 → pinch close (zoom out)
      setScale((s) =>
        +(Math.max(0.25, Math.min(4, s - e.deltaY * 0.005)).toFixed(3)),
      );
    }

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // ── Button zoom ─────────────────────────────────────────────────────────────
  function adjustZoom(delta: number) {
    setScale((s) => +(Math.max(0.25, Math.min(4, s + delta)).toFixed(2)));
  }

  // Zoom % relative to fit-to-width (100 = fills the pane).
  const zoomPct = fitScale > 0 ? Math.round((scale / fitScale) * 100) : Math.round(scale * 100);

  // ── Download ────────────────────────────────────────────────────────────────
  async function handleDownload() {
    if (!url || downloading) return;
    setDownloading(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objUrl);
    } catch (e) {
      console.error("Download failed:", e);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className={cn("flex h-full flex-col", className)}>

      {/* ── Toolbar — 3-column grid so title stays truly centered ─────── */}
      <div className="grid shrink-0 grid-cols-3 items-center border-b bg-background px-3 py-1.5">

        {/* Left: zoom controls */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => adjustZoom(-0.15)}
            disabled={scale <= 0.25}
            className="flex h-7 w-7 items-center justify-center rounded transition-colors hover:bg-muted disabled:opacity-30"
            title="Zoom out (or pinch on trackpad)"
          >
            <ZoomOut size={14} />
          </button>

          <button
            onClick={() => setScale(fitScale)}
            className="min-w-[3rem] rounded px-1.5 py-0.5 text-center text-xs tabular-nums transition-colors hover:bg-muted"
            title="Reset to fit width"
          >
            {zoomPct}%
          </button>

          <button
            onClick={() => adjustZoom(0.15)}
            disabled={scale >= 4}
            className="flex h-7 w-7 items-center justify-center rounded transition-colors hover:bg-muted disabled:opacity-30"
            title="Zoom in (or pinch on trackpad)"
          >
            <ZoomIn size={14} />
          </button>
        </div>

        {/* Center: paper title */}
        <div className="flex items-center justify-center overflow-hidden px-2">
          {title ? (
            <span className="truncate text-xs font-medium" title={title}>{title}</span>
          ) : null}
        </div>

        {/* Right: page count + download */}
        <div className="flex items-center justify-end gap-3">
          {status === "ready" && (
            <span className="text-xs text-muted-foreground">
              {numPages} page{numPages !== 1 ? "s" : ""}
            </span>
          )}

          <button
            onClick={handleDownload}
            disabled={downloading || !url}
            className="flex h-7 w-7 items-center justify-center rounded transition-colors hover:bg-muted disabled:opacity-30"
            title={downloading ? "Downloading…" : "Download PDF"}
          >
            <Download size={14} className={downloading ? "animate-pulse" : ""} />
          </button>
        </div>
      </div>

      {/* ── Page area ──────────────────────────────────────────────────── */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto px-6 py-6"
        style={{ background: "oklch(0.92 0 0)" }}
      >
        {status === "loading" && (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Loading…
          </div>
        )}
        {status === "error" && (
          <div className="flex h-full items-center justify-center text-sm text-destructive">
            {errorMsg}
          </div>
        )}
        {status === "ready" && pdf && (
          <div className="flex flex-col items-center gap-3">
            {Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
              <PageCanvas key={n} pdf={pdf} pageNum={n} scale={scale} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Per-page canvas ───────────────────────────────────────────────────────────
function PageCanvas({
  pdf,
  pageNum,
  scale,
}: {
  pdf: PDFDocumentProxy;
  pageNum: number;
  scale: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    (async () => {
      try {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        if (cancelled) return;
        await page.render({ canvas, viewport }).promise;
      } catch {
        // Silently ignore errors from cancelled/superseded renders.
      }
    })();

    return () => { cancelled = true; };
  }, [pdf, pageNum, scale]);

  return (
    <canvas
      ref={canvasRef}
      className="rounded-sm shadow-md"
      style={{ background: "#fff", display: "block" }}
    />
  );
}
