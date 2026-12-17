"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, ChevronRight, FileText, MessageSquare, Upload, Users } from "lucide-react";
import { api } from "@/lib/api";
import { formatSize, paperLabel, shortAY } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { AdminPaper, AdminStats } from "@/lib/types";
import { CircuitTrace, CourseCode, EmptyState, Eyebrow } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const STAT_CARDS = [
  { key: "total_students", label: "Students", icon: Users, foot: { text: "Signed-up students" } },
  { key: "total_courses", label: "Courses", icon: BookOpen, foot: { text: "Add a course", href: "/admin/upload" } },
  { key: "total_papers", label: "Papers", icon: FileText, foot: { text: "View all papers", href: "/admin/papers" } },
  { key: "total_comments", label: "Comments", icon: MessageSquare, foot: { text: "Across all papers" } },
] as const;

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [latest, setLatest] = useState<AdminPaper[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    api<AdminStats>("/admin/stats")
      .then((data) => {
        if (data !== undefined) setStats(data);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
    // The admin list is already newest-first; the first 5 are the latest uploads.
    api<AdminPaper[]>("/admin/papers")
      .then((data) => {
        if (data !== undefined) setLatest(data.slice(0, 5));
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [attempt]);

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive-soft p-5">
          <p className="font-bold text-heading">Some of the dashboard couldn&apos;t be loaded</p>
          <p className="mt-1 break-words text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" className="mt-4" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </Button>
        </div>
      )}

      {/* ── Stats ──────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {STAT_CARDS.map(({ key, label, icon: Icon, foot }) => (
          <div key={key} className="rounded-2xl border bg-card px-4 py-4 md:px-6 md:py-5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium text-muted-foreground md:pt-1.5">{label}</p>
              <span aria-hidden className="hidden size-9 items-center justify-center rounded-[10px] bg-secondary text-secondary-foreground md:inline-flex">
                <Icon className="size-[18px]" />
              </span>
            </div>
            <div className="mt-1 text-[30px] font-extrabold leading-none tracking-[-0.03em] text-heading md:mt-2 md:text-[40px]">
              {stats ? stats[key].toLocaleString() : <Skeleton className="h-9 w-14" />}
            </div>
            <div className="mt-4 hidden text-[13px] font-bold md:block">
              {"href" in foot ? (
                <Link href={foot.href} className={cn("inline-flex items-center gap-1.5 rounded-sm text-link hover:text-heading", focusRing)}>
                  {foot.text} <ArrowRight className="size-3.5" />
                </Link>
              ) : (
                <span className="text-muted-foreground">{foot.text}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        {/* ── Quick action (first on phones) ──────────────────────────── */}
        <section
          aria-labelledby="quick-action"
          className="relative order-first overflow-hidden rounded-2xl border border-banner bg-banner bg-eng-grid p-6 text-banner-foreground dark:border-border md:p-8 lg:order-last"
        >
          <CircuitTrace className="top-1 h-6" />
          <Eyebrow tone="onDark" className="relative mt-2 hidden md:flex">
            Quick action
          </Eyebrow>
          <h2 id="quick-action" className="relative text-[22px] font-extrabold tracking-[-0.02em] text-white md:mt-3 md:text-[26px]">
            Add a past year paper
          </h2>
          <p className="relative mt-2 text-[15px] leading-relaxed text-banner-muted md:mt-3 md:text-base">
            <span className="md:hidden">Large PDFs are compressed on your phone before they upload.</span>
            <span className="hidden md:inline">
              Pick the course, year and semester, then drop in the PDF. Large files are compressed in your
              browser before they upload.
            </span>
          </p>
          <div className="relative mt-6 space-y-3">
            <Link
              href="/admin/upload"
              className={cn(
                "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white text-[15px] font-bold text-[#0c1e3c] transition-colors hover:bg-[#eaf1fa]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-banner",
              )}
            >
              Upload paper <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/admin/papers"
              className={cn(
                "hidden h-12 w-full items-center justify-center rounded-xl border border-white/25 text-[15px] font-bold text-white transition-colors hover:bg-white/10 md:flex",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-banner",
              )}
            >
              Manage all papers
            </Link>
          </div>
        </section>

        {/* ── Latest papers ───────────────────────────────────────────── */}
        <section aria-labelledby="latest" className="overflow-hidden rounded-2xl border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-4 md:px-6">
            <h2 id="latest" className="text-lg font-extrabold tracking-[-0.02em] text-heading">
              Latest papers
            </h2>
            <Link href="/admin/papers" className={cn("inline-flex items-center gap-1.5 rounded-sm text-[15px] font-bold text-link hover:text-heading", focusRing)}>
              View all <ArrowRight className="size-4" />
            </Link>
          </div>

          {latest === null ? (
            <div role="status" aria-label="Loading latest papers" className="divide-y">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="flex items-center gap-4 px-6 py-4">
                  <Skeleton className="h-6 w-16" />
                  <Skeleton className="h-4 w-48" />
                </div>
              ))}
            </div>
          ) : latest.length === 0 ? (
            <EmptyState
              icon={Upload}
              title="No papers yet"
              className="m-5 py-8"
              action={
                <Button asChild>
                  <Link href="/admin/upload">Upload the first paper</Link>
                </Button>
              }
            >
              Uploaded papers will show up here.
            </EmptyState>
          ) : (
            <ul className="divide-y">
              {latest.map((p, i) => (
                <li key={p.id} className={cn(i >= 3 && "hidden md:block")}>
                  <Link
                    href={`/papers/${p.id}`}
                    className="group flex min-h-14 items-center gap-4 px-5 py-3.5 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:px-6"
                  >
                    <CourseCode code={p.course_code} size="sm" />
                    <span className="min-w-0 flex-1 md:flex md:items-center md:gap-4">
                      <span className="block truncate text-[15px] font-semibold text-heading md:flex-1 md:text-base">
                        {paperLabel(p)} · AY {shortAY(p.academic_year)}
                      </span>
                      {p.solved_by ? (
                        <span className="block truncate text-[13px] font-semibold text-link md:w-48 md:text-sm">
                          Solved by {p.solved_by}
                        </span>
                      ) : (
                        <span className="block text-[13px] text-muted-foreground md:w-48 md:text-sm">Question paper only</span>
                      )}
                    </span>
                    <span className="hidden w-16 text-right font-mono text-[13px] text-muted-foreground md:block">
                      {formatSize(p.file_size)}
                    </span>
                    <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-brand" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
