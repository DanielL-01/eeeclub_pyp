"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { Course, Tag } from "@/lib/types";

// ── File size limits ────────────────────────────────────────────────────────
/** Hard cap on the raw file chosen by the user (before compression). */
const RAW_MAX_BYTES = 20 * 1024 * 1024; // 20 MB
/** Files above this threshold are compressed before upload. */
const COMPRESS_THRESHOLD = 5 * 1024 * 1024; // 5 MB

// ── Compression settings ─────────────────────────────────────────────────────
/** DPI to render each page at. 150 DPI is comfortably readable for exam papers. */
const RENDER_SCALE = 150 / 72; // ≈ 2.08×
/** JPEG quality for compressed pages (0–1). */
const JPEG_QUALITY = 0.75;

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtSize(bytes: number) {
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}

// Matches the shadcn Input visual style for native <select> elements.
const selectClass =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm " +
  "ring-offset-background focus-visible:outline-none focus-visible:ring-2 " +
  "focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Generate academic year strings from the current AY back 20 years.
 * August = start of a new academic year (Sep 2026 → AY 2026/2027).
 */
function buildAcademicYears(): string[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1; // 1-indexed
  const startYear = m >= 8 ? y : y - 1;
  return Array.from({ length: 21 }, (_, i) => {
    const s = startYear - i;
    return `${s}/${s + 1}`;
  });
}

const ACADEMIC_YEARS = buildAcademicYears();

const FORM_DEFAULT = {
  course_code: "",
  course_title: "",
  academic_year: ACADEMIC_YEARS[0],
  semester: "Sem 1",
  exam_type: "Final",
  title: "",
};

// ── PDF compressor ────────────────────────────────────────────────────────────
/**
 * Re-render each PDF page to a canvas at 150 DPI, encode as JPEG 75%, and
 * reassemble into a new PDF using pdf-lib. This is lossy (text becomes raster)
 * but typically reduces scanned exam papers by 70–90%.
 *
 * Both pdfjs-dist and pdf-lib are lazy-imported so they don't bloat the
 * initial page load.
 */
