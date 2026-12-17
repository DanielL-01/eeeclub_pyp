"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Camera, CircleCheck, FileText, ImageIcon, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ISSUE_TYPES, MAX_PHOTO_BYTES, MAX_RAW_PHOTO_BYTES, preparePhoto } from "@/lib/corrections";
import { formatSize, paperLabel, shortAY } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { Course, IssueType, Paper } from "@/lib/types";
import { CourseCode } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

/** The bits of a paper the form needs (course_code must be known). */
export type FormPaper = Pick<Paper, "id" | "academic_year" | "semester" | "exam_type"> & { course_code: string };

const chip =
  "h-10 rounded-full border border-input bg-background px-4 text-sm font-semibold text-heading hover:bg-accent hover:text-heading data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground";
const labelCls = "text-[15px] font-bold text-heading";

export function CorrectionForm({
  initialPaper,
  initialPage,
  onDone,
  doneLabel = "Back to the paper",
}: {
  /** Pre-filled paper (from the viewer or ?paper=). Without it, the form shows a course → paper picker. */
  initialPaper?: FormPaper | null;
  initialPage?: number | null;
  /** Called from the success screen's secondary button (e.g. close the drawer). */
  onDone?: () => void;
  doneLabel?: string;
}) {
  const ids = {
    page: useId(),
    question: useId(),
    desc: useId(),
    fix: useId(),
    anon: useId(),
    photo: useId(),
  };

  // ── Paper (pre-filled or picked) ──────────────────────────────────────────
  const [paper, setPaper] = useState<FormPaper | null>(initialPaper ?? null);
  const [picking, setPicking] = useState(!initialPaper);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseCode, setCourseCode] = useState("");
  const [coursePapers, setCoursePapers] = useState<Paper[] | null>(null);

  useEffect(() => {
    setPaper(initialPaper ?? null);
    setPicking(!initialPaper);
  }, [initialPaper]);

  useEffect(() => {
    if (!picking || courses.length) return;
    api<Course[]>("/courses")
      .then((d) => d && setCourses(d))
      .catch(() => {});
  }, [picking, courses.length]);

  useEffect(() => {
    if (!courseCode) return;
    setCoursePapers(null);
    api<Paper[]>(`/papers?course_code=${encodeURIComponent(courseCode)}`)
      .then((d) => d && setCoursePapers(d))
      .catch(() => setCoursePapers([]));
  }, [courseCode]);

  // ── Fields ────────────────────────────────────────────────────────────────
  const [issueType, setIssueType] = useState<IssueType | "">("");
  const [page, setPage] = useState(initialPage ? String(initialPage) : "");
  const [question, setQuestion] = useState("");
  const [description, setDescription] = useState("");
  const [fix, setFix] = useState("");
  const [anon, setAnon] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialPage) setPage(String(initialPage));
  }, [initialPage]);

  useEffect(() => {
    if (!photo) {
      setPhotoUrl(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function choosePhoto(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (!f.type.startsWith("image/") && !/\.(heic|heif)$/i.test(f.name)) {
      setError("That file isn't an image. Choose a photo or screenshot.");
      return;
    }
    if (f.size > MAX_RAW_PHOTO_BYTES) {
      setError("That photo is too large. Choose one under 25 MB.");
      return;
    }
    setPreparing(true);
    try {
      const ready = await preparePhoto(f);
      if (ready.size > MAX_PHOTO_BYTES) throw new Error("That photo is still over 5 MB after resizing. Try a smaller one.");
      setPhoto(ready);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPreparing(false);
      if (photoInput.current) photoInput.current.value = "";
    }
  }

  function reset() {
    setIssueType("");
    setQuestion("");
    setDescription("");
    setFix("");
    setAnon(false);
    setPhoto(null);
    setError(null);
    setDone(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!paper) return setError("Choose the paper this is about.");
    if (!issueType) return setError("Pick what kind of problem it is.");
    if (!description.trim()) return setError("Describe what's wrong.");
    const pageNum = page.trim() ? Number(page) : null;
    if (pageNum !== null && (!Number.isInteger(pageNum) || pageNum < 1)) return setError("Page must be a whole number, 1 or more.");

    setBusy(true);
    try {
      let attachment_key: string | null = null;
      if (photo) {
        const pre = await api<{ upload_url: string; attachment_key: string }>("/corrections/attachments/presign", {
          method: "POST",
          body: JSON.stringify({ content_type: photo.type, file_size: photo.size }),
        });
        if (!pre) return; // 401 — redirecting to /login
        const put = await fetch(pre.upload_url, { method: "PUT", headers: { "Content-Type": photo.type }, body: photo });
        if (!put.ok) throw new Error(`Photo upload failed (${put.status})`);
        attachment_key = pre.attachment_key;
      }
      const res = await api("/corrections", {
        method: "POST",
        body: JSON.stringify({
          paper_id: paper.id,
          issue_type: issueType,
          page: pageNum,
          question: question.trim() || null,
          description: description.trim(),
          suggested_fix: fix.trim() || null,
          attachment_key,
          is_anonymous: anon,
        }),
      });
      if (res === undefined) return;
      setDone(true);
      toast.success("Correction sent", { description: "Thanks — the EEE Club team will take a look." });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg.startsWith("429") ? "You've sent a lot of reports just now. Please wait a few minutes and try again." : msg);
    } finally {
      setBusy(false);
    }
  }

  // ── Success ───────────────────────────────────────────────────────────────
  if (done) {
    return (
      <div role="status" className="rounded-2xl bg-secondary p-6 text-center">
        <CircleCheck aria-hidden className="mx-auto size-9 text-brand" />
        <p className="mt-3 text-lg font-extrabold text-heading">Thanks, it&apos;s been sent</p>
        <p className="mx-auto mt-1 max-w-sm text-[15px] text-secondary-foreground">
          The EEE Club team will check it and fix the paper if needed.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          {onDone ? (
            <Button onClick={onDone}>{doneLabel}</Button>
          ) : paper ? (
            <Button asChild>
              <Link href={`/papers/${paper.id}`}>Open the paper</Link>
            </Button>
          ) : null}
          <Button variant="outline" onClick={reset}>
            Report another
          </Button>
        </div>
      </div>
    );
  }

  // ── Form ──────────────────────────────────────────────────────────────────
  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {/* Paper */}
      <div className="space-y-2">
        <p className={labelCls} id="paper-label">
          Paper
        </p>
        {!picking && paper ? (
          <div className="flex items-center gap-3 rounded-[14px] border bg-muted p-3.5">
            <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              <FileText className="size-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <CourseCode code={paper.course_code} size="sm" />
                <span className="text-[15px] font-bold text-heading">{paperLabel(paper)}</span>
              </span>
              <span className="mt-0.5 block font-mono text-xs text-muted-foreground">AY {paper.academic_year}</span>
            </span>
            <Button type="button" variant="ghost" className="h-10 shrink-0" onClick={() => setPicking(true)}>
              Change
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              value={courseCode || undefined}
              onValueChange={(v) => {
                setCourseCode(v);
                setPaper(null);
              }}
            >
              <SelectTrigger aria-label="Course" className="h-12">
                <SelectValue placeholder="Course…" />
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
            <Select
              value={paper?.id}
              onValueChange={(id) => {
                const p = coursePapers?.find((x) => x.id === id);
                if (p) setPaper({ ...p, course_code: courseCode });
              }}
              disabled={!courseCode || !coursePapers?.length}
            >
              <SelectTrigger aria-label="Paper" className="h-12">
                <SelectValue
                  placeholder={!courseCode ? "Pick a course first" : coursePapers === null ? "Loading…" : coursePapers.length ? "Paper…" : "No papers yet"}
                />
              </SelectTrigger>
              <SelectContent>
                {(coursePapers ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {paperLabel(p)} · AY {shortAY(p.academic_year)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {initialPaper && (
              <button
                type="button"
                onClick={() => {
                  setPaper(initialPaper);
                  setPicking(false);
                }}
                className="justify-self-start text-sm font-semibold text-link hover:text-heading sm:col-span-2"
              >
                ← Back to {initialPaper.course_code} {paperLabel(initialPaper)}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Issue type */}
      <fieldset className="space-y-2">
        <legend className={cn(labelCls, "mb-2")}>What kind of problem?</legend>
        <ToggleGroup
          type="single"
          value={issueType}
          onValueChange={(v) => setIssueType(v as IssueType | "")}
          className="flex flex-wrap justify-start gap-2"
        >
          {ISSUE_TYPES.map((t) => (
            <ToggleGroupItem key={t.value} value={t.value} className={chip}>
              {t.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </fieldset>

      {/* Where */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor={ids.page} className={labelCls}>
            Page <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id={ids.page}
            inputMode="numeric"
            pattern="[0-9]*"
            value={page}
            onChange={(e) => setPage(e.target.value.replace(/\D/g, ""))}
            placeholder="e.g. 3"
            className="h-12 font-mono"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={ids.question} className={labelCls}>
            Question <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id={ids.question}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={64}
            placeholder="e.g. Q2(b)"
            className="h-12"
          />
        </div>
      </div>

      {/* What's wrong */}
      <div className="space-y-2">
        <Label htmlFor={ids.desc} className={labelCls}>
          What&apos;s wrong?
        </Label>
        <Textarea
          id={ids.desc}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={5000}
          required
          placeholder="e.g. The solution uses 10 Ω, but the circuit shows 20 Ω, so the current should be 0.25 A."
          className="min-h-[110px] text-base leading-relaxed md:text-[15px]"
        />
      </div>

      {/* Suggested fix */}
      <div className="space-y-2">
        <Label htmlFor={ids.fix} className={labelCls}>
          Suggested correction <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id={ids.fix}
          value={fix}
          onChange={(e) => setFix(e.target.value)}
          maxLength={5000}
          placeholder="What should it say instead?"
          className="min-h-[88px] text-base leading-relaxed md:text-[15px]"
        />
      </div>

      {/* Photo */}
      <div className="space-y-2">
        <p className={labelCls}>
          Photo of your working <span className="font-normal text-muted-foreground">(optional)</span>
        </p>
        <input
          ref={photoInput}
          id={ids.photo}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => choosePhoto(e.target.files?.[0])}
        />
        {photo && photoUrl ? (
          <div className="flex items-center gap-3 rounded-[14px] border bg-muted p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
            <img src={photoUrl} alt="Selected photo" className="size-16 shrink-0 rounded-lg object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-heading">{photo.name}</span>
              <span className="font-mono text-xs text-muted-foreground">{formatSize(photo.size)}</span>
            </span>
            <Button type="button" variant="ghost" size="icon" onClick={() => setPhoto(null)} aria-label="Remove photo" className="size-11 shrink-0">
              <X className="!size-5" />
            </Button>
          </div>
        ) : (
          <label
            htmlFor={ids.photo}
            className={cn(
              "flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-muted px-4 py-3 text-[15px] font-semibold text-heading transition-colors hover:border-brand hover:bg-accent",
              preparing && "pointer-events-none opacity-60",
            )}
          >
            {preparing ? (
              <>
                <ImageIcon aria-hidden className="size-5 animate-pulse" /> Preparing photo…
              </>
            ) : (
              <>
                <Camera aria-hidden className="size-5" /> Add a photo or screenshot
              </>
            )}
          </label>
        )}
      </div>

      {/* Anonymous */}
      <div className="flex items-start gap-3">
        <Switch id={ids.anon} checked={anon} onCheckedChange={setAnon} className="mt-0.5" />
        <div>
          <Label htmlFor={ids.anon} className="cursor-pointer text-[15px] font-bold text-heading">
            Submit anonymously
          </Label>
          <p className="text-[13px] text-muted-foreground">
            {anon ? "Admins won't see your name or email." : "Admins see your name so they can follow up if needed."}
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button
        type="submit"
        disabled={busy || preparing}
        className="h-[52px] w-full text-base shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)]"
      >
        {busy ? "Sending…" : "Send correction"}
      </Button>
    </form>
  );
}
