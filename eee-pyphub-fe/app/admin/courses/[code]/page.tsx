"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useId, useMemo, useState } from "react";
import { ArrowLeft, ExternalLink, SearchX } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { SEMESTERS } from "@/lib/upload";
import type { Course, CourseDetail } from "@/lib/types";
import { CircuitDivider, EmptyState, Eyebrow } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAdminHeader } from "../../admin-header";
import { CrashManager } from "../crash-manager";
import { TokenInput } from "../token-input";

const CODE_RE = /^[A-Z]{1,4}\d{3,4}[A-Z]?$/;
const normCode = (v: string) => {
  const c = v.trim().toUpperCase().replace(/\s+/g, "");
  return CODE_RE.test(c) ? c : null;
};
const labelCls = "text-[15px] font-bold text-heading";
const chip =
  "h-10 rounded-full border border-input bg-background px-4 text-sm font-semibold text-heading hover:bg-accent hover:text-heading data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground";

type Form = {
  code: string;
  title: string;
  au: string;
  description: string;
  topics: string[];
  assessment: string;
  semesters_offered: string[];
  prereq_note: string;
  prerequisites: string[];
  corequisites: string[];
  exclusives: string[];
};

const EMPTY: Form = {
  code: "",
  title: "",
  au: "",
  description: "",
  topics: [],
  assessment: "",
  semesters_offered: [],
  prereq_note: "",
  prerequisites: [],
  corequisites: [],
  exclusives: [],
};

const toForm = (d: CourseDetail): Form => ({
  code: d.code,
  title: d.title,
  au: d.au != null ? String(d.au) : "",
  description: d.description ?? "",
  topics: d.topics,
  assessment: d.assessment ?? "",
  semesters_offered: d.semesters_offered,
  prereq_note: d.prereq_note ?? "",
  prerequisites: d.prerequisites.map((r) => r.code),
  corequisites: d.corequisites.map((r) => r.code),
  exclusives: d.exclusives.map((r) => r.code),
});

