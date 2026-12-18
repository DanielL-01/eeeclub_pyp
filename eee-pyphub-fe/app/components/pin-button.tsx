"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** Star / unstar a course for the signed-in user. */
export async function setPinned(code: string, pinned: boolean) {
  await api(`/courses/${encodeURIComponent(code)}/pin`, { method: pinned ? "PUT" : "DELETE" });
}

/**
 * Optimistic pin toggle. `onChange` fires immediately with the new value,
 * and again with the old value if the request fails.
 */
function usePinToggle(code: string, pinned: boolean, onChange: (pinned: boolean) => void) {
  const [busy, setBusy] = useState(false);
  async function toggle() {
    if (busy) return;
    const next = !pinned;
    onChange(next);
    setBusy(true);
    try {
      await setPinned(code, next);
    } catch {
      onChange(pinned);
      toast.error(next ? `Couldn't pin ${code}` : `Couldn't unpin ${code}`);
    } finally {
      setBusy(false);
    }
  }
  return { toggle, busy };
}

/** Small star icon button for course cards and rows. */
export function PinStar({
  code,
  pinned,
  onChange,
  className,
}: {
  code: string;
  pinned: boolean;
  onChange: (pinned: boolean) => void;
  className?: string;
}) {
  const { toggle } = usePinToggle(code, pinned, onChange);
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={pinned}
      aria-label={pinned ? `Unpin ${code}` : `Pin ${code}`}
      title={pinned ? "Unpin" : "Pin to the top"}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-accent",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        pinned ? "text-amber-500" : "text-muted-foreground hover:text-heading",
        className,
      )}
    >
      <Star className={cn("size-[18px]", pinned && "fill-current")} />
    </button>
  );
}

/** Labelled "Pin course" / "Pinned" button for course page headers. */
export function PinCourseButton({
  code,
  pinned,
  onChange,
  className,
}: {
  code: string;
  pinned: boolean;
  onChange: (pinned: boolean) => void;
  className?: string;
}) {
  const { toggle } = usePinToggle(code, pinned, onChange);
  return (
    <Button type="button" variant="outline" onClick={toggle} aria-pressed={pinned} className={cn("h-11", className)}>
      <Star className={cn(pinned && "fill-amber-500 text-amber-500")} />
      {pinned ? "Pinned" : "Pin course"}
    </Button>
  );
}
