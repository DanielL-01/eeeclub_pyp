"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CircleCheck, ExternalLink, EyeOff, Flag, ImageIcon, Mail, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { issueLabel } from "@/lib/corrections";
import { paperLabel, relativeTime, shortAY } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { AdminCorrection, CorrectionStatus } from "@/lib/types";
import { CourseCode, EmptyState } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminHeader } from "../admin-header";

type Filter = CorrectionStatus | "all";

export default function AdminCorrectionsPage() {
  const { refreshOpenCorrections } = useAdminHeader();
  const [items, setItems] = useState<AdminCorrection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("open");

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api<AdminCorrection[]>("/admin/corrections");
      if (data !== undefined) setItems(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const list = items ?? [];
    return {
      open: list.filter((c) => c.status === "open").length,
      resolved: list.filter((c) => c.status === "resolved").length,
      all: list.length,
    };
  }, [items]);

  const shown = (items ?? []).filter((c) => filter === "all" || c.status === filter);

  function replace(updated: AdminCorrection) {
    setItems((list) => (list ?? []).map((c) => (c.id === updated.id ? updated : c)));
    refreshOpenCorrections();
  }
  function remove(id: string) {
    setItems((list) => (list ?? []).filter((c) => c.id !== id));
    refreshOpenCorrections();
  }

  return (
    <div>
      <div role="group" aria-label="Filter by status" className="-mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
        {(
          [
            ["open", "Open"],
            ["resolved", "Resolved"],
            ["all", "All"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              filter === k
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-background text-heading hover:border-brand hover:bg-accent",
            )}
          >
            {label}
            {items && <span className="font-mono text-xs opacity-80">{counts[k]}</span>}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="mt-6 rounded-2xl border border-destructive/40 bg-destructive-soft p-5">
          <p className="font-bold text-heading">Corrections couldn&apos;t be loaded</p>
          <p className="mt-1 break-words text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" className="mt-4" onClick={load}>
            Try again
          </Button>
        </div>
      )}

      {items === null && !error && (
        <div role="status" aria-label="Loading corrections" className="mt-6 space-y-4">
          {[0, 1].map((i) => (
            <div key={i} className="rounded-2xl border bg-card p-5">
              <Skeleton className="h-5 w-64" />
              <Skeleton className="mt-4 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-2/3" />
            </div>
          ))}
        </div>
      )}

      {items !== null && shown.length === 0 && (
        <EmptyState
          icon={filter === "open" ? CircleCheck : Flag}
          className="mt-6"
          title={filter === "open" ? "No open corrections" : filter === "resolved" ? "Nothing resolved yet" : "No corrections yet"}
        >
          {filter === "open"
            ? "Nice — every reported problem has been dealt with."
            : "When students report a problem in a paper, it shows up here."}
        </EmptyState>
      )}

      {shown.length > 0 && (
        <ul className="mt-6 space-y-4">
          {shown.map((c) => (
            <CorrectionCard key={c.id} c={c} onUpdated={replace} onDeleted={remove} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CorrectionCard({
  c,
  onUpdated,
  onDeleted,
}: {
  c: AdminCorrection;
  onUpdated: (c: AdminCorrection) => void;
  onDeleted: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const resolved = c.status === "resolved";
  const label = paperLabel(c);
  const paperHref = `/papers/${c.paper_id}${c.page ? `?page=${c.page}` : ""}`;

  async function setStatus(status: CorrectionStatus) {
    setBusy(true);
    try {
      const updated = await api<AdminCorrection>(`/admin/corrections/${c.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      if (updated) {
        onUpdated(updated);
        toast.success(status === "resolved" ? "Marked resolved" : "Reopened");
      }
    } catch (e) {
      toast.error("Couldn't update", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function del() {
    setBusy(true);
    try {
      await api(`/admin/corrections/${c.id}`, { method: "DELETE" });
      onDeleted(c.id);
      toast.success("Correction deleted");
    } catch (e) {
      toast.error("Delete failed", { description: e instanceof Error ? e.message : String(e) });
      setBusy(false);
    }
  }

  async function loadPhoto() {
    setPhotoLoading(true);
    try {
      const r = await api<{ url: string }>(`/admin/corrections/${c.id}/attachment`);
      if (r) setPhotoUrl(r.url);
    } catch (e) {
      toast.error("Couldn't load the photo", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setPhotoLoading(false);
    }
  }

  return (
    <li className={cn("min-w-0 overflow-hidden rounded-2xl border bg-card p-5 md:p-6", confirming && "border-destructive bg-destructive-soft")}>
      {/* Header */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em]",
            resolved ? "bg-muted text-muted-foreground ring-1 ring-border" : "bg-brand text-white",
          )}
        >
          {resolved ? "Resolved" : "Open"}
        </span>
        <span className="rounded-full border border-input px-2.5 py-0.5 text-xs font-semibold text-heading">
          {issueLabel(c.issue_type)}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">
          <time dateTime={c.created_at}>{relativeTime(c.created_at)}</time>
          {resolved && c.resolved_at && <> · resolved {relativeTime(c.resolved_at)}</>}
        </span>
      </div>

      {/* Paper + location */}
      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <CourseCode code={c.course_code} size="sm" />
        <span className="text-[15px] font-bold text-heading">
          {label} · AY {shortAY(c.academic_year)}
        </span>
        {(c.page || c.question) && (
          <span className="font-mono text-[13px] text-muted-foreground">
            {[c.page ? `Page ${c.page}` : null, c.question].filter(Boolean).join(" · ")}
          </span>
        )}
      </div>

      {/* Body */}
      <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground/90">{c.description}</p>
      {c.suggested_fix && (
        <div className="mt-3 rounded-xl bg-muted p-3.5">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-link">Suggested correction</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground/90">{c.suggested_fix}</p>
        </div>
      )}

      {c.has_attachment && (
        <div className="mt-3">
          {photoUrl ? (
            <a href={photoUrl} target="_blank" rel="noopener noreferrer" className="inline-block max-w-full rounded-xl ring-1 ring-border">
              {/* eslint-disable-next-line @next/next/no-img-element -- short-lived presigned R2 URL */}
              <img src={photoUrl} alt={`Photo attached to the ${c.course_code} ${label} correction`} className="block h-auto max-h-80 w-auto max-w-full rounded-xl object-contain" />
            </a>
          ) : (
            <Button variant="outline" onClick={loadPhoto} disabled={photoLoading} className="h-10">
              <ImageIcon /> {photoLoading ? "Loading photo…" : "View attached photo"}
            </Button>
          )}
        </div>
      )}

      {/* Reporter */}
      <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        {c.is_anonymous ? (
          <>
            <EyeOff aria-hidden className="size-4" /> Sent anonymously
          </>
        ) : (
          <>
            From <span className="font-semibold text-heading">{c.reporter_name}</span>
            {c.reporter_email && (
              <a href={`mailto:${c.reporter_email}`} className="inline-flex min-w-0 items-center gap-1 break-all font-semibold text-link hover:text-heading">
                <Mail aria-hidden className="size-3.5" />
                {c.reporter_email}
              </a>
            )}
          </>
        )}
      </p>

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t pt-4">
        {confirming ? (
          <>
            <p className="mr-auto text-sm font-semibold text-heading">Delete this report? This can&apos;t be undone.</p>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={busy} className="h-10">
              Cancel
            </Button>
            <Button variant="destructive" onClick={del} disabled={busy} className="h-10">
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </>
        ) : (
          <>
            <Button asChild variant="outline" className="h-10">
              <Link href={paperHref}>
                <ExternalLink /> Open paper{c.page ? ` at page ${c.page}` : ""}
              </Link>
            </Button>
            {resolved ? (
              <Button variant="outline" onClick={() => setStatus("open")} disabled={busy} className="h-10">
                <RotateCcw /> Reopen
              </Button>
            ) : (
              <Button onClick={() => setStatus("resolved")} disabled={busy} className="h-10">
                <CircleCheck /> Mark resolved
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => setConfirming(true)}
              aria-label={`Delete correction for ${c.course_code} ${label}`}
              className="ml-auto h-10 text-destructive hover:bg-destructive-soft hover:text-destructive"
            >
              <Trash2 /> <span className="hidden sm:inline">Delete</span>
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
