"use client";

/** Shared by the admin upload page and the student Contribute page. */

/** Hard cap on the raw PDF chosen by the user (before compression). */
export const RAW_MAX_BYTES = 20 * 1024 * 1024; // 20 MB
/** PDFs above this are compressed in the browser before upload. */
export const COMPRESS_THRESHOLD = 5 * 1024 * 1024; // 5 MB

export const SEMESTERS = ["Sem 1", "Sem 2", "Special"] as const;
export const EXAM_TYPES = ["Final", "Mid-term"] as const;

/**
 * Academic years from the current AY back 20 years.
 * August = start of a new academic year (Sep 2026 → AY 2026/2027).
 */
function buildAcademicYears(): string[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const startYear = m >= 8 ? y : y - 1;
  return Array.from({ length: 21 }, (_, i) => `${startYear - i}/${startYear - i + 1}`);
}
export const ACADEMIC_YEARS = buildAcademicYears();
/** Default to the previous AY — the latest one with a full set of exams. */
export const DEFAULT_YEAR = ACADEMIC_YEARS[1]!;

/** PUT a file to a presigned URL with upload progress (XMLHttpRequest, since fetch has none). */
export function putWithProgress(
  url: string,
  file: File,
  onProgress: (loaded: number, total: number) => void,
  contentType = "application/pdf",
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded, e.total);
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed: ${xhr.status}`));
    xhr.onerror = () => reject(new Error("Upload failed: network error"));
    xhr.send(file);
  });
}
