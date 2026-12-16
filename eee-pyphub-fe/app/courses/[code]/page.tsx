"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import type { Course, Paper, Tag } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function CoursePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [courseTitle, setCourseTitle] = useState<string | null>(null);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Course>(`/courses/${encodeURIComponent(code)}`)
      .then((c) => setCourseTitle(c.title))
      .catch(() => {});
    api<Tag[]>(`/papers/tags?course_code=${encodeURIComponent(code)}`)
      .then(setAllTags)
      .catch(() => {});
  }, [code]);

  useEffect(() => {
    setError(null);
    const tagQ = selected.map((t) => `&tags=${encodeURIComponent(t)}`).join("");
    api<Paper[]>(`/papers?course_code=${encodeURIComponent(code)}${tagQ}`)
      .then((data) => setPapers(data ?? []))
      .catch((e) => setError(String(e)));
  }, [code, selected]);

  function toggle(name: string) {
    setSelected((s) =>
      s.includes(name) ? s.filter((x) => x !== name) : [...s, name],
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← Courses
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {code.toUpperCase()}
          {courseTitle ? (
            <span className="text-muted-foreground font-normal"> — {courseTitle}</span>
          ) : null}
        </h1>
      </div>

      {allTags.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Filter by tag
          </p>
          <div className="flex flex-wrap gap-2">
            {allTags.map((t) => (
              <button key={t.id} onClick={() => toggle(t.name)}>
                <Badge
                  variant={selected.includes(t.name) ? "default" : "outline"}
                  className={cn(
                    "cursor-pointer transition-colors",
                    !selected.includes(t.name) && "hover:bg-muted"
                  )}
                >
                  {t.name}
                </Badge>
              </button>
            ))}
          </div>
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="divide-y divide-border rounded-lg border">
        {papers.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            No papers yet.
          </div>
        )}
        {papers.map((p) => (
          <Link
            key={p.id}
            href={`/papers/${p.id}`}
            className="block px-4 py-3 hover:bg-muted/50 transition-colors"
          >
            <p className="text-sm font-semibold">
              {p.academic_year} · {p.semester} · {p.exam_type}
            </p>
            {p.tags.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {p.tags.map((t) => (
                  <Badge key={t.id} variant="secondary" className="text-xs">
                    {t.name}
                  </Badge>
                ))}
              </div>
            )}
            {p.solved_by && (
              <p className="mt-1 text-xs text-muted-foreground">
                Solved by{" "}
                <span className="font-medium text-foreground">{p.solved_by}</span>
              </p>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
