"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronRight, CircleCheck, Download, FileText, SearchX } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { SUBMIT_PAPER_URL } from "@/lib/constants";
import { buildFilename, displayTitle, downloadPaper, formatSize, yearFromCode } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { Course, Paper } from "@/lib/types";
import { Breadcrumbs, Container, CourseCode, EmptyState, Eyebrow } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { PinCourseButton } from "@/app/components/pin-button";
import { Skeleton } from "@/components/ui/skeleton";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

export default function CoursePage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = use(params);
  const code = decodeURIComponent(rawCode).toUpperCase();
  const [course, setCourse] = useState<Course | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [papers, setPapers] = useState<Paper[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    api<Course>(`/courses/${encodeURIComponent(code)}`)
      .then((c) => {
        if (c) setCourse(c);
      })
      .catch((e) => {
        if (String(e).startsWith("Error: 404")) setNotFound(true);
      });
    api<Paper[]>(`/papers?course_code=${encodeURIComponent(code)}`)
      .then((data) => {
        if (data !== undefined) setPapers(data);
      })
      .catch((e) => {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.startsWith("404")) setNotFound(true);
        else setError(msg);
      });
  }, [code, attempt]);

  // Newest academic year first; inside a year, newest semester first.
  const groups = useMemo(() => {
    const map = new Map<string, Paper[]>();
    for (const p of papers ?? []) map.set(p.academic_year, [...(map.get(p.academic_year) ?? []), p]);
    return [...map.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([ay, list]) => [ay, [...list].sort((a, b) => b.semester.localeCompare(a.semester))] as const);
  }, [papers]);

  const year = yearFromCode(code);
  const solved = (papers ?? []).filter((p) => p.solved_by).length;

  if (notFound) {
    return (
      <Container className="py-12">
        <EmptyState
          icon={SearchX}
          title={`We couldn't find ${code}`}
          action={
            <Button asChild variant="outline">
              <Link href="/">Browse all courses</Link>
            </Button>
          }
        >
          Check the course code, or browse the full list of courses.
        </EmptyState>
      </Container>
    );
  }

  return (
    <>
      {/* ── Header band ────────────────────────────────────────────────── */}
      <header className="border-b bg-muted">
        <Container className="pb-8 pt-7">
          <Breadcrumbs items={[{ label: "Past year papers", href: "/" }, { label: code }]} />
          <div className="mt-4 flex flex-col items-start gap-2.5 md:flex-row md:items-center md:gap-4">
            <CourseCode code={code} size="lg" />
            <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-heading md:text-[42px]">
              {course ? course.title : <InlineSkeleton className="h-9 w-64" />}
            </h1>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <p className="text-[15px] text-muted-foreground">
            {papers === null ? (
              <InlineSkeleton className="h-4 w-56" />
            ) : (
              [
                `${papers.length} ${papers.length === 1 ? "paper" : "papers"}`,
                `${solved} with ${solved === 1 ? "solution" : "solutions"}`,
                year ? `Year ${year}` : null,
              ]
                .filter(Boolean)
                .join(" · ")
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {course && <PinCourseButton code={course.code} pinned={course.pinned} onChange={(v) => setCourse((c) => c && { ...c, pinned: v })} />}
            <Button asChild variant="outline" className="h-11">
              <Link href={`/course-summary/${encodeURIComponent(code)}`}>
                Course summary <ArrowRight />
              </Link>
            </Button>
          </div>
          </div>
        </Container>
      </header>

      <Container className="py-8 md:py-10">
        {error && (
          <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive-soft p-5">
            <p className="font-bold text-heading">Papers couldn&apos;t be loaded</p>
            <p className="mt-1 break-words text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" className="mt-4" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
          </div>
        )}

        {papers === null && !error && <RowsSkeleton />}

        {papers !== null && papers.length === 0 && (
          <EmptyState
            icon={FileText}
            title="No papers for this course yet"
            action={
              <Button asChild variant="outline">
                <a href={SUBMIT_PAPER_URL} target="_blank" rel="noopener noreferrer">
                  Submit a paper <ArrowUpRight />
                </a>
              </Button>
            }
          >
            EEE Club adds papers every semester. Have one we&apos;re missing? Send it in.
          </EmptyState>
        )}

        {groups.map(([ay, list]) => (
          <section key={ay} aria-labelledby={`ay-${ay}`} className="mt-9 first:mt-0">
            <div className="flex items-center gap-4">
              <Eyebrow as="h2" id={`ay-${ay}`} className="shrink-0">
                AY {ay}
              </Eyebrow>
              <span aria-hidden className="h-px flex-1 bg-border" />
            </div>
            <ul className="mt-4 divide-y overflow-hidden rounded-2xl border bg-card">
              {list.map((p) => (
                <PaperRow key={p.id} paper={p} code={code} />
              ))}
            </ul>
          </section>
        ))}
      </Container>
    </>
  );
}

function PaperRow({ paper, code }: { paper: Paper; code: string }) {
  const [busy, setBusy] = useState(false);
  const title = displayTitle(paper, code);
  const size = formatSize(paper.file_size);
  const label = `Download ${code} ${title} PDF${size ? `, ${size}` : ""}`;

  async function download() {
    if (busy) return;
    setBusy(true);
    try {
      await downloadPaper(paper.id, buildFilename(paper, code));
    } catch (e) {
      toast.error("Download failed", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex items-stretch">
      <Link
        href={`/papers/${paper.id}`}
        className={cn("group flex min-w-0 flex-1 items-center gap-4 px-4 py-4 transition-colors hover:bg-accent md:px-5", focusRing)}
      >
        <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
          <FileText className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold leading-snug text-heading">{title}</span>
          {paper.solved_by ? (
            <span className="mt-1 flex items-center gap-1.5 text-[13px] font-bold text-link">
              <CircleCheck aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">Solved by {paper.solved_by}</span>
            </span>
          ) : (
            <span className="mt-1 block text-[13px] text-muted-foreground">Question paper only</span>
          )}
          {size && <span className="mt-1 block font-mono text-xs text-muted-foreground sm:hidden">{size}</span>}
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-brand" />
      </Link>

      <span aria-hidden className="my-3 w-px shrink-0 bg-border" />

      <div className="flex shrink-0 items-center px-3 md:px-4">
        {/* Desktop */}
        <Button variant="outline" onClick={download} disabled={busy} aria-label={label} className="hidden h-10 sm:inline-flex">
          <Download className={cn(busy && "animate-pulse")} />
          {busy ? "Downloading…" : "Download"}
          {size && !busy && <span className="font-mono text-xs font-normal text-muted-foreground">{size}</span>}
        </Button>
        {/* Phone */}
        <Button variant="outline" size="icon" onClick={download} disabled={busy} aria-label={label} className="size-11 sm:hidden">
          <Download className={cn("!size-5", busy && "animate-pulse")} />
        </Button>
      </div>
    </li>
  );
}

function RowsSkeleton() {
  return (
    <div role="status" aria-label="Loading papers">
      <Skeleton className="h-4 w-32" />
      <div className="mt-4 divide-y rounded-2xl border bg-card">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 px-5 py-4">
            <Skeleton className="size-11 rounded-xl" />
            <div className="flex-1">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="mt-2 h-3 w-28" />
            </div>
            <Skeleton className="hidden h-10 w-36 rounded-xl sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Skeleton that is valid inside headings/paragraphs (renders a <span>). */
function InlineSkeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block animate-pulse rounded-md bg-secondary align-middle", className)} />;
}
