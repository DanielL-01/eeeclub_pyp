"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, ChevronRight, Search, Star } from "lucide-react";
import { api } from "@/lib/api";
import { SUBMIT_PAPER_URL } from "@/lib/constants";
import { yearFromCode } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { Course } from "@/lib/types";
import { CircuitDivider, CircuitTrace, Container, CourseCode, EmptyState, Eyebrow } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PinStar } from "@/app/components/pin-button";

/** Group key for a course: its year of study, or "other" when the code has no digit. */
type GroupKey = number | "other";
const groupLabel = (k: GroupKey) => (k === "other" ? "Other" : `Year ${k}`);
const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/**
 * Banner + search + year filter + course cards grouped by year.
 * Used by Past Year Papers (/) and Course Summary (/course-summary).
 */
export function CourseBrowser({
  title,
  subtitle,
  outline,
  hrefFor,
  meta,
  cta,
  emptyBody,
  showSubmit = true,
}: {
  title: string;
  subtitle: string;
  /** Big outlined word on the right of the banner (desktop). */
  outline: string;
  hrefFor: (c: Course) => string;
  /** Small text at the top-right of each card / under the title on phones. */
  meta: (c: Course) => React.ReactNode;
  /** Card footer link text, e.g. "View papers". */
  cta: string;
  emptyBody: React.ReactNode;
  /** Show the "Submit a paper" button in the empty state. */
  showSubmit?: boolean;
}) {
  const [q, setQ] = useState("");
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState<GroupKey | "all">("all");
  const [attempt, setAttempt] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  // Debounced server search (200ms).
  useEffect(() => {
    const t = setTimeout(() => {
      setSearching(true);
      setError(null);
      api<Course[]>(`/courses?q=${encodeURIComponent(q)}`)
        .then((data) => {
          if (data !== undefined) setCourses(data);
        })
        .catch((e) => setError(e instanceof Error ? e.message : String(e)))
        .finally(() => setSearching(false));
    }, 200);
    return () => clearTimeout(t);
  }, [q, attempt]);

  // "/" focuses the search box (unless you're already typing somewhere).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      e.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = useMemo(() => {
    const map = new Map<GroupKey, Course[]>();
    for (const c of courses ?? []) {
      const key: GroupKey = yearFromCode(c.code) ?? "other";
      map.set(key, [...(map.get(key) ?? []), c]);
    }
    return [...map.entries()].sort(([a], [b]) => (a === "other" ? 1 : b === "other" ? -1 : a - b));
  }, [courses]);

  const pillKeys = useMemo(() => {
    const keys: GroupKey[] = [1, 2, 3, 4];
    for (const [k] of groups) if (!keys.includes(k)) keys.push(k);
    return keys.sort((a, b) => (a === "other" ? 1 : b === "other" ? -1 : a - b));
  }, [groups]);

  const visible = year === "all" ? groups : groups.filter(([k]) => k === year);
  const pinned = useMemo(() => (courses ?? []).filter((c) => c.pinned), [courses]);
  const showPinned = year === "all" && pinned.length > 0;

  function setPin(id: string, value: boolean) {
    setCourses((list) => list && list.map((c) => (c.id === id ? { ...c, pinned: value } : c)));
  }
  const cardProps = { hrefFor, meta, cta, onPin: setPin };
  const loading = courses === null && !error;

  return (
    <>
      {/* ── Banner ─────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-banner bg-eng-grid text-banner-foreground">
        <CircuitTrace />
        <span
          aria-hidden
          className="pointer-events-none absolute -right-6 top-1/2 hidden -translate-y-1/2 select-none text-[300px] font-extrabold leading-none tracking-[-0.06em] text-transparent md:block"
          style={{ WebkitTextStroke: "1.5px rgb(191 214 241 / 0.12)" }}
        >
          {outline}
        </span>
        <Container className="relative py-11">
          <Eyebrow tone="onDark">EEE Club Academics</Eyebrow>
          <h1 className="mt-4 text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] text-white md:text-[52px]">
            {title}
          </h1>
          <p className="mt-3 max-w-[560px] text-[15px] leading-relaxed text-banner-muted md:text-[17px]">{subtitle}</p>

          <div className="relative mt-7 w-full max-w-[600px]">
            <label htmlFor="course-search" className="sr-only">
              Search courses
            </label>
            <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <input
              id="course-search"
              ref={searchRef}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by course code or title, e.g. EE2101"
              autoComplete="off"
              className={cn(
                "h-[52px] w-full rounded-[14px] border-0 bg-card pl-12 pr-4 text-base text-foreground shadow-[0_18px_40px_-20px_rgba(0,0,0,0.6)] placeholder:text-muted-foreground md:h-14 md:pr-14",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-banner",
              )}
            />
            <kbd
              aria-hidden
              className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-md border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground md:block"
            >
              /
            </kbd>
          </div>
        </Container>
      </section>

      <Container className="py-8 md:py-10">
        {/* ── Year filter ──────────────────────────────────────────────── */}
        <div role="group" aria-label="Filter by year of study" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0">
          {(["all", ...pillKeys] as const).map((k) => {
            const selected = year === k;
            return (
              <button
                key={String(k)}
                type="button"
                aria-pressed={selected}
                onClick={() => setYear(k)}
                className={cn(
                  "h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors",
                  focusRing,
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-background text-heading hover:border-brand hover:bg-accent",
                )}
              >
                {k === "all" ? "All" : groupLabel(k)}
              </button>
            );
          })}
        </div>

        {error && (
          <div role="alert" className="mt-8 rounded-2xl border border-destructive/40 bg-destructive-soft p-5">
            <p className="font-bold text-heading">Courses couldn&apos;t be loaded</p>
            <p className="mt-1 break-words text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" className="mt-4" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
          </div>
        )}

        {loading && <CourseSkeleton />}

        {!loading && !error && (
          <div className={cn("transition-opacity", searching && "opacity-60")} aria-busy={searching}>
            {visible.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                className="mt-8"
                title={
                  q.trim() ? `No courses match “${q.trim()}”` : year === "all" ? "No courses yet" : `No ${groupLabel(year)} courses yet`
                }
                action={
                  showSubmit ? (
                    <Button asChild variant="outline">
                      <a href={SUBMIT_PAPER_URL} target="_blank" rel="noopener noreferrer">
                        Submit a paper <ArrowUpRight />
                      </a>
                    </Button>
                  ) : undefined
                }
              >
                {emptyBody}
              </EmptyState>
            ) : (
              <>
                {showPinned && (
                  <section aria-labelledby="group-pinned" className="mt-8">
                    <div className="flex items-center gap-4">
                      <Eyebrow as="h2" id="group-pinned" className="shrink-0">
                        <Star aria-hidden className="-mt-0.5 mr-1.5 inline size-3.5 fill-amber-500 text-amber-500" />
                        Pinned
                      </Eyebrow>
                      <CircuitDivider />
                    </div>
                    <CourseGrid list={pinned} {...cardProps} />
                  </section>
                )}
                {visible.map(([key, list]) => (
                  <section key={String(key)} aria-labelledby={`group-${key}`} className="mt-9 first:mt-8">
                    <div className="flex items-center gap-4">
                      <Eyebrow as="h2" id={`group-${key}`} className="shrink-0">
                        {groupLabel(key)}
                      </Eyebrow>
                      <CircuitDivider />
                    </div>
                    <CourseGrid list={list} {...cardProps} />
                  </section>
                ))}
              </>
            )}
          </div>
        )}
      </Container>
    </>
  );
}

