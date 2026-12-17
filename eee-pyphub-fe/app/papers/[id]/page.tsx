"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  Download,
  Flag,
  Maximize,
  MessageSquare,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { api } from "@/lib/api";
import { buildFilename, countComments, paperLabel, shortAY } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { Comment, Paper } from "@/lib/types";
import { PdfPages, usePdf, type PdfController } from "@/app/components/pdf-viewer";
import { Breadcrumbs } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { CorrectionForm } from "@/app/components/correction-form";
import { CommentThread, Composer } from "./discussion";

const iconBtn =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-heading transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export default function PaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const [viewError, setViewError] = useState<string | null>(null);
  const [paper, setPaper] = useState<Paper | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [showPanel, setShowPanel] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPage, setReportPage] = useState<number | null>(null);
  const isDesktop = useMediaQuery("(min-width: 768px)");
  // ?page=N (e.g. from an admin's correction link) scrolls to that page once.
  const startPage = Number(useSearchParams().get("page")) || null;

  const loadComments = useCallback(() => {
    api<Comment[]>(`/papers/${id}/comments`)
      .then((data) => {
        if (data !== undefined) {
          setComments(data);
          setCommentsError(null);
        }
      })
      .catch((e) => setCommentsError(e instanceof Error ? e.message : String(e)));
  }, [id]);

  const loadView = useCallback(() => {
    setViewError(null);
    api<{ view_url: string }>(`/papers/${id}/view`)
      .then((r) => {
        if (r) setViewUrl(r.view_url);
      })
      .catch((e) => setViewError(e instanceof Error ? e.message : String(e)));
  }, [id]);

  useEffect(() => {
    loadView();
    api<Paper>(`/papers/${id}`)
      .then((p) => {
        if (p) setPaper(p);
      })
      .catch(() => {
        /* metadata is non-critical; the PDF still opens */
      });
    loadComments();
  }, [id, loadView, loadComments]);

  const code = paper?.course_code?.toUpperCase() ?? "";
  const filename = paper ? buildFilename(paper, paper.course_code) : "paper.pdf";
  const ctl = usePdf(viewUrl, filename);
  const total = countComments(comments);
  // Stable object so the form doesn't reset on every viewer re-render.
  const formPaper = useMemo(
    () => (paper?.course_code ? { ...paper, course_code: paper.course_code } : null),
    [paper],
  );
  const openReport = () => {
    setReportPage(ctl.numPages > 0 ? ctl.currentPage : null); // the page you're reading now
    setReportOpen(true);
  };

  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || !startPage || ctl.status !== "ready") return;
    jumped.current = true;
    const t = setTimeout(() => {
      ctl.containerRef.current
        ?.querySelector(`[data-page="${Math.min(startPage, ctl.numPages)}"]`)
        ?.scrollIntoView({ block: "start" });
    }, 400); // let page canvases size themselves first
    return () => clearTimeout(t);
  }, [startPage, ctl.status, ctl.numPages, ctl.containerRef]);
  const courseHref = code ? `/courses/${encodeURIComponent(code)}` : "/";

  const crumbs = [
    { label: "Past year papers", href: "/" },
    ...(code ? [{ label: code, href: courseHref }] : []),
    {
      label: paper
        ? `AY ${shortAY(paper.academic_year)} · ${paper.semester} ${paper.exam_type}`
        : "Paper",
    },
  ];

  const pages = viewError ? (
    <div className="flex-1 overflow-auto bg-paper-bg p-3 md:p-8">
      <div
        role="alert"
        className="mx-auto mt-8 max-w-md rounded-2xl border border-destructive/40 bg-destructive-soft p-5 text-center"
      >
        <p className="text-[15px] font-bold text-heading">This paper couldn&apos;t be loaded</p>
        <p className="mt-1 break-words text-sm text-muted-foreground">{viewError}</p>
        <Button variant="outline" className="mt-4" onClick={loadView}>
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
  );

  return (
    // Fills the viewport under the nav on desktop. On phones the global nav is
    // hidden on this route and this page's own top bar takes its place.
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-background md:top-16">
      {/* ── Desktop sub-bar ─────────────────────────────────────────────── */}
      <div className="hidden h-14 shrink-0 items-center justify-between gap-6 border-b bg-card px-5 md:flex lg:px-8">
        <Breadcrumbs items={crumbs} />
        <DesktopControls ctl={ctl} disabled={!!viewError} onReport={openReport} />
      </div>

      {/* ── Phone top bar ──────────────────────────────────────────────── */}
      <div className="flex h-[60px] shrink-0 items-center gap-1 border-b bg-card px-2 md:hidden">
        <Link href={courseHref} aria-label={code ? `Back to ${code}` : "Back to past year papers"} className={cn(iconBtn, "size-11")}>
          <ChevronLeft className="size-6" />
        </Link>
        <div className="min-w-0 flex-1 px-1">
          {paper ? (
            <>
              <p className="truncate text-[15px] font-bold leading-tight text-heading">
                {code} · {paperLabel(paper)}
              </p>
              <p className="mt-0.5 truncate font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                AY {shortAY(paper.academic_year)}
                {ctl.numPages > 0 && ` · ${ctl.numPages} pages`}
              </p>
            </>
          ) : (
            <>
              <Skeleton className="h-4 w-44" />
              <Skeleton className="mt-1.5 h-3 w-28" />
            </>
          )}
        </div>
        <button
          type="button"
          onClick={openReport}
          aria-label="Report a correction"
          className={cn(iconBtn, "size-11")}
        >
          <Flag className="size-5" />
        </button>
        <button
          type="button"
          onClick={ctl.download}
          disabled={!viewUrl || ctl.downloading}
          aria-label={ctl.downloading ? "Downloading PDF" : "Download PDF"}
          className={cn(iconBtn, "size-11")}
        >
          <Download className={cn("size-5", ctl.downloading && "animate-pulse")} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* ── PDF area ─────────────────────────────────────────────────── */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {pages}

          {/* Desktop: reopen the discussion panel */}
          {!showPanel && (
            <button
              type="button"
              onClick={() => setShowPanel(true)}
              className="absolute bottom-6 right-6 hidden h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)] transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:inline-flex"
            >
              <PanelRightOpen className="size-4" />
              Comments
              {total > 0 && (
                <span className="rounded-full bg-primary-foreground/20 px-1.5 font-mono text-xs">{total}</span>
              )}
            </button>
          )}

          {/* Phone: floating zoom/page pill + comments button */}
          <div className="pointer-events-none absolute inset-x-4 bottom-6 flex items-center justify-between gap-2 md:hidden">
            <div className="pointer-events-auto flex h-[52px] items-center rounded-2xl border bg-card px-1 shadow-[0_10px_30px_-12px_rgba(12,30,60,0.35)]">
              <button type="button" onClick={ctl.zoomOut} disabled={!ctl.canZoomOut || ctl.status !== "ready"} aria-label="Zoom out" className={cn(iconBtn, "size-11")}>
                <Minus className="size-5" />
              </button>
              <button
                type="button"
                onClick={ctl.fitWidth}
                aria-label={`Zoom ${ctl.zoomPct}%. Tap to fit width`}
                className="h-11 w-12 rounded-lg font-mono text-[13px] font-semibold text-heading"
              >
                {ctl.zoomPct}%
              </button>
              <button type="button" onClick={ctl.zoomIn} disabled={!ctl.canZoomIn || ctl.status !== "ready"} aria-label="Zoom in" className={cn(iconBtn, "size-11")}>
                <Plus className="size-5" />
              </button>
              <span aria-hidden className="mx-1 h-6 w-px bg-border" />
              <span className="whitespace-nowrap px-2 font-mono text-[13px] font-semibold text-heading" aria-live="polite">
                <span className="sr-only">Page </span>
                {ctl.numPages > 0 ? `${ctl.currentPage}/${ctl.numPages}` : "–/–"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="pointer-events-auto inline-flex h-[52px] shrink-0 items-center gap-1.5 rounded-2xl bg-primary px-3.5 text-[15px] font-bold text-primary-foreground shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <MessageSquare className="size-5" />
              Comments
              {total > 0 && <span className="font-mono text-sm opacity-80">{total}</span>}
            </button>
          </div>
        </div>

        {/* ── Desktop discussion panel ─────────────────────────────────── */}
        {showPanel && (
          <aside aria-label="Discussion" className="hidden w-[400px] shrink-0 flex-col border-l bg-card md:flex">
            <div className="flex h-14 shrink-0 items-center justify-between border-b pl-5 pr-3">
              <h2 className="flex items-center gap-2 text-[17px] font-extrabold tracking-[-0.02em] text-heading">
                Discussion
                <CountChip n={total} />
              </h2>
              <button type="button" onClick={() => setShowPanel(false)} aria-label="Hide discussion" className={iconBtn}>
                <PanelRightClose className="size-5" />
              </button>
            </div>
            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              <Composer variant="panel" paperId={id} onPosted={loadComments} />
              {commentsError ? (
                <CommentsError message={commentsError} onRetry={loadComments} />
              ) : (
                <CommentThread comments={comments} paperId={id} onChanged={loadComments} />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* ── Phone discussion sheet ─────────────────────────────────────── */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="bottom"
          showClose={false}
          className="flex h-[75dvh] flex-col gap-0 rounded-t-[22px] bg-card p-0 md:hidden"
        >
          <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border" />
          <div className="flex shrink-0 items-center justify-between border-b py-2 pl-5 pr-2">
            <SheetTitle className="flex items-center gap-2 text-[17px] font-extrabold tracking-[-0.02em] text-heading">
              Discussion
              <CountChip n={total} />
            </SheetTitle>
            <SheetDescription className="sr-only">
              Questions and tips about {code} {paper ? paperLabel(paper) : "this paper"}
            </SheetDescription>
            <button type="button" onClick={() => setSheetOpen(false)} aria-label="Close discussion" className={cn(iconBtn, "size-11")}>
              <X className="size-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            {commentsError ? (
              <CommentsError message={commentsError} onRetry={loadComments} />
            ) : (
              <CommentThread comments={comments} paperId={id} onChanged={loadComments} />
            )}
          </div>
          <div className="shrink-0 border-t bg-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <Composer variant="sheet" paperId={id} onPosted={loadComments} />
          </div>
        </SheetContent>
      </Sheet>

      {/* ── Report a correction (right drawer on desktop, bottom sheet on phones) ── */}
      <Sheet open={reportOpen} onOpenChange={setReportOpen}>
        <SheetContent
          side={isDesktop ? "right" : "bottom"}
          showClose={false}
          className={cn(
            "flex flex-col gap-0 bg-card p-0",
            isDesktop ? "w-full sm:max-w-[520px]" : "h-[92dvh] rounded-t-[22px]",
          )}
        >
          {!isDesktop && <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border" />}
          <div className="flex shrink-0 items-center justify-between border-b py-2 pl-5 pr-2 md:h-16 md:py-0 md:pl-6">
            <div>
              <SheetTitle className="text-[17px] font-extrabold tracking-[-0.02em] text-heading">Report a correction</SheetTitle>
              <SheetDescription className="text-[13px] text-muted-foreground">
                Wrong answer, typo or something missing? Tell us.
              </SheetDescription>
            </div>
            <button type="button" onClick={() => setReportOpen(false)} aria-label="Close" className={cn(iconBtn, "size-11")}>
              <X className="size-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-6">
            {reportOpen && (
              <CorrectionForm
                initialPaper={formPaper}
                initialPage={reportPage}
                onDone={() => setReportOpen(false)}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** True when the media query matches (false during SSR / first paint). */
function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(query);
    const update = () => setMatches(m.matches);
    update();
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, [query]);
  return matches;
}

function DesktopControls({ ctl, disabled, onReport }: { ctl: PdfController; disabled: boolean; onReport: () => void }) {
  const ready = ctl.status === "ready" && !disabled;
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" onClick={ctl.zoomOut} disabled={!ready || !ctl.canZoomOut} aria-label="Zoom out" title="Zoom out (or pinch on a trackpad)" className={iconBtn}>
        <ZoomOut className="size-[18px]" />
      </button>
      <span className="w-14 text-center font-mono text-[13px] font-semibold text-heading" aria-live="polite">
        {ctl.zoomPct}%
      </span>
      <button type="button" onClick={ctl.zoomIn} disabled={!ready || !ctl.canZoomIn} aria-label="Zoom in" title="Zoom in (or pinch on a trackpad)" className={iconBtn}>
        <ZoomIn className="size-[18px]" />
      </button>
      <button type="button" onClick={ctl.fitWidth} disabled={!ready} aria-label="Fit to width" title="Fit to width" className={iconBtn}>
        <Maximize className="size-[18px]" />
      </button>
      <span aria-hidden className="mx-2 h-6 w-px bg-border" />
      <span className="whitespace-nowrap px-1 font-mono text-[13px] text-muted-foreground">
        Page <span className="font-semibold text-heading">{ctl.numPages > 0 ? ctl.currentPage : "–"}</span> /{" "}
        {ctl.numPages || "–"}
      </span>
      <span aria-hidden className="mx-2 h-6 w-px bg-border" />
      <Button variant="outline" onClick={onReport} className="h-10" aria-label="Report a correction" title="Report a wrong answer, typo or other problem">
        <Flag />
        <span className="hidden xl:inline">Report a correction</span>
      </Button>
      <Button variant="outline" onClick={ctl.download} disabled={!ready || ctl.downloading} className="h-10">
        <Download className={cn(ctl.downloading && "animate-pulse")} />
        {ctl.downloading ? "Downloading…" : "Download"}
      </Button>
    </div>
  );
}

function CountChip({ n }: { n: number }) {
  return (
    <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-xs font-semibold text-secondary-foreground">
      {n}
    </span>
  );
}

function CommentsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-xl bg-destructive-soft p-4 text-sm">
      <p className="font-semibold text-destructive">Comments couldn&apos;t be loaded.</p>
      <p className="mt-1 break-words text-muted-foreground">{message}</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
