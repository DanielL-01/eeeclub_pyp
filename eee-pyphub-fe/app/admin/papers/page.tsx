"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink, FileText, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatSize, semesterShort, shortAY } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { AdminPaper } from "@/lib/types";
import { CourseCode, EmptyState } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useSetAdminCount } from "../admin-header";

const PAGE_SIZE = 25;
const ALL = "all";
type SortKey = "course" | "year" | "size";
type Sort = { key: SortKey; dir: "asc" | "desc" };

/** "Sem 2" → "2"; other semesters as-is. */
const semNumber = (s: string) => /^sem\s*(\d+)$/i.exec(s.trim())?.[1] ?? s;

export default function AdminPapersPage() {
  const [papers, setPapers] = useState<AdminPaper[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [course, setCourse] = useState(ALL);
  const [year, setYear] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [sort, setSort] = useState<Sort>({ key: "year", dir: "desc" });
  const [page, setPage] = useState(0);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const loadPapers = useCallback(async () => {
    setError(null);
    try {
      const data = await api<AdminPaper[]>("/admin/papers");
      if (data !== undefined) setPapers(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    loadPapers();
  }, [loadPapers]);

  useSetAdminCount(papers?.length);

  // Filter options come from the data itself.
  const options = useMemo(() => {
    const uniq = (xs: string[]) => [...new Set(xs)];
    const list = papers ?? [];
    return {
      courses: uniq(list.map((p) => p.course_code)).sort(),
      years: uniq(list.map((p) => p.academic_year)).sort().reverse(),
      types: uniq(list.map((p) => p.exam_type)).sort(),
    };
  }, [papers]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = (papers ?? []).filter((p) => {
      if (course !== ALL && p.course_code !== course) return false;
      if (year !== ALL && p.academic_year !== year) return false;
      if (type !== ALL && p.exam_type !== type) return false;
      if (!needle) return true;
      return [p.title ?? "", p.course_code, ...p.tags.map((t) => t.name)].some((s) =>
        s.toLowerCase().includes(needle),
      );
    });
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      let r = 0;
      if (sort.key === "course") r = a.course_code.localeCompare(b.course_code);
      if (sort.key === "year") r = a.academic_year.localeCompare(b.academic_year) || a.semester.localeCompare(b.semester);
      if (sort.key === "size") r = a.file_size - b.file_size;
      return r * dir;
    });
  }, [papers, q, course, year, type, sort]);

  // Back to page 1 whenever the result set changes shape.
  useEffect(() => setPage(0), [q, course, year, type, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const filtersActive = course !== ALL || year !== ALL || type !== ALL || q.trim() !== "";

  function clearFilters() {
    setQ("");
    setCourse(ALL);
    setYear(ALL);
    setType(ALL);
  }

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "course" ? "asc" : "desc" }));
  }

  async function deletePaper(p: AdminPaper) {
    setDeletingId(p.id);
    try {
      await api(`/admin/papers/${p.id}`, { method: "DELETE" });
      toast.success("Paper deleted", { description: p.title ?? p.course_code });
      setConfirmId(null);
      await loadPapers();
    } catch (e) {
      toast.error("Delete failed", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setDeletingId(null);
    }
  }

  const filterSelects = (
    <>
      <FilterSelect label="Course" value={course} onChange={setCourse} allLabel="All courses" options={options.courses} />
      <FilterSelect label="Academic year" value={year} onChange={setYear} allLabel="All years" options={options.years} />
      <FilterSelect label="Exam type" value={type} onChange={setType} allLabel="All exam types" options={options.types} />
    </>
  );

  return (
    <div>
      {/* ── Toolbar ────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <div className="relative min-w-0 flex-1 md:w-[360px] md:flex-none">
          <label htmlFor="paper-search" className="sr-only">
            Search papers by title, course or tag
          </label>
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
          <Input
            id="paper-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search title, course or tag"
            className="h-12 pl-11 md:h-11"
          />
        </div>
        <div className="hidden items-center gap-3 lg:flex">{filterSelects}</div>
        <Button
          variant="outline"
          size="icon"
          onClick={() => setFiltersOpen(true)}
          aria-label="Filters"
          className={cn("relative size-12 shrink-0 lg:hidden", filtersActive && "border-brand")}
        >
          <SlidersHorizontal className="!size-5" />
          {(course !== ALL || year !== ALL || type !== ALL) && (
            <span aria-hidden className="absolute right-2 top-2 size-2 rounded-full bg-brand" />
          )}
        </Button>
        <Button asChild className="ml-auto hidden h-11 shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)] md:inline-flex">
          <Link href="/admin/upload">
            <Plus /> Upload paper
          </Link>
        </Button>
      </div>

      {error && (
        <div role="alert" className="mt-6 rounded-2xl border border-destructive/40 bg-destructive-soft p-5">
          <p className="font-bold text-heading">Papers couldn&apos;t be loaded</p>
          <p className="mt-1 break-words text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" className="mt-4" onClick={loadPapers}>
            Try again
          </Button>
        </div>
      )}

      {papers === null && !error && <TableSkeleton />}

      {papers !== null && papers.length === 0 && (
        <EmptyState
          icon={FileText}
          title="No papers yet"
          className="mt-6"
          action={
            <Button asChild>
              <Link href="/admin/upload">Upload the first paper</Link>
            </Button>
          }
        >
          Papers you upload show up here for checking and deleting.
        </EmptyState>
      )}

      {papers !== null && papers.length > 0 && filtered.length === 0 && (
        <EmptyState
          icon={Search}
          title="No papers match"
          className="mt-6"
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear search and filters
            </Button>
          }
        >
          Try a different search, or clear the filters.
        </EmptyState>
      )}

      {shown.length > 0 && (
        <>
          {/* ── Desktop table ────────────────────────────────────────── */}
          <div className="mt-6 hidden overflow-x-auto rounded-2xl border bg-card md:block">
            <table className="w-full min-w-[960px] border-collapse text-sm">
              <thead className="bg-brand/[0.08]">
                <tr className="text-left font-mono text-[11px] uppercase tracking-[0.14em] text-heading">
                  <SortHeader label="Course" k="course" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Year" k="year" sort={sort} onSort={toggleSort} />
                  <th scope="col" className="px-3 py-4 font-semibold">Sem</th>
                  <th scope="col" className="px-3 py-4 font-semibold">Type</th>
                  <th scope="col" className="px-3 py-4 font-semibold">Title</th>
                  <th scope="col" className="px-3 py-4 font-semibold">Tags</th>
                  <th scope="col" className="px-3 py-4 font-semibold">Solution</th>
                  <SortHeader label="Size" k="size" sort={sort} onSort={toggleSort} align="right" />
                  <th scope="col" className="px-5 py-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map((p) => {
                  const confirming = confirmId === p.id;
                  const busy = deletingId === p.id;
                  const name = p.title ?? `${p.course_code} paper`;
                  return (
                    <tr key={p.id} className={cn("transition-colors", confirming ? "bg-destructive-soft" : "hover:bg-accent/60")}>
                      <td className="py-4 pl-5 pr-3">
                        <CourseCode code={p.course_code} size="sm" />
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 font-mono text-[13px] font-semibold text-heading">
                        {shortAY(p.academic_year)}
                      </td>
                      <td className="px-3 py-4 text-heading">{semNumber(p.semester)}</td>
                      <td className="px-3 py-4 text-heading">{p.exam_type}</td>
                      <td className="max-w-[280px] px-3 py-4 font-semibold leading-snug text-heading">{name}</td>
                      <td className="px-3 py-4">
                        <div className="flex max-w-[220px] flex-wrap gap-1.5">
                          {p.tags.map((t) => (
                            <span key={t.id} className="rounded-full border border-input px-2.5 py-0.5 text-xs text-foreground/85">
                              {t.name}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-4">
                        {p.solved_by ? (
                          <span className="font-semibold text-link">By {p.solved_by}</span>
                        ) : (
                          <span className="text-muted-foreground">Question only</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-right font-mono text-[13px] text-muted-foreground">
                        {formatSize(p.file_size)}
                      </td>
                      <td className="py-3 pl-3 pr-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {confirming ? (
                            <>
                              <Button variant="outline" onClick={() => setConfirmId(null)} disabled={busy} className="h-10">
                                Cancel
                              </Button>
                              <Button variant="destructive" onClick={() => deletePaper(p)} disabled={busy} className="h-10" aria-label={`Confirm delete ${name}`}>
                                {busy ? "Deleting…" : "Delete"}
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button asChild variant="ghost" size="icon" className="text-heading">
                                <Link href={`/papers/${p.id}`} aria-label={`Open ${name}`}>
                                  <ExternalLink className="!size-[18px]" />
                                </Link>
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setConfirmId(p.id)}
                                aria-label={`Delete ${name}`}
                                className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                              >
                                <Trash2 className="!size-[18px]" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ── Phone cards ──────────────────────────────────────────── */}
          <ul className="mt-5 space-y-3 md:hidden">
            {shown.map((p) => {
              const confirming = confirmId === p.id;
              const busy = deletingId === p.id;
              const name = p.title ?? `${p.course_code} paper`;
              return (
                <li
                  key={p.id}
                  className={cn("rounded-2xl border bg-card p-4", confirming && "border-destructive bg-destructive-soft")}
                >
                  <div className="flex items-center gap-2.5">
                    <CourseCode code={p.course_code} size="sm" />
                    <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                      AY {shortAY(p.academic_year).slice(2)} · {semesterShort(p.semester)} · {p.exam_type}
                    </span>
                    {!confirming && (
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatSize(p.file_size)}</span>
                    )}
                  </div>

                  {confirming ? (
                    <>
                      <p className="mt-3 text-[15px] font-bold leading-snug text-heading">Delete “{name}”?</p>
                      <p className="mt-1.5 text-sm text-muted-foreground">Its comments go with it. This can&apos;t be undone.</p>
                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <Button variant="outline" onClick={() => setConfirmId(null)} disabled={busy} className="h-11">
                          Cancel
                        </Button>
                        <Button variant="destructive" onClick={() => deletePaper(p)} disabled={busy} className="h-11">
                          {busy ? "Deleting…" : "Delete paper"}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="mt-3 text-[15px] font-bold leading-snug text-heading">{name}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px]">
                        {p.solved_by ? (
                          <span className="mr-1 font-semibold text-link">Solved by {p.solved_by}</span>
                        ) : (
                          <span className="mr-1 text-muted-foreground">Question paper only</span>
                        )}
                        {p.tags.map((t) => (
                          <span key={t.id} className="rounded-full border border-input px-2.5 py-0.5 text-xs text-foreground/85">
                            {t.name}
                          </span>
                        ))}
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2.5 border-t pt-4">
                        <Button asChild variant="outline" className="h-11">
                          <Link href={`/papers/${p.id}`} aria-label={`Open ${name}`}>
                            Open
                          </Link>
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setConfirmId(p.id)}
                          aria-label={`Delete ${name}`}
                          className="h-11 text-destructive hover:text-destructive"
                        >
                          Delete
                        </Button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          {/* ── Footer / paging ──────────────────────────────────────── */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 max-md:hidden">
            <p className="text-[15px] text-muted-foreground" aria-live="polite">
              Showing {shown.length} of {filtered.length} {filtered.length === 1 ? "paper" : "papers"}
            </p>
            {pages > 1 && (
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => setPage((n) => n - 1)} disabled={page === 0} className="h-11">
                  ← Previous
                </Button>
                <Button variant="outline" onClick={() => setPage((n) => n + 1)} disabled={page >= pages - 1} className="h-11">
                  Next →
                </Button>
              </div>
            )}
          </div>
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-between gap-2 md:hidden">
              <Button variant="outline" onClick={() => setPage((n) => n - 1)} disabled={page === 0} className="h-11">
                ← Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                {page + 1} / {pages}
              </span>
              <Button variant="outline" onClick={() => setPage((n) => n + 1)} disabled={page >= pages - 1} className="h-11">
                Next →
              </Button>
            </div>
          )}
        </>
      )}

      {/* Keeps the last card clear of the floating Upload button on phones. */}
      <div aria-hidden className="h-24 md:hidden" />

      {/* ── Phone: floating upload + filters sheet ───────────────────── */}
      <Link
        href="/admin/upload"
        className="fixed bottom-6 right-5 z-40 inline-flex h-[52px] items-center gap-2 rounded-2xl bg-primary px-5 text-base font-bold text-primary-foreground shadow-[0_14px_32px_-12px_rgba(77,143,214,0.75)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:hidden"
      >
        <Plus className="size-5" /> Upload
      </Link>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" className="rounded-t-[22px] bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
          <div aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-border" />
          <SheetTitle className="mt-3 text-[17px] font-extrabold text-heading">Filters</SheetTitle>
          <SheetDescription className="sr-only">Filter papers by course, year and exam type</SheetDescription>
          <div className="mt-4 grid gap-3 [&_button[role=combobox]]:h-12 [&_button[role=combobox]]:w-full">{filterSelects}</div>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Button variant="outline" className="h-12" onClick={clearFilters}>
              Clear
            </Button>
            <Button className="h-12" onClick={() => setFiltersOpen(false)}>
              Show {filtered.length} {filtered.length === 1 ? "paper" : "papers"}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  allLabel,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  allLabel: string;
  options: string[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-11 w-auto min-w-[150px] gap-2 font-semibold text-heading">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SortHeader({
  label,
  k,
  sort,
  onSort,
  align,
}: {
  label: string;
  k: SortKey;
  sort: Sort;
  onSort: (k: SortKey) => void;
  align?: "right";
}) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      className={cn("py-2 font-semibold", k === "course" ? "pl-5 pr-3" : "px-3", align === "right" && "text-right")}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          "inline-flex min-h-9 items-center gap-1.5 rounded-md uppercase tracking-[0.14em] hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          active ? "text-heading" : "text-heading/80",
        )}
      >
        {label}
        <Icon aria-hidden className={cn("size-3.5", !active && "opacity-40")} />
      </button>
    </th>
  );
}

function TableSkeleton() {
  return (
    <div role="status" aria-label="Loading papers" className="mt-6 overflow-hidden rounded-2xl border bg-card">
      <div className="h-12 bg-brand/[0.08]" />
      <div className="divide-y">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-6 px-5 py-5">
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-4 w-56" />
            <Skeleton className="ml-auto h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}
