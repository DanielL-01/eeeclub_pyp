"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { downloadFromUrl } from "@/lib/papers";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

const MIN_SCALE = 0.25;
const MAX_SCALE = 4;
const clamp = (s: number) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));

export interface PdfController {
  status: "loading" | "ready" | "error";
  error: string;
  pdf: PDFDocumentProxy | null;
  numPages: number;
  /** 1-based page currently most visible in the scroll area. */
  currentPage: number;
  scale: number;
  /** Zoom relative to fit-to-width (100 = fills the pane). */
  zoomPct: number;
  zoomIn: () => void;
  zoomOut: () => void;
  fitWidth: () => void;
  canZoomIn: boolean;
  canZoomOut: boolean;
  download: () => Promise<void>;
  downloading: boolean;
  retry: () => void;
  /** Attach to the scrolling page container (also used to measure fit width). */
  containerRef: React.RefObject<HTMLDivElement | null>;
  setCurrentPage: (n: number) => void;
}

/**
 * Loads a PDF and owns zoom / fit / page-tracking / download state, so each
 * layout (desktop sub-bar, phone floating bar) can render its own controls.
 */
export function usePdf(url: string | null, filename: string): PdfController {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const [naturalWidth, setNaturalWidth] = useState(0);
  const [status, setStatus] = useState<PdfController["status"]>("loading");
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [attempt, setAttempt] = useState(0);

  /** Width available for a page inside the scroll container, minus its padding. */
  const measureFit = useCallback((natural: number) => {
    const el = containerRef.current;
    if (!el || natural <= 0) return 1;
    const cs = getComputedStyle(el);
    const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return clamp(Math.max(200, inner) / natural);
  }, []);

  // ── Load ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    setStatus("loading");
    setPdf(null);
    setNumPages(0);
    setCurrentPage(1);

    (async () => {
      try {
        // Legacy build: includes polyfills (e.g. Iterator helpers) for Safari < 18.4 / older iOS.
        const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const doc = await pdfjsLib.getDocument({ url }).promise;
        if (cancelled) return;
        const page1 = await doc.getPage(1);
        const natural = page1.getViewport({ scale: 1 }).width;
        if (cancelled) return;
        const fit = measureFit(natural);
        setNaturalWidth(natural);
        setFitScale(fit);
        setScale(fit);
        setPdf(doc);
        setNumPages(doc.numPages);
        setStatus("ready");
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setStatus("error");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [url, attempt, measureFit]);

  // ── Re-fit when the pane resizes (window resize, discussion panel toggled) ──
  // Only follows the new width if the reader hasn't zoomed away from "fit".
  const scaleRef = useRef(scale);
  const fitRef = useRef(fitScale);
  useEffect(() => {
    scaleRef.current = scale;
    fitRef.current = fitScale;
  }, [scale, fitScale]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !naturalWidth) return;
    const ro = new ResizeObserver(() => {
      const fit = measureFit(naturalWidth);
      if (Math.abs(fitRef.current - fit) < 0.005) return;
      const followingFit = Math.abs(scaleRef.current - fitRef.current) < 0.001;
      fitRef.current = fit;
      setFitScale(fit);
      if (followingFit) setScale(fit);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [naturalWidth, measureFit, status]);

  // ── Pinch-to-zoom on a trackpad (wheel + ctrlKey) ───────────────────────────
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey) return; // regular scroll passes through
      e.preventDefault(); // block the browser's own page zoom
      setScale((s) => +clamp(s - e.deltaY * 0.005).toFixed(3));
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [status]);

  const zoomIn = useCallback(() => setScale((s) => +clamp(s + 0.15).toFixed(2)), []);
  const zoomOut = useCallback(() => setScale((s) => +clamp(s - 0.15).toFixed(2)), []);
  const fitWidth = useCallback(() => {
    const fit = measureFit(naturalWidth);
    setFitScale(fit);
    setScale(fit);
  }, [measureFit, naturalWidth]);

  const download = useCallback(async () => {
    if (!url || downloading) return;
    setDownloading(true);
    try {
      await downloadFromUrl(url, filename);
    } catch (e) {
      console.error("Download failed:", e);
    } finally {
      setDownloading(false);
    }
  }, [url, filename, downloading]);

  return {
    status,
    error,
    pdf,
    numPages,
    currentPage,
    scale,
    zoomPct: fitScale > 0 ? Math.round((scale / fitScale) * 100) : Math.round(scale * 100),
    zoomIn,
    zoomOut,
    fitWidth,
    canZoomIn: scale < MAX_SCALE,
    canZoomOut: scale > MIN_SCALE,
    download,
    downloading,
    retry: () => setAttempt((a) => a + 1),
    containerRef,
    setCurrentPage,
  };
}

/** The scrolling page area. Pages stay white in both themes. */
export function PdfPages({
  ctl,
  className,
  errorAction,
}: {
  ctl: PdfController;
  className?: string;
  errorAction?: React.ReactNode;
}) {
  const { pdf, numPages, scale, status, containerRef, setCurrentPage } = ctl;

  // Track the page with the largest visible area.
  const ratios = useRef(new Map<number, number>());
  useEffect(() => {
    const root = containerRef.current;
    if (!root || status !== "ready") return;
    ratios.current.clear();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const n = Number((e.target as HTMLElement).dataset.page);
          ratios.current.set(n, e.isIntersecting ? e.intersectionRatio : 0);
        }
        let best = 1;
        let bestRatio = -1;
        ratios.current.forEach((r, n) => {
          if (r > bestRatio) {
            best = n;
            bestRatio = r;
          }
        });
        setCurrentPage(best);
      },
      { root, threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] },
    );
    root.querySelectorAll<HTMLElement>("[data-page]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [containerRef, status, numPages, setCurrentPage]);

  return (
    <div
      ref={containerRef}
      className={cn("flex-1 overflow-auto bg-paper-bg p-3 md:p-8", className)}
    >
      {status === "loading" && (
        <div className="mx-auto flex max-w-3xl flex-col gap-4" aria-label="Loading paper" role="status">
          <Skeleton className="aspect-[1/1.414] w-full rounded-[4px] bg-card" />
          <Skeleton className="aspect-[1/1.414] w-full rounded-[4px] bg-card" />
        </div>
      )}
      {status === "error" && (
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-destructive/40 bg-destructive-soft p-5 text-center">
          <p className="text-[15px] font-bold text-heading">This paper couldn&apos;t be opened</p>
          <p className="mt-1 break-words text-sm text-muted-foreground">{ctl.error}</p>
          {errorAction && <div className="mt-4">{errorAction}</div>}
        </div>
      )}
      {status === "ready" && pdf && (
        <div className="flex w-max min-w-full flex-col items-center gap-4">
          {Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
            <PageCanvas key={n} pdf={pdf} pageNum={n} scale={scale} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── One page. Rendered at devicePixelRatio so text stays sharp on retina. ─────
function PageCanvas({ pdf, pageNum, scale }: { pdf: PDFDocumentProxy; pageNum: number; scale: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;

    (async () => {
      try {
        const page = await pdf.getPage(pageNum);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        setSize({ w: viewport.width, h: viewport.height });
        task = page.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        await task.promise;
      } catch {
        // Superseded/cancelled renders throw; safe to ignore.
      }
    })();

    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, pageNum, scale]);

  return (
    <canvas
      ref={canvasRef}
      data-page={pageNum}
      aria-label={`Page ${pageNum}`}
      className="block rounded-[4px] bg-white shadow-[0_2px_6px_rgba(12,30,60,0.08),0_12px_32px_-12px_rgba(12,30,60,0.25)]"
      style={size ? { width: size.w, height: size.h } : { width: "100%", aspectRatio: "1 / 1.414" }}
    />
  );
}
