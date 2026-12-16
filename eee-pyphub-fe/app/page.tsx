"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Input } from "@/components/ui/input";
import type { Course } from "@/lib/types";

export default function HomePage() {
  const [q, setQ] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      setError(null);
      api<Course[]>(`/courses?q=${encodeURIComponent(q)}`)
        .then((data) => setCourses(data ?? [])) // api returns undefined on 401
        .catch((e) => setError(String(e)))
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Courses</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Browse past year papers by course.
        </p>
      </div>

      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by course code or title…"
        className="max-w-md"
      />

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="divide-y divide-border rounded-lg border">
        {loading && (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            Loading…
          </div>
        )}
        {!loading && courses.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            {q ? "No courses match your search." : "No courses available yet."}
          </div>
        )}
        {courses.map((c) => (
          <Link
            key={c.id}
            href={`/courses/${c.code}`}
            className="flex items-center justify-between px-4 py-3 hover:bg-muted/50 transition-colors"
          >
            <div>
              <span className="font-semibold text-sm">{c.code}</span>
              <span className="text-muted-foreground text-sm"> — {c.title}</span>
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">
              {c.paper_count} {c.paper_count === 1 ? "paper" : "papers"}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
