"use client";

import type { IssueType } from "@/lib/types";

export const ISSUE_TYPES: { value: IssueType; label: string }[] = [
  { value: "wrong_answer", label: "Wrong answer" },
  { value: "typo", label: "Typo" },
  { value: "missing_step", label: "Missing step" },
  { value: "unclear", label: "Unclear working" },
  { value: "page_issue", label: "Wrong / missing page" },
  { value: "other", label: "Other" },
];

export const issueLabel = (t: IssueType) => ISSUE_TYPES.find((i) => i.value === t)?.label ?? t;

/** Raw photo limit before downsizing (phones can produce large files). */
export const MAX_RAW_PHOTO_BYTES = 25 * 1024 * 1024;
/** Server limit after downsizing. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/**
 * Downscale a photo to at most 2000px on its long side and re-encode as JPEG.
 * Also turns iPhone HEIC (which Safari can decode) into a JPEG every browser can show.
 * Falls back to the original file when it's already a small PNG/JPEG/WebP.
 */
export async function preparePhoto(file: File): Promise<File> {
  const okType = ["image/jpeg", "image/png", "image/webp"].includes(file.type);
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    if (okType && scale === 1 && file.size <= 1.5 * 1024 * 1024) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob) throw new Error("encode failed");
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    if (okType) return file; // couldn't decode/resize; send as-is if the type is allowed
    throw new Error("That image type isn't supported. Use a JPG, PNG or WebP photo.");
  }
}
