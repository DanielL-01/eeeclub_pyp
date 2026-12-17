"use client";

import { api } from "@/lib/api";
import type { Comment, Paper } from "@/lib/types";

/** "Sem 2" → "Semester 2"; anything else (e.g. "Special") is returned as-is. */
export function semesterLong(semester: string): string {
  const m = /^sem\s*(\d+)$/i.exec(semester.trim());
  return m ? `Semester ${m[1]}` : semester;
}

/** "Sem 2" → "S2"; anything else is returned as-is. */
export function semesterShort(semester: string): string {
  const m = /^sem\s*(\d+)$/i.exec(semester.trim());
  return m ? `S${m[1]}` : semester;
}

/** "2024/2025" → "2024/25". */
export function shortAY(academicYear: string): string {
  const m = /^(\d{4})\s*\/\s*(\d{2})(\d{2})$/.exec(academicYear.trim());
  return m ? `${m[1]}/${m[3]}` : academicYear;
}

/** Bytes → "2.4 MB" (or "820 KB" for small files). */
export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Year of study from the first digit in a course code (EE2101 → 2). null if none. */
export function yearFromCode(code: string): number | null {
  const m = /\d/.exec(code);
  if (!m) return null;
  const n = Number(m[0]);
  return n >= 1 ? n : null;
}

/** The title the backend generates when the admin leaves it blank. */
export function autoTitle(code: string, p: Pick<Paper, "exam_type" | "semester" | "academic_year">) {
  return `${code.toUpperCase()} ${p.exam_type} — ${p.semester} ${p.academic_year}`;
}

/** "Semester 2 Final" — the short label students see in lists. */
export function paperLabel(p: Pick<Paper, "exam_type" | "semester">): string {
  return `${semesterLong(p.semester)} ${p.exam_type}`;
}

/**
 * Title to show for a paper in a course list. The backend stores the automatic
 * title when none was typed, so a title matching that pattern counts as "no custom
 * title" and we show the short label instead.
 */
export function displayTitle(p: Paper, code: string): string {
  if (!p.title || p.title.trim() === autoTitle(code, p)) return paperLabel(p);
  return p.title;
}

/** Clean download filename, e.g. EE2101_Final_Sem-2_2024-2025.pdf */
export function buildFilename(p: Pick<Paper, "exam_type" | "semester" | "academic_year">, code: string | null) {
  const c = (code ?? "paper").toUpperCase().replace(/\s+/g, "");
  const type = p.exam_type.replace(/\s+/g, "-");
  const sem = p.semester.replace(/\s+/g, "-");
  const ay = p.academic_year.replace("/", "-");
  return `${c}_${type}_${sem}_${ay}.pdf`;
}

/** Fetch a (presigned) URL and save it with the given filename. */
export async function downloadFromUrl(url: string, filename: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objUrl);
}

/** Download a paper by id: mint a view URL (same endpoint the viewer uses), then save it. */
export async function downloadPaper(paperId: string, filename: string): Promise<void> {
  const r = await api<{ view_url: string }>(`/papers/${paperId}/view`);
  if (!r) return; // 401 — already redirecting to /login
  await downloadFromUrl(r.view_url, filename);
}

/** Total non-deleted comments in a thread, replies included. */
export function countComments(list: Comment[]): number {
  return list.reduce(
    (n, c) => n + (c.is_deleted ? 0 : 1) + countComments(c.replies),
    0,
  );
}

/** "just now", "5 min ago", "3 h ago", "2 d ago", else a date. */
export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const s = Math.round((Date.now() - then) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** Initials from a display name ("Alice Tan" → "AT"). */
export function initials(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