async function compressPDF(
  file: File,
  onProgress: (msg: string) => void,
): Promise<File> {
  const [pdfjsLib, { PDFDocument }] = await Promise.all([
    import("pdfjs-dist"),
    import("pdf-lib"),
  ]);

  // Worker is served from Next.js /public (copied during postinstall).
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const srcDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const numPages = srcDoc.numPages;
  const destDoc = await PDFDocument.create();

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    onProgress(`Compressing… page ${pageNum} / ${numPages}`);
    // Yield to the browser so the status text actually renders.
    await new Promise<void>((r) => setTimeout(r, 0));

    const page = await srcDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: RENDER_SCALE });
    const w = Math.floor(viewport.width);
    const h = Math.floor(viewport.height);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;

    // pdfjs-dist v6: pass the canvas element directly (canvasContext is legacy).
    await page.render({ canvas, viewport }).promise;

    // Encode the rendered page as JPEG.
    const jpegBytes = await new Promise<Uint8Array>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error("Canvas.toBlob returned null"));
          blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
        },
        "image/jpeg",
        JPEG_QUALITY,
      );
    });

    // Release the canvas pixel buffer before the next page.
    canvas.width = 1;
    canvas.height = 1;

    const img = await destDoc.embedJpg(jpegBytes);
    const destPage = destDoc.addPage([w, h]);
    destPage.drawImage(img, { x: 0, y: 0, width: w, height: h });
  }

  onProgress("Finalizing compressed PDF…");
  const compressedBytes = await destDoc.save();
  return new File([compressedBytes], file.name, { type: "application/pdf" });
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function AdminUploadPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoaded, setCoursesLoaded] = useState(false);
  // "" = nothing picked | "__new__" = add new course | <uuid> = existing course id
  const [courseSelection, setCourseSelection] = useState("");
  const [status, setStatus] = useState<string>("");
  const [form, setForm] = useState(FORM_DEFAULT);
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Solved by ─────────────────────────────────────────────────────────────
  const [creditSolver, setCreditSolver] = useState(false);
  const [solverName, setSolverName] = useState("");

  // ── Tags ──────────────────────────────────────────────────────────────────
  // availableTags: fetched from DB + any locally typed new tags (temp id "_name")
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [selectedTagNames, setSelectedTagNames] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState("");

  const loadTags = useCallback(() => {
    api<Tag[]>("/papers/tags")
      .then((data) => { if (data) setAvailableTags(data); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    api<Course[]>("/courses")
      .then((data) => { if (data) setCourses(data); })
      .catch(() => {})
      .finally(() => setCoursesLoaded(true));
    loadTags();
  }, [loadTags]);

  const isNewCourse = courseSelection === "__new__";

  function handleCourseSelect(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    setCourseSelection(val);
    if (val === "__new__") {
      setForm((f) => ({ ...f, course_code: "", course_title: "" }));
    } else if (val) {
      const c = courses.find((c) => c.id === val);
      if (c) setForm((f) => ({ ...f, course_code: c.code, course_title: c.title }));
    }
  }

  // ── Tag helpers ───────────────────────────────────────────────────────────
  function toggleTag(name: string) {
    setSelectedTagNames((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name],
    );
  }

  function addNewTag() {
    const name = newTagInput.trim(); // preserve the admin's casing
    if (!name) return;
    // Add to the displayed list if not already there (temp id until DB syncs).
    if (!availableTags.some((t) => t.name === name)) {
      setAvailableTags((prev) => [...prev, { id: `_${name}`, name }]);
    }
    // Select it.
    if (!selectedTagNames.includes(name)) {
      setSelectedTagNames((prev) => [...prev, name]);
    }
    setNewTagInput("");
  }

  // All tags to show in the grid: DB tags + any locally-typed ones not yet in DB.
  const displayTags = availableTags;

  // Live preview of the auto-generated title when the title field is left blank.
  const autoTitle = form.course_code
    ? `${form.course_code.toUpperCase()} ${form.exam_type} — ${form.semester} ${form.academic_year}`
    : `COURSE ${form.exam_type} — ${form.semester} ${form.academic_year}`;

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!courseSelection)
      return setStatus("Please select a course, or choose '＋ Add new course'.");
    if (!file) return setStatus("Pick a PDF first.");
    if (file.type !== "application/pdf") return setStatus("Must be a PDF.");
    if (file.size > RAW_MAX_BYTES)
      return setStatus(`File is too large (${fmtSize(file.size)}). Maximum is 20 MB.`);

    let fileToUpload: File = file;

    // ── Compress large files ────────────────────────────────────────────────
    if (file.size > COMPRESS_THRESHOLD) {
      try {
        const compressed = await compressPDF(file, setStatus);
        setStatus(
          `Compressed ${fmtSize(file.size)} → ${fmtSize(compressed.size)}. Requesting upload URL…`,
        );
        fileToUpload = compressed;
      } catch (err) {
        // Compression failed — fall back to the original (already validated ≤ 20 MB).
        console.error("PDF compression error:", err);
        setStatus(
          `Compression failed (${String(err)}). Uploading original (${fmtSize(file.size)})…`,
        );
      }
    }

    try {
      if (fileToUpload === file) setStatus("Requesting upload URL…");

      const presign = await api<{ upload_url: string; r2_key: string }>(
        "/admin/uploads/presign",
        {
          method: "POST",
          body: JSON.stringify({
            filename: fileToUpload.name,
            file_size: fileToUpload.size,
          }),
        },
      );
      if (!presign) return; // 401 — clearSession already redirecting

      setStatus("Uploading to R2…");
      const put = await fetch(presign.upload_url, {
        method: "PUT",
        headers: { "Content-Type": "application/pdf" },
        body: fileToUpload,
      });
      if (!put.ok) throw new Error(`R2 upload failed: ${put.status}`);

      setStatus("Saving paper…");
      await api("/admin/papers", {
        method: "POST",
        body: JSON.stringify({
          r2_key: presign.r2_key,
          file_size: fileToUpload.size,
          course_code: form.course_code,
          course_title: form.course_title,
          academic_year: form.academic_year,
          semester: form.semester,
          exam_type: form.exam_type,
          title: form.title || null, // null → backend auto-generates from metadata
          solved_by: creditSolver && solverName.trim() ? solverName.trim() : null,
          tags: selectedTagNames,
        }),
      });

      setStatus("✓ Uploaded successfully. Navigate to All Papers to see it.");
      setFile(null);
      setCourseSelection("");
      setSelectedTagNames([]);
      setNewTagInput("");
      setCreditSolver(false);
      setSolverName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setForm(FORM_DEFAULT);
      loadTags(); // refresh so any newly created tags appear with real IDs
    } catch (err) {
      setStatus("Error: " + String(err));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Upload paper</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Add a new past year paper to the library.
        </p>
      </div>

      <form onSubmit={upload} className="space-y-4 max-w-md">

        {/* ── Course ─────────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <Label htmlFor="course_select">Course</Label>
          <select
            id="course_select"
            value={courseSelection}
            onChange={handleCourseSelect}
            className={selectClass}
            required
          >
            <option value="" disabled>
              {coursesLoaded ? "Select a course…" : "Loading courses…"}
            </option>
            <option value="__new__">＋ Add new course</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>
        </div>

        {/* New course fields */}
        {isNewCourse && (
          <div className="rounded-lg border border-dashed p-4 space-y-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              New course
            </p>
            <div className="space-y-2">
              <Label htmlFor="course_code">Course code</Label>
              <Input
                id="course_code"
                value={form.course_code}
                onChange={(e) =>
                  setForm({ ...form, course_code: e.target.value.toUpperCase() })
                }
                placeholder="e.g. EE2001"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="course_title">Course title</Label>
              <Input
                id="course_title"
                value={form.course_title}
                onChange={(e) => setForm({ ...form, course_title: e.target.value })}
                placeholder="e.g. Circuit Theory"
                required
              />
            </div>
          </div>
        )}

        {/* ── Academic year ───────────────────────────────────────────────── */}
        <div className="space-y-2">
          <Label htmlFor="academic_year">Academic year</Label>
          <select
            id="academic_year"
            value={form.academic_year}
            onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
            className={selectClass}
          >
            {ACADEMIC_YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* ── Semester + exam type ────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="semester">Semester</Label>
            <select
              id="semester"
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: e.target.value })}
              className={selectClass}
            >
              <option>Sem 1</option>
              <option>Sem 2</option>
              <option>Special</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="exam_type">Exam type</Label>
            <select
              id="exam_type"
              value={form.exam_type}
              onChange={(e) => setForm({ ...form, exam_type: e.target.value })}
              className={selectClass}
            >
              <option>Final</option>
              <option>Mid-term</option>
            </select>
          </div>
        </div>

        {/* ── Title ───────────────────────────────────────────────────────── */}
        <div className="space-y-1.5">
          <Label htmlFor="title">
            Title{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder={autoTitle}
          />
          <p className="text-xs text-muted-foreground">
            Leave blank to use:{" "}
            <span className="italic">{autoTitle}</span>
          </p>
        </div>

        {/* ── Tags ────────────────────────────────────────────────────────── */}
        <div className="space-y-2.5">
          <Label>
            Tags{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>

          {/* Toggleable tag grid: existing (DB) + locally typed new tags */}
          {displayTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {displayTags.map((tag) => {
                const selected = selectedTagNames.includes(tag.name);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.name)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
                      selected
                        ? "border-transparent bg-primary text-primary-foreground"
                        : "border-border bg-transparent text-foreground hover:bg-muted",
                    )}
                  >
                    {tag.name}
                    {selected && <span className="opacity-60">×</span>}
                  </button>
                );
              })}
            </div>
          )}

          {/* Add a brand-new tag */}
          <div className="flex gap-2">
            <Input
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addNewTag();
                }
              }}
              placeholder="New tag name…"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addNewTag}
              className="shrink-0"
            >
              Add
            </Button>
          </div>

          {displayTags.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Click to select · click again to deselect.
            </p>
          )}
        </div>

        {/* ── Solved by ───────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <Label>
            Solved by{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={creditSolver}
              onChange={(e) => setCreditSolver(e.target.checked)}
              className="h-4 w-4 rounded border-input accent-primary"
            />
            <span className="text-sm">Credit the solver by name</span>
          </label>
          {creditSolver && (
            <Input
              value={solverName}
              onChange={(e) => setSolverName(e.target.value)}
              placeholder="Solver's name, e.g. John Tan"
            />
          )}
        </div>

        {/* ── PDF ─────────────────────────────────────────────────────────── */}
        <div className="space-y-1.5">
          <Label htmlFor="pdf">
            PDF{" "}
            <span className="font-normal text-muted-foreground">(max 20 MB)</span>
          </Label>
          <Input
            id="pdf"
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            required
          />
          {/* File info line shown after a file is chosen */}
          {file && (
            <p
              className={cn(
                "text-xs",
                file.size > COMPRESS_THRESHOLD
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-muted-foreground",
              )}
            >
              {fmtSize(file.size)}
              {file.size > COMPRESS_THRESHOLD
                ? " — will be compressed before upload"
                : " — will upload directly"}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full">
          Upload
        </Button>
      </form>

      {status && (
        <p
          className={cn(
            "text-sm",
            status.startsWith("✓")
              ? "text-green-600 dark:text-green-400"
              : status.startsWith("Error") || status.startsWith("File is too large")
                ? "text-destructive"
                : "text-muted-foreground",
          )}
        >
          {status}
        </p>
      )}
    </div>
  );
}
