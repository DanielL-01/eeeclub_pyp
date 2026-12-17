"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CircleCheck, ExternalLink, FileText, Inbox, Mail, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatSize, paperLabel, relativeTime, shortAY } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { AdminContribution, ContributionStatus, Course } from "@/lib/types";
import { CourseCode, EmptyState } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAdminHeader } from "../admin-header";

type Filter = ContributionStatus | "all";
const FILTERS: [Filter, string][] = [
  ["pending", "Pending"],
  ["approved", "Published"],
  ["rejected", "Rejected"],
  ["all", "All"],
];

export default function AdminContributionsPage() {
  const { refreshOpenCorrections: refreshBadges } = useAdminHeader();
  const [items, setItems] = useState<AdminContribution[] | null>(null);
  const [knownCodes, setKnownCodes] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("pending");

  const load = useCallback(async () => {
    setError(null);
    try {
      const [data, courses] = await Promise.all([
        api<AdminContribution[]>("/admin/contributions"),
        api<Course[]>("/courses"),
      ]);
      if (data !== undefined) setItems(data);
      if (courses) setKnownCodes(new Set(courses.map((c) => c.code.toUpperCase())));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const list = items ?? [];
    const by = (s: ContributionStatus) => list.filter((c) => c.status === s).length;
    return { pending: by("pending"), approved: by("approved"), rejected: by("rejected"), all: list.length };
  }, [items]);

  const shown = (items ?? []).filter((c) => filter === "all" || c.status === filter);

  function changed() {
    load();
    refreshBadges();
  }

  return (
    <div>
      <div role="group" aria-label="Filter by status" className="-mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
        {FILTERS.map(([k, label]) => (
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
          <p className="font-bold text-heading">Contributions couldn&apos;t be loaded</p>
          <p className="mt-1 break-words text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" className="mt-4" onClick={load}>
            Try again
          </Button>
        </div>
      )}

      {items === null && !error && (
        <div role="status" aria-label="Loading contributions" className="mt-6 space-y-4">
          {[0, 1].map((i) => (
            <div key={i} className="rounded-2xl border bg-card p-5">
              <Skeleton className="h-5 w-64" />
              <Skeleton className="mt-4 h-4 w-full" />
            </div>
          ))}
        </div>
      )}

      {items !== null && shown.length === 0 && (
        <EmptyState
          icon={filter === "pending" ? CircleCheck : Inbox}
          className="mt-6"
          title={filter === "pending" ? "Nothing waiting for review" : "Nothing here yet"}
        >
          {filter === "pending"
            ? "Papers students send in from the Contribute page show up here."
            : "Reviewed contributions show up here."}
        </EmptyState>
      )}

      {shown.length > 0 && (
        <ul className="mt-6 space-y-4">
          {shown.map((c) => (
            <ContributionCard key={c.id} c={c} isNewCourse={!knownCodes.has(c.course_code.toUpperCase())} onChanged={changed} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ContributionCard({
  c,
  isNewCourse,
  onChanged,
}: {
  c: AdminContribution;
  isNewCourse: boolean;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<"idle" | "rejecting" | "deleting">("idle");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const label = paperLabel(c);

  async function preview() {
    setPdfLoading(true);
    try {
      const r = await api<{ view_url: string }>(`/admin/contributions/${c.id}/view`);
      if (r) setPdfUrl(r.view_url);
    } catch (e) {
      toast.error("Couldn't open the PDF", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setPdfLoading(false);
    }
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error("Something went wrong", { description: e instanceof Error ? e.message : String(e) });
      setBusy(false);
    }
  }

  const approve = () =>
    run(async () => {
      const r = await api<{ paper_id: string }>(`/admin/contributions/${c.id}/approve`, { method: "POST" });
      if (!r) return;
      toast.success("Published", {
        description: `${c.course_code} ${label} is now on the course page.`,
        action: { label: "View", onClick: () => window.location.assign(`/papers/${r.paper_id}`) },
      });
      onChanged();
    });

  const reject = () =>
    run(async () => {
      await api(`/admin/contributions/${c.id}/reject`, { method: "POST", body: JSON.stringify({ note: note.trim() || null }) });
      toast.success("Rejected", { description: "The student can see your note." });
      onChanged();
    });

  const del = () =>
    run(async () => {
      await api(`/admin/contributions/${c.id}`, { method: "DELETE" });
      toast.success("Contribution deleted");
      onChanged();
    });

  const statusPill = {
    pending: "bg-brand text-white",
    approved: "bg-secondary text-secondary-foreground",
    rejected: "bg-destructive-soft text-destructive",
  }[c.status];
  const statusText = { pending: "Pending", approved: "Published", rejected: "Rejected" }[c.status];
  const canDelete = c.status !== "approved" || !c.paper_id;

  return (
    <li className={cn("min-w-0 overflow-hidden rounded-2xl border bg-card p-5 md:p-6", mode === "deleting" && "border-destructive bg-destructive-soft")}>
      <div className="flex flex-wrap items-center gap-2.5">
        <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em]", statusPill)}>
          {statusText}
        </span>
        <span className="rounded-full border border-input px-2.5 py-0.5 text-xs font-semibold text-heading">
          {c.has_solution ? "With worked solution" : "Question paper only"}
        </span>
        {isNewCourse && c.status === "pending" && (
          <span className="rounded-full border border-dashed border-brand px-2.5 py-0.5 text-xs font-semibold text-link">
            New course
          </span>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          <time dateTime={c.created_at}>{relativeTime(c.created_at)}</time>
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <CourseCode code={c.course_code} size="sm" />
        <span className="text-[15px] font-bold text-heading">{c.course_title}</span>
      </div>
      <p className="mt-1 text-[15px] text-foreground/90">
        {label} · AY {shortAY(c.academic_year)}
        <span className="ml-2 font-mono text-[13px] text-muted-foreground">{formatSize(c.file_size)}</span>
      </p>

      <p className="mt-2 text-sm">
        {c.has_solution ? (
          c.credit_name ? (
            <>
              Will show <span className="font-semibold text-link">Solved by {c.credit_name}</span>
            </>
          ) : (
            <span className="text-muted-foreground">No name will be shown on the paper</span>
          )
        ) : null}
      </p>

      {c.notes && (
        <div className="mt-3 rounded-xl bg-muted p-3.5">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-link">Notes from the student</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground/90">{c.notes}</p>
        </div>
      )}
      {c.status === "rejected" && c.review_note && (
        <p className="mt-3 rounded-xl bg-destructive-soft px-3.5 py-2.5 text-sm text-foreground/90">
          <span className="font-semibold">Your note:</span> {c.review_note}
        </p>
      )}

      <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        From <span className="font-semibold text-heading">{c.submitter_name}</span>
        <a href={`mailto:${c.submitter_email}`} className="inline-flex min-w-0 items-center gap-1 break-all font-semibold text-link hover:text-heading">
          <Mail aria-hidden className="size-3.5 shrink-0" />
          {c.submitter_email}
        </a>
      </p>

      {/* Actions */}
      <div className="mt-4 border-t pt-4">
        {mode === "rejecting" ? (
          <div className="space-y-3">
            <label htmlFor={`note-${c.id}`} className="text-sm font-semibold text-heading">
              Reason (shown to the student, optional)
            </label>
            <Textarea
              id={`note-${c.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              placeholder="e.g. Pages 4–6 are missing, or we already have this paper."
              className="min-h-[72px] text-base md:text-[15px]"
              autoFocus
            />
            <div className="flex flex-wrap justify-end gap-2.5">
              <Button variant="outline" onClick={() => setMode("idle")} disabled={busy} className="h-10">
                Cancel
              </Button>
              <Button variant="destructive" onClick={reject} disabled={busy} className="h-10">
                {busy ? "Rejecting…" : "Reject"}
              </Button>
            </div>
          </div>
        ) : mode === "deleting" ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="mr-auto text-sm font-semibold text-heading">Delete this submission and its file? This can&apos;t be undone.</p>
            <Button variant="outline" onClick={() => setMode("idle")} disabled={busy} className="h-10">
              Cancel
            </Button>
            <Button variant="destructive" onClick={del} disabled={busy} className="h-10">
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            {c.status === "approved" && c.paper_id ? (
              <Button asChild variant="outline" className="h-10">
                <Link href={`/papers/${c.paper_id}`}>
                  <ExternalLink /> View paper
                </Link>
              </Button>
            ) : pdfUrl ? (
              <Button asChild variant="outline" className="h-10">
                <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> Open PDF
                </a>
              </Button>
            ) : (
              <Button variant="outline" onClick={preview} disabled={pdfLoading} className="h-10">
                <FileText /> {pdfLoading ? "Getting PDF…" : "Preview PDF"}
              </Button>
            )}
            {c.status !== "approved" && (
              <Button onClick={approve} disabled={busy} className="h-10">
                <CircleCheck /> {busy ? "Publishing…" : "Approve & publish"}
              </Button>
            )}
            {c.status === "pending" && (
              <Button variant="outline" onClick={() => setMode("rejecting")} disabled={busy} className="h-10">
                <XCircle /> Reject
              </Button>
            )}
            {canDelete && (
              <Button
                variant="ghost"
                onClick={() => setMode("deleting")}
                aria-label={`Delete submission for ${c.course_code} ${label}`}
                className="ml-auto h-10 text-destructive hover:bg-destructive-soft hover:text-destructive"
              >
                <Trash2 /> <span className="hidden sm:inline">Delete</span>
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