function CourseGrid({
  list,
  hrefFor,
  meta,
  cta,
  onPin,
}: {
  list: Course[];
  hrefFor: (c: Course) => string;
  meta: (c: Course) => React.ReactNode;
  cta: string;
  onPin: (id: string, pinned: boolean) => void;
}) {
  return (
    <>
      {/* Cards (sm+) */}
      <ul className="mt-5 hidden gap-4 sm:grid sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => (
          <li key={c.id} className="relative">
            <Link
              href={hrefFor(c)}
              className={cn(
                "group flex h-full flex-col rounded-2xl border bg-card px-[22px] py-5 transition-[border-color,box-shadow,transform] duration-200",
                "hover:border-brand hover:shadow-[0_16px_36px_-20px_rgba(77,143,214,0.65)] motion-safe:hover:-translate-y-0.5",
                focusRing,
              )}
            >
              <span className="flex items-center justify-between gap-3">
                <CourseCode code={c.code} />
                <span className="text-right text-[13px] text-muted-foreground">{meta(c)}</span>
              </span>
              <span className="mt-3 text-[19px] font-bold leading-snug tracking-[-0.01em] text-heading">{c.title}</span>
              <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-bold text-link">
                {cta}
                <ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5" />
              </span>
            </Link>
            <PinStar code={c.code} pinned={c.pinned} onChange={(v) => onPin(c.id, v)} className="absolute bottom-3 right-3" />
          </li>
        ))}
      </ul>

      {/* List (phones) */}
      <ul className="mt-4 divide-y overflow-hidden rounded-2xl border bg-card sm:hidden">
        {list.map((c) => (
          <li key={c.id} className="flex items-center">
            <Link href={hrefFor(c)} className={cn("flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-1 active:bg-accent", focusRing)}>
              <CourseCode code={c.code} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-heading">{c.title}</span>
                <span className="block text-[13px] text-muted-foreground">{meta(c)}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            </Link>
            <PinStar code={c.code} pinned={c.pinned} onChange={(v) => onPin(c.id, v)} className="mr-2 size-11" />
          </li>
        ))}
      </ul>
    </>
  );
}

function CourseSkeleton() {
  return (
    <div className="mt-8" role="status" aria-label="Loading courses">
      <Skeleton className="h-4 w-28" />
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="rounded-2xl border bg-card px-[22px] py-5">
            <div className="flex justify-between">
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-4 w-14" />
            </div>
            <Skeleton className="mt-4 h-5 w-3/4" />
            <Skeleton className="mt-5 h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
