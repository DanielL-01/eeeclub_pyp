"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Course } from "@/lib/types";
import { CourseCode, EmptyState } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useSetAdminCount } from "../admin-header";

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    api<Course[]>("/courses")
      .then((d) => d && setCourses(d))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useSetAdminCount(courses?.length);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (courses ?? []).filter((c) => !n || c.code.toLowerCase().includes(n) || c.title.toLowerCase().includes(n));
  }, [courses, q]);

  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="relative min-w-0 flex-1 md:w-[360px] md:flex-none">
          <label htmlFor="course-filter" className="sr-only">
            Search courses
          </label>
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
          <Input id="course-filter" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code or title" className="h-12 pl-11 md:h-11" />
        </div>
        <Button asChild className="ml-auto h-12 shrink-0 shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)] md:h-11">
          <Link href="/admin/courses/new">
            <Plus /> <span className="hidden sm:inline">Add course</span>
            <span className="sm:hidden">Add</span>
          </Link>
        </Button>
      </div>

      {error && (
        <p role="alert" className="mt-6 rounded-2xl border border-destructive/40 bg-destructive-soft p-5 text-sm text-destructive">
          {error}
        </p>
      )}

      {courses === null && !error && (
        <div role="status" aria-label="Loading courses" className="mt-6 space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 rounded-2xl" />
          ))}
        </div>
      )}

      {courses !== null && shown.length === 0 && (
        <EmptyState icon={Search} className="mt-6" title={q ? `No courses match “${q}”` : "No courses yet"}>
          {q ? "Try another code or title." : "Add a course, or upload a paper for a new course."}
        </EmptyState>
      )}

      {shown.length > 0 && (
        <ul className="mt-6 divide-y overflow-hidden rounded-2xl border bg-card">
          {shown.map((c) => (
            <li key={c.id}>
              <Link
                href={`/admin/courses/${encodeURIComponent(c.code)}`}
                className="group flex min-h-16 items-center gap-4 px-4 py-3 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:px-5"
              >
                <CourseCode code={c.code} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-heading">{c.title}</span>
                  <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-muted-foreground">
                    <span>{c.au != null ? `${c.au} AU` : "AU not set"}</span>
                    <span>
                      {c.paper_count} {c.paper_count === 1 ? "paper" : "papers"}
                    </span>
                    <span>
                      {c.crash_course_count} crash {c.crash_course_count === 1 ? "course" : "courses"}
                    </span>
                  </span>
                </span>
                <span
                  className={cn(
                    "hidden shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold sm:inline",
                    c.has_summary ? "bg-secondary text-secondary-foreground" : "border border-dashed border-input text-muted-foreground",
                  )}
                >
                  {c.has_summary ? "Summary added" : "No summary yet"}
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground group-hover:text-brand" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
