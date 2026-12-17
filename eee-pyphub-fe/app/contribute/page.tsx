"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CircleCheck, Clock, FileText, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { compressPDF } from "@/lib/compress-pdf";
import { formatSize, paperLabel, relativeTime, shortAY } from "@/lib/papers";
import {
  ACADEMIC_YEARS,
  COMPRESS_THRESHOLD,
  DEFAULT_YEAR,
  EXAM_TYPES,
  RAW_MAX_BYTES,
  SEMESTERS,
  putWithProgress,
} from "@/lib/upload";
import { cn } from "@/lib/utils";
import type { Course, Me, MyContribution } from "@/lib/types";
import { Container, CourseCode, Eyebrow } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type Phase =
  | { kind: "idle" }
  | { kind: "compressing"; pct: number; label: string }
  | { kind: "uploading"; loaded: number; total: number }
  | { kind: "saving" }
  | { kind: "done" }
  | { kind: "error"; message: string };

const labelCls = "text-[15px] font-bold text-heading";
const segItem =
  "h-full flex-1 rounded-[10px] px-2 text-[15px] font-semibold text-muted-foreground hover:bg-transparent hover:text-heading data-[state=on]:bg-card data-[state=on]:text-heading data-[state=on]:shadow-[0_1px_3px_rgba(12,30,60,0.12)] dark:data-[state=on]:bg-accent";