export default function AdminCourseEditorPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = use(params);
  const isNew = raw === "new";
  const code = isNew ? "" : decodeURIComponent(raw).toUpperCase();
  const router = useRouter();
  const { setCount } = useAdminHeader();
  const ids = { code: useId(), title: useId(), au: useId(), desc: useId(), topics: useId(), assess: useId(), pre: useId(), co: useId(), ex: useId(), note: useId() };

  const [detail, setDetail] = useState<CourseDetail | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [notFound, setNotFound] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => setCount(undefined), [setCount]);

  const load = useCallback(() => {
    if (isNew) return;
    api<CourseDetail>(`/courses/${encodeURIComponent(code)}/details`)
      .then((d) => {
        if (!d) return;
        setDetail(d);
        setForm(toForm(d));
      })
      .catch((e) => {
        if (String(e).includes("404")) setNotFound(true);
        else setError(e instanceof Error ? e.message : String(e));
      });
  }, [code, isNew]);

  useEffect(() => {
    load();
    api<Course[]>("/courses")
      .then((d) => d && setCourses(d))
      .catch(() => {});
  }, [load]);

  const titles = useMemo(() => new Map(courses.map((c) => [c.code.toUpperCase(), c.title])), [courses]);
  const suggestions = useMemo(
    () => courses.filter((c) => c.code !== code).map((c) => ({ value: c.code, label: c.title })),
    [courses, code],
  );
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const codeChip = (v: string) => (
    <span className="font-mono">
      {v}
      {titles.get(v) ? <span className="ml-1.5 font-sans font-normal opacity-80">{titles.get(v)}</span> : null}
    </span>
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const newCode = isNew ? normCode(form.code) : code;
    if (!newCode) return setError("Enter a course code like EE2101.");
    if (!form.title.trim()) return setError("Enter the course title.");
    const au = form.au.trim() ? Number(form.au) : null;
    if (au !== null && (!Number.isFinite(au) || au < 0 || au > 20)) return setError("AU should be a number between 0 and 20.");

    const body = {
      code: newCode,
      title: form.title.trim(),
      au,
      description: form.description,
      topics: form.topics,
      assessment: form.assessment,
      semesters_offered: form.semesters_offered,
      prereq_note: form.prereq_note,
      prerequisites: form.prerequisites,
      corequisites: form.corequisites,
      exclusives: form.exclusives,
    };
    setSaving(true);
    try {
      const d = await api<CourseDetail>(isNew ? "/admin/courses" : `/admin/courses/${encodeURIComponent(code)}`, {
        method: isNew ? "POST" : "PUT",
        body: JSON.stringify(body),
      });
      if (!d) return;
      if (isNew) {
        toast.success(`${d.code} added`, { description: "You can now add its crash courses." });
        router.replace(`/admin/courses/${encodeURIComponent(d.code)}`);
      } else {
        setDetail(d);
        setForm(toForm(d));
        toast.success("Saved", { description: `${d.code} is updated on Course Summary.` });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg.startsWith("409") ? `${newCode} already exists.` : msg.replace(/^\d{3}: /, ""));
    } finally {
      setSaving(false);
    }
  }

  async function deleteCourse() {
    try {
      await api(`/admin/courses/${encodeURIComponent(code)}`, { method: "DELETE" });
      toast.success(`${code} deleted`);
      router.replace("/admin/courses");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error("Couldn't delete", { description: msg.startsWith("409") ? "This course still has papers. Delete them from All papers first." : msg });
      setConfirmDelete(false);
    }
  }

  if (notFound) {
    return (
      <EmptyState
        icon={SearchX}
        title={`${code} isn't a course yet`}
        action={
          <Button asChild variant="outline">
            <Link href="/admin/courses">Back to courses</Link>
          </Button>
        }
      >
        Add it from the Courses list.
      </EmptyState>
    );
  }

  if (!isNew && !detail && !error) {
    return (
      <div role="status" aria-label="Loading course" className="space-y-4">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/courses" className="inline-flex items-center gap-1.5 text-sm font-bold text-link hover:text-heading">
          <ArrowLeft className="size-4" /> All courses
        </Link>
        {!isNew && (
          <Button asChild variant="outline" className="h-10">
            <Link href={`/course-summary/${encodeURIComponent(code)}`} target="_blank">
              <ExternalLink /> View as students see it
            </Link>
          </Button>
        )}
      </div>

      {/* ── Details + requirements ─────────────────────────────────────── */}
      <form onSubmit={save} noValidate className="space-y-8 lg:rounded-[18px] lg:border lg:bg-card lg:p-8">
        <section aria-labelledby="details" className="space-y-5">
          <Eyebrow as="h2" id="details">
            Course details
          </Eyebrow>
          <div className="grid gap-4 sm:grid-cols-[180px_1fr_120px]">
            <div className="space-y-2">
              <Label htmlFor={ids.code} className={labelCls}>
                Code
              </Label>
              <Input
                id={ids.code}
                value={isNew ? form.code : code}
                onChange={(e) => set("code", e.target.value.toUpperCase())}
                disabled={!isNew}
                placeholder="EE2101"
                maxLength={12}
                className="h-12 font-mono uppercase"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={ids.title} className={labelCls}>
                Title
              </Label>
              <Input id={ids.title} value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={255} placeholder="Circuit Analysis" className="h-12" />
            </div>
            <div className="space-y-2">
              <Label htmlFor={ids.au} className={labelCls}>
                AU
              </Label>
              <Input id={ids.au} inputMode="decimal" value={form.au} onChange={(e) => set("au", e.target.value.replace(/[^\d.]/g, ""))} placeholder="3" className="h-12 font-mono" />
            </div>
          </div>

          <fieldset>
            <legend className={`${labelCls} mb-2`}>Semester offered</legend>
            <ToggleGroup type="multiple" value={form.semesters_offered} onValueChange={(v) => set("semesters_offered", v)} className="flex flex-wrap justify-start gap-2">
              {SEMESTERS.map((s) => (
                <ToggleGroupItem key={s} value={s} className={chip}>
                  {s}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor={ids.desc} className={labelCls}>
              Description
            </Label>
            <Textarea
              id={ids.desc}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              maxLength={10000}
              placeholder="What the course covers and who it's for. A few sentences is plenty."
              className="min-h-[130px] text-base leading-relaxed md:text-[15px]"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={ids.topics} className={labelCls}>
              Topics
            </Label>
            <TokenInput id={ids.topics} values={form.topics} onChange={(v) => set("topics", v)} placeholder="Type a topic and press Enter" />
          </div>

          <div className="space-y-2">
            <Label htmlFor={ids.assess} className={labelCls}>
              Assessment
            </Label>
            <Input id={ids.assess} value={form.assessment} onChange={(e) => set("assessment", e.target.value)} maxLength={2000} placeholder="e.g. Final exam 60% · Quizzes 20% · Lab 20%" className="h-12" />
          </div>
        </section>

        <section aria-labelledby="reqs" className="space-y-5 border-t pt-8">
          <Eyebrow as="h2" id="reqs">
            Requirements
          </Eyebrow>
          <p className="-mt-2 text-sm text-muted-foreground">
            Type course codes. Ones already on PYP Hub become links for students; others show as plain codes until added.
          </p>
          {(
            [
              ["prerequisites", "Prerequisites", ids.pre],
              ["corequisites", "Co-requisites", ids.co],
              ["exclusives", "Mutually exclusive with", ids.ex],
            ] as const
          ).map(([key, label, id]) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={id} className={labelCls}>
                {label}
              </Label>
              <TokenInput
                id={id}
                values={form[key]}
                onChange={(v) => set(key, v)}
                placeholder="e.g. EE1001"
                normalize={normCode}
                invalidHint="That doesn't look like a course code (e.g. EE1001)."
                suggestions={suggestions}
                renderChip={codeChip}
                mono
              />
            </div>
          ))}
          <div className="space-y-2">
            <Label htmlFor={ids.note} className={labelCls}>
              Prerequisite note <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input id={ids.note} value={form.prereq_note} onChange={(e) => set("prereq_note", e.target.value)} maxLength={1000} placeholder="e.g. Any one of the above, or an equivalent module" className="h-12" />
          </div>
        </section>

        {error && (
          <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <Button type="submit" disabled={saving} className="h-12 w-full px-6 text-base shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)] sm:w-auto">
            {saving ? "Saving…" : isNew ? "Add course" : "Save changes"}
          </Button>
        </div>
      </form>

      {/* ── Crash courses ──────────────────────────────────────────────── */}
      {!isNew && detail && (
        <section aria-labelledby="crash">
          <div className="mb-5 flex items-center gap-4">
            <Eyebrow as="h2" id="crash" className="shrink-0">
              Crash courses
            </Eyebrow>
            <CircuitDivider />
          </div>
          <CrashManager code={code} sessions={detail.crash_courses} onChanged={load} />
        </section>
      )}

      {/* ── Delete ─────────────────────────────────────────────────────── */}
      {!isNew && detail && (
        <section aria-labelledby="danger" className="rounded-2xl border border-destructive/30 p-5">
          <h2 id="danger" className="text-base font-extrabold text-heading">
            Delete course
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {detail.paper_count
              ? `${code} has ${detail.paper_count} ${detail.paper_count === 1 ? "paper" : "papers"}. Delete them from All papers before deleting the course.`
              : "Removes the course, its summary and all crash course materials. This can't be undone."}
          </p>
          {detail.paper_count === 0 &&
            (confirmDelete ? (
              <div className="mt-3 flex flex-wrap gap-2.5">
                <Button variant="outline" onClick={() => setConfirmDelete(false)} className="h-10">
                  Cancel
                </Button>
                <Button variant="destructive" onClick={deleteCourse} className="h-10">
                  Delete {code}
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setConfirmDelete(true)} className="mt-3 h-10 text-destructive hover:text-destructive">
                Delete {code}…
              </Button>
            ))}
        </section>
      )}
    </div>
  );
}
