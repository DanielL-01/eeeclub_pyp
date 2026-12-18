"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ClipboardList,
  FileText,
  Link2,
  PlayCircle,
  Presentation,
  SearchX,
  User,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatSize, shortAY, yearFromCode } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { CourseDetail, CourseRelation, CrashCourse, CrashMaterial } from "@/lib/types";
import { Breadcrumbs, CircuitDivider, Container, CourseCode, EmptyState, Eyebrow } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { PinCourseButton } from "@/app/components/pin-button";
import { Skeleton } from "@/components/ui/skeleton";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** "Sem 1" + "Sem 2" → "Sem 1 & 2". */
function semestersLabel(list: string[]) {
  const nums = list.map((s) => /^Sem (\d)$/.exec(s)?.[1]).filter(Boolean) as string[];
  const other = list.filter((s) => !/^Sem \d$/.test(s));
  return [nums.length ? `Sem ${nums.join(" & ")}` : null, ...other].filter(Boolean).join(" · ");
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default function CourseSummaryPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = use(params);
  const code = decodeURIComponent(raw).toUpperCase();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    setCourse(null);
    api<CourseDetail>(`/courses/${encodeURIComponent(code)}/details`)
      .then((d) => d && setCourse(d))
      .catch((e) => {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.startsWith("404")) setNotFound(true);
        else setError(msg);
      });
  }, [code, attempt]);

  if (notFound) {
    return (
      <Container className="py-12">
        <EmptyState
          icon={SearchX}
          title={`We couldn't find ${code}`}
          action={
            <Button asChild variant="outline">
              <Link href="/course-summary">Browse all courses</Link>
            </Button>
          }
        >
          It may not be on PYP Hub yet.
        </EmptyState>
      </Container>
    );
  }

  const year = yearFromCode(code);
  const pypHref = `/courses/${encodeURIComponent(code)}`;

  return (
    <>
      {/* ── Header band ────────────────────────────────────────────────── */}
      <header className="border-b bg-muted">
        <Container className="pb-8 pt-7">
          <Breadcrumbs items={[{ label: "Course summary", href: "/course-summary" }, { label: code }]} />
          <div className="mt-4 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
              <div className="flex flex-col items-start gap-2.5 md:flex-row md:items-center md:gap-4">
                <CourseCode code={code} size="lg" />
                <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-heading md:text-[42px]">
                  {course ? course.title : <InlineSkeleton className="h-9 w-64" />}
                </h1>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {course ? (
                  <>
                    {course.semesters_offered.length > 0 && <Chip>Offered {semestersLabel(course.semesters_offered)}</Chip>}
                    {year && <Chip>Year {year}</Chip>}
                  </>
                ) : (
                  <InlineSkeleton className="h-7 w-48 rounded-full" />
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {course && (
                <PinCourseButton
                  code={course.code}
                  pinned={course.pinned}
                  onChange={(v) => setCourse((c) => c && { ...c, pinned: v })}
                  className="h-12"
                />
              )}
              <Button asChild className="h-12 px-5 text-[15px] shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)]">
                <Link href={pypHref}>
                  Past year papers{course ? ` (${course.paper_count})` : ""} <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </Container>
      </header>

      <Container className="py-8 md:py-10">
        {error && (
          <div role="alert" className="mb-6 rounded-2xl border border-destructive/40 bg-destructive-soft p-5">
            <p className="font-bold text-heading">This course couldn&apos;t be loaded</p>
            <p className="mt-1 break-words text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" className="mt-4" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
          </div>
        )}

        {!course && !error ? (
          <div role="status" aria-label="Loading course" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-48 rounded-2xl" />
          </div>
        ) : course ? (
          <div className="space-y-6">
            {/* ── Row 1: About + Requirements, same height ─────────────── */}
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
              <section aria-labelledby="about" className="min-w-0 rounded-2xl border bg-card p-6 md:p-7">
                <Eyebrow as="h2" id="about">
                  About this course
                </Eyebrow>
                {course.description ? (
                  <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-foreground/90">{course.description}</p>
                ) : (
                  <p className="mt-4 text-[15px] text-muted-foreground">
                    No summary yet. EEE Club admins will add one soon.
                  </p>
                )}

                {course.assessment && (
                  <div className="mt-6 flex gap-3 rounded-xl bg-muted p-4">
                    <ClipboardList aria-hidden className="mt-0.5 size-5 shrink-0 text-brand" />
                    <div>
                      <h3 className="text-[15px] font-bold text-heading">Assessment</h3>
                      <p className="mt-0.5 whitespace-pre-line text-[15px] text-foreground/90">{course.assessment}</p>
                    </div>
                  </div>
                )}
              </section>

              <section aria-labelledby="req" className="flex flex-col rounded-2xl border bg-card p-6">
                <h2 id="req" className="text-lg font-extrabold tracking-[-0.02em] text-heading">
                  Requirements
                </h2>

                <div className="mt-4 flex items-baseline justify-between gap-3 rounded-xl bg-muted px-4 py-3">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-link">Academic units</span>
                  <span className="text-heading">
                    {course.au != null ? (
                      <>
                        <span className="text-2xl font-extrabold tracking-[-0.02em]">{course.au}</span>
                        <span className="ml-1 text-sm font-semibold text-muted-foreground">AU</span>
                      </>
                    ) : (
                      <span className="text-sm text-muted-foreground">Not listed</span>
                    )}
                  </span>
                </div>

                <div className="mt-5 space-y-5">
                  <div>
                    <RelationGroup label="Prerequisites" items={course.prerequisites} empty="None listed" />
                    {course.prereq_note && <p className="mt-2 text-sm text-muted-foreground">{course.prereq_note}</p>}
                  </div>
                  <RelationGroup label="Prerequisite for" items={course.required_for} empty="Not a prerequisite for any course on PYP Hub" />
                </div>
              </section>
            </div>

            {/* ── Row 2: Crash courses + past papers card ─────────────── */}
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
              <section aria-labelledby="crash" className="min-w-0">
                <div className="flex items-center gap-4">
                  <Eyebrow as="h2" id="crash" className="shrink-0">
                    Crash courses
                  </Eyebrow>
                  <CircuitDivider />
                </div>
                {course.crash_courses.length === 0 ? (
                  <EmptyState icon={Presentation} title="No crash course materials yet" className="mt-5 py-10">
                    Materials from EEE Club crash courses for {course.code} will appear here.
                  </EmptyState>
                ) : (
                  <ul className="mt-5 space-y-4">
                    {course.crash_courses.map((s) => (
                      <SessionCard key={s.id} s={s} />
                    ))}
                  </ul>
                )}
              </section>

              <section className="relative overflow-hidden rounded-2xl bg-banner bg-eng-grid p-6 text-banner-foreground lg:mt-[42px]">
                <h2 className="text-lg font-extrabold text-white">Practise with past papers</h2>
                <p className="mt-1.5 text-[15px] text-banner-muted">
                  {course.paper_count
                    ? `${course.paper_count} ${course.paper_count === 1 ? "paper" : "papers"} for ${course.code}, some with worked solutions.`
                    : `No papers for ${course.code} yet.`}
                </p>
                <Link
                  href={pypHref}
                  className={cn(
                    "mt-5 flex h-12 items-center justify-center gap-2 rounded-xl bg-white text-[15px] font-bold text-[#0c1e3c] transition-colors hover:bg-[#eaf1fa]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-banner",
                  )}
                >
                  Open past year papers <ArrowRight className="size-4" />
                </Link>
              </section>
            </div>
          </div>
        ) : null}
      </Container>
    </>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-input bg-background px-3 py-1 text-sm font-semibold text-heading">{children}</span>;
}

function RelationGroup({ label, items, empty }: { label: string; items: CourseRelation[]; empty: string }) {
  return (
    <div>
      <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-link">{label}</h3>
      {items.length === 0 && <p className="mt-1.5 text-sm text-muted-foreground">{empty}</p>}
      <ul className="mt-2 space-y-1.5">
        {items.map((r) => (
          <li key={r.code}>
            {r.exists ? (
              <Link
                href={`/course-summary/${encodeURIComponent(r.code)}`}
                className={cn("group flex items-center gap-2.5 rounded-lg p-1.5 -mx-1.5 hover:bg-accent", focusRing)}
              >
                <CourseCode code={r.code} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-heading group-hover:text-link">{r.title}</span>
                <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground group-hover:text-brand" />
              </Link>
            ) : (
              <span className="flex items-center gap-2.5 p-1.5 -mx-1.5" title="Not on PYP Hub yet">
                <CourseCode code={r.code} size="sm" className="opacity-80" />
                <span className="text-sm text-muted-foreground">Not on PYP Hub yet</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SessionCard({ s }: { s: CrashCourse }) {
  const meta = [
    s.academic_year ? `AY ${shortAY(s.academic_year)}` : null,
    s.semester,
  ].filter(Boolean);
  return (
    <li className="rounded-2xl border bg-card p-5 md:p-6">
      <h3 className="text-[17px] font-extrabold tracking-[-0.01em] text-heading">{s.title}</h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
        {meta.length > 0 && <span className="font-mono">{meta.join(" · ")}</span>}
        {s.held_on && (
          <span className="inline-flex items-center gap-1">
            <CalendarDays aria-hidden className="size-3.5" />
            {new Date(s.held_on + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
          </span>
        )}
        {s.presenter && (
          <span className="inline-flex items-center gap-1">
            <User aria-hidden className="size-3.5" />
            by {s.presenter}
          </span>
        )}
      </p>
      {s.materials.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Materials coming soon.</p>
      ) : (
        <ul className="mt-4 divide-y overflow-hidden rounded-xl border">
          {s.materials.map((m) => (
            <MaterialRow key={m.id} m={m} />
          ))}
        </ul>
      )}
    </li>
  );
}

function MaterialRow({ m }: { m: CrashMaterial }) {
  const Icon = m.kind === "pdf" ? FileText : m.kind === "recording" ? PlayCircle : Link2;
  const sub = m.kind === "pdf" ? `PDF${m.file_size ? ` · ${formatSize(m.file_size)}` : ""}` : m.url ? hostOf(m.url) : "";
  const inner = (
    <>
      <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-heading group-hover:text-link">{m.title}</span>
        <span className="block truncate font-mono text-xs text-muted-foreground">{sub}</span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-link">
        {m.kind === "pdf" ? (
          <>
            View <ArrowRight className="size-4" />
          </>
        ) : (
          <>
            Open <ArrowUpRight className="size-4" />
            <span className="sr-only"> (opens in a new tab)</span>
          </>
        )}
      </span>
    </>
  );
  const cls = cn("group flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-accent", "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring");
  return (
    <li>
      {m.kind === "pdf" ? (
        <Link href={`/materials/${m.id}`} className={cls}>
          {inner}
        </Link>
      ) : (
        <a href={m.url ?? "#"} target="_blank" rel="noopener noreferrer" className={cls}>
          {inner}
        </a>
      )}
    </li>
  );
}

function InlineSkeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block animate-pulse rounded-md bg-secondary align-middle", className)} />;
}
