"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { ChevronLeft, Download, Maximize, Minus, Plus, ZoomIn, ZoomOut } from "lucide-react";
import { api } from "@/lib/api";
import { shortAY } from "@/lib/papers";
import { cn } from "@/lib/utils";
import { PdfPages, usePdf } from "@/app/components/pdf-viewer";
import { Breadcrumbs } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface MaterialMeta {
  id: string;
  title: string;
  course_code: string | null;
  course_title: string | null;
  session_title: string;
  academic_year: string | null;
}

const iconBtn =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-heading transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Viewer for crash course PDFs (same engine as the paper viewer, no discussion). */
export default function MaterialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [meta, setMeta] = useState<MaterialMeta | null>(null);
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<MaterialMeta>(`/crash-materials/${id}`)
      .then((m) => m && setMeta(m))
      .catch(() => {});
    api<{ view_url: string }>(`/crash-materials/${id}/view`)
      .then((r) => r && setViewUrl(r.view_url))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [id]);

  useEffect(() => load(), [load]);

  const safe = (meta?.title ?? "material").replace(/[^\w\- ]+/g, "-").trim() || "material";
  const ctl = usePdf(viewUrl, `${meta?.course_code ?? "crash"}_${safe}.pdf`);
  const code = meta?.course_code ?? "";
  const backHref = code ? `/course-summary/${encodeURIComponent(code)}` : "/course-summary";
  const ready = ctl.status === "ready" && !error;

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-background md:top-16">
      {/* Desktop sub-bar */}
      <div className="hidden h-14 shrink-0 items-center justify-between gap-6 border-b bg-card px-5 md:flex lg:px-8">
        <Breadcrumbs
          items={[
            { label: "Course summary", href: "/course-summary" },
            ...(code ? [{ label: code, href: backHref }] : []),
            { label: meta?.title ?? "Material" },
          ]}
        />
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={ctl.zoomOut} disabled={!ready || !ctl.canZoomOut} aria-label="Zoom out" className={iconBtn}>
            <ZoomOut className="size-[18px]" />
          </button>
          <span className="w-14 text-center font-mono text-[13px] font-semibold text-heading" aria-live="polite">
            {ctl.zoomPct}%
          </span>
          <button type="button" onClick={ctl.zoomIn} disabled={!ready || !ctl.canZoomIn} aria-label="Zoom in" className={iconBtn}>
            <ZoomIn className="size-[18px]" />
          </button>
          <button type="button" onClick={ctl.fitWidth} disabled={!ready} aria-label="Fit to width" className={iconBtn}>
            <Maximize className="size-[18px]" />
          </button>
          <span aria-hidden className="mx-2 h-6 w-px bg-border" />
          <span className="whitespace-nowrap px-1 font-mono text-[13px] text-muted-foreground">
            Page <span className="font-semibold text-heading">{ctl.numPages > 0 ? ctl.currentPage : "–"}</span> / {ctl.numPages || "–"}
          </span>
          <span aria-hidden className="mx-2 h-6 w-px bg-border" />
          <Button variant="outline" onClick={ctl.download} disabled={!ready || ctl.downloading} className="h-10">
            <Download className={cn(ctl.downloading && "animate-pulse")} />
            {ctl.downloading ? "Downloading…" : "Download"}
          </Button>
        </div>
      </div>

      {/* Phone top bar */}
      <div className="flex h-[60px] shrink-0 items-center gap-1 border-b bg-card px-2 md:hidden">
        <Link href={backHref} aria-label={code ? `Back to ${code}` : "Back"} className={cn(iconBtn, "size-11")}>
          <ChevronLeft className="size-6" />
        </Link>
        <div className="min-w-0 flex-1 px-1">
          {meta ? (
            <>
              <p className="truncate text-[15px] font-bold leading-tight text-heading">{meta.title}</p>
              <p className="mt-0.5 truncate font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                {[code, meta.academic_year ? `AY ${shortAY(meta.academic_year)}` : null, ctl.numPages ? `${ctl.numPages} pages` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </>
          ) : (
            <>
              <Skeleton className="h-4 w-44" />
              <Skeleton className="mt-1.5 h-3 w-28" />
            </>
          )}
        </div>
        <button type="button" onClick={ctl.download} disabled={!viewUrl || ctl.downloading} aria-label="Download PDF" className={cn(iconBtn, "size-11")}>
          <Download className={cn("size-5", ctl.downloading && "animate-pulse")} />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        {error ? (
          <div className="flex-1 overflow-auto bg-paper-bg p-3 md:p-8">
            <div role="alert" className="mx-auto mt-8 max-w-md rounded-2xl border border-destructive/40 bg-destructive-soft p-5 text-center">
              <p className="text-[15px] font-bold text-heading">This file couldn&apos;t be loaded</p>
              <p className="mt-1 break-words text-sm text-muted-foreground">{error}</p>
              <Button variant="outline" className="mt-4" onClick={load}>
                Try again
              </Button>
            </div>
          </div>
        ) : (
          <PdfPages
            ctl={ctl}
            className="pb-28 md:pb-8"
            errorAction={
              <Button variant="outline" onClick={ctl.retry}>
                Try again
              </Button>
            }
          />
        )}

        {/* Phone: floating zoom/page pill */}
        <div className="pointer-events-none absolute inset-x-4 bottom-6 flex justify-center md:hidden">
          <div className="pointer-events-auto flex h-[52px] items-center rounded-2xl border bg-card px-1 shadow-[0_10px_30px_-12px_rgba(12,30,60,0.35)]">
            <button type="button" onClick={ctl.zoomOut} disabled={!ready || !ctl.canZoomOut} aria-label="Zoom out" className={cn(iconBtn, "size-11")}>
              <Minus className="size-5" />
            </button>
            <button type="button" onClick={ctl.fitWidth} aria-label={`Zoom ${ctl.zoomPct}%. Tap to fit width`} className="h-11 w-12 rounded-lg font-mono text-[13px] font-semibold text-heading">
              {ctl.zoomPct}%
            </button>
            <button type="button" onClick={ctl.zoomIn} disabled={!ready || !ctl.canZoomIn} aria-label="Zoom in" className={cn(iconBtn, "size-11")}>
              <Plus className="size-5" />
            </button>
            <span aria-hidden className="mx-1 h-6 w-px bg-border" />
            <span className="whitespace-nowrap px-2 font-mono text-[13px] font-semibold text-heading" aria-live="polite">
              <span className="sr-only">Page </span>
              {ctl.numPages > 0 ? `${ctl.currentPage}/${ctl.numPages}` : "–/–"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