export default function ContributePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [mine, setMine] = useState<MyContribution[] | null>(null);

  const loadMine = useCallback(() => {
    api<MyContribution[]>("/contributions/mine")
      .then((d) => d && setMine(d))
      .catch(() => setMine([]));
  }, []);

  useEffect(() => {
    api<Me>("/me")
      .then((m) => m && setMe(m))
      .catch(() => {});
    loadMine();
  }, [loadMine]);

  return (
    <>
      <header className="border-b bg-muted">
        <Container className="pb-8 pt-7">
          <Eyebrow>Contribute</Eyebrow>
          <h1 className="mt-3 text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-heading md:text-4xl">
            Share a past year paper
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground md:text-base">
            Have a paper we&apos;re missing, or your own worked solution? Send it in. An EEE Club admin checks every
            submission before it goes live.
          </p>
        </Container>
      </header>

      <Container className="py-8 md:py-10">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
          <section aria-label="Submission form" className="lg:rounded-[18px] lg:border lg:bg-card lg:p-8">
            <ContributeForm me={me} onSubmitted={loadMine} />
          </section>

          <aside className="space-y-6">
            <section aria-labelledby="how" className="rounded-[18px] border bg-card p-6">
              <Eyebrow as="h2" id="how">
                How it works
              </Eyebrow>
              <ol className="mt-4 space-y-3.5 text-[15px] text-foreground/90">
                {[
                  "Upload the PDF and fill in which paper it is.",
                  "An admin checks it, usually within a few days.",
                  "Once approved, it appears on the course page for everyone.",
                ].map((t, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary font-mono text-xs font-bold text-secondary-foreground">
                      {i + 1}
                    </span>
                    {t}
                  </li>
                ))}
              </ol>
            </section>

            <section aria-labelledby="mine" className="rounded-[18px] border bg-card p-6">
              <h2 id="mine" className="text-lg font-extrabold tracking-[-0.02em] text-heading">
                Your submissions
              </h2>
              {mine === null ? (
                <div className="mt-4 space-y-3" role="status" aria-label="Loading your submissions">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : mine.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">Nothing yet. Papers you send in will show up here.</p>
              ) : (
                <ul className="mt-3 divide-y">
                  {mine.map((c) => (
                    <li key={c.id} className="py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <CourseCode code={c.course_code} size="sm" />
                        <span className="text-sm font-semibold text-heading">
                          {paperLabel(c)} · AY {shortAY(c.academic_year)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                        <StatusPill status={c.status} />
                        <span className="text-muted-foreground">{relativeTime(c.created_at)}</span>
                        {c.status === "approved" && c.paper_id && (
                          <Link href={`/papers/${c.paper_id}`} className="font-semibold text-link hover:text-heading">
                            View paper →
                          </Link>
                        )}
                      </div>
                      {c.status === "rejected" && c.review_note && (
                        <p className="mt-1.5 rounded-lg bg-muted px-3 py-2 text-[13px] text-foreground/85">
                          <span className="font-semibold">Admin note:</span> {c.review_note}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </Container>
    </>
  );
}

function StatusPill({ status }: { status: MyContribution["status"] }) {
  const map = {
    pending: { icon: Clock, text: "Waiting for review", cls: "bg-secondary text-secondary-foreground" },
    approved: { icon: CircleCheck, text: "Published", cls: "bg-brand text-white" },
    rejected: { icon: XCircle, text: "Not published", cls: "bg-destructive-soft text-destructive" },
  }[status];
  const Icon = map.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", map.cls)}>
      <Icon aria-hidden className="size-3.5" />
      {map.text}
    </span>
  );
}

function ContributeForm({ me, onSubmitted }: { me: Me | null; onSubmitted: () => void }) {
  const ids = { file: useId(), code: useId(), title: useId(), sol: useId(), credit: useId(), name: useId(), notes: useId() };

  const [courses, setCourses] = useState<Course[]>([]);
  const [courseCode, setCourseCode] = useState(""); // selected existing course code
  const [newCourse, setNewCourse] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [year, setYear] = useState(DEFAULT_YEAR);
  const [semester, setSemester] = useState<string>("Sem 1");
  const [examType, setExamType] = useState<string>("Final");
  const [hasSolution, setHasSolution] = useState(false);
  const [showName, setShowName] = useState(true);
  const [creditName, setCreditName] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [compressedSize, setCompressedSize] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<Course[]>("/courses")
      .then((d) => d && setCourses(d))
      .catch(() => {});
  }, []);

  // Default the credit name to the student's profile name (once — they can then edit or clear it).
  const prefilled = useRef(false);
  useEffect(() => {
    if (me?.name && !prefilled.current) {
      prefilled.current = true;
      setCreditName(me.name);
    }
  }, [me]);

  const busy = phase.kind === "compressing" || phase.kind === "uploading" || phase.kind === "saving";
  const code = (newCourse ? newCode : courseCode).trim().toUpperCase().replace(/\s+/g, "");
  const selectedCourse = courses.find((c) => c.code === courseCode);

  function chooseFile(f: File | null | undefined) {
    setFormError(null);
    setCompressedSize(null);
    if (!f) return;
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      setFormError("That isn't a PDF. Choose a .pdf file.");
      return;
    }
    if (f.size > RAW_MAX_BYTES) {
      setFormError(`File is too large (${formatSize(f.size)}). Maximum is 20 MB.`);
      return;
    }
    setFile(f);
  }

  function reset() {
    setFile(null);
    setCompressedSize(null);
    setCourseCode("");
    setNewCourse(false);
    setNewCode("");
    setNewTitle("");
    setYear(DEFAULT_YEAR);
    setSemester("Sem 1");
    setExamType("Final");
    setHasSolution(false);
    setShowName(true);
    setNotes("");
    setFormError(null);
    setPhase({ kind: "idle" });
    if (fileInput.current) fileInput.current.value = "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    if (!file) return setFormError("Choose the PDF you want to share.");
    if (!code) return setFormError(newCourse ? "Enter the course code, e.g. EE2101." : "Pick the course.");
    if (!/^[A-Z]{1,4}\d{3,4}[A-Z]?$/.test(code)) return setFormError("Course code should look like EE2101.");
    if (newCourse && !newTitle.trim()) return setFormError("Enter the course title.");
    if (hasSolution && showName && !creditName.trim()) return setFormError("Enter the name to show, or switch it off.");

    let toUpload: File = file;
    if (file.size > COMPRESS_THRESHOLD) {
      setPhase({ kind: "compressing", pct: 0, label: "Compressing…" });
      try {
        const compressed = await compressPDF(file, (msg) => {
          const m = /page (\d+) \/ (\d+)/.exec(msg);
          setPhase({ kind: "compressing", pct: m ? (Number(m[1]) / Number(m[2])) * 100 : 100, label: msg });
        });
        toUpload = compressed;
        setCompressedSize(compressed.size);
      } catch (err) {
        console.error("PDF compression error:", err);
        toast.warning("Compression failed, uploading the original file.");
      }
    }

    try {
      setPhase({ kind: "uploading", loaded: 0, total: toUpload.size });
      const pre = await api<{ upload_url: string; r2_key: string }>("/contributions/uploads/presign", {
        method: "POST",
        body: JSON.stringify({ filename: toUpload.name, file_size: toUpload.size }),
      });
      if (!pre) return;
      await putWithProgress(pre.upload_url, toUpload, (loaded, total) => setPhase({ kind: "uploading", loaded, total }));

      setPhase({ kind: "saving" });
      const res = await api("/contributions", {
        method: "POST",
        body: JSON.stringify({
          r2_key: pre.r2_key,
          file_size: toUpload.size,
          course_code: code,
          course_title: newCourse ? newTitle.trim() : selectedCourse?.title ?? code,
          academic_year: year,
          semester,
          exam_type: examType,
          has_solution: hasSolution,
          credit_name: hasSolution && showName ? creditName.trim() : null,
          notes: notes.trim() || null,
        }),
      });
      if (res === undefined) return;
      setPhase({ kind: "done" });
      toast.success("Submitted for review", { description: "Thanks for sharing!" });
      onSubmitted();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPhase({
        kind: "error",
        message: msg.startsWith("429") ? "You've submitted a lot in the last hour. Please try again later." : msg,
      });
    }
  }

  if (phase.kind === "done") {
    return (
      <div role="status" className="rounded-2xl bg-secondary p-6 text-center">
        <CircleCheck aria-hidden className="mx-auto size-9 text-brand" />
        <p className="mt-3 text-lg font-extrabold text-heading">Thanks! It&apos;s waiting for review</p>
        <p className="mx-auto mt-1 max-w-sm text-[15px] text-secondary-foreground">
          An admin will check it soon. You can follow its status under &ldquo;Your submissions&rdquo;.
        </p>
        <Button variant="outline" className="mt-5" onClick={reset}>
          Submit another paper
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {/* PDF */}
      <div className="space-y-2">
        <p className={labelCls}>PDF file</p>
        <label
          htmlFor={ids.file}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            chooseFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "block cursor-pointer rounded-[14px] border-[1.5px] border-dashed border-input bg-muted p-5 transition-colors",
            "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background",
            dragOver && "border-brand bg-accent",
            busy && "pointer-events-none opacity-70",
          )}
        >
          <input
            ref={fileInput}
            id={ids.file}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            disabled={busy}
            onChange={(e) => chooseFile(e.target.files?.[0])}
          />
          {file ? (
            <span className="flex items-center gap-4">
              <span aria-hidden className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary font-mono text-xs font-bold text-secondary-foreground">
                PDF
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-heading">{file.name}</span>
                <span className="mt-0.5 block font-mono text-xs text-muted-foreground">
                  {formatSize(file.size)}
                  {compressedSize !== null
                    ? ` → ${formatSize(compressedSize)} compressed`
                    : file.size > COMPRESS_THRESHOLD
                      ? " · will be compressed"
                      : ""}
                </span>
              </span>
              <span className="inline-flex h-10 shrink-0 items-center rounded-xl border border-input bg-background px-3.5 text-sm font-semibold text-heading">
                Replace
              </span>
            </span>
          ) : (
            <span className="flex flex-col items-center py-3 text-center">
              <span aria-hidden className="inline-flex size-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                <Upload className="size-5" />
              </span>
              <span className="mt-3 text-base font-bold text-heading">
                <span className="hidden md:inline">Drop a PDF here or browse</span>
                <span className="md:hidden">Tap to choose a PDF</span>
              </span>
              <span className="mt-1 text-sm text-muted-foreground">Up to 20 MB. Large files are compressed before upload.</span>
            </span>
          )}
        </label>
      </div>

      {/* Course */}
      <div className="space-y-2">
        <p className={labelCls} id="contrib-course">
          Course
        </p>
        {newCourse ? (
          <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
            <Input
              id={ids.code}
              aria-label="Course code"
              placeholder="Code, e.g. EE2101"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              maxLength={12}
              className="h-12 font-mono uppercase"
            />
            <Input
              id={ids.title}
              aria-label="Course title"
              placeholder="Title, e.g. Circuit Analysis"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              maxLength={255}
              className="h-12"
            />
          </div>
        ) : (
          <Select value={courseCode || undefined} onValueChange={setCourseCode} disabled={busy}>
            <SelectTrigger aria-labelledby="contrib-course" className="h-12">
              <SelectValue placeholder="Select a course…" />
            </SelectTrigger>
            <SelectContent>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.code}>
                  <span className="flex items-center gap-2.5">
                    <CourseCode code={c.code} size="sm" />
                    <span className="truncate">{c.title}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <button
          type="button"
          onClick={() => setNewCourse((v) => !v)}
          className="min-h-10 rounded-md text-[15px] font-bold text-link hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {newCourse ? "← Pick from the list" : "+ My course isn't listed"}
        </button>
      </div>

      {/* Year / semester / type */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-3">
        <div className="col-span-2 space-y-2 md:col-span-1">
          <p className={labelCls} id="contrib-year">
            Academic year
          </p>
          <Select value={year} onValueChange={setYear} disabled={busy}>
            <SelectTrigger aria-labelledby="contrib-year" className="h-12 font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACADEMIC_YEARS.map((y) => (
                <SelectItem key={y} value={y} className="font-mono">
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <p className={labelCls} id="contrib-sem">
            Semester
          </p>
          <ToggleGroup
            type="single"
            aria-labelledby="contrib-sem"
            value={semester}
            onValueChange={(v) => v && setSemester(v)}
            className="flex h-12 gap-1 rounded-xl border border-input bg-muted p-1"
            disabled={busy}
          >
            {SEMESTERS.map((s) => (
              <ToggleGroupItem key={s} value={s} aria-label={s} className={segItem}>
                <span className="hidden sm:inline">{s}</span>
                <span className="sm:hidden">{s.replace("Sem ", "")}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="space-y-2">
          <p className={labelCls} id="contrib-type">
            Exam type
          </p>
          <Select value={examType} onValueChange={setExamType} disabled={busy}>
            <SelectTrigger aria-labelledby="contrib-type" className="h-12">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXAM_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Solution + credit */}
      <div className="space-y-4 rounded-[14px] border p-4">
        <div className="flex items-start gap-3">
          <Switch id={ids.sol} checked={hasSolution} onCheckedChange={setHasSolution} disabled={busy} className="mt-0.5" />
          <div>
            <Label htmlFor={ids.sol} className="cursor-pointer text-[15px] font-bold text-heading">
              Includes a worked solution
            </Label>
            <p className="text-[13px] text-muted-foreground">Leave off if it&apos;s just the question paper.</p>
          </div>
        </div>
        {hasSolution && (
          <div className="space-y-3 border-t pt-4">
            <div className="flex items-start gap-3">
              <Switch id={ids.credit} checked={showName} onCheckedChange={setShowName} disabled={busy} className="mt-0.5" />
              <div>
                <Label htmlFor={ids.credit} className="cursor-pointer text-[15px] font-bold text-heading">
                  Show my name on the paper
                </Label>
                <p className="text-[13px] text-muted-foreground">
                  {showName ? (
                    <>
                      Students will see <span className="font-semibold text-link">Solved by {creditName.trim() || "…"}</span>.
                    </>
                  ) : (
                    "No name will be shown to students."
                  )}
                </p>
              </div>
            </div>
            {showName && (
              <div className="space-y-2">
                <Label htmlFor={ids.name} className="text-sm font-semibold text-heading">
                  Name to show
                </Label>
                <Input
                  id={ids.name}
                  value={creditName}
                  onChange={(e) => setCreditName(e.target.value)}
                  maxLength={255}
                  placeholder="e.g. Kelson C."
                  className="h-12"
                  disabled={busy}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Notes */}
      <div className="space-y-2">
        <Label htmlFor={ids.notes} className={labelCls}>
          Notes for the admins <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id={ids.notes}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={2000}
          placeholder="e.g. Q3 solution is incomplete, or this is the make-up paper."
          className="min-h-[88px] text-base leading-relaxed md:text-[15px]"
          disabled={busy}
        />
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-muted px-4 py-3 text-[13px] text-muted-foreground">
        <FileText aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          Admins will see your name{me ? ` (${me.name})` : ""} and email with this submission, even if you don&apos;t show your
          name on the paper.
        </span>
      </p>

      {/* Status */}
      <div aria-live="polite">
        {(phase.kind === "compressing" || phase.kind === "uploading" || phase.kind === "saving") && (
          <div>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold text-heading">
                {phase.kind === "compressing" ? phase.label : phase.kind === "uploading" ? "Uploading…" : "Submitting…"}
              </span>
              {phase.kind === "uploading" && (
                <span className="font-mono text-xs text-muted-foreground">
                  {(phase.loaded / 1024 / 1024).toFixed(1)} / {(phase.total / 1024 / 1024).toFixed(1)} MB
                </span>
              )}
            </div>
            <Progress
              value={phase.kind === "compressing" ? phase.pct : phase.kind === "uploading" ? (phase.total ? (phase.loaded / phase.total) * 100 : 0) : 100}
              aria-label="Upload progress"
              className="mt-2 h-2 bg-secondary [&>div]:bg-brand"
            />
          </div>
        )}
        {phase.kind === "error" && (
          <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive-soft p-4 text-sm">
            <p className="font-bold text-destructive">Submission failed</p>
            <p className="mt-1 break-words text-muted-foreground">{phase.message}</p>
          </div>
        )}
        {formError && (
          <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive">
            {formError}
          </p>
        )}
      </div>

      <Button type="submit" disabled={busy} className="h-[52px] w-full text-base shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)]">
        {busy ? "Submitting…" : "Submit for review"}
      </Button>
    </form>
  );
}
